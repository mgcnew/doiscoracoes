import type { MesaQrService } from '../contracts/mesaQr';
import type { AvisosDasMesas, ChamadosDaMesa, CodigoDaMesa } from '@/domain/mesaQr';
import { api } from './client';
import { paraAcompanhamento, produtos, textoDasDatas, type AcompanhamentoApi, type CardapioApi } from './cardapio';

interface LinhaApi {
  descricao: string;
  quantidade: number;
  total: number;
}
interface MesaApi extends Pick<CardapioApi, 'catalogo' | 'horario' | 'telefone' | 'proximasDatas'> {
  mesa: number;
  conta: { itens: LinhaApi[]; aguardando: LinhaApi[]; produtos: number; servico: number; servicoCentesimos: number; total: number; pago: number; falta: number } | null;
  chamados: ChamadosDaMesa;
}

const reais = (l: LinhaApi) => ({ ...l, total: l.total / 100 });
const codigoUrl = (codigo: string) => `/publico/mesas/${encodeURIComponent(codigo)}`;

/** Rotas `/publico/mesas` (cliente, sem login) e `/mesas/avisos` (equipe). */
export const httpMesaQr: MesaQrService = {
  async abrir(codigo) {
    const r = await api<MesaApi>('GET', codigoUrl(codigo), undefined, null);
    return {
      mesa: r.mesa,
      produtos: produtos(r.catalogo),
      categorias: r.catalogo.categorias.filter((c) => c.produtos.length).map((c) => ({ id: c.id, label: c.nome })),
      aberto: r.horario.aberto,
      ateHora: r.horario.turno?.ate ?? null,
      avisos: textoDasDatas(r.proximasDatas),
      telefoneRestaurante: r.telefone,
      conta: r.conta && {
        itens: r.conta.itens.map(reais),
        aguardando: r.conta.aguardando.map(reais),
        produtos: r.conta.produtos / 100,
        servico: r.conta.servico / 100,
        servicoPercentual: r.conta.servicoCentesimos / 100,
        total: r.conta.total / 100,
        pago: r.conta.pago / 100,
        falta: r.conta.falta / 100,
      },
      chamados: r.chamados,
    };
  },
  async pedir(codigo, p) {
    const r = await api<AcompanhamentoApi>(
      'POST',
      `${codigoUrl(codigo)}/pedidos`,
      {
        chave: p.chave,
        observacao: p.observacao.trim() || null,
        itens: p.itens.map((i) => {
          const [produtoId, tamanhoId] = i.id.split('|');
          return { quantidade: i.q, sabores: [produtoId], tamanhoId: tamanhoId || null };
        }),
      },
      null,
    );
    return paraAcompanhamento(r);
  },
  async chamar(codigo, tipo) {
    return (await api<{ chamados: ChamadosDaMesa }>('POST', `${codigoUrl(codigo)}/chamar`, { tipo }, null)).chamados;
  },
  async acompanhar(chave) {
    return paraAcompanhamento(await api<AcompanhamentoApi>('GET', `/publico/pedidos/${encodeURIComponent(chave)}`, undefined, null));
  },
  async avisos() {
    const r = await api<AvisosDasMesas>('GET', '/mesas/avisos');
    return { ...r, pedidos: r.pedidos.map((p) => ({ ...p, total: p.total / 100 })) };
  },
  async atender(id) {
    await api('POST', `/mesas/chamados/${id}/atender`);
  },
  async codigos() {
    return (await api<{ mesas: CodigoDaMesa[] }>('GET', '/configuracoes/mesas/qr')).mesas;
  },
  async trocarCodigo(mesa) {
    return api<CodigoDaMesa>('POST', `/configuracoes/mesas/${mesa}/qr`);
  },
};
