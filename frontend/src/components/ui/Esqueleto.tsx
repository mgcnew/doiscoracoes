import { cx } from '@/lib/cx';

/** Um bloco cinza animado, no lugar de um texto ou número que ainda está chegando. */
export function Bloco({ w = '100%', h = 14, className, redondo }: { w?: number | string; h?: number; className?: string; redondo?: boolean }) {
  return <span aria-hidden className={cx('skeleton block flex-none', redondo && 'rounded-full', className)} style={{ width: w, height: h }} />;
}

function Cartao({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('flex flex-col gap-3 rounded-18 border border-line bg-surface p-5', className)}>{children}</div>;
}

function Linhas({ n, avatar }: { n: number; avatar?: boolean }) {
  const larguras = ['62%', '48%', '70%', '54%', '66%', '44%'];
  return (
    <div className="flex flex-col">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-t border-line-3 py-3 first:border-t-0">
          {avatar && <Bloco w={36} h={36} redondo />}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Bloco w={larguras[i % larguras.length]} h={13} />
            <Bloco w="30%" h={11} />
          </div>
          <Bloco w={64} h={13} />
        </div>
      ))}
    </div>
  );
}

export type FormatoEsqueleto = 'quadro' | 'cartoes' | 'lista' | 'tabela';

/**
 * Esqueleto de uma tela inteira enquanto a primeira carga não chega, com o formato da tela de
 * verdade (no lugar de "nada cadastrado", que engana). Só aparece se a espera passar de 300 ms. Respeita quem pediu menos movimento.
 */
export function EsqueletoPagina({ formato, titulo }: { formato: FormatoEsqueleto; titulo: string }) {
  return (
    <div aria-busy="true" aria-label={`Carregando ${titulo.toLowerCase()}`} className="esqueleto-atrasado flex flex-col gap-5 px-4 pt-4 pb-24 md:px-6 md:pt-6 md:pb-10 xl:px-9">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <span className="font-display text-26 font-semibold text-ink md:text-30">{titulo}</span>
          <Bloco w={260} h={12} />
        </div>
        <Bloco w={140} h={40} className="rounded-12" />
      </div>

      {formato === 'quadro' && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
          {Array.from({ length: 4 }, (_, c) => (
            <div key={c} className="flex flex-col gap-3 rounded-18 bg-subtle p-3">
              <Bloco w="45%" h={14} />
              {Array.from({ length: 3 - (c % 2) }, (_, i) => (
                <Cartao key={i} className="gap-2 p-4">
                  <div className="flex justify-between">
                    <Bloco w={56} h={16} />
                    <Bloco w={48} h={12} />
                  </div>
                  <Bloco w="80%" h={12} />
                  <Bloco w="55%" h={12} />
                </Cartao>
              ))}
            </div>
          ))}
        </div>
      )}

      {formato === 'cartoes' && (
        <>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr))]">
            {Array.from({ length: 4 }, (_, i) => (
              <Cartao key={i} className="gap-2 p-4">
                <Bloco w="50%" h={12} />
                <Bloco w="70%" h={26} />
              </Cartao>
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Cartao>
              <Bloco w="35%" h={16} />
              <Linhas n={5} />
            </Cartao>
            <Cartao>
              <Bloco w="45%" h={16} />
              <Linhas n={4} />
            </Cartao>
          </div>
        </>
      )}

      {formato === 'lista' && (
        <div className="flex flex-col gap-5 md:flex-row md:items-start">
          <Cartao className="w-full p-3 md:w-[300px] md:flex-none">
            <Linhas n={6} avatar />
          </Cartao>
          <Cartao className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <Bloco w={52} h={52} redondo />
              <div className="flex flex-1 flex-col gap-2">
                <Bloco w="40%" h={20} />
                <Bloco w="25%" h={12} />
              </div>
            </div>
            <Linhas n={4} />
          </Cartao>
        </div>
      )}

      {formato === 'tabela' && (
        <Cartao>
          <div className="flex gap-2">
            <Bloco w={220} h={40} className="rounded-12" />
            <Bloco w={120} h={40} className="rounded-12" />
          </div>
          <Linhas n={8} />
        </Cartao>
      )}
    </div>
  );
}
