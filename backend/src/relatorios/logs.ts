import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import { temAcessoTotal, type Ator } from '../acesso/permissoes.ts';
import type { Database } from '../db/schema.ts';
import { semPermissao } from '../erros.ts';
import { inicioDoDia, somarDias } from './vendas.ts';

/**
 * LOG-001 (decisões do proprietário de 11/12/2026): a aba Logs dos relatórios mostra cada
 * alteração feita no sistema, por quem for, a partir da auditoria que cada operação grava junto
 * (invariante 9: só inserção, ninguém edita nem apaga). Só os proprietários veem. Filtros por
 * período, pessoa, assunto, busca e "só com motivo ou autorização"; 50 por página.
 */

export const POR_PAGINA = 50;

/** Assuntos do filtro, pelo começo da ação. "Entradas no sistema" fica de fora se não for pedido. */
export const ASSUNTOS = {
  pedidos: { nome: 'Pedidos e mesas', prefixos: ['pedido.', 'mesa.', 'comanda.'] },
  caixa: { nome: 'Caixa', prefixos: ['caixa.'] },
  pagamentos: { nome: 'Pagamentos e contas', prefixos: ['pagamento.', 'conta.', 'devolucao.'] },
  produtos: { nome: 'Produtos e preços', prefixos: ['produto.', 'categoria.', 'tamanho.', 'complemento.'] },
  promocoes: { nome: 'Promoções', prefixos: ['promocao.'] },
  clientes: { nome: 'Clientes', prefixos: ['cliente.'] },
  entregas: { nome: 'Entregas', prefixos: ['entrega.', 'entregador.'] },
  estoque: { nome: 'Estoque e compras', prefixos: ['estoque.', 'compra.', 'fornecedor.'] },
  financeiro: { nome: 'Financeiro', prefixos: ['conta_financeira.', 'conta_pagar.', 'conta_receber.', 'maquininha.', 'repasse_funcionario.'] },
  equipe: { nome: 'Equipe e acesso', prefixos: ['pessoa.', 'funcionario.', 'salario.', 'adiantamento.', 'documento.', 'acesso.bloquear', 'acesso.redefinir_pin', 'acesso.trocar_pin'] },
  configuracoes: { nome: 'Configurações', prefixos: ['parametro.', 'rede.', 'backup.', 'aparelho.'] },
  entradas: { nome: 'Entradas no sistema', prefixos: ['acesso.entrar'] },
} as const;
export type Assunto = keyof typeof ASSUNTOS;

