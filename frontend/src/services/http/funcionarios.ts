import type { FuncionariosService } from '../contracts/funcionarios';
import type { Documento, Ficha, FichaCompleta, FuncionarioResumo, Pagamento, Periodicidade } from '@/domain/funcionarios';
import { brParaIso, isoParaBr } from '@/domain/funcionarios';
import type { ProfileId } from '@/domain/access';
import { FUNCOES } from '@/mocks/funcionarios';
import { api, apiArquivo } from './client';

/** Como o backend devolve (`backend/src/funcionarios`). Valores em centavos; datas AAAA-MM-DD. */
interface PagamentoApi {
  diariaNoite?: number | null;
  valor: number;
  periodicidade: Periodicidade;
  dias: number[];
}
interface ResumoApi {
  id: string;
  nome: string;
  apelido: string | null;
  funcao: string;
  celular: string | null;
  ativo: boolean;
  acesso: boolean;
  perfil: ProfileId | null;
  admissao: string | null;
  desligamento: string | null;
  pagamento?: PagamentoApi | null;
  documentos?: number;
  adiantamento?: number;
  foto?: string | null;
}
interface FichaApi {
  pessoa: FichaCompleta['pessoa'];
  ficha: {
    cpf: string | null;
    rg: string | null;
    nascimento: string | null;
    endereco: string | null;
    contatoEmergencia: string | null;
    dadosPagamento: string | null;
    observacoes: string | null;
    admissao: string | null;
    desligamento: string | null;
    motivoDesligamento: string | null;
    salario: number | null;
    diariaNoite?: number | null;
    periodicidade: Periodicidade | null;
    dias: number[] | null;
  };
  contasDeSalario: Array<{ id: string; vencimento: string; descricao: string; valor: number; pago: number }>;
  adiantamentos: Array<{ id: string; tipo: 'adiantamento' | 'acerto'; valor: number; motivo: string; em: string; autor: string }>;
  saldoAdiantamento: number;
}

const reais = (c: number) => c / 100;
const pagamento = (p: PagamentoApi | null | undefined): Pagamento | null => (p ? { valor: reais(p.valor), ...(p.diariaNoite != null && { diariaNoite: reais(p.diariaNoite) }), periodicidade: p.periodicidade, dias: p.dias } : null);
const ddmm = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(new Date(iso));
const nulo = (t: string) => (t.trim() ? t.trim() : null);

function resumo({ pagamento: pg, ...f }: ResumoApi): FuncionarioResumo {
  return {
    ...f,
    admissao: isoParaBr(f.admissao),
    desligamento: isoParaBr(f.desligamento),
    ...(pg !== undefined && { pagamento: pagamento(pg) }),
    ...(f.adiantamento !== undefined && { adiantamento: reais(f.adiantamento) }),
  };
}

function ficha(r: FichaApi): FichaCompleta {
  const f = r.ficha;
  return {
    pessoa: r.pessoa,
    ficha: {
      cpf: f.cpf ?? '',
      rg: f.rg ?? '',
      nascimento: isoParaBr(f.nascimento),
      endereco: f.endereco ?? '',
      contatoEmergencia: f.contatoEmergencia ?? '',
      dadosPagamento: f.dadosPagamento ?? '',
      observacoes: f.observacoes ?? '',
      admissao: isoParaBr(f.admissao),
      pagamento: f.salario && f.periodicidade && f.dias ? { valor: reais(f.salario), ...(f.diariaNoite != null && { diariaNoite: reais(f.diariaNoite) }), periodicidade: f.periodicidade, dias: f.dias } : null,
    },
    desligamento: f.desligamento ? { data: isoParaBr(f.desligamento), motivo: f.motivoDesligamento ?? '' } : null,
    contasDeSalario: r.contasDeSalario.map((c) => ({ ...c, vencimento: isoParaBr(c.vencimento), valor: reais(c.valor), pago: reais(c.pago) })),
    adiantamentos: r.adiantamentos.map((a) => ({ ...a, valor: reais(a.valor), em: ddmm(a.em) })),
    saldoAdiantamento: reais(r.saldoAdiantamento),
  };
}

const paraApi = (f: Ficha) => ({
  cpf: nulo(f.cpf),
  rg: nulo(f.rg),
  nascimento: brParaIso(f.nascimento),
  endereco: nulo(f.endereco),
  contatoEmergencia: nulo(f.contatoEmergencia),
  dadosPagamento: nulo(f.dadosPagamento),
  observacoes: nulo(f.observacoes),
  admissao: brParaIso(f.admissao),
  salario: f.pagamento ? Math.round(f.pagamento.valor * 100) : null,
  diariaNoite: f.pagamento?.periodicidade === 'diario' && f.pagamento.diariaNoite != null ? Math.round(f.pagamento.diariaNoite * 100) : null,
  periodicidade: f.pagamento?.periodicidade ?? null,
  dias: f.pagamento?.dias ?? null,
});

/** Arquivo → base64, em pedaços (um arquivo de 10 MB não cabe num só `String.fromCharCode`). */
async function base64(arquivo: File): Promise<string> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const httpFuncionarios: FuncionariosService = {
  demo: false,
  funcoes: FUNCOES,
  async listar() {
    return (await api<{ funcionarios: ResumoApi[] }>('GET', '/funcionarios')).funcionarios.map(resumo);
  },
  async ficha(id) {
    return ficha(await api<FichaApi>('GET', `/funcionarios/${id}/ficha`));
  },
  async salvarFicha(id, f) {
    return ficha(await api<FichaApi>('PUT', `/funcionarios/${id}/ficha`, paraApi(f)));
  },
  async cadastrar(n) {
    const r = await api<{ pessoa: { id: string }; pinInicial: string | null }>('POST', '/funcionarios', {
      nome: n.nome,
      apelido: n.apelido ?? null,
      funcao: n.funcao,
      celular: n.celular ?? null,
      acesso: n.acesso,
      ...(n.acesso && { perfil: n.perfil, telaInicial: n.perfil === 'atendente' ? n.telaInicial : undefined }),
      ...(n.admissao && { ficha: { admissao: brParaIso(n.admissao) } }),
    });
    return { id: r.pessoa.id, pin: r.pinInicial };
  },
  async desligar(id, data, motivo) {
    await api('POST', `/funcionarios/${id}/desligar`, { data: brParaIso(data), motivo });
  },
  async darAcesso(id, perfil, telaInicial) {
    return (await api<{ pinInicial: string }>('POST', `/funcionarios/${id}/acesso`, { perfil, ...(perfil === 'atendente' && { telaInicial }) })).pinInicial;
  },
  async tirarAcesso(id) {
    await api('DELETE', `/funcionarios/${id}/acesso`);
  },
  async documentos(id) {
    return (await api<{ documentos: Documento[] }>('GET', `/funcionarios/${id}/documentos`)).documentos;
  },
  async anexar(id, nome, arquivo) {
    await api('POST', `/funcionarios/${id}/documentos`, { nome, conteudo: await base64(arquivo) });
  },
  async abrir(id, documentoId) {
    return apiArquivo(`/funcionarios/${id}/documentos/${documentoId}`);
  },
  async arquivar(id, documentoId) {
    await api('DELETE', `/funcionarios/${id}/documentos/${documentoId}`);
  },
};
