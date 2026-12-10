import { Icon } from '@/components/ui';
import { LISTA_DE_SONS, tocarAviso } from '@/lib/som';

/**
 * AVI-003: no menu da pessoa, ouvir o som de cada aviso, para a equipe aprender antes do turno.
 * Fecha recolhido para não alongar o menu.
 */
export function SonsDosAvisos() {
  return (
    <details className="group rounded-12 border border-line bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 font-semibold [&::-webkit-details-marker]:hidden">
        <Icon name="sino" size={18} />
        <span className="flex-1">Sons dos avisos</span>
        <Icon name="chevronDireita" size={18} className="text-icon transition-transform group-open:rotate-90" />
      </summary>
      <div className="flex flex-col border-t border-line-3 px-3 pt-1 pb-2">
        <span className="py-1.5 text-13 text-body">Cada aviso tem o seu som, com o sistema aberto. Com o celular bloqueado, toca o som do aparelho e muda só a vibração.</span>
        <ul className="m-0 flex list-none flex-col p-0">
          {LISTA_DE_SONS.map((s) => (
            <li key={s.id} className="flex items-center gap-3 border-t border-line-3 py-2 first:border-t-0">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-14 font-semibold">{s.nome}</span>
                <span className="text-13 text-support">{s.descricao}</span>
              </span>
              <button
                type="button"
                onClick={() => tocarAviso(s.id)}
                aria-label={`Ouvir o som: ${s.nome}`}
                className="flex h-9 items-center gap-1.5 rounded-10 border border-field bg-surface px-3 text-14 font-semibold text-ink hover:bg-hover"
              >
                <Icon name="play" size={14} />
                Ouvir
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
