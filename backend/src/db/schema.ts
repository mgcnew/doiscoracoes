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
  escala: import('../acesso/escala.ts').Escala | null;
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
  /** FUN-001: false para quem é funcionário mas não usa o sistema (sem PIN). */
  acesso: Generated<boolean>;
  /** FOT-001: nome do arquivo da foto, na pasta de fotos. */
  foto: ColumnType<string | null, string | null | undefined, string | null>;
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

/** CAT-001: os tamanhos que cada categoria usa (Broto e Tradicional, Individual e Reforçada, Lata...). */
export interface CategoriaTamanhoTable {
  categoria_id: string;
  tamanho_id: string;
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
  /** 'pizza': por tamanho, com meio a meio; 'tamanhos': por tamanho, sem meio a meio (CAT-001). */
  /** 'peso': o preço é do quilo e o item do pedido leva o peso (comida por peso). */
  tipo: 'pizza' | 'tamanhos' | 'item' | 'peso';
  disponivel: Generated<boolean>;
  controla_estoque: Generated<boolean>;
  /** C-12: item de estoque que a venda baixa, e quantas unidades (milésimos) por unidade vendida. */
  estoque_item_id: ColumnType<string | null, string | null | undefined, string | null>;
  estoque_quantidade_mil: Generated<number>;
  turnos: ColumnType<TurnoVenda[], TurnoVenda[] | undefined, TurnoVenda[]>;
  dias_venda: ColumnType<number[], number[] | undefined, number[]>;
  /** FOT-001: nome do arquivo da foto, na pasta de fotos. */
  foto: ColumnType<string | null, string | null | undefined, string | null>;
  /** PED-005: aparece na tela da cozinha e na comanda; desligado nas bebidas. */
  vai_cozinha: Generated<boolean>;
  /** CAR-006: número no cardápio ("19 · Calabresa"); único entre os ativos. */
  numero: ColumnType<number | null, number | null | undefined, number | null>;
  ordem: Generated<number>;
  ativo: Generated<boolean>;
  criado_em: ColumnType<Date, never, never>;
  atualizado_em: ColumnType<Date, never, Date>;
}

