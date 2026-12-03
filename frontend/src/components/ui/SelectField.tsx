import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { FieldShell } from './Field';
import { Flutuante } from './Flutuante';
import { Icon } from './Icon';

export interface OpcaoLista {
  value: string;
  label: string;
  /** Desenho à esquerda do texto (ex.: o selo do banco). */
  icone?: ReactNode;
}

interface SelectFieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  options: OpcaoLista[];
  value: string;
  /** Mesmo formato do select nativo, para as telas lerem `e.target.value`. */
  onChange: (e: { target: { value: string } }) => void;
  disabled?: boolean;
  /** Texto quando nenhuma opção está escolhida; sem ele, aparece a primeira opção, como no select nativo. */
  placeholder?: string;
  wrapperClassName?: string;
  className?: string;
  'aria-label'?: string;
}

/**
 * Lista suspensa com o tema do sistema (no lugar do select do navegador).
 * Teclado: setas, Home/End, Enter ou espaço para escolher, Esc para fechar, letras para pular.
 */
export function SelectField({ label, hint, error, id, options, value, onChange, disabled, placeholder, wrapperClassName, className, ...aria }: SelectFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  const lista = `${fid}-lista`;
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <ListaSuspensa
        id={fid}
        listaId={lista}
        options={options}
        value={value}
        onChange={(v) => onChange({ target: { value: v } })}
        disabled={disabled}
        placeholder={placeholder}
        invalido={!!error}
        className={className}
        aria-label={aria['aria-label']}
      />
    </FieldShell>
  );
}

/** A lista em si, sem rótulo: também serve em tabelas (ex.: ligar item da nota ao estoque). */
export function ListaSuspensa({
  id,
  listaId,
  options,
  value,
  onChange,
  disabled,
  placeholder,
  invalido,
  compacta,
  className,
  'aria-label': ariaLabel,
}: {
  id?: string;
  listaId?: string;
  options: OpcaoLista[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  invalido?: boolean;
  /** Altura menor, para tabelas. */
  compacta?: boolean;
  className?: string;
  'aria-label'?: string;
}) {
  const auto = useId();
  const lid = listaId ?? `${auto}-lista`;
  const botao = useRef<HTMLButtonElement>(null);
  const ul = useRef<HTMLUListElement>(null);
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const busca = useRef({ texto: '', ate: 0 });
  // Como o select nativo: sem placeholder e sem valor que case, mostra a primeira opção (as telas contam com isso).
  const atual = options.find((o) => o.value === value) ?? (placeholder === undefined ? options[0] : undefined);

  const abrir = () => {
    if (disabled) return;
    setAtivo(Math.max(0, options.findIndex((o) => o.value === atual?.value)));
    setAberta(true);
    requestAnimationFrame(() => ul.current?.focus());
  };
  const fechar = (devolverFoco = true) => {
    setAberta(false);
    if (devolverFoco) botao.current?.focus();
  };
  const escolher = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    fechar();
  };

  // Ao digitar letras, vai para a primeira opção que começa com elas.
  const pular = (tecla: string, agora: number) => {
    busca.current = { texto: (agora < busca.current.ate ? busca.current.texto : '') + tecla.toLowerCase(), ate: agora + 700 };
    const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const i = options.findIndex((o) => semAcento(o.label).startsWith(semAcento(busca.current.texto)));
    if (i >= 0) {
      setAtivo(i);
      document.getElementById(`${lid}-${i}`)?.scrollIntoView({ block: 'nearest' });
    }
  };

  const teclaBotao = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      abrir();
    }
  };

  const teclaLista = (e: KeyboardEvent) => {
    const mover = (i: number) => {
      const n = Math.min(options.length - 1, Math.max(0, i));
      setAtivo(n);
      document.getElementById(`${lid}-${n}`)?.scrollIntoView({ block: 'nearest' });
    };
    const tratadas: Record<string, () => void> = {
      ArrowDown: () => mover(ativo + 1),
      ArrowUp: () => mover(ativo - 1),
      Home: () => mover(0),
      End: () => mover(options.length - 1),
      PageDown: () => mover(ativo + 6),
      PageUp: () => mover(ativo - 6),
      Enter: () => escolher(ativo),
      ' ': () => escolher(ativo),
      Escape: () => fechar(),
      Tab: () => fechar(),
    };
    const acao = tratadas[e.key];
    if (acao) {
      // A lista trata a tecla sozinha: Esc não fecha o modal por trás.
      e.preventDefault();
      e.stopPropagation();
      acao();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      pular(e.key, e.timeStamp);
    }
  };

  return (
    <>
      <button
        ref={botao}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={aberta}
        aria-controls={lid}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (aberta ? fechar() : abrir())}
        onKeyDown={teclaBotao}
        className={cx(
          'flex w-full items-center gap-2 rounded-12 border-[1.5px] bg-surface pr-3 pl-3.5 text-left font-normal text-ink outline-none',
          compacta ? 'h-10 rounded-10 border text-14' : 'h-12 text-16',
          invalido ? 'border-bad bg-[#FFFBFA]' : aberta ? 'border-ink' : 'border-field focus-visible:border-ink',
          'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-meta',
          className,
        )}
      >
        {atual?.icone && <span className="flex flex-none">{atual.icone}</span>}
        <span className={cx('min-w-0 flex-1 truncate', !atual && 'text-meta')}>{atual?.label ?? placeholder ?? 'Escolha'}</span>
        <Icon name="chevronBaixo" size={18} className={cx('flex-none text-body transition-transform duration-150', aberta && 'rotate-180')} />
      </button>
      <Flutuante ancora={botao} aberto={aberta} onFechar={() => fechar(false)} largura={compacta ? 240 : 'ancora'}>
        <ul
          ref={ul}
          id={lid}
          role="listbox"
          tabIndex={-1}
          aria-activedescendant={options[ativo] ? `${lid}-${ativo}` : undefined}
          onKeyDown={teclaLista}
          className="m-0 max-h-[min(320px,50dvh)] list-none overflow-y-auto overscroll-contain p-1.5 outline-none"
        >
          {options.length === 0 && <li className="px-3 py-2.5 text-14 text-meta">Nenhuma opção.</li>}
          {options.map((o, i) => {
            const escolhida = o.value === atual?.value;
            return (
              <li
                key={o.value}
                id={`${lid}-${i}`}
                role="option"
                aria-selected={escolhida}
                onPointerMove={() => setAtivo(i)}
                onClick={() => escolher(i)}
                className={cx(
                  'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-9 px-3 py-2 text-15',
                  i === ativo ? 'bg-hover' : '',
                  escolhida ? 'font-semibold text-wine' : 'text-ink',
                )}
              >
                {o.icone && <span className="flex flex-none">{o.icone}</span>}
                <span className="min-w-0 flex-1">{o.label}</span>
                {escolhida && <Icon name="ok" size={16} className="flex-none" />}
              </li>
            );
          })}
        </ul>
      </Flutuante>
    </>
  );
}
