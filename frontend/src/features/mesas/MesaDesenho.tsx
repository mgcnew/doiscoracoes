import { FORMATO_PADRAO, type FormatoMesa } from '@/domain/pedidos';

type Estado = 'livre' | 'ocupada' | 'conta';

/**
 * As cores de cada estado (modelo C do mapa, 12/12/2026): mesa clara com a cadeira cheia na cor
 * do estado — cinza livre, azul ocupada, dourado pediu a conta. O número fica escuro em todas.
 */
const CORES: Record<Estado, { mesa: string; borda: string; cadeira: string }> = {
  livre: { mesa: 'var(--color-surface)', borda: '#CFC6C3', cadeira: '#D9D2CF' },
  ocupada: { mesa: 'var(--color-info-bg)', borda: '#9DB8E0', cadeira: 'var(--color-info)' },
  conta: { mesa: 'var(--color-warn-bg)', borda: '#E0B66A', cadeira: '#D49A2A' },
};

interface Cadeira {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Graus: as da mesa redonda acompanham a volta da mesa. */
  giro?: number;
}

const FOLGA = 3;
const LARGA = 20;
const FINA = 9;

/** Onde ficam as cadeiras de cada formato e número de lugares (vista de cima, caixa 120 × 100). */
function cadeiras(f: FormatoMesa): { mesa: { x: number; y: number; w: number; h: number; redonda: boolean }; cadeiras: Cadeira[] } {
  const mesa = f.formato === 'redonda' ? { x: 33, y: 23, w: 54, h: 54, redonda: true } : f.formato === 'retangular' ? { x: 18, y: 27, w: 84, h: 46, redonda: false } : { x: 34, y: 24, w: 52, h: 52, redonda: false };
  const topo = (cx: number): Cadeira => ({ x: cx - LARGA / 2, y: mesa.y - FOLGA - FINA, w: LARGA, h: FINA });
  const baixo = (cx: number): Cadeira => ({ x: cx - LARGA / 2, y: mesa.y + mesa.h + FOLGA, w: LARGA, h: FINA });
  const esq = (cy: number): Cadeira => ({ x: mesa.x - FOLGA - FINA, y: cy - LARGA / 2, w: FINA, h: LARGA });
  const dir = (cy: number): Cadeira => ({ x: mesa.x + mesa.w + FOLGA, y: cy - LARGA / 2, w: FINA, h: LARGA });
  if (f.formato === 'redonda') {
    const raio = mesa.w / 2 + FOLGA + FINA / 2;
    const lista = Array.from({ length: f.lugares }, (_, i) => {
      const graus = -90 + (i * 360) / f.lugares;
      const a = (graus * Math.PI) / 180;
      return { x: 60 + Math.cos(a) * raio - LARGA / 2, y: 50 + Math.sin(a) * raio - FINA / 2, w: LARGA, h: FINA, giro: graus + 90 };
    });
    return { mesa, cadeiras: lista };
  }
  if (f.formato === 'retangular') {
    const fila = f.lugares === 4 ? [42, 78] : [33, 60, 87];
    const lista =
      f.lugares === 2 ? [esq(50), dir(50)] : f.lugares === 8 ? [...fila.map(topo), ...fila.map(baixo), esq(50), dir(50)] : [...fila.map(topo), ...fila.map(baixo)];
    return { mesa, cadeiras: lista };
  }
  const lista =
    f.lugares === 2
      ? [esq(50), dir(50)]
      : f.lugares === 4
        ? [topo(60), baixo(60), esq(50), dir(50)]
        : f.lugares === 6
          ? [topo(48), topo(72), baixo(48), baixo(72), esq(50), dir(50)]
          : [topo(48), topo(72), baixo(48), baixo(72), esq(38), esq(62), dir(38), dir(62)];
  return { mesa, cadeiras: lista };
}

/**
 * MES-003: a mesa vista de cima, com as cadeiras em volta, no formato e com os lugares de cada
 * uma. A cor diz o estado (livre, ocupada, pediu a conta); o texto e os selos ao lado dizem o mesmo,
 * para não depender só da cor.
 */
export function MesaDesenho({ n, estado, formato }: { n: number; estado: Estado; formato?: Partial<FormatoMesa> }) {
  const f: FormatoMesa = { formato: formato?.formato ?? FORMATO_PADRAO.formato, lugares: formato?.lugares ?? FORMATO_PADRAO.lugares };
  const c = CORES[estado];
  const g = cadeiras(f);
  return (
    <svg viewBox="0 0 120 100" aria-hidden className="h-auto w-full">
      {g.cadeiras.map((p, i) => (
        <rect
          key={i}
          x={p.x}
          y={p.y}
          width={p.w}
          height={p.h}
          rx={FINA / 2}
          fill={c.cadeira}
          transform={p.giro ? `rotate(${p.giro} ${p.x + p.w / 2} ${p.y + p.h / 2})` : undefined}
        />
      ))}
      {g.mesa.redonda ? (
        <circle cx={60} cy={50} r={g.mesa.w / 2} fill={c.mesa} stroke={c.borda} strokeWidth={1.5} />
      ) : (
        <rect x={g.mesa.x} y={g.mesa.y} width={g.mesa.w} height={g.mesa.h} rx={7} fill={c.mesa} stroke={c.borda} strokeWidth={1.5} />
      )}
      <text x={60} y={50} textAnchor="middle" dominantBaseline="central" fill="var(--color-ink)" style={{ font: '600 21px var(--font-display, inherit)' }}>
        {n}
      </text>
    </svg>
  );
}