/** O que a pessoa fez, em português; o alvo (produto, pedido...) vem logo depois. */
const ACOES: Record<string, string> = {
  'acesso.entrar': 'entrou no sistema',
  'acesso.bloquear': 'teve o acesso bloqueado por tentativas erradas',
  'acesso.redefinir_pin': 'redefiniu o código de acesso de',
  'acesso.trocar_pin': 'trocou o próprio código de acesso',
  'adiantamento.criar': 'deu um adiantamento a',
  'aparelho.modo_pdv_ligado': 'ligou o modo PDV num aparelho',
  'aparelho.modo_pdv_desligado': 'desligou o modo PDV num aparelho',
  'adiantamento.acertar': 'acertou o adiantamento de',
  'backup.baixar': 'baixou o backup',
  'backup.restaurar': 'preparou a restauração do backup',
  'caixa.abrir': 'abriu o caixa',
  'caixa.fechar': 'fechou o caixa',
  'caixa.conferir': 'conferiu a contagem do caixa',
  'caixa.recontar': 'recontou o caixa',
  'caixa.reconhecer': 'deu ciência da diferença do caixa',
  'caixa.reverter': 'desfez um lançamento do caixa',
  'caixa.suprimento': 'pôs troco no caixa',
  'caixa.sangria': 'fez uma sangria',
  'caixa.despesa': 'pagou uma despesa pelo caixa',
  'categoria.criar': 'criou a categoria',
  'categoria.alterar': 'alterou a categoria',
  'categoria.tamanhos': 'mudou os tamanhos da categoria',
  'cliente.criar': 'cadastrou o cliente',
  'cliente.alterar': 'alterou o cadastro de',
  'cliente.alterar_endereco': 'alterou um endereço de',
  'cliente.remover_endereco': 'apagou um endereço de',
  'cliente.credito': 'mudou o crédito do fiado de',
  'cliente.bloquear': 'bloqueou o cliente',
  'cliente.desbloquear': 'desbloqueou o cliente',
  'comanda.fechar': 'fechou a conta da',
  'comanda.transferir': 'transferiu a conta da',
  'complemento.criar': 'criou a borda ou adicional',
  'complemento.alterar': 'alterou a borda ou adicional',
  'complemento.disponibilidade': 'ligou ou desligou a borda ou adicional',
  'compra.registrar': 'registrou uma compra',
  'compra.na_hora': 'registrou uma compra na hora',
  'compra.receber': 'recebeu uma compra',
  'conta.desconto': 'deu desconto na conta',
  'conta.tirar_desconto': 'tirou o desconto da conta',
  'conta.fiado': 'pôs a conta no fiado',
  'conta.remover_servico': 'tirou a taxa de serviço da conta',
  'conta_financeira.criar': 'criou a conta',
  'conta_financeira.banco': 'mudou o banco da conta',
  'conta_financeira.saldo': 'informou o saldo de',
  'conta_financeira.transferir': 'transferiu entre contas',
  'conta_financeira.retirada': 'fez uma retirada',
  'conta_financeira.ajuste': 'ajustou o saldo de uma conta',
  'conta_pagar.criar': 'lançou uma conta a pagar',
  'conta_pagar.editar': 'alterou uma conta a pagar',
  'conta_pagar.pagar': 'pagou uma conta',
  'conta_pagar.desfazer': 'desfez o pagamento de uma conta',
  'conta_pagar.cancelar': 'cancelou uma conta a pagar',
  'conta_receber.receber': 'recebeu um fiado',
  'devolucao.pedir': 'pediu uma devolução ao cliente',
  'devolucao.confirmar': 'confirmou uma devolução ao cliente',
  'documento.anexar': 'anexou um documento de',
  'documento.abrir': 'abriu um documento de',
  'documento.arquivar': 'arquivou um documento de',
  'entrega.voltou': 'registrou que a entrega voltou sem entregar:',
  'entrega.trocar_entregador': 'trocou o entregador do pedido',
  'entregador.iniciar_periodo': 'iniciou o período do entregador',
  'entregador.encerrar_periodo': 'encerrou o período do entregador',
  'entregador.repasse': 'recebeu o acerto do entregador',
  'entregador.pagar_remuneracao': 'pagou a remuneração do entregador',
  'entregador.ajustar_remuneracao': 'ajustou a remuneração do entregador',
  'entregador.fundo_entregar': 'entregou troco ao entregador',
  'entregador.fundo_devolver': 'recebeu de volta o troco do entregador',
  'estoque.criar_item': 'criou o item de estoque',
  'estoque.contagem': 'fez a contagem do estoque',
  'estoque.minimo': 'mudou o mínimo do estoque',
  'estoque.perda': 'lançou uma perda no estoque',
  'estoque.validade': 'mudou a validade no estoque',
  'estoque.venda_sem_saldo': 'vendeu sem saldo no estoque',
  'fornecedor.criar': 'cadastrou o fornecedor',
  'fornecedor.resolver_pendencia': 'resolveu uma pendência com o fornecedor',
  'funcionario.ficha': 'alterou a ficha de',
  'funcionario.desligar': 'desligou o funcionário',
  'maquininha.conciliar': 'conciliou um repasse da maquininha',
  'mesa.atender': 'passou a atender a',
  'mesa.pediu_conta': 'pediu a conta da',
  'mesa.trocar_qr': 'trocou o QR da',
  'pagamento.receber': 'recebeu um pagamento',
  'pagamento.reverter': 'desfez um pagamento',
  'pedido.criar': 'lançou o pedido',
  'pedido.cardapio': 'fez o pedido pelo cardápio:',
  'pedido.mesa_qr': 'fez o pedido pelo QR da mesa:',
  'pedido.acrescentar': 'acrescentou itens ao pedido',
  'pedido.etapa': 'mudou a etapa do pedido',
  'pedido.cancelar': 'cancelou o pedido',
  'pedido.cancelar_item': 'cancelou item do pedido',
  'pedido.recusar': 'recusou o pedido',
  'pedido.transferir_item': 'transferiu item do pedido',
  'pedido.trocar_canal': 'mudou o canal do pedido',
  'pedido.alterar_cliente': 'alterou o cliente do pedido',
  'pedido.alterar_endereco': 'alterou o endereço do pedido',
  'pedido.alterar_observacao': 'alterou a observação do pedido',
  'pessoa.criar': 'cadastrou na equipe',
  'pessoa.criar_primeiro_proprietario': 'foi cadastrado como primeiro proprietário',
  'pessoa.alterar': 'alterou o cadastro de',
  'pessoa.dar_acesso': 'deu acesso ao sistema a',
  'pessoa.tirar_acesso': 'tirou o acesso ao sistema de',
  'pessoa.desativar': 'desativou',
  'pessoa.reativar': 'reativou',
  'pessoa.foto': 'pôs a foto de',
  'pessoa.tirar_foto': 'tirou a foto de',
  'produto.criar': 'cadastrou o produto',
  'produto.alterar': 'alterou o produto',
  'produto.precos': 'mudou os preços de',
  'produto.disponibilidade': 'ligou ou desligou no cardápio',
  'produto.controlar_estoque': 'mudou o controle de estoque de',
  'produto.desativar': 'desativou o produto',
  'produto.foto': 'pôs a foto de',
  'produto.tirar_foto': 'tirou a foto de',
  'promocao.criar': 'criou a promoção',
  'promocao.alterar': 'alterou a promoção',
  'promocao.estado': 'pausou ou ativou a promoção',
  'promocao.encerrar': 'encerrou a promoção',
  'promocao.excluir': 'excluiu a promoção',
  'promocao.imagem': 'pôs a imagem da promoção',
  'promocao.tirar_imagem': 'tirou a imagem da promoção',
  'rede.registrar_aparelho': 'liberou um aparelho na rede do restaurante',
  'rede.revogar_aparelho': 'tirou um aparelho da rede do restaurante',
  'repasse_funcionario.criar': 'repassou serviço ou gorjeta',
  'salario.descontar': 'lançou um desconto no salário de',
  'salario.reprogramar': 'reprogramou o salário de',
  'tamanho.criar': 'criou o tamanho',
  'tamanho.alterar': 'alterou o tamanho',
};