export interface VariacaoTable {
  canais_venda: Generated<(Canal | 'cardapio')[]>;
  sabor: Generated<string>;
  disponivel: Generated<boolean>;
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
  /** CAR-006: borda que já vem marcada (Catupiry nas salgadas); dá para trocar ou tirar. */
  padrao: Generated<boolean>;
  /** CAR-006: ordem em que aparece; a nova vai para o fim. */
  ordem: Generated<number>;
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
  /** PRM-001: "divulgacao" não muda preço (valor zero), só aparece no carrossel do cardápio. */
  tipo: 'percentual' | 'preco_fixo' | 'divulgacao';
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
  /** PRM-001: imagem do carrossel (arquivo em /fotos). */
  imagem: ColumnType<string | null, string | null | undefined, string | null>;
  /** Ao tocar: nulo = produto da promoção; 'nenhum' = só o aviso. */
  link_tipo: ColumnType<'produto' | 'categoria' | 'nenhum' | null, 'produto' | 'categoria' | 'nenhum' | null | undefined, 'produto' | 'categoria' | 'nenhum' | null>;
  link_id: ColumnType<string | null, string | null | undefined, string | null>;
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

/** MES-001: o código secreto do QR de cada mesa. */
export interface MesaQrTable {
  mesa: number;
  codigo: string;
  criado_em: Generated<Date>;
}

/** MES-001: "Chamar o garçom" e "Pedir a conta" pelo QR da mesa. */
export interface MesaChamadoTable {
  id: Generated<string>;
  mesa: number;
  tipo: 'garcom' | 'conta';
  criado_em: Generated<Date>;
  atendido_por: string | null;
  atendido_em: Date | null;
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
  /** MES-002: o garçom marcou que a mesa pediu a conta; volta a vazio com pedido novo. */
  conta_pedida_em: ColumnType<Date | null, Date | null | undefined, Date | null>;
  conta_pedida_por: ColumnType<string | null, string | null | undefined, string | null>;
  /** PRC-005: desconto na conta toda, em R$ (centavos) ou % (centésimos de ponto). */
  desconto_tipo: 'valor' | 'percentual' | null;
  desconto_valor: number | null;
  desconto_motivo: string | null;
  desconto_por: string | null;
  desconto_em: Date | null;
}

export type EtapaPedido = 'aguardando' | 'preparo' | 'pronto' | 'entrega' | 'concluido' | 'recusado' | 'cancelado';

export interface PedidoTable {
  id: Generated<string>;
  numero: number;
  canal: Canal;
  origem: Generated<'equipe' | 'cardapio' | 'mesa'>;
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
  /** C-Q14: pedido de consumo deste funcionário (balcão, vira débito dele). */
  consumo_funcionario_id: ColumnType<string | null, string | null | undefined, string | null>;
  criado_por: string | null;
  criado_em: ColumnType<Date, Date | undefined, never>;
  preparo_em: Date | null;
  pronto_em: Date | null;
  saiu_em: Date | null;
  encerrado_em: Date | null;
  periodo_entregador_id: string | null;
  taxa_calculada_centavos: Generated<number>;
  /** ENT-003: taxa cobrada do cliente nas novas saídas depois de uma tentativa (fora da remuneração). */
  taxa_nova_tentativa_centavos: Generated<number>;
  desconto_entrega_motivo: string | null;
  desconto_entrega_por: string | null;
  cliente_id: ColumnType<string | null, string | null | undefined, string | null>;
  pagamento_intencao: ColumnType<string | null, string | null | undefined, string | null>;
  chave_publica: ColumnType<string | null, string | null | undefined, string | null>;
  distancia_metros: ColumnType<number | null, number | null | undefined, number | null>;
  taxa_entrega_motivo: ColumnType<string | null, string | null | undefined, string | null>;
  whatsapp_consentimento: Generated<boolean>;
  concluido_em: ColumnType<Date | null, Date | null | undefined, Date | null>;
  servico_centesimos: Generated<number>;
  servico_removido_em: Date | null;
  servico_removido_por: string | null;
  servico_removido_motivo: string | null;
  /** PRC-005: desconto na conta do pedido avulso (na mesa, fica na comanda). */
  desconto_tipo: 'valor' | 'percentual' | null;
  desconto_valor: number | null;
  desconto_motivo: string | null;
  desconto_por: string | null;
  desconto_em: Date | null;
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
  /** Produto de um sabor só (item ou pizza inteira): liga a venda ao estoque (C-12). */
  produto_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** Comida por peso: o peso pesado, em gramas; o valor unitário já é peso × preço do quilo. */
  peso_gramas: ColumnType<number | null, number | null | undefined, number | null>;
  /** PED-005: o que valia no produto na hora da venda. */
  vai_cozinha: Generated<boolean>;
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
  /** CX-001: quantas vezes contou (no máximo 2), a primeira e a última contagem. */
  contagens: Generated<number>;
  primeira_contagem_centavos: ColumnType<number | null, number | null | undefined, number | null>;
  ultima_contagem_centavos: ColumnType<number | null, number | null | undefined, number | null>;
}

export type TipoMovimentoCaixa = 'suprimento' | 'sangria' | 'despesa' | 'venda' | 'devolucao_entregador' | 'reversao' | 'devolucao_cliente' | 'remuneracao_entregador' | 'recebimento_fiado' | 'repasse_funcionario' | 'adiantamento' | 'retirada_pessoal' | 'fundo_entregador' | 'devolucao_fundo';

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
  pessoa_id: ColumnType<string | null, string | null | undefined, string | null>;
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
  /** C-Q02: bandeira do vale (só quando o meio é vale e há bandeiras cadastradas). */
  bandeira: ColumnType<string | null, string | null | undefined, string | null>;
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

/** FIN-049: fundo de troco que o entregador leva da gaveta e devolve no acerto. */
export interface FundoEntregadorTable {
  id: Generated<string>;
  chave: string;
  entregador_id: string;
  periodo_id: string | null;
  tipo: 'entrega' | 'devolucao';
  valor_centavos: number;
  movimento_caixa_id: string;
  autor_id: string;
  ocorrido_em: ColumnType<Date, Date | undefined, never>;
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

export interface ContaFinanceiraTable {
  id: Generated<string>;
  nome: string;
  tipo: 'banco' | 'maquininha' | 'outra';
  saldo_inicial_centavos: number;
  saldo_inicial_em: string;
  recebe_pix: Generated<boolean>;
  recebe_maquininha: Generated<boolean>;
  ativa: Generated<boolean>;
  criada_por: string;
  criada_em: ColumnType<Date, never, never>;
  /** Banco escolhido para o selo da tela (ex.: "nubank"); sem regra de negócio. */
  banco: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface SaldoInformadoTable {
  id: Generated<string>;
  conta_id: string;
  valor_centavos: number;
  informado_por: string;
  informado_em: ColumnType<Date, never, never>;
}

export interface ContaPagarTable {
  id: Generated<string>;
  fornecedor: string;
  descricao: string | null;
  categoria: string;
  valor_centavos: number;
  vencimento: string;
  grupo_id: string;
  parcela: Generated<number>;
  parcelas: Generated<number>;
  linha_digitavel: string | null;
  recorrente: Generated<boolean>;
  criada_por: string;
  criada_em: ColumnType<Date, never, never>;
  cancelada_em: Date | null;
  cancelada_por: string | null;
  motivo_cancelamento: string | null;
  fornecedor_id: string | null;
  compra_id: string | null;
  /** FUN-002: conta de salário deste funcionário. */
  funcionario_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface ContaPagarPagamentoTable {
  id: Generated<string>;
  chave: string;
  conta_pagar_id: string;
  valor_centavos: number;
  pago_em: string;
  /** `desconto` (FUN-004): abatido do que o funcionário devia, sem dinheiro saindo. */
  origem: 'conta' | 'caixa' | 'desconto';
  conta_id: string | null;
  movimento_caixa_id: string | null;
  autor_id: string;
  lancado_em: ColumnType<Date, never, never>;
  reverte_id: string | null;
  motivo: string | null;
}

export interface ContaReceberTable {
  id: Generated<string>;
  cliente_nome: string;
  cliente_telefone: string | null;
  descricao: string;
  valor_centavos: number;
  vencimento: string | null;
  comanda_id: string | null;
  pedido_id: string | null;
  autorizado_por: string;
  motivo: string | null;
  criada_em: ColumnType<Date, never, never>;
  cliente_id: ColumnType<string | null, string | null | undefined, string | null>;
  excecao: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface ContaReceberRecebimentoTable {
  id: Generated<string>;
  chave: string;
  conta_receber_id: string;
  valor_centavos: number;
  meio: 'dinheiro' | 'pix';
  conta_id: string | null;
  movimento_caixa_id: string | null;
  autor_id: string;
  recebido_em: ColumnType<Date, never, never>;
}

export interface LancamentoContaTable {
  id: Generated<string>;
  conta_id: string;
  tipo: 'transferencia' | 'retirada_pessoal' | 'ajuste';
  valor_centavos: number;
  descricao: string;
  transferencia_id: string | null;
  pessoa_id: string | null;
  autor_id: string;
  ocorrido_em: ColumnType<Date, Date | undefined, never>;
}

export interface ConciliacaoMaquininhaTable {
  id: Generated<string>;
  chave: string;
  conta_destino_id: string;
  esperado_centavos: number;
  creditado_centavos: number;
  taxa_centavos: number;
  creditado_em: string;
  referencia: string | null;
  autor_id: string;
  lancado_em: ColumnType<Date, never, never>;
}

export interface ConciliacaoItemTable {
  conciliacao_id: string;
  pagamento_id: string | null;
  repasse_id: string | null;
  valor_centavos: number;
  esperado_centavos: number;
}

export interface RepasseFuncionarioTable {
  id: Generated<string>;
  chave: string;
  categoria: 'servico' | 'gorjeta';
  pessoa_id: string;
  valor_centavos: number;
  origem: 'caixa' | 'conta';
  conta_id: string | null;
  movimento_caixa_id: string | null;
  autor_id: string;
  lancado_em: ColumnType<Date, never, never>;
}

export interface AdiantamentoTable {
  id: Generated<string>;
  chave: string;
  pessoa_id: string;
  tipo: 'adiantamento' | 'acerto' | 'consumo';
  valor_centavos: number;
  motivo: string;
  origem: 'caixa' | 'conta' | null;
  conta_id: string | null;
  movimento_caixa_id: string | null;
  autor_id: string;
  lancado_em: ColumnType<Date, never, never>;
  /** C-Q14: o pedido de consumo do funcionário. */
  pedido_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** FUN-004: o acerto descontado no pagamento do salário. */
  conta_pagar_pagamento_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** FUN-004: o acerto que este desfaz (valor negativo). */
  estorna_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface FornecedorTable {
  id: Generated<string>;
  nome: string;
  documento: string | null;
  contato: string | null;
  observacoes: string | null;
  condicao_padrao: string | null;
  ativo: Generated<boolean>;
  criado_por: string;
  criado_em: ColumnType<Date, never, never>;
}

export type UnidadeEstoque = 'un' | 'kg' | 'l';
export type CategoriaEstoque = 'bebida' | 'ingrediente' | 'embalagem' | 'limpeza' | 'outro';

export interface ItemEstoqueTable {
  id: Generated<string>;
  nome: string;
  categoria: CategoriaEstoque;
  unidade: UnidadeEstoque;
  minimo_mil: Generated<number>;
  custo_medio: Generated<number>;
  /** FIN-024: validade de referência, manual, sem lotes. */
  validade: ColumnType<string | null, string | null | undefined, string | null>;
  ativo: Generated<boolean>;
  criado_por: string;
  criado_em: ColumnType<Date, never, never>;
}

export interface CompraTable {
  id: Generated<string>;
  fornecedor_id: string;
  numero_nota: string | null;
  chave_nfe: string | null;
  emitida_em: string;
  categoria: string;
  total_centavos: number;
  criada_por: string;
  criada_em: ColumnType<Date, never, never>;
  recebida_por: string | null;
  recebida_em: Date | null;
  cancelada_em: Date | null;
  motivo_cancelamento: string | null;
}

export interface CompraItemTable {
  id: Generated<string>;
  compra_id: string;
  ordem: number;
  descricao: string;
  item_estoque_id: string | null;
  unidade_compra: string;
  quantidade_compra_mil: number;
  fator_mil: Generated<number>;
  total_centavos: number;
  recebido_mil: number | null;
}

export interface MovimentoEstoqueTable {
  id: Generated<string>;
  item_id: string;
  tipo: 'entrada_compra' | 'contagem' | 'perda' | 'ajuste' | 'venda';
  quantidade_mil: number;
  compra_item_id: string | null;
  esperado_mil: number | null;
  contado_mil: number | null;
  motivo: string | null;
  autor_id: string | null;
  ocorrido_em: ColumnType<Date, Date | undefined, never>;
  pedido_item_id: ColumnType<string | null, string | null | undefined, never>;
}

export interface PendenciaFornecedorTable {
  id: Generated<string>;
  compra_id: string;
  compra_item_id: string;
  quantidade_mil: number;
  valor_centavos: number;
  resolucao: 'abatimento' | 'credito' | 'reembolso' | 'entregue_depois' | null;
  observacao: string | null;
  resolvida_por: string | null;
  resolvida_em: Date | null;
}

export interface ClienteTable {
  id: Generated<string>;
  nome: string;
  telefone: string | null;
  cpf: string | null;
  observacoes: string | null;
  preferencias: ColumnType<string[], string[] | undefined, string[]>;
  restricao: string | null;
  restricao_curta: string | null;
  limite_credito_centavos: number | null;
  restricao_credito: Generated<boolean>;
  ativo: Generated<boolean>;
  criado_por: string | null;
  criado_em: ColumnType<Date, never, never>;
  /** CLI-003: bloqueado para pedidos novos, por um proprietário, com motivo. */
  bloqueado_em: ColumnType<Date | null, Date | null | undefined, Date | null>;
  bloqueado_por: ColumnType<string | null, string | null | undefined, string | null>;
  bloqueio_motivo: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface ClienteEnderecoTable {
  id: Generated<string>;
  cliente_id: string;
  rotulo: string;
  endereco: string;
  preferido: Generated<boolean>;
  ativo: Generated<boolean>;
}

export type EventoAviso = 'confirmado' | 'pronto' | 'saiu' | 'recusado' | 'cancelado' | 'alterado';
/** INT-004: `cupom` é o cupom do cliente (o do delivery sai no despacho), não comanda da cozinha. */
export type TipoComanda = 'novo' | 'acrescimo' | 'cancelamento' | 'mudanca_mesa' | 'alteracao' | 'pre_conta' | 'cupom';

export interface PushInscricaoTable {
  id: Generated<string>;
  pessoa_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  aparelho: string | null;
  criada_em: ColumnType<Date, never, never>;
  ultimo_envio_em: ColumnType<Date | null, Date | null | undefined, Date | null>;
}

export interface ImpressaoTable {
  id: Generated<string>;
  pedido_id: string;
  tipo: TipoComanda;
  conteudo: ColumnType<unknown, string, string>;
  criada_em: ColumnType<Date, never, never>;
  impressa_em: Date | null;
  impressa_por: string | null;
}

export interface NotificacaoTable {
  id: Generated<string>;
  pedido_id: string;
  evento: EventoAviso;
  telefone: string;
  situacao: 'pendente' | 'enviada' | 'falhou' | 'desligada';
  tentativas: Generated<number>;
  erro: string | null;
  mensagem_id: string | null;
  /** INT-002: versão sorteada e o texto que saiu. */
  modelo: string | null;
  texto: string | null;
  criada_em: ColumnType<Date, never, never>;
  atualizada_em: ColumnType<Date, Date | undefined, Date>;
}

export interface FaturamentoAjusteTable {
  id: Generated<string>;
  pedido_id: string;
  valor_centavos: number;
  motivo: string;
  autor_id: string;
  ocorrido_em: ColumnType<Date, Date | undefined, never>;
}

export interface AparelhoRestauranteTable {
  id: Generated<string>;
  nome: string;
  codigo_hash: string;
  criado_por: string;
  criado_em: ColumnType<Date, Date | undefined, never>;
  ultimo_ipv4: string | null;
  ultimo_ipv6: string | null;
  visto_em: Date | null;
  revogado_em: ColumnType<Date | null, Date | null | undefined, Date | null>;
}

export type Periodicidade = 'mensal' | 'quinzenal' | 'semanal' | 'diario';

export interface FuncionarioFichaTable {
  pessoa_id: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  contato_emergencia: string | null;
  dados_pagamento: string | null;
  observacoes: string | null;
  admissao: string | null;
  desligamento: string | null;
  motivo_desligamento: string | null;
  salario_centavos: number | null;
  diaria_noite_centavos: number | null;
  periodicidade: Periodicidade | null;
  dias: ColumnType<number[] | null, string | null, string | null>;
  atualizada_por: string | null;
  atualizada_em: ColumnType<Date, Date | undefined, Date>;
}

export interface FuncionarioDocumentoTable {
  id: Generated<string>;
  pessoa_id: string;
  nome: string;
  tipo_mime: string;
  tamanho: number;
  arquivo: string;
  enviado_por: string;
  enviado_em: ColumnType<Date, Date | undefined, never>;
  arquivado_em: Date | null;
  arquivado_por: string | null;
}

/** AVI-002: aviso do sino limpo (ate nulo) ou adiado pela pessoa. */
export interface AvisoOcultoTable {
  pessoa_id: string;
  tipo: string;
  itens: ColumnType<string[], string[] | undefined, string[]>;
  ate: Date | null;
  criado_em: ColumnType<Date, never, never>;
}

export interface Database {
  aviso_oculto: AvisoOcultoTable;
  auditoria: AuditoriaTable;
  pessoa: PessoaTable;
  pessoa_permissao: PessoaPermissaoTable;
  sessao: SessaoTable;
  categoria: CategoriaTable;
  tamanho: TamanhoTable;
  categoria_tamanho: CategoriaTamanhoTable;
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
  fundo_entregador: FundoEntregadorTable;
  remuneracao_lancamento: RemuneracaoLancamentoTable;
  conta_financeira: ContaFinanceiraTable;
  saldo_informado: SaldoInformadoTable;
  conta_pagar: ContaPagarTable;
  conta_pagar_pagamento: ContaPagarPagamentoTable;
  conta_receber: ContaReceberTable;
  conta_receber_recebimento: ContaReceberRecebimentoTable;
  lancamento_conta: LancamentoContaTable;
  conciliacao_maquininha: ConciliacaoMaquininhaTable;
  conciliacao_item: ConciliacaoItemTable;
  repasse_funcionario: RepasseFuncionarioTable;
  adiantamento: AdiantamentoTable;
  fornecedor: FornecedorTable;
  item_estoque: ItemEstoqueTable;
  compra: CompraTable;
  compra_item: CompraItemTable;
  movimento_estoque: MovimentoEstoqueTable;
  pendencia_fornecedor: PendenciaFornecedorTable;
  cliente: ClienteTable;
  cliente_endereco: ClienteEnderecoTable;
  notificacao: NotificacaoTable;
  impressao: ImpressaoTable;
  push_inscricao: PushInscricaoTable;
  faturamento_ajuste: FaturamentoAjusteTable;
  aparelho_restaurante: AparelhoRestauranteTable;
  funcionario_ficha: FuncionarioFichaTable;
  escala_trabalho: { pessoa_id: string; data: string; turno: 'almoco' | 'noite'; semanal: boolean; funcao: string };
  presenca_turno: {
    pessoa_id: string; data: string; turno: 'almoco' | 'noite'; funcao: string;
    estado: 'presente' | 'falta' | 'substituido'; substitui: string | null;
    conta_id: string | null; autor_id: string; entrada: Generated<Date>;
  };
  funcionario_documento: FuncionarioDocumentoTable;
  mesa_qr: MesaQrTable;
  mesa_chamado: MesaChamadoTable;
  whatsapp_saudacao: WhatsappSaudacaoTable;
  whatsapp_bloqueio: WhatsappBloqueioTable;
  whatsapp_resposta: WhatsappRespostaTable;
}

export type Auditoria = Selectable<AuditoriaTable>;
export type NovaAuditoria = Insertable<AuditoriaTable>;

export type Pessoa = Selectable<PessoaTable>;

/** INT-002: última conversa com cada contato do WhatsApp (a saudação sai uma vez a cada 12 horas). */
export interface WhatsappSaudacaoTable {
  contato: string;
  respondida_em: Date;
  /** Versão da última saudação, para não repetir. */
  modelo: string | null;
}

/** INT-002: contatos que pediram para não receber mensagens automáticas ("parar"). */
export interface WhatsappBloqueioTable {
  contato: string;
  telefone: string | null;
  criado_em: ColumnType<Date, Date | undefined, never>;
}

/** INT-002: respostas automáticas enviadas (para o resumo do dia). */
export interface WhatsappRespostaTable {
  id: Generated<string>;
  contato: string;
  tipo: string;
  enviada_em: ColumnType<Date, Date | undefined, never>;
}
