import type { ColumnType, Generated, Insertable, Selectable } from 'kysely';
import type { Perfil, Permissao, TelaInicial } from '../acesso/permissoes.ts';

/** Colunas `jsonb`: grava qualquer valor serializável, lê como `unknown`. */
type Json = ColumnType<unknown, unknown, never>;

/**
 * Registro de auditoria (glossário: autor, autorizador, data e hora, motivo, antes e depois).
 * Só aceita inserção; o banco recusa UPDATE e DELETE (invariante 9).
 */
export interface AuditoriaTable {
  id: Generated<number>;
  ocorrido_em: ColumnType<Date, never, never>;
  autor_id: string | null;
  autorizador_id: string | null;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  motivo: string | null;
  antes: Json | null;
  depois: Json | null;
  request_id: string | null;
}

export interface PessoaTable {
  id: Generated<string>;
  nome: string;
  apelido: string | null;
  cargo: string;
  perfil: Perfil;
  tela_inicial: TelaInicial | null;
  celular: string | null;
  ativo: Generated<boolean>;
  criado_em: ColumnType<Date, never, never>;
  atualizado_em: ColumnType<Date, never, Date>;
  pin_hash: string | null;
  pin_provisorio: Generated<boolean>;
  tentativas_falhas: Generated<number>;
  bloqueado_ate: Date | null;
}

export interface SessaoTable {
  id: Generated<string>;
  token_hash: string;
  pessoa_id: string;
  criada_em: ColumnType<Date, never, never>;
  expira_em: Date;
  encerrada_em: Date | null;
}

export interface PessoaPermissaoTable {
  pessoa_id: string;
  permissao: Permissao;
}

export type Canal = 'salao' | 'balcao' | 'retirada' | 'delivery';
export type TurnoVenda = 'almoco' | 'noite';

export interface CategoriaTable {
  id: Generated<string>;
  nome: string;
  ordem: Generated<number>;
  ativo: Generated<boolean>;
}

export interface TamanhoTable {
  id: Generated<string>;
  nome: string;
  fatias: number | null;
  ordem: Generated<number>;
  ativo: Generated<boolean>;
}

export interface ProdutoTable {
  id: Generated<string>;
  categoria_id: string;
  nome: string;
  descricao: string | null;
  tipo: 'pizza' | 'item';
  disponivel: Generated<boolean>;
  controla_estoque: Generated<boolean>;
  turnos: ColumnType<TurnoVenda[], TurnoVenda[] | undefined, TurnoVenda[]>;
  ordem: Generated<number>;
  ativo: Generated<boolean>;
  criado_em: ColumnType<Date, never, never>;
  atualizado_em: ColumnType<Date, never, Date>;
}

export interface VariacaoTable {
  id: Generated<string>;
  produto_id: string;
  tamanho_id: string | null;
  preco_centavos: number;
  ativo: Generated<boolean>;
}

export interface ComplementoTable {
  id: Generated<string>;
  tipo: 'borda' | 'adicional';
  nome: string;
  disponivel: Generated<boolean>;
  ativo: Generated<boolean>;
}

export interface ComplementoPrecoTable {
  complemento_id: string;
  tamanho_id: string | null;
  preco_centavos: number;
}

export interface ComplementoCategoriaTable {
  complemento_id: string;
  categoria_id: string;
}

export interface PromocaoTable {
  id: Generated<string>;
  nome: string;
  descricao: string | null;
  tipo: 'percentual' | 'preco_fixo';
  valor: number;
  /** `date` lido como texto "aaaa-mm-dd", sem fuso. */
  inicio: string;
  fim: string | null;
  dias_semana: ColumnType<number[], number[] | undefined, number[]>;
  /** `time` lido como texto "hh:mm:ss". */
  hora_inicio: string | null;
  hora_fim: string | null;
  canais: Canal[];
  estado: Generated<'ativa' | 'pausada' | 'rascunho'>;
  criado_em: ColumnType<Date, never, never>;
}