/** As configurações, pelo nome que aparecem na tela. */
const PARAMETROS: Record<string, string> = {
  horarios: 'os horários',
  restaurante: 'os dados do restaurante',
  entrega_regra: 'a taxa de entrega',
  maquininha_taxas: 'as taxas da maquininha',
  rede_restaurante: 'a rede do restaurante',
  cardapio_confirmacao_automatica: 'a confirmação automática do cardápio',
};

export const textoDaAcao = (acao: string) =>
  ACOES[acao] ?? (acao.startsWith('parametro.') ? `mudou ${PARAMETROS[acao.slice(10)] ?? `a configuração "${acao.slice(10).replace(/_/g, ' ')}"`}` : acao.replace(/[._]/g, ' '));
const assuntoDe = (acao: string): Assunto | null => (Object.keys(ASSUNTOS) as Assunto[]).find((k) => ASSUNTOS[k].prefixos.some((p) => acao.startsWith(p))) ?? null;

/** Nada de código de acesso, hash ou token aparece no log. */
const SEGREDO = /pin|hash|senha|token|chave_privada|vapid/i;
function semSegredos(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(semSegredos);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SEGREDO.test(k) ? '***' : semSegredos(x)]));
  return v;
}

/** O que mudou campo a campo, quando há antes e depois (os carimbos de hora ficam de fora). */
function mudancas(antes: unknown, depois: unknown) {
  const ehObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!ehObjeto(antes) || !ehObjeto(depois)) return [];
  const ignorar = new Set(['id', 'criado_em', 'atualizado_em']);
  return [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
    .filter((k) => !ignorar.has(k) && k in depois && JSON.stringify(antes[k]) !== JSON.stringify(depois[k]))
    .map((campo) => ({ campo, antes: antes[campo] ?? null, depois: depois[campo] ?? null }));
}

export const filtrosSchema = z.object({
  de: z.iso.date(),
  ate: z.iso.date(),
  pessoa: z.uuid().optional(),
  assunto: z.enum(Object.keys(ASSUNTOS) as [Assunto, ...Assunto[]]).optional(),
  busca: z.string().trim().max(80).optional(),
  comMotivo: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
  pagina: z.coerce.number().int().min(1).default(1),
});

