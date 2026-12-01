import logoUrl from '@/assets/brand/logo.webp';

export function Logo({ width, className }: { width: number; className?: string }) {
  return (
    <img
      src={logoUrl}
      alt="Dois Corações — Restaurante e Pizzaria"
      width={width}
      height={Math.round(width / 3)}
      style={{ width, height: 'auto' }}
      className={className}
    />
  );
}