export interface PromocaoAlvoTable {
  promocao_id: string;
  produto_id: string;
  variacao_id: string | null;
}

export interface ParametroTable {
  chave: string;
  valor: ColumnType<unknown, string, string>;
  atualizado_em: ColumnType<Date, never, Date>;
}

export interface ContadorTable {
  nome: string;
  valor: number;
}

export interface ComandaTable {
  id: Generated<string>;
  mesa: number;
  aberta_por: string | null;
  aberta_em: ColumnType<Date, never, never>;
  fechada_em: Date | null;
  servico_centesimos: Generated<number>;
  servico_removido_em: Date | null;
  servico_removido_por: string | null;
  servico_removido_motivo: string | null;
}

export type EtapaPedido = 'aguardando' | 'preparo' | 'pronto' | 'entrega' | 'concluido' | 'recusado' | 'cancelado';

export interface PedidoTable {
  id: Generated<string>;
  numero: number;
  canal: Canal;
  origem: Generated<'equipe' | 'cardapio'>;
  comanda_id: string | null;
  mesa: number | null;
  cliente_nome: string | null;
  cliente_telefone: string | null;
  endereco: string | null;
  taxa_entrega_centavos: Generated<number>;
  taxa_entrega_manual: Generated<boolean>;
  observacao: string | null;
  etapa: EtapaPedido;
  entregador_id: string | null;
  motivo_recusa: string | null;
  motivo_cancelamento: string | null;
  alterado_em: Date | null;
  criado_por: string | null;
  criado_em: ColumnType<Date, never, never>;
  preparo_em: Date | null;
  pronto_em: Date | null;
  saiu_em: Date | null;
  encerrado_em: Date | null;
  periodo_entregador_id: string | null;
  taxa_calculada_centavos: Generated<number>;
  desconto_entrega_motivo: string | null;
  desconto_entrega_por: string | null;
  servico_centesimos: Generated<number>;
  servico_removido_em: Date | null;
  servico_removido_por: string | null;
  servico_removido_motivo: string | null;
}

export interface PedidoItemTable {
  id: Generated<string>;
  pedido_id: string;
  ordem: number;
  quantidade: number;
  descricao: string;
  variacoes: string[];
  complementos: ColumnType<string[], string[] | undefined, string[]>;
  unitario_centavos: number;
  promocoes: ColumnType<unknown, string | undefined, string>;
  desconto_centavos: Generated<number>;
  desconto_motivo: string | null;
  desconto_por: string | null;
  observacao: string | null;
  quantidade_cancelada: Generated<number>;
}

export interface PedidoEventoTable {
  id: Generated<number>;
  pedido_id: string;
  ocorrido_em: ColumnType<Date, never, never>;
  autor_id: string | null;
  evento: string;
}

export interface TurnoCaixaTable {
  id: Generated<string>;
  periodo: 'dia' | 'noite';
  aberto_por: string;
  aberto_em: ColumnType<Date, Date | undefined, never>;
  fundo_contado_centavos: number;
  fundo_esperado_centavos: number | null;
  justificativa_abertura: string | null;
  fechado_por: string | null;
  fechado_em: Date | null;
  esperado_centavos: number | null;
  encontrado_centavos: number | null;
  motivo_diferenca: 'sei' | 'nao' | null;
  justificativa_fechamento: string | null;
  reconhecido_por: string | null;
  reconhecido_em: Date | null;
}

export type TipoMovimentoCaixa = 'suprimento' | 'sangria' | 'despesa' | 'venda' | 'devolucao_entregador' | 'reversao' | 'devolucao_cliente' | 'remuneracao_entregador';

export interface MovimentoCaixaTable {
  id: Generated<string>;
  turno_id: string;
  tipo: TipoMovimentoCaixa;
  valor_centavos: number;
  descricao: string;
  categoria: string | null;
  destino: string | null;
  autor_id: string;
  ocorrido_em: Date;
  lancado_em: ColumnType<Date, never, never>;
  lancado_depois: Generated<boolean>;
  reverte_id: string | null;
}

