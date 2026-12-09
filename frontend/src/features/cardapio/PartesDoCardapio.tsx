import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/ui';
import type { PromocaoDoCardapio } from '@/domain/cardapio';
import { enderecoDaFoto } from '@/lib/foto';
import { cx } from '@/lib/cx';
import { brl } from '@/lib/format';
import { ETAPAS_FINAIS, textoDaEtapa, type PedidoDoAparelho } from './doAparelho';
import type { GrupoDoCardapio } from './MontarNoCardapio';

/** CAR-004: categorias com desenho no lugar das pílulas; rola para o lado no celular. */
export function CategoriasComIcone({ categorias, atual, icone, onEscolher }: { categorias: Array<{ id: string; label: string }>; atual: string; icone: (nome: string) => string; onEscolher: (id: string) => void }) {
  return (
    <div role="group" aria-label="Categorias" className="no-scrollbar flex snap-x gap-1 overflow-x-auto px-3 pt-4 pb-1 md:flex-wrap md:justify-start">
      {categorias.map((c) => {
        const ativa = c.id === atual;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={ativa}
            onClick={() => onEscolher(c.id)}
            className="group flex w-[84px] flex-none snap-start flex-col items-center gap-1.5 border-0 bg-transparent px-1 py-1"
          >
            <span
              className={cx(
                'flex size-[68px] items-center justify-center rounded-full transition-[background-color,box-shadow,transform] duration-200 group-active:scale-95',
                ativa ? 'bg-wine-50 shadow-[inset_0_0_0_2px_var(--color-wine)]' : 'bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]',
              )}
            >
              <img src={icone(c.label)} alt="" aria-hidden className="size-[52px] object-contain" />
            </span>
            <span className={cx('line-clamp-2 text-center text-13 leading-tight', ativa ? 'font-bold text-wine' : 'font-medium text-ink')}>{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * CAR-004: os 5 mais pedidos dos últimos 30 dias. Celular: carrossel para o lado; tablet e
 * computador: os 5 lado a lado, sem rolar.
 */
export function MaisPedidos({
  grupos,
  icone,
  qtd,
  podePedir,
  onAbrir,
  onAdicionar,
}: {
  grupos: GrupoDoCardapio[];
  /** Desenho da categoria, para o produto ainda sem foto. */
  icone: (g: GrupoDoCardapio) => string;
  qtd: (id: string) => number;
  podePedir: boolean;
  onAbrir: (g: GrupoDoCardapio) => void;
  onAdicionar: (id: string) => void;
}) {
  if (!grupos.length) return null;
  return (
    // Faixa de destaque: fundo dourado claro de ponta a ponta, cartões brancos por cima.
    <section aria-labelledby="mais-pedidos" className="mt-5 flex flex-col gap-3 bg-gold-50/70 py-4">
      <div className="flex items-end justify-between gap-2 px-4">
        <span className="flex flex-col">
          <h2 id="mais-pedidos" className="m-0 font-display text-22 leading-tight font-semibold">
            Mais pedidos
          </h2>
          <span className="text-13 text-gold-ink">Os favoritos da casa nos últimos 30 dias</span>
        </span>
      </div>
      {/* Carrossel até o cardápio ficar largo (computador); lá, os 5 lado a lado. */}
      <ul className="no-scrollbar m-0 flex list-none snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-0.5 pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
        {grupos.map((g, i) => {
          const vendaveis = g.linhas.filter((l) => !l.off && !l.hour);
          const pizza = g.linhas.some((l) => l.tamanho);
          const desde = Math.min(...(vendaveis.length ? vendaveis : g.linhas).map((l) => l.preco));
          const unica = !pizza ? g.linhas[0] : undefined;
          const noCarrinho = g.linhas.reduce((t, l) => t + qtd(l.id), 0);
          const foto = enderecoDaFoto(g.foto);
          return (
            <li key={g.id} className="flex w-[172px] flex-none snap-start lg:w-auto">
              <article className="flex w-full flex-col overflow-hidden rounded-18 bg-surface shadow-[0_6px_18px_rgba(34,27,27,.08),0_1px_2px_rgba(34,27,27,.06)]">
                <button type="button" onClick={() => onAbrir(g)} aria-label={`Ver ${g.nome}`} className="relative block w-full border-0 bg-transparent p-0">
                  {foto ? (
                    <img src={foto} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  ) : (
                    <span className="flex aspect-[4/3] w-full items-center justify-center bg-[radial-gradient(circle_at_50%_60%,#fff_0%,var(--color-gold-50)_70%)]">
                      <img src={icone(g)} alt="" className="size-[70%] object-contain drop-shadow-[0_6px_8px_rgba(34,27,27,.12)]" />
                    </span>
                  )}
                  <span aria-hidden className={cx('absolute top-2 left-2 flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-13 font-bold tabular-nums shadow-sm', i === 0 ? 'bg-gold text-ink' : 'bg-surface/95 text-ink')}>
                    {i + 1}º
                  </span>
                </button>
                <div className="flex flex-1 flex-col gap-2 p-3 pt-2.5">
                  <button type="button" onClick={() => onAbrir(g)} className="flex-1 border-0 bg-transparent p-0 text-left">
                    <span className="line-clamp-2 text-15 leading-snug font-semibold text-ink">{g.nome}</span>
                  </button>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex flex-col leading-tight">
                      {pizza && <span className="text-12 text-support">a partir de</span>}
                      <strong className="text-16 font-bold text-ink tabular-nums">{brl(desde)}</strong>
                    </span>
                    {podePedir && vendaveis.length > 0 && (
                      <button
                        type="button"
                        aria-label={noCarrinho ? `${g.nome}: ${noCarrinho} no carrinho, pôr mais` : pizza ? `Escolher ${g.nome}` : `Adicionar ${g.nome}`}
                        onClick={() => (pizza || !unica ? onAbrir(g) : onAdicionar(unica.id))}
                        className={cx(
                          'flex size-10 flex-none items-center justify-center rounded-full border-0 text-15 font-bold transition-transform active:scale-90',
                          noCarrinho ? 'bg-wine text-white' : 'bg-wine-50 text-wine',
                        )}
                      >
                        {noCarrinho ? noCarrinho : <Icon name="novo" size={20} strokeWidth={2.4} />}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export type AbaDoCardapio = 'cardapio' | 'pedidos' | 'historico' | 'favoritos' | 'album';

const ABAS: Array<{ id: AbaDoCardapio; label: string; icon: IconName }> = [
  { id: 'cardapio', label: 'Cardápio', icon: 'fatia' },
  { id: 'pedidos', label: 'Pedidos', icon: 'pedidos' },
  { id: 'historico', label: 'Histórico', icon: 'historico' },
  { id: 'favoritos', label: 'Favoritos', icon: 'coracao' },
  { id: 'album', label: 'Álbum', icon: 'medalha' },
];

/** CAR-004: barra de baixo do cardápio do cliente. */
export function BarraDoCardapio({ aba, emAndamento, onTrocar }: { aba: AbaDoCardapio; emAndamento: number; onTrocar: (a: AbaDoCardapio) => void }) {
  return (
    <nav aria-label="Cardápio" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:absolute">
      <ul className="m-0 mx-auto flex max-w-[640px] list-none p-0">
        {ABAS.map((a) => {
          const ativa = a.id === aba;
          return (
            <li key={a.id} className="flex-1">
              <button
                type="button"
                aria-current={ativa ? 'page' : undefined}
                onClick={() => onTrocar(a.id)}
                className={cx('relative flex h-16 w-full flex-col items-center justify-center gap-1 border-0 bg-transparent text-12', ativa ? 'font-bold text-wine' : 'font-medium text-support')}
              >
                <span className={cx('flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-200', ativa && 'bg-wine-50')}>
                  <Icon name={a.icon} size={21} strokeWidth={ativa ? 2.2 : 1.8} className={cx(ativa && a.id === 'favoritos' && 'fill-current')} />
                </span>
                {a.label}
                {a.id === 'pedidos' && emAndamento > 0 && (
                  <span aria-label={`${emAndamento} em andamento`} className="absolute top-1.5 left-[calc(50%+8px)] flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-wine px-1 text-11 font-bold text-white">
                    {emAndamento}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const quando = (ms: number) => {
  const d = new Date(ms);
  const hoje = new Date();
  const dia = d.toDateString() === hoje.toDateString() ? 'Hoje' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${dia}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** CAR-004: Pedidos (em andamento, para acompanhar) e Histórico (para pedir de novo), deste celular. */
export function MeusPedidos({
  tipo,
  lista,
  onAcompanhar,
  onPedirDeNovo,
  onCardapio,
}: {
  tipo: 'pedidos' | 'historico';
  lista: PedidoDoAparelho[];
  onAcompanhar: (p: PedidoDoAparelho) => void;
  onPedirDeNovo: (p: PedidoDoAparelho) => void;
  onCardapio: () => void;
}) {
  const andamento = tipo === 'pedidos';
  const itens = lista.filter((p) => ETAPAS_FINAIS.includes(p.etapa) !== andamento);
  return (
    <section className="flex flex-col gap-3 px-4 pt-4 pb-28">
      <div className="flex flex-col gap-0.5">
        <h1 className="m-0 font-display text-24 font-semibold">{andamento ? 'Seus pedidos' : 'Histórico'}</h1>
        <p className="m-0 text-14 text-support">{andamento ? 'Acompanhe os pedidos feitos neste celular.' : 'Pedidos anteriores deste celular. Toque em "Pedir de novo" para repetir.'}</p>
      </div>
      {itens.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-16 border border-dashed border-line bg-surface px-5 py-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-gold-50 text-gold-ink">
            <Icon name={andamento ? 'pedidos' : 'historico'} size={26} />
          </span>
          <span className="font-semibold">{andamento ? 'Nenhum pedido em andamento.' : 'Nenhum pedido anterior neste celular.'}</span>
          <button type="button" onClick={onCardapio} className="min-h-11 rounded-12 border-0 bg-wine px-4 font-semibold text-white">
            Ver o cardápio
          </button>
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {itens.map((p) => (
          <li key={p.chave} className="flex flex-col gap-2 rounded-16 border border-line bg-surface p-3.5">
            <div className="flex items-start justify-between gap-2">
              <span className="flex flex-col">
                <strong className="text-16">Pedido #{p.numero}</strong>
                <span className="text-13 text-support">
                  {quando(p.em)} · {p.modo === 'delivery' ? 'Entrega' : 'Retirada'}
                </span>
              </span>
              <strong className="tabular-nums">{brl(p.total)}</strong>
            </div>
            <span
              className={cx(
                'self-start rounded-full px-2.5 py-0.5 text-13 font-semibold',
                p.etapa === 'recusado' || p.etapa === 'cancelado' ? 'bg-bad-bg text-bad-ink' : p.etapa === 'concluido' ? 'bg-ok-bg text-ok-ink' : 'bg-gold-50 text-gold-ink',
              )}
            >
              {textoDaEtapa(p.etapa, p.modo)}
            </span>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-14 text-body">
              {p.resumo.slice(0, 4).map((r, i) => (
                <li key={i} className="line-clamp-1">
                  {r}
                </li>
              ))}
              {p.resumo.length > 4 && <li className="text-meta">e mais {p.resumo.length - 4}</li>}
            </ul>
            <div className="flex gap-2 pt-1">
              {andamento ? (
                <button type="button" onClick={() => onAcompanhar(p)} className="min-h-11 flex-1 rounded-12 border-0 bg-wine px-3 font-semibold text-white">
                  Acompanhar
                </button>
              ) : (
                <button type="button" onClick={() => onPedirDeNovo(p)} className="min-h-11 flex-1 rounded-12 border-[1.5px] border-wine bg-surface px-3 font-semibold text-wine">
                  Pedir de novo
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * PRM-001: promoções que valem agora, acima da busca. Mais de uma: passa sozinho a cada 5 s
 * (para quando a pessoa mexe ou pede menos movimento) e dá para arrastar. Com imagem, a imagem;
 * sem, o cartão vinho da casa. O toque leva ao produto ou à categoria escolhidos na promoção.
 */
export function CarrosselDePromocoes({ promocoes, onAbrir }: { promocoes: PromocaoDoCardapio[]; onAbrir: (p: PromocaoDoCardapio) => void }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const [parado, setParado] = useState(false);
  const varios = promocoes.length > 1;

  const ir = (i: number) => {
    const t = trilho.current;
    if (!t) return;
    t.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' });
  };
  useEffect(() => {
    if (!varios || parado || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => ir((atual + 1) % promocoes.length), 5000);
    return () => clearInterval(id);
  }, [atual, parado, varios, promocoes.length]);

  if (!promocoes.length) return null;
  return (
    <section aria-roledescription="carrossel" aria-label="Promoções" className="flex flex-col gap-2 px-4 pt-3" onPointerDown={() => setParado(true)} onFocus={() => setParado(true)}>
      <div
        ref={trilho}
        onScroll={(e) => {
          const t = e.currentTarget;
          setAtual(Math.round(t.scrollLeft / Math.max(1, t.clientWidth)));
        }}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-18"
      >
        {promocoes.map((p, i) => {
          const comLink = p.link.tipo !== 'nenhum';
          const chamada = p.link.tipo === 'produto' ? 'Pedir agora' : p.link.tipo === 'categoria' ? 'Ver opções' : '';
          const imagem = enderecoDaFoto(p.imagem);
          const conteudo = imagem ? (
            <span className="relative block w-full">
              <img src={imagem} alt={p.nome} className="aspect-[2/1] w-full object-cover" loading={i ? 'lazy' : 'eager'} />
              {comLink && <span className="absolute right-3 bottom-3 rounded-full bg-surface px-3 py-1.5 text-13 font-bold text-wine shadow-pop">{chamada}</span>}
            </span>
          ) : (
            <span className="relative flex min-h-[124px] w-full items-center justify-between gap-3 overflow-hidden bg-wine px-4 py-4 text-left text-white">
              <span className="relative flex flex-col gap-1">
                <span className="text-13 font-semibold text-gold-light">{p.tipo === 'divulgacao' ? 'Destaque' : 'Promoção'}</span>
                <strong className="font-display text-[21px] leading-[1.15] font-semibold">{p.nome}</strong>
                {p.descricao && <span className="text-13 text-[#F3D9DB]">{p.descricao}</span>}
              </span>
              {comLink && <span className="relative flex h-11 flex-none items-center rounded-12 bg-surface px-3.5 font-bold text-wine">{chamada}</span>}
              <svg aria-hidden viewBox="0 0 100 100" className="absolute -right-6 -bottom-[34px] size-[130px] opacity-[.14]" fill="none" stroke="#F4C870">
                <circle cx="50" cy="50" r="46" strokeWidth="6" />
                <path d="M50 50L50 4M50 50L90 73M50 50L10 73" strokeWidth="5" />
              </svg>
            </span>
          );
          return (
            <div key={p.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} de ${promocoes.length}: ${p.nome}`} className="w-full flex-none snap-center">
              {comLink ? (
                <button type="button" onClick={() => onAbrir(p)} aria-label={`${p.nome}. ${chamada}`} className="block w-full border-0 bg-transparent p-0">
                  {conteudo}
                </button>
              ) : (
                conteudo
              )}
            </div>
          );
        })}
      </div>
      {varios && (
        <div className="flex justify-center gap-1.5">
          {promocoes.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Ir para a promoção ${i + 1}`}
              aria-current={i === atual}
              onClick={() => {
                setParado(true);
                ir(i);
              }}
              className="flex h-6 min-w-6 items-center justify-center border-0 bg-transparent p-0"
            >
              <span className={cx('h-1.5 rounded-full transition-[width,background-color] duration-300', i === atual ? 'w-5 bg-wine' : 'w-1.5 bg-dash')} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
