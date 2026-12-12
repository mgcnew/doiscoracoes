import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, Card, Dot, Icon } from '@/components/ui';
import { Flutuante } from '@/components/ui/Flutuante';
import { LIVE_STAGES, TYPE_TAG, isLate, nextStep, type Order } from '@/domain/pedidos';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useImprimirConta } from './contaNoPdv';
import { usePreferenciasDoAparelho } from '@/lib/aparelho';
import { extrasDoPedido, type Extra } from './acoesDoPedido';

export type Ordem = { campo: 'etapa' | 'tempo' | 'total'; crescente: boolean };

const posicao = (o: Order) => LIVE_STAGES.findIndex((s) => s.id === o.stage);

/**
 * Por etapa (aguardando no topo) e, dentro dela, o mais antigo primeiro; Tempo e Total reordenam.
 * O número do pedido é a ordem de chegada, então "mais antigo" é o menor número.
 */
function ordenar(pedidos: Order[], ordem: Ordem): Order[] {
  const sinal = ordem.crescente ? 1 : -1;
  return [...pedidos].sort((a, b) => {
    if (ordem.campo === 'total') return sinal * (a.total - b.total) || a.id - b.id;
    if (ordem.campo === 'tempo') return sinal * (a.id - b.id);
    return posicao(a) - posicao(b) || a.id - b.id;
  });
}

const resumoDosItens = (o: Order) => o.itens.map((i) => `${i.q}x ${i.nome}`).join(', ');

interface Acoes {
  onAdvance: (o: Order) => void;
  onRefuse: (o: Order) => void;
  onCancel?: (o: Order) => (() => void) | undefined;
  onAlterar?: (o: Order) => (() => void) | undefined;
  onVoltou?: (o: Order) => (() => void) | undefined;
  onTrocar?: (o: Order) => (() => void) | undefined;
}

/**
 * Os pedidos em andamento numa tabela (visão "Tabela" do quadro): uma linha por pedido, com a
 * mesma ação do cartão e as mesmas opções. No celular, vira uma lista de cartões compactos.
 */
export function TabelaPedidos({ pedidos, ordem, onOrdem, vazio, acoes }: { pedidos: Order[]; ordem: Ordem; onOrdem: (o: Ordem) => void; vazio: string; acoes: Acoes }) {
  const lista = ordenar(pedidos, ordem);
  const cabecalho = (rotulo: string, campo: Ordem['campo'], direita?: boolean, extra?: string) => {
    const ativo = ordem.campo === campo;
    return (
      <th scope="col" aria-sort={ativo ? (ordem.crescente ? 'ascending' : 'descending') : 'none'} className={cx('border-b border-line-2 px-2 py-3 text-13 font-semibold text-meta', direita ? 'text-right' : 'text-left', extra)}>
        <button
          type="button"
          onClick={() => onOrdem(ativo && campo !== 'etapa' ? { campo, crescente: !ordem.crescente } : { campo, crescente: campo !== 'total' })}
          className={cx('inline-flex items-center gap-1 border-0 bg-transparent p-0 font-semibold hover:text-ink', ativo ? 'text-ink' : 'text-meta')}
        >
          {rotulo}
          {ativo && campo !== 'etapa' && <Icon name="chevronBaixo" size={14} className={cx(ordem.crescente && 'rotate-180')} />}
        </button>
      </th>
    );
  };

  return (
    <>
      {/* Sem rolagem para o lado: conforme a tabela estreita, Pagamento, Itens e Tempo saem da linha e
          vão para baixo de outra coluna (decisão de 10/12/2026). A rolagem fica só para o caso extremo. */}
      <Card as="section" aria-label="Pedidos em andamento" className="@container min-w-0 overflow-x-auto px-3 py-1.5 max-md:hidden">
        <table className="w-full min-w-[520px] border-collapse text-14">
          <thead>
            <tr>
              <th scope="col" className="border-b border-line-2 px-2 py-3 text-left text-13 font-semibold text-meta">
                Pedido
              </th>
              {cabecalho('Etapa', 'etapa', false, '@max-[760px]:hidden')}
              <th scope="col" className="border-b border-line-2 px-2 py-3 text-left text-13 font-semibold whitespace-nowrap text-meta">
                Onde e quem
              </th>
              <th scope="col" className="border-b border-line-2 px-2 py-3 text-left text-13 font-semibold text-meta @max-[780px]:hidden">
                Itens
              </th>
              {cabecalho('Tempo', 'tempo', false, '@max-[640px]:hidden')}
              <th scope="col" className="border-b border-line-2 px-2 py-3 text-left text-13 font-semibold text-meta @max-[940px]:hidden">
                Pagamento
              </th>
              {cabecalho('Total', 'total', true)}
              {/* A ação fica presa à direita: com a tabela rolando para o lado, o botão continua à vista. */}
              <th scope="col" className="sticky right-0 border-b border-line-2 bg-surface px-2 py-3 text-right text-13 font-semibold text-meta">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-meta">
                  {vazio}
                </td>
              </tr>
            )}
            {lista.map((o) => (
              <Linha key={o.id} o={o} acoes={acoes} />
            ))}
          </tbody>
        </table>
      </Card>

      <Card as="section" aria-label="Pedidos em andamento" className="flex flex-col px-4 py-1 md:hidden">
        {lista.length === 0 && <p className="m-0 py-6 text-center text-14 text-meta">{vazio}</p>}
        {lista.map((o) => (
          <LinhaCelular key={o.id} o={o} acoes={acoes} />
        ))}
      </Card>
    </>
  );
}

