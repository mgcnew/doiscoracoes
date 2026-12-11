import { FORMATO_PADRAO, type FormatoMesa } from '@/domain/pedidos';

type Estado = 'livre' | 'ocupada' | 'conta';

/** As cores de cada estado, das mesmas usadas no resto do sistema (azul ocupada, dourado conta). */
const CORES: Record<Estado, { mesa: string; borda: string; cadeira: string; numero: string }> = {
  livre: { mesa: 'var(--color-surface)', borda: 'var(--color-field)', cadeira: 'var(--color-surface)', numero: 'var(--color-body)' },
  ocupada: { mesa: 'var(--color-info-bg)', borda: '#9DB8E0', cadeira: '#9DB8E0', numero: 'var(--color-info-ink)' },
  conta: { mesa: 'var(--color-warn-bg)', borda: '#E0B66A', cadeira: '#E0B66A', numero: 'var(--color-warn-ink)' },
};

interface Cadeira {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Onde ficam as cadeiras de cada formato e número de lugares (vista de cima, caixa 120 × 100). */
function cadeiras(f: FormatoMesa): { mesa: { x: number; y: number; w: number; h: number; redonda: boolean }; cadeiras: Cadeira[] } {
  const H = (cx: number, y: number): Cadeira => ({ x: cx - 8, y, w: 16, h: 8 });
  const V = (x: number, cy: number): Cadeira => ({ x, y: cy - 8, w: 8, h: 16 });
  if (f.formato === 'redonda') {
    const lista = Array.from({ length: f.lugares }, (_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / f.lugares;
      return { x: 60 + Math.cos(a) * 36 - 6, y: 50 + Math.sin(a) * 36 - 6, w: 12, h: 12 };
    });
    return { mesa: { x: 36, y: 26, w: 48, h: 48, redonda: true }, cadeiras: lista };
  }
  if (f.formato === 'retangular') {
    const topo = (n: number) => (n === 3 ? [36, 60, 84] : [46, 74]);
    const lista =
      f.lugares === 2
        ? [V(10, 50), V(102, 50)]
        : f.lugares === 4
          ? [...topo(2).map((x) => H(x, 18)), ...topo(2).map((x) => H(x, 74))]
          : f.lugares === 6
            ? [...topo(3).map((x) => H(x, 18)), ...topo(3).map((x) => H(x, 74))]
            : [...topo(3).map((x) => H(x, 18)), ...topo(3).map((x) => H(x, 74)), V(10, 50), V(102, 50)];
    return { mesa: { x: 22, y: 30, w: 76, h: 40, redonda: false }, cadeiras: lista };
  }
  const lista =
    f.lugares === 2
      ? [V(24, 50), V(88, 50)]
      : f.lugares === 4
        ? [H(60, 14), H(60, 78), V(24, 50), V(88, 50)]
        : f.lugares === 6
          ? [H(48, 14), H(72, 14), H(48, 78), H(72, 78), V(24, 50), V(88, 50)]
          : [H(48, 14), H(72, 14), H(48, 78), H(72, 78), V(24, 38), V(24, 62), V(88, 38), V(88, 62)];
  return { mesa: { x: 36, y: 26, w: 48, h: 48, redonda: false }, cadeiras: lista };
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
  const ocupada = estado !== 'livre';
  return (
    <svg viewBox="0 0 120 100" aria-hidden className="h-auto w-full max-w-[132px]">
      {g.cadeiras.map((p, i) => (
        <rect
          key={i}
          x={p.x}
          y={p.y}
          width={p.w}
          height={p.h}
          rx={Math.min(p.w, p.h) / 2}
          fill={c.cadeira}
          stroke={c.borda}
          strokeWidth={ocupada ? 0 : 1.5}
        />
      ))}
      {g.mesa.redonda ? (
        <circle cx={60} cy={50} r={24} fill={c.mesa} stroke={c.borda} strokeWidth={2} />
      ) : (
        <rect x={g.mesa.x} y={g.mesa.y} width={g.mesa.w} height={g.mesa.h} rx={8} fill={c.mesa} stroke={c.borda} strokeWidth={2} />
      )}
      <text x={60} y={50} textAnchor="middle" dominantBaseline="central" fill={c.numero} style={{ font: '600 20px var(--font-display, inherit)' }}>
        {n}
      </text>
    </svg>
  );
}