export async function listarLogs(db: Kysely<Database>, ator: Ator, entrada: unknown) {
  if (!temAcessoTotal(ator.perfil)) throw semPermissao('Só os proprietários veem os logs');
  const f = filtrosSchema.parse(entrada);
  const prefixos = f.assunto ? ASSUNTOS[f.assunto].prefixos : null;
  const termo = f.busca ? `%${f.busca.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  const numero = f.busca && /^#?\d+$/.test(f.busca) ? Number(f.busca.replace('#', '')) : null;

  const base = db
    .selectFrom('auditoria as a')
    .where('a.ocorrido_em', '>=', inicioDoDia(f.de))
    .where('a.ocorrido_em', '<', inicioDoDia(somarDias(f.ate, 1)))
    .$if(!!f.pessoa, (q) => q.where('a.autor_id', '=', f.pessoa ?? ''))
    .$if(!!prefixos, (q) => q.where((eb) => eb.or((prefixos ?? []).map((p) => eb('a.acao', 'like', `${p}%`)))))
    // Sem assunto escolhido, as entradas no sistema ficam de fora (poluiriam a lista).
    .$if(!prefixos, (q) => q.where('a.acao', '<>', 'acesso.entrar'))
    .$if(!!f.comMotivo, (q) => q.where((eb) => eb.or([eb('a.motivo', 'is not', null), eb('a.autorizador_id', 'is not', null)])))
    .$if(!!termo, (q) =>
      q.where((eb) =>
        eb.or([
          eb(sql`a.antes::text`, 'ilike', termo),
          eb(sql`a.depois::text`, 'ilike', termo),
          eb('a.motivo', 'ilike', termo),
          ...(['produto', 'cliente', 'pessoa', 'categoria', 'fornecedor', 'promocao', 'complemento'] as const).map((t) =>
            eb('a.entidade_id', 'in', eb.selectFrom(t).select(sql<string>`id::text`.as('id')).where('nome', 'ilike', termo ?? '')),
          ),
          ...(numero !== null ? [eb('a.entidade_id', 'in', eb.selectFrom('pedido').select(sql<string>`id::text`.as('id')).where('numero', '=', numero))] : []),
        ]),
      ),
    );

  const [{ total }, linhas, pessoas] = await Promise.all([
    base.select(sql<number>`count(*)::int`.as('total')).executeTakeFirstOrThrow(),
    base
      .leftJoin('pessoa as p', (j) => j.on(sql`p.id::text`, '=', sql.ref('a.autor_id')))
      .leftJoin('pessoa as z', (j) => j.on(sql`z.id::text`, '=', sql.ref('a.autorizador_id')))
      .select(['a.id', 'a.ocorrido_em', 'a.acao', 'a.entidade', 'a.entidade_id', 'a.motivo', 'a.antes', 'a.depois', 'p.nome as autor', 'z.nome as autorizador'])
      .orderBy('a.ocorrido_em', 'desc')
      .orderBy('a.id', 'desc')
      .limit(POR_PAGINA)
      .offset((f.pagina - 1) * POR_PAGINA)
      .execute(),
    db.selectFrom('pessoa').select(['id', 'nome']).orderBy('nome').execute(),
  ]);

  // O alvo de cada registro pelo nome (produto, cliente...) ou pelo número (pedido, mesa).
  const ids = (entidade: string) => [...new Set(linhas.filter((l) => l.entidade === entidade && l.entidade_id).map((l) => l.entidade_id as string))].filter((id) => /^[0-9a-f-]{36}$/.test(id));
  const nomes = new Map<string, string>();
  const porNome = async (tabela: 'produto' | 'cliente' | 'pessoa' | 'categoria' | 'fornecedor' | 'promocao' | 'complemento' | 'tamanho' | 'conta_financeira' | 'item_estoque') => {
    const lista = ids(tabela);
    if (lista.length) for (const r of await db.selectFrom(tabela).select(['id', 'nome']).where('id', 'in', lista).execute()) nomes.set(r.id, r.nome);
  };
  await Promise.all([
    ...(['produto', 'cliente', 'pessoa', 'categoria', 'fornecedor', 'promocao', 'complemento', 'tamanho', 'conta_financeira', 'item_estoque'] as const).map(porNome),
    (async () => {
      const lista = ids('pedido');
      if (lista.length) for (const r of await db.selectFrom('pedido').select(['id', 'numero']).where('id', 'in', lista).execute()) nomes.set(r.id, `pedido #${r.numero}`);
    })(),
    (async () => {
      const lista = ids('comanda');
      if (lista.length) for (const r of await db.selectFrom('comanda').select(['id', 'mesa']).where('id', 'in', lista).execute()) nomes.set(r.id, `mesa ${r.mesa}`);
    })(),
  ]);
  const alvo = (l: (typeof linhas)[number]) => {
    if (!l.entidade_id) return null;
    if (l.entidade === 'mesa') return `mesa ${l.entidade_id}`;
    if (l.entidade === 'parametro') return null;
    const nome = nomes.get(l.entidade_id);
    return nome ? (l.entidade === 'pedido' || l.entidade === 'comanda' ? nome.replace('pedido ', '') : nome) : null;
  };

  return {
    total,
    pagina: f.pagina,
    porPagina: POR_PAGINA,
    registros: linhas.map((l) => {
      const antes = semSegredos(l.antes);
      const depois = semSegredos(l.depois);
      return {
        id: l.id,
        em: l.ocorrido_em,
        autor: l.autor ?? (l.acao === 'pedido.cardapio' || l.acao === 'pedido.mesa_qr' ? 'Cliente' : 'Sistema'),
        autorizador: l.autorizador,
        acao: l.acao,
        texto: textoDaAcao(l.acao),
        alvo: alvo(l),
        assunto: assuntoDe(l.acao),
        motivo: l.motivo,
        mudancas: mudancas(antes, depois),
        antes,
        depois,
      };
    }),
    pessoas,
    assuntos: (Object.keys(ASSUNTOS) as Assunto[]).map((id) => ({ id, nome: ASSUNTOS[id].nome })),
  };
}