function Etapa({ o }: { o: Order }) {
  const s = LIVE_STAGES.find((x) => x.id === o.stage);
  if (!s) return null;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Dot tone={s.tone} className="size-[9px]" />
      {s.id === 'aguardando' ? 'Aguardando' : s.title}
    </span>
  );
}

function Tempo({ o }: { o: Order }) {
  // O mesmo destaque da cozinha: em preparo há tempo demais.
  const atrasado = o.stage === 'preparo' && isLate(o);
  return <span className={cx('whitespace-nowrap', atrasado ? 'font-semibold text-bad-ink' : 'text-body')}>{atrasado ? `${o.tempo}, atrasado` : o.tempo}</span>;
}

function AcaoPrincipal({ o, acoes }: { o: Order; acoes: Acoes }) {
  // INT-005 (c): no PDV da loja, imprime a conta em vez de receber.
  const { modoPdv } = usePreferenciasDoAparelho();
  const imprimirConta = useImprimirConta();
  const step = nextStep(o, undefined, modoPdv);
  const extras = extrasDoPedido(o, step, { onAlterar: acoes.onAlterar?.(o), onCancel: acoes.onCancel?.(o), onVoltou: acoes.onVoltou?.(o), onTrocar: acoes.onTrocar?.(o), onImprimirConta: () => void imprimirConta(o) }, modoPdv);
  return (
    // Tabela estreita: os botões quebram em duas linhas em vez de empurrar a tabela para o lado.
    <span className="flex flex-wrap items-center justify-end gap-1.5 @max-[760px]:max-w-[220px]">
      {o.stage === 'aguardando' && (
        <Button size="sm" variant="danger" onClick={() => acoes.onRefuse(o)}>
          Recusar
        </Button>
      )}
      {step && (
        <Button size="sm" variant={step.variante} title={step.dica} className="whitespace-nowrap" onClick={() => acoes.onAdvance(o)}>
          {step.label}
        </Button>
      )}
      {extras.length > 0 && <MaisOpcoes o={o} extras={extras} />}
    </span>
  );
}

