import { useEffect, useRef } from 'react';
import { cx } from '@/lib/cx';
import balcaoUrl from '@/assets/brand/balcao.webp';

/**
 * Tela de entrada: a apresentação do sistema ao lado do login. Um pedido de verdade percorre o
 * sistema em laço (pedido, cozinha, pronto, entrega, caixa), num SVG só, sem biblioteca, sob a
 * ilustração do balcão (feita na Dreamina). Fundo claro e quente: o vinho fica só nos destaques. Com
 * "menos movimento" no aparelho, fica parado no "Pronto"; com a aba escondida, pausa.
 */

const DUR = '12s';
// Pausas do pedido em cada estação e a ida até a próxima (frações do laço).
const TEMPOS = '0;.12;.2;.32;.4;.52;.6;.72;.8;1';
const CURVAS = Array.from({ length: 9 }, (_, i) => (i % 2 ? '.65 0 .35 1' : '0 0 1 1')).join(';');
const JANELAS = [
  [0, 0.14],
  [0.18, 0.34],
  [0.38, 0.54],
  [0.58, 0.74],
  [0.78, 0.95],
] as const;

const ESTACOES = [
  { id: 'pedido', nome: 'Pedido', x: 60, icone: 'M-6-9h12v18l-3-2-3 2-3-2-3 2z M-3-4h6 M-3 0h6 M-3 4h3' },
  { id: 'cozinha', nome: 'Cozinha', x: 180, icone: 'M0-10c2.5 3.5 6 6 6 10.5a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5 0 2.2 1.1 3.4 2.4 3.4 0-3.4-1.4-5.6 1.1-8.9z' },
  { id: 'pronto', nome: 'Pronto', x: 300, icone: 'M-8 5h16 M-6 5v-4a6 6 0 0 1 12 0v4 M0-5v-2.5 M-9 9h18' },
  { id: 'entrega', nome: 'Entrega', x: 420, icone: 'M-7 6a3 3 0 1 0 .01 0 M7 6a3 3 0 1 0 .01 0 M-7 6h6l3.5-7h3l2.5 7 M2-1l-2-3.5h-3 M-1 6l-2.5-5.5h-3.5' },
  { id: 'caixa', nome: 'Caixa', x: 540, icone: 'M-10-6h20v12h-20z M0 0m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M-6.5-2.5v5 M6.5-2.5v5' },
] as const;

/** Visível só na janela da estação, com um respiro para entrar e sair. */
function janela(a: number, b: number) {
  if (a === 0) return { values: '1;1;0;0;1', keyTimes: `0;${b};${b + 0.02};.98;1` };
  return { values: '0;0;1;1;0;0', keyTimes: `0;${a - 0.02};${a};${b};${b + 0.02};1` };
}

