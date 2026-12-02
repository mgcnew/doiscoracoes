import type { ComprasService } from '../contracts/compras';
import type { NotaFiscal, NoteItem, ParcelaNota } from '@/domain/compras';
import { itensQueSomam, lerNfe } from '@/domain/nfe';
import { brl } from '@/lib/format';
import { api } from './client';
import { fornecedoresApi } from './fornecedores';

interface ItemEstoqueApi {
  id: string;
  nome: string;
  saldo: number;
}

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const UNIDADES_BASE = new Set(['UN', 'UND', 'UNID', 'KG', 'L', 'LT', 'PC', 'PÇ']);
const ddmmaaaa = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const diaSemana = (iso: string) => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)).replace('-feira', '');

/** "REFRIG COLA 2L FD6", "CX C/24", "X12": quantas unidades vêm na embalagem; 1 quando não diz. */
export function unidadesPorEmbalagem(descricao: string, unidade: string): number {
  if (UNIDADES_BASE.has(unidade)) return 1;
  const m = /(?:FD|CX|PCT|C\/|X)\s?(\d{1,3})\b/i.exec(descricao);
  return m ? Number(m[1]) : 1;
}

/** Sugere o item de estoque pelo nome: todas as palavras do item aparecem na descrição da nota. */
function sugerir(descricao: string, itens: ItemEstoqueApi[]): ItemEstoqueApi | undefined {
  const d = normalizar(descricao);
  return itens.find((i) => normalizar(i.nome).split(' ').every((p) => p.length < 2 || d.includes(p)));
}

export const httpCompras: ComprasService = {
  async notaEmConferencia() {
    return null;
  },
  async lerXml(xml) {
    const nfe = lerNfe(xml);
    const { itens: estoque } = await api<{ itens: ItemEstoqueApi[] }>('GET', '/estoque');
    const itens: NoteItem[] = itensQueSomam(nfe).map((i, k) => {
      const qtd = i.quantidade / 1000;
      const fator = unidadesPorEmbalagem(i.descricao, i.unidade);
      const s = sugerir(i.descricao, estoque);
      return {
        id: `i${k}`,
        nome: i.descricao,
        unidade: `${qtd.toLocaleString('pt-BR')} ${i.unidade}, ${brl(i.total / 100 / (qtd || 1))} cada`,
        qNota: qtd * fator,
        preco: i.total / 100 / (qtd * fator || 1),
        vinculo: s?.nome ?? '',
        ...(s && { vinculoId: s.id }),
        estoqueAtual: s ? s.saldo / 1000 : 0,
        unidadeNota: i.unidade,
        quantidadeNota: qtd,
        totalNota: i.total / 100,
      };
    });
    const parcelas: ParcelaNota[] = (nfe.parcelas.length ? nfe.parcelas : [{ valor: nfe.total, vencimento: nfe.emitidaEm }]).map((p, k, todas) => ({
      id: `p${k + 1}`,
      label: todas.length > 1 ? `Parcela ${k + 1} de ${todas.length}` : nfe.parcelas.length ? 'Parcela única' : 'À vista, na emissão',
      venc: `${diaSemana(p.vencimento)}, ${ddmmaaaa(p.vencimento).slice(0, 5)}`,
      data: ddmmaaaa(p.vencimento),
      valor: p.valor / 100,
    }));
    return {
      numero: nfe.numero,
      fornecedor: nfe.fornecedor.nome,
      chave: nfe.chave,
      documento: nfe.fornecedor.documento,
      emitida: ddmmaaaa(nfe.emitidaEm),
      emitidaIso: nfe.emitidaEm,
      chegou: new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date()).replace(':', 'h'),
      parcelas,
      categoria: 'Alimentos',
      itens,
    } satisfies NotaFiscal;
  },
  async confirmarCompra(nota, conf) {
    // O fornecedor vem do XML: o mesmo CNPJ, ou um cadastro novo.
    const doc = nota.documento?.replace(/\D/g, '') ?? null;
    const existente = (await fornecedoresApi()).find((f) => (doc && f.documento === doc) || (!doc && f.nome === nota.fornecedor));
    const fornecedorId =
      existente?.id ?? (await api<{ id: string }>('POST', '/fornecedores', { nome: nota.fornecedor, documento: doc, confirmarParecido: true })).id;
    const { id } = await api<{ id: string }>('POST', '/compras', {
      fornecedorId,
      numeroNota: nota.numero || null,
      chaveNfe: nota.chave ?? null,
      emitidaEm: nota.emitidaIso,
      categoria: nota.categoria,
      itens: nota.itens.map((i) => ({
        descricao: i.nome,
        itemEstoqueId: conf.vinculos[i.id] ?? i.vinculoId ?? null,
        unidadeCompra: i.unidadeNota ?? 'UN',
        quantidade: Math.round((i.quantidadeNota ?? i.qNota) * 1000),
        fator: Math.round((conf.fatores[i.id] ?? 1) * 1000),
        total: Math.round((i.totalNota ?? i.qNota * i.preco) * 100),
      })),
      parcelas: nota.parcelas.map((p) => ({ valor: Math.round(p.valor * 100), vencimento: `${p.data.slice(6)}-${p.data.slice(3, 5)}-${p.data.slice(0, 2)}` })),
    });
    const compra = await api<{ itens: Array<{ id: string }> }>('GET', `/compras/${id}`);
    const r = await api<{ pendencias: number }>('POST', `/compras/${id}/recebimento`, {
      itens: nota.itens.map((i, k) => ({ compraItemId: compra.itens[k]?.id, recebido: Math.round((conf.recebido[i.id] ?? i.qNota) * 1000), itemEstoqueId: conf.vinculos[i.id] ?? i.vinculoId ?? null })),
    });
    return r;
  },
};