function Linha({ o, acoes }: { o: Order; acoes: Acoes }) {
  return (
    <tr className={cx('group', o.stage === 'aguardando' ? 'bg-[#FDF6E9]' : 'bg-surface hover:bg-[#FBF9F8]')}>
      <td className="border-b border-line-3 px-2 py-2.5 align-middle">
        <strong className="font-bold">#{o.id}</strong>
        {o.alterado && <span className="ml-1.5 rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">Alterado</span>}
        {/* Sem as colunas Etapa e Tempo: vêm embaixo do número. */}
        <span className="mt-0.5 block text-13 @min-[760px]:hidden">
          <Etapa o={o} />
        </span>
        <span className="mt-0.5 block text-13 @min-[640px]:hidden">
          <Tempo o={o} />
        </span>
      </td>
      <td className="border-b border-line-3 px-2 py-2.5 @max-[760px]:hidden">
        <Etapa o={o} />
      </td>
      <td className="min-w-[150px] border-b border-line-3 px-2 py-2.5">
        <span className="flex flex-col gap-0.5">
          <span className={cx('self-start rounded-full px-2 py-0.5 text-12 font-bold', TYPE_TAG[o.tipo])}>{o.onde}</span>
          <span className="text-13 text-support">{o.quem}</span>
          {/* Sem a coluna Itens: o resumo vem embaixo de quem pediu. */}
          <span className="line-clamp-2 text-13 text-body @min-[780px]:hidden">{resumoDosItens(o)}</span>
        </span>
      </td>
      <td className="max-w-[200px] min-w-[140px] border-b border-line-3 px-2 py-2.5 @max-[780px]:hidden">
        <span className="block truncate" title={resumoDosItens(o)}>
          {resumoDosItens(o)}
        </span>
      </td>
      <td className="border-b border-line-3 px-2 py-2.5 @max-[640px]:hidden">
        <Tempo o={o} />
      </td>
      <td className="max-w-[170px] min-w-[130px] border-b border-line-3 px-2 py-2.5 text-13 text-support @max-[940px]:hidden">{o.pag}</td>
      <td className="border-b border-line-3 px-2 py-2.5 text-right whitespace-nowrap">
        <strong className="font-bold">{brl(o.total)}</strong>
        {/* Sem a coluna Pagamento: a forma vem embaixo do total. */}
        <span className="block max-w-[160px] text-12 font-normal whitespace-normal text-support @min-[940px]:hidden">{o.pag}</span>
      </td>
      <td className={cx('sticky right-0 border-b border-line-3 px-2 py-2.5 shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]', o.stage === 'aguardando' ? 'bg-[#FDF6E9]' : 'bg-surface group-hover:bg-[#FBF9F8]')}>
        <AcaoPrincipal o={o} acoes={acoes} />
      </td>
    </tr>
  );
}

function LinhaCelular({ o, acoes }: { o: Order; acoes: Acoes }) {
  return (
    <div className={cx('flex flex-col gap-2 border-t border-line-3 py-3 first:border-t-0', o.stage === 'aguardando' && '-mx-4 bg-[#FDF6E9] px-4')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-baseline gap-2">
          <strong className="font-bold">#{o.id}</strong>
          <span className="text-13">
            <Etapa o={o} />
          </span>
        </span>
        <Tempo o={o} />
      </div>
      <span className="flex flex-wrap items-center gap-1.5 text-13 text-support">
        <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', TYPE_TAG[o.tipo])}>{o.onde}</span>
        {o.quem}
      </span>
      <span className="truncate text-14">{resumoDosItens(o)}</span>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-13 text-support">{o.pag}</span>
        <strong className="font-bold whitespace-nowrap">{brl(o.total)}</strong>
      </div>
      <AcaoPrincipal o={o} acoes={acoes} />
    </div>
  );
}

/** "Mais opções" da linha: uma lista flutuante, para a tabela não mudar de altura. */
function MaisOpcoes({ o, extras }: { o: Order; extras: Extra[] }) {
  const botao = useRef<HTMLButtonElement>(null);
  const [aberto, setAberto] = useState(false);
  const classes = (x: Extra) =>
    cx('flex h-11 w-full items-center gap-2.5 rounded-10 border-0 bg-transparent px-2.5 text-left text-14 font-semibold no-underline hover:bg-hover', x.perigo ? 'text-bad-ink hover:text-bad-ink' : 'text-ink hover:text-ink');
  return (
    <>
      <button
        ref={botao}
        type="button"
        aria-label={`Mais opções do pedido #${o.id}`}
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="flex size-9 flex-none items-center justify-center rounded-10 border border-line bg-surface text-ink hover:bg-hover"
      >
        <Icon name="chevronBaixo" size={16} className={cx('transition-transform', aberto && 'rotate-180')} />
      </button>
      <Flutuante ancora={botao} aberto={aberto} onFechar={() => setAberto(false)} largura={220}>
        <ul className="m-0 flex list-none flex-col p-1.5">
          {extras.map((x) => (
            <li key={x.chave}>
              {x.para ? (
                <Link to={x.para} className={classes(x)}>
                  <Icon name={x.icone} size={18} />
                  {x.rotulo}
                </Link>
              ) : (
                <button
                  type="button"
                  className={classes(x)}
                  onClick={() => {
                    setAberto(false);
                    x.acao?.();
                  }}
                >
                  <Icon name={x.icone} size={18} />
                  {x.rotulo}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Flutuante>
    </>
  );
}