function Cena({ className }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const s = svg.current;
    if (!s) return;
    const menos = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ajustar = () => {
      if (menos.matches) {
        s.setCurrentTime(4.6);
        s.pauseAnimations();
      } else if (document.hidden) s.pauseAnimations();
      else s.unpauseAnimations();
    };
    ajustar();
    menos.addEventListener('change', ajustar);
    document.addEventListener('visibilitychange', ajustar);
    return () => {
      menos.removeEventListener('change', ajustar);
      document.removeEventListener('visibilitychange', ajustar);
    };
  }, []);

  return (
    <svg
      ref={svg}
      viewBox="0 -6 600 240"
      role="img"
      aria-label="Um pedido da mesa 5 percorre o sistema: entra, vai para a cozinha, fica pronto, sai para entrega e fecha no caixa."
      className={cx('block h-auto w-full overflow-visible', className)}
    >
      <defs>
        <filter id="dc-sombra-ticket" x="-30%" y="-30%" width="160%" height="190%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#8e1a22" floodOpacity=".18" />
        </filter>
        <radialGradient id="dc-brilho" r=".5">
          <stop offset="0" stopColor="#e2a229" stopOpacity=".45" />
          <stop offset="1" stopColor="#f4c870" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* O trilho e o trecho já percorrido, em dourado. */}
      <line x1="60" y1="150" x2="540" y2="150" stroke="#8e1a22" strokeOpacity=".28" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
      <line x1="60" y1="150" x2="540" y2="150" stroke="#e2a229" strokeWidth="3" strokeLinecap="round" strokeDasharray="480" strokeDashoffset="480">
        <animate attributeName="stroke-dashoffset" dur={DUR} repeatCount="indefinite" values="480;480;360;360;240;240;120;120;0;0" keyTimes={TEMPOS} calcMode="spline" keySplines={CURVAS} />
      </line>

      {ESTACOES.map((e, i) => {
        const [a, b] = JANELAS[i] ?? [0, 0];
        const ativa = janela(a, b);
        return (
          <g key={e.id} transform={`translate(${e.x} 150)`}>
            <circle r="46" fill="url(#dc-brilho)" opacity="0">
              <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" {...ativa} />
            </circle>
            <circle r="31" fill="#fffdf8" stroke="#8e1a22" strokeOpacity=".22" strokeWidth="1.5" />
            <circle r="31" fill="#8e1a22" opacity="0">
              <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" {...ativa} />
            </circle>
            <g transform="scale(1.35)" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              {/* O sino toca quando a pizza fica pronta; a moto arranca na entrega. */}
              {e.id === 'pronto' && (
                <animateTransform attributeName="transform" type="rotate" additive="sum" dur={DUR} repeatCount="indefinite" values="0;0;-14;12;-7;3;0;0" keyTimes="0;.4;.415;.43;.445;.46;.475;1" />
              )}
              {e.id === 'entrega' && (
                <animateTransform attributeName="transform" type="translate" additive="sum" dur={DUR} repeatCount="indefinite" values="0 0;0 0;5 0;-1.5 0;0 0;0 0" keyTimes="0;.6;.64;.69;.74;1" />
              )}
              <path d={e.icone} stroke="#8e1a22" />
              <path d={e.icone} stroke="#fff4e0" opacity="0">
                <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" {...ativa} />
              </path>
            </g>
            {e.id === 'cozinha' && (
              // Fumacinha do forno enquanto o pedido está na cozinha.
              <g opacity="0" stroke="#b9876f" strokeWidth="2" strokeLinecap="round" fill="none">
                <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" {...ativa} />
                {[-9, 0, 9].map((dx, k) => (
                  <path key={dx} d={`M${dx} -40c-4-5 4-8 0-14`}>
                    <animate attributeName="opacity" values="0;.9;0" dur="1.4s" begin={`${k * 0.35}s`} repeatCount="indefinite" />
                    <animateTransform attributeName="transform" type="translate" values="0 4;0 -6" dur="1.4s" begin={`${k * 0.35}s`} repeatCount="indefinite" />
                  </path>
                ))}
              </g>
            )}
            <text y="66" textAnchor="middle" fill="#4a3d3d" fontSize="17" fontWeight="600" fontFamily="Figtree, sans-serif">
              {e.nome}
            </text>
          </g>
        );
      })}

      {/* O pedido: entra, para em cada estação e no caixa ganha o "pago". */}
      <g opacity="0">
        <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;.03;.94;1" />
        <animateMotion dur={DUR} repeatCount="indefinite" path="M60 58 H540" keyPoints="0;0;.25;.25;.5;.5;.75;.75;1;1" keyTimes={TEMPOS} calcMode="spline" keySplines={CURVAS} />
        <g filter="url(#dc-sombra-ticket)">
          <rect x="-80" y="-31" width="160" height="60" rx="12" fill="#ffffff" />
          <path d="M-7 29 0 37 7 29z" fill="#ffffff" />
        </g>
        <text x="-64" y="-7" fill="#221b1b" fontSize="16" fontWeight="700" fontFamily="Figtree, sans-serif">
          #1052 · Mesa 5
        </text>
        <text x="-64" y="15" fill="#5c4f4f" fontSize="15" fontWeight="500" fontFamily="Figtree, sans-serif">
          19 · Calabresa
        </text>
        <g opacity="0" transform="translate(48 -42) rotate(8)">
          <animate attributeName="opacity" dur={DUR} repeatCount="indefinite" values="0;0;1;1;0" keyTimes="0;.8;.83;.93;1" />
          <rect x="-38" y="-14" width="76" height="28" rx="14" fill="#e2a229" />
          <text y="5.5" textAnchor="middle" fill="#221b1b" fontSize="15" fontWeight="800" fontFamily="Figtree, sans-serif">
            R$ 76,90
          </text>
        </g>
      </g>
    </svg>
  );
}

const MODULOS = ['Pedidos', 'Mesas', 'Cozinha', 'Entregas', 'Caixa', 'Cardápio digital'];

/** Computador: o painel ao lado do login. Celular: uma faixa curta no topo, só na primeira etapa. */
export function ApresentacaoDoSistema({ naFaixa }: { naFaixa: boolean }) {
  return (
    <aside
      aria-label="Sobre o sistema"
      className={cx(
        'relative isolate overflow-hidden bg-[#fcefe3] text-ink',
        // Na tela grande, cabe na altura: a ilustração e o pedido encolhem em vez de a página rolar.
        'lg:flex lg:h-dvh lg:w-[56%] lg:max-w-[900px] lg:flex-col lg:justify-between lg:gap-[clamp(0.75rem,2.5vh,1.5rem)] lg:px-14 lg:py-[clamp(1.25rem,5vh,3rem)] xl:px-20',
        naFaixa ? 'border-b border-[#f1dcc8] px-5 pt-5 pb-3' : 'max-lg:hidden',
      )}
    >
      {/* Luz quente do forno, bem suave; o vinho fica só nos destaques. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_55%_at_30%_60%,rgb(244_200_112/.35)_0%,transparent_70%),radial-gradient(60%_50%_at_100%_100%,rgb(232_88_79/.12)_0%,transparent_70%)]" />
      <div className="flex flex-col gap-3 max-lg:gap-1">
        <h2 className="m-0 max-w-[16ch] font-display text-[clamp(1.35rem,1rem+2.4vw,3rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance text-wine">
          Do pedido ao caixa, tudo no mesmo lugar.
        </h2>
        <p className="m-0 max-w-[46ch] text-body max-lg:hidden lg:text-17">
          Salão, balcão, delivery e cozinha da Dois Corações num sistema só, do primeiro pedido da noite ao fechamento do caixa.
        </p>
      </div>
      <div className="flex flex-col items-center gap-2 max-lg:mt-1 lg:min-h-0 lg:flex-1 lg:justify-center lg:gap-[clamp(0.5rem,2.5vh,1.5rem)]">
        <img src={balcaoUrl} alt="" width={1200} height={729} decoding="async" className="h-auto w-full max-w-[600px] object-contain max-lg:hidden lg:min-h-0 lg:max-h-[34vh]" />
        <Cena className="mx-auto max-w-[620px] max-lg:max-h-[150px] baixa:max-lg:max-h-[96px] lg:max-h-[24vh]" />
      </div>
      <ul aria-label="O que tem no sistema" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-14 font-medium text-body max-lg:hidden">
        {MODULOS.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </aside>
  );
}