export type MeioPagamento = 'dinheiro' | 'pix' | 'credito' | 'debito' | 'vale';
export type DestinoPagamento = 'caixa' | 'conta' | 'maquininha' | 'entregador';

export interface PagamentoTable {
  id: Generated<string>;
  chave: string;
  comanda_id: string | null;
  pedido_id: string | null;
  meio: MeioPagamento;
  destino: DestinoPagamento;
  entregador_id: string | null;
  valor_centavos: number;
  produtos_centavos: number;
  entrega_centavos: number;
  servico_centavos: number;
  gorjeta_centavos: number;
  recebido_centavos: number | null;
  troco_centavos: Generated<number>;
  turno_id: string | null;
  movimento_caixa_id: string | null;
  autor_id: string;
  ocorrido_em: Date;
  lancado_em: ColumnType<Date, never, never>;
  lancado_depois: Generated<boolean>;
  reverte_id: string | null;
  motivo: string | null;
}

export interface DevolucaoTable {
  id: Generated<string>;
  comanda_id: string | null;
  pedido_id: string | null;
  valor_centavos: number;
  meio: MeioPagamento;
  motivo: string;
  pedido_por: string;
  pedido_em: ColumnType<Date, never, never>;
  confirmado_por: string | null;
  confirmado_em: Date | null;
  movimento_caixa_id: string | null;
}

export interface PeriodoEntregadorTable {
  id: Generated<string>;
  entregador_id: string;
  iniciado_por: string;
  iniciado_em: ColumnType<Date, Date | undefined, never>;
  pendencias_anteriores_centavos: Generated<number>;
  ciencia_por: string | null;
  encerrado_por: string | null;
  encerrado_em: Date | null;
  justificativa_encerramento: string | null;
}

export interface RepasseEntregadorTable {
  id: Generated<string>;
  chave: string;
  entregador_id: string;
  valor_centavos: number;
  meio: 'dinheiro' | 'maquininha' | 'conta';
  referencia: string | null;
  autor_id: string;
  ocorrido_em: ColumnType<Date, Date | undefined, never>;
  movimento_caixa_id: string | null;
}

export interface RepasseItemTable {
  repasse_id: string;
  pagamento_id: string;
  valor_centavos: number;
}

export interface RemuneracaoLancamentoTable {
  id: Generated<string>;
  chave: string | null;
  periodo_id: string;
  tipo: 'ajuste' | 'pagamento';
  valor_centavos: number;
  meio: 'dinheiro' | 'pix' | null;
  motivo: string | null;
  pedido_id: string | null;
  autor_id: string;
  lancado_em: ColumnType<Date, never, never>;
  movimento_caixa_id: string | null;
}

export interface Database {
  auditoria: AuditoriaTable;
  pessoa: PessoaTable;
  pessoa_permissao: PessoaPermissaoTable;
  sessao: SessaoTable;
  categoria: CategoriaTable;
  tamanho: TamanhoTable;
  produto: ProdutoTable;
  variacao: VariacaoTable;
  complemento: ComplementoTable;
  complemento_preco: ComplementoPrecoTable;
  complemento_categoria: ComplementoCategoriaTable;
  promocao: PromocaoTable;
  promocao_alvo: PromocaoAlvoTable;
  parametro: ParametroTable;
  contador: ContadorTable;
  comanda: ComandaTable;
  pedido: PedidoTable;
  pedido_item: PedidoItemTable;
  pedido_evento: PedidoEventoTable;
  turno_caixa: TurnoCaixaTable;
  movimento_caixa: MovimentoCaixaTable;
  pagamento: PagamentoTable;
  devolucao: DevolucaoTable;
  periodo_entregador: PeriodoEntregadorTable;
  repasse_entregador: RepasseEntregadorTable;
  repasse_item: RepasseItemTable;
  remuneracao_lancamento: RemuneracaoLancamentoTable;
}

export type Auditoria = Selectable<AuditoriaTable>;
export type NovaAuditoria = Insertable<AuditoriaTable>;

export type Pessoa = Selectable<PessoaTable>;
