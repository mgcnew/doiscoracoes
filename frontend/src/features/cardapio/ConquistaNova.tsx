import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DATAS, ehDeData, imagemDoAdesivo, imagemDoTrofeu, nomeDoAdesivo, TROFEUS, type IdTrofeu } from '@/domain/fidelidade';
import type { Conquista, Perda } from './conquistas';

const CORES = ['#E2A229', '#F4C870', '#8E1A22', '#FFFFFF', '#E8584F', '#5FB37A'];
/** Confete saindo do centro: posição e giro fixos por índice, sem sorteio a cada render. */
const CONFETE = Array.from({ length: 30 }, (_, i) => {
  const angulo = (i / 30) * Math.PI * 2 + (i % 3) * 0.35;
  const dist = 130 + ((i * 37) % 90);
  return {
    cor: CORES[i % CORES.length],
    x: Math.round(Math.cos(angulo) * dist),
    y: Math.round(Math.sin(angulo) * dist) - 40,
    giro: (i * 67) % 540,
    atraso: (i % 5) * 30,
    redondo: i % 4 === 0,
  };
});

/**
 * FID-002: a comemoração da conquista, como no Duolingo. Tela escura, raios girando, o
 * adesivo entra girando e quica, confete e uma vibração curta. Se veio mais de uma, mostra
 * uma por vez. Sem animação quando o celular pede menos movimento.
 */
export function ConquistaNova({ lista, onFim, onAlbum }: { lista: Conquista[]; onFim: () => void; onAlbum?: () => void }) {
  const [i, setI] = useState(0);
  const botao = useRef<HTMLButtonElement>(null);
  const c = lista[i];

  useEffect(() => {
    botao.current?.focus();
    try {
      navigator.vibrate?.([25, 40, 70]);
    } catch {
      /* sem vibração */
    }
  }, [i]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFim();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onFim]);

  if (!c) return null;
  const ultima = i === lista.length - 1;
  const deData = c.tipo === 'adesivo' && ehDeData(c.id);
  const nome = c.tipo === 'trofeu' ? TROFEUS[c.id as IdTrofeu].nome : nomeDoAdesivo(c.id);
  const etiqueta = c.tipo === 'trofeu' ? 'Troféu' : deData ? `Edição limitada · ${DATAS.find((d) => d.id === c.id)?.nome} ${c.ano ?? ''}` : 'Adesivo surpresa';
  const titulo = c.tipo === 'trofeu' ? 'Troféu conquistado!' : c.vezes > 1 ? 'Repetida!' : 'Adesivo novo!';
  const texto = c.tipo === 'trofeu' ? `${nome}. ${TROFEUS[c.id as IdTrofeu].texto}` : c.vezes > 1 ? `${nome}: agora você tem ${c.vezes}.` : `${nome} entrou no seu álbum.`;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-conquista" className="animate-dc-conquista-fundo fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[rgb(29_15_18/.96)] px-6 pb-[env(safe-area-inset-bottom)] text-center text-white">
      <div key={c.chave} className="flex w-full max-w-[360px] flex-col items-center">
        <div className="relative flex size-64 items-center justify-center">
          <span
            aria-hidden
            className="animate-dc-raios absolute inset-[-40%] rounded-full opacity-60"
            style={{ background: 'repeating-conic-gradient(from 0deg, rgb(244 200 112 / .35) 0deg 10deg, transparent 10deg 30deg)', maskImage: 'radial-gradient(circle, #000 20%, transparent 68%)' }}
          />
          <span aria-hidden className="absolute size-44 rounded-full bg-gold/30 blur-2xl" />
          {CONFETE.map((p, n) => (
            <span
              key={n}
              aria-hidden
              className="animate-dc-confete absolute top-1/2 left-1/2 h-2.5 w-1.5"
              style={{ background: p.cor, borderRadius: p.redondo ? 99 : 2, '--x': `${p.x}px`, '--y': `${p.y}px`, '--giro': `${p.giro}deg`, animationDelay: `${180 + p.atraso}ms` } as CSSProperties}
            />
          ))}
          <img
            src={c.tipo === 'trofeu' ? imagemDoTrofeu(c.id) : imagemDoAdesivo(c.id)}
            alt=""
            className="animate-dc-conquista relative size-52 object-contain drop-shadow-[0_10px_24px_rgb(0_0_0/.45)]"
          />
        </div>
        <span className="animate-dc-conquista-texto mt-2 rounded-full bg-gold px-3 py-1 text-12 font-bold tracking-wide text-ink uppercase [animation-delay:420ms]">{etiqueta}</span>
        <h2 id="titulo-conquista" className="animate-dc-conquista-texto m-0 mt-3 font-display text-[34px] leading-tight font-bold [animation-delay:500ms]">
          {titulo}
        </h2>
        <p className="animate-dc-conquista-texto m-0 mt-1 max-w-[30ch] text-17 text-[#F3D9DB] [animation-delay:580ms]">{texto}</p>
      </div>
      <div className="animate-dc-conquista-texto absolute inset-x-6 bottom-[calc(24px+env(safe-area-inset-bottom))] mx-auto flex max-w-[360px] flex-col gap-2 [animation-delay:700ms]">
        <button
          ref={botao}
          type="button"
          onClick={() => (ultima ? onFim() : setI(i + 1))}
          className="min-h-14 rounded-16 border-0 bg-gold text-17 font-bold text-ink shadow-[0_4px_0_#8a5b0a] active:translate-y-[3px] active:shadow-[0_1px_0_#8a5b0a]"
        >
          {ultima ? 'Continuar' : `Próxima (${i + 2} de ${lista.length})`}
        </button>
        {onAlbum && (
          <button type="button" onClick={onAlbum} className="min-h-12 rounded-16 border-0 bg-transparent font-semibold text-gold-light">
            Ver no álbum
          </button>
        )}
      </div>
    </div>
  );
}

const MOTIVO: Record<Perda['motivo'], string> = {
  cancelado: 'foi cancelado',
  recusado: 'não foi aceito pelo restaurante',
  abaixo: 'teve itens cancelados e ficou abaixo de R$ 40',
};

/** FID-004: o adesivo comemorado sai do álbum quando o pedido é recusado ou cancelado; diz por quê. */
export function PerdaDeConquista({ perda, onFim }: { perda: Perda; onFim: () => void }) {
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    botao.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFim();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onFim]);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-perda" className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(29_15_18/.6)] px-4 pb-[calc(16px+env(safe-area-inset-bottom))] sm:items-center">
      <div className="flex w-full max-w-[380px] flex-col items-center gap-2 rounded-22 bg-surface p-6 text-center shadow-pop">
        <img src={imagemDoAdesivo(perda.adesivo)} alt="" className="size-28 object-contain opacity-60 grayscale" />
        <h2 id="titulo-perda" className="m-0 font-display text-22 font-semibold">
          Adesivo perdido
        </h2>
        <p className="m-0 text-15 text-body">
          O pedido #{perda.numero} {MOTIVO[perda.motivo]}, então o adesivo {nomeDoAdesivo(perda.adesivo)} saiu do seu álbum e o pedido deixou de contar para os troféus.
        </p>
        <button ref={botao} type="button" onClick={onFim} className="mt-2 min-h-12 w-full rounded-14 border-0 bg-wine font-semibold text-white">
          Entendi
        </button>
      </div>
    </div>
  );
}
