import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui';
import { ADESIVOS, DATAS, hojeSP, imagemDoAdesivo, imagemDoTrofeu, textoDaJanela, TROFEUS, type Fidelidade } from '@/domain/fidelidade';
import { cx } from '@/lib/cx';

const VISTOS = 'dc.cardapio.album.vistos';
const lerVistos = () => {
  try {
    return Number(window.localStorage.getItem(VISTOS) ?? '0') || 0;
  } catch {
    return 0;
  }
};

/**
 * FID-001: o álbum do cliente. Selos dos últimos 12 meses, a coleção de 12 adesivos (os que
 * faltam aparecem como silhueta) e os troféus com o progresso. Adesivo novo desde a última
 * visita entra com a animação de "colar". FID-002: 24 comuns, os das datas comemorativas e o
 * adesivo favorito (toque num adesivo ganho), que aparece no topo do cardápio.
 */
export function AlbumDoCliente({ dados, onCardapio, favorito, onFavorito }: { dados: Fidelidade | null; onCardapio: () => void; favorito: string; onFavorito: (id: string) => void }) {
  // Quantos adesivos este celular já tinha visto: os além disso são "novos" nesta visita.
  const [vistos] = useState(lerVistos);
  useEffect(() => {
    if (!dados) return;
    try {
      window.localStorage.setItem(VISTOS, String(dados.adesivos.length));
    } catch {
      /* sem armazenamento: só não marca como visto */
    }
  }, [dados]);

  if (!dados) {
    return (
      <section aria-busy="true" className="flex flex-col gap-3 px-4 pt-4 pb-28">
        <div className="skeleton h-8 w-40" />
        <div className="skeleton h-28 w-full rounded-18" />
        <div className="skeleton h-64 w-full rounded-18" />
      </section>
    );
  }

  if (!dados.nome) {
    return (
      <section className="flex flex-col items-center gap-3 px-6 pt-8 pb-28 text-center">
        <img src={imagemDoAdesivo('dois-coracoes')} alt="" className="size-32 object-contain" />
        <h1 className="m-0 font-display text-24 font-semibold">Seu álbum começa no primeiro pedido</h1>
        <p className="m-0 max-w-[34ch] text-body">Cada pedido de R$ 40 ou mais vale 1 selo e revela um adesivo surpresa. São {ADESIVOS.length} para colecionar, mais os das datas especiais, e ainda tem troféus.</p>
        <p className="m-0 max-w-[36ch] text-13 text-support">O álbum aparece aqui depois que um pedido feito neste celular for entregue ou retirado.</p>
        <button type="button" onClick={onCardapio} className="mt-1 min-h-11 rounded-12 border-0 bg-wine px-5 font-semibold text-white">
          Ver o cardápio
        </button>
      </section>
    );
  }

  const contagem = new Map<string, number>();
  dados.adesivos.forEach((a) => contagem.set(a.id, (contagem.get(a.id) ?? 0) + 1));
  // Os mais novos vêm primeiro: os N além dos já vistos são os desta visita.
  const novos = new Set(dados.adesivos.slice(0, Math.max(0, dados.adesivos.length - vistos)).map((a) => a.id));
  const tenho = ADESIVOS.filter((a) => contagem.has(a.id)).length;
  const conquistados = dados.trofeus.filter((t) => t.conquistado).length;
  const hoje = hojeSP();
  const datasGanhas = DATAS.filter((d) => contagem.has(d.id)).length;

  return (
    <section className="flex flex-col gap-5 px-4 pt-4 pb-28">
      <div className="flex flex-col gap-0.5">
        <h1 className="m-0 font-display text-24 font-semibold">Álbum de {dados.nome}</h1>
        <p className="m-0 text-14 text-support">Cada pedido de R$ 40 ou mais vale 1 selo e revela um adesivo surpresa. Toque num adesivo seu para usá-lo no topo do cardápio.</p>
      </div>

      <div className="relative flex items-center gap-4 overflow-hidden rounded-18 bg-wine px-5 py-4 text-white">
        <span className="flex flex-col">
          <strong className="font-display text-[40px] leading-none font-semibold tabular-nums">{dados.selos}</strong>
          <span className="text-14 text-[#F3D9DB]">{dados.selos === 1 ? 'selo' : 'selos'} nos últimos 12 meses</span>
        </span>
        <span className="ml-auto flex flex-col items-end gap-0.5 text-right">
          <strong className="text-17 font-semibold tabular-nums">
            {tenho}/{ADESIVOS.length}
          </strong>
          <span className="text-13 text-gold-light">adesivos</span>
          <strong className="mt-1 text-17 font-semibold tabular-nums">
            {conquistados}/{dados.trofeus.length}
          </strong>
          <span className="text-13 text-gold-light">troféus</span>
        </span>
      </div>

      <section aria-labelledby="titulo-adesivos" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="titulo-adesivos" className="m-0 font-display text-20 font-semibold">
            Adesivos
          </h2>
          <span className="text-13 text-support">
            {tenho} de {ADESIVOS.length}
          </span>
        </div>
        <div role="progressbar" aria-label="Adesivos colecionados" aria-valuemin={0} aria-valuemax={ADESIVOS.length} aria-valuenow={tenho} className="h-2 overflow-hidden rounded-full bg-chip">
          <span className="block h-full rounded-full bg-gold transition-[width] duration-700" style={{ width: `${(tenho / ADESIVOS.length) * 100}%` }} />
        </div>
        <ul className="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-4">
          {ADESIVOS.map((a, i) => {
            const n = contagem.get(a.id) ?? 0;
            const novo = novos.has(a.id);
            return (
              <li key={a.id} className={cx('relative flex flex-col items-center gap-1 rounded-16 px-1.5 pt-2.5 pb-2 text-center', n ? 'bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]' : 'bg-chip/70', favorito === a.id && 'shadow-[inset_0_0_0_2px_var(--color-gold)]!')}>
                {n > 0 && <BotaoFavorito nome={a.nome} ativo={favorito === a.id} onClick={() => onFavorito(a.id)} />}
                <img
                  src={imagemDoAdesivo(a.id)}
                  alt={n ? a.nome : 'Adesivo ainda não encontrado'}
                  loading="lazy"
                  style={novo ? { animationDelay: `${i * 60}ms` } : undefined}
                  className={cx('aspect-square w-full max-w-[96px] object-contain', !n && 'opacity-[.13] brightness-0', novo && 'animate-dc-adesivo')}
                />
                <span className={cx('text-12 leading-tight', n ? 'font-semibold text-ink' : 'text-meta')}>{n ? a.nome : '???'}</span>
                {n > 1 && <span className="absolute top-1.5 right-1.5 rounded-full bg-ink px-1.5 text-11 font-bold text-white tabular-nums">×{n}</span>}
                {novo && <span className="absolute top-1.5 left-1.5 rounded-full bg-gold px-1.5 text-11 font-bold text-ink">Novo</span>}
                {favorito === a.id && <SeloFavorito />}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="titulo-datas" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="titulo-datas" className="m-0 font-display text-20 font-semibold">
            Datas especiais
          </h2>
          <span className="text-13 text-support">
            {datasGanhas} de {DATAS.length}
          </span>
        </div>
        <p className="m-0 -mt-1.5 text-13 text-support">Edição limitada: o primeiro pedido de R$ 40 ou mais na semana da data ganha o adesivo dela. Passou a semana, só no ano que vem.</p>
        <ul className="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-4">
          {DATAS.map((d) => {
            const anos = dados.adesivos.flatMap((x) => (x.id === d.id && x.ano ? [x.ano] : [])).sort();
            const janela = dados.datas.find((j) => j.id === d.id);
            const aberta = !!janela && janela.de <= hoje;
            const garantido = aberta && anos.includes(Number(janela.de.slice(0, 4)));
            const n = anos.length;
            return (
              <li
                key={d.id}
                className={cx(
                  'relative flex flex-col items-center gap-1 rounded-16 px-1.5 pt-2.5 pb-2 text-center',
                  aberta && !garantido ? 'bg-gold-50 shadow-[inset_0_0_0_2px_var(--color-gold-band)]' : n ? 'bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]' : 'bg-chip/70',
                  favorito === d.id && 'shadow-[inset_0_0_0_2px_var(--color-gold)]!',
                )}
              >
                {n > 0 && <BotaoFavorito nome={d.nome} ativo={favorito === d.id} onClick={() => onFavorito(d.id)} />}
                <img
                  src={imagemDoAdesivo(d.id)}
                  alt={n ? d.nome : `${d.nome}, ainda não ganho`}
                  loading="lazy"
                  className={cx('aspect-square w-full max-w-[96px] object-contain', !n && (aberta ? 'opacity-30 grayscale' : 'opacity-[.13] brightness-0'))}
                />
                <span className={cx('text-12 leading-tight', n || aberta ? 'font-semibold text-ink' : 'text-meta')}>{d.nome}</span>
                {n > 0 && <span className="text-11 text-support tabular-nums">{anos.join(' · ')}</span>}
                {janela && !garantido && (
                  <span className={cx('rounded-full px-1.5 text-11 leading-snug font-semibold', aberta ? 'bg-gold text-ink' : 'text-meta')}>
                    {!aberta && <Icon name="cadeado" size={10} className="mr-0.5 inline align-[-1px]" />}
                    {textoDaJanela(janela, hoje)}
                  </span>
                )}
                {garantido && <span className="rounded-full bg-ok-bg px-1.5 text-11 font-semibold text-ok-ink">Garantido</span>}
                {favorito === d.id && <SeloFavorito />}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="titulo-trofeus" className="flex flex-col gap-3">
        <h2 id="titulo-trofeus" className="m-0 font-display text-20 font-semibold">
          Troféus
        </h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 md:grid-cols-4">
          {dados.trofeus.map((t) => {
            const info = TROFEUS[t.id];
            return (
              <li key={t.id} className={cx('flex flex-col items-center gap-1.5 rounded-16 p-3 text-center', t.conquistado ? 'bg-gold-50 shadow-[inset_0_0_0_1px_var(--color-gold-band)]' : 'bg-surface shadow-[inset_0_0_0_1px_var(--color-line)]')}>
                <img src={imagemDoTrofeu(t.id)} alt="" loading="lazy" className={cx('size-[84px] object-contain', !t.conquistado && 'opacity-40 grayscale')} />
                <strong className="text-14 leading-tight">{info.nome}</strong>
                <span className="text-12 leading-snug text-support">{info.texto}</span>
                {t.conquistado ? (
                  <span className="mt-auto flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-12 font-bold text-ink">
                    <Icon name="ok" size={12} strokeWidth={3} />
                    Conquistado
                  </span>
                ) : (
                  <span className="mt-auto flex w-full flex-col gap-1">
                    <span className="h-1.5 overflow-hidden rounded-full bg-chip">
                      <span className="block h-full rounded-full bg-wine" style={{ width: `${(t.progresso / t.meta) * 100}%` }} />
                    </span>
                    <span className="text-12 text-support tabular-nums">
                      {t.progresso} de {t.meta}
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </section>
  );
}

/** Toque no adesivo ganho: vira (ou deixa de ser) o favorito do topo do cardápio. */
function BotaoFavorito({ nome, ativo, onClick }: { nome: string; ativo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      aria-label={ativo ? `${nome}: tirar do topo do cardápio` : `${nome}: usar no topo do cardápio`}
      className="absolute inset-0 z-10 cursor-pointer rounded-16 border-0 bg-transparent p-0"
    />
  );
}

function SeloFavorito() {
  return <span className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-gold px-1.5 text-11 font-bold whitespace-nowrap text-ink shadow-sm">No topo</span>;
}
