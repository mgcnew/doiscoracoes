import { useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { FieldShell } from './Field';
import { Flutuante } from './Flutuante';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface ComboFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'list'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  value: string;
  /** Sugestões: a pessoa pode escolher uma ou digitar outra coisa. */
  sugestoes: string[];
  wrapperClassName?: string;
}

/**
 * Texto livre com sugestões no tema do sistema (no lugar do datalist do navegador).
 * Setas para percorrer, Enter para escolher, Esc para fechar.
 */
export function ComboField({ label, hint, error, id, value, sugestoes, onChange, wrapperClassName, className, onKeyDown, onFocus, ...rest }: ComboFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  const lid = `${fid}-sugestoes`;
  const input = useRef<HTMLInputElement>(null);
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(-1);

  const alvo = semAcento(value.trim());
  const filtradas = sugestoes.filter((s) => semAcento(s).includes(alvo) && semAcento(s) !== alvo).slice(0, 8);
  const mostrar = aberta && filtradas.length > 0;

  const escolher = (s: string) => {
    // Mesmo formato do evento do input, para as telas lerem `e.target.value`.
    onChange?.({ target: { value: s } } as never);
    setAberta(false);
    setAtivo(-1);
  };

  const tecla = (e: KeyboardEvent<HTMLInputElement>) => {
    if (mostrar && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setAtivo((a) => (e.key === 'ArrowDown' ? Math.min(filtradas.length - 1, a + 1) : Math.max(-1, a - 1)));
    } else if (mostrar && e.key === 'Enter' && ativo >= 0) {
      e.preventDefault();
      escolher(filtradas[ativo] ?? value);
    } else if (mostrar && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setAberta(false);
    } else if (!aberta && e.key === 'ArrowDown') {
      setAberta(true);
    }
    onKeyDown?.(e);
  };

  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <input
        ref={input}
        id={fid}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={mostrar}
        aria-controls={lid}
        aria-activedescendant={mostrar && ativo >= 0 ? `${lid}-${ativo}` : undefined}
        aria-invalid={error ? true : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange?.(e);
          setAberta(true);
          setAtivo(-1);
        }}
        onFocus={(e) => {
          setAberta(true);
          onFocus?.(e);
        }}
        onBlur={() => setAberta(false)}
        onKeyDown={tecla}
        className={cx(
          'h-12 w-full rounded-12 border-[1.5px] bg-surface px-3.5 text-16 font-normal text-ink outline-none focus:border-ink',
          error ? 'border-bad bg-[#FFFBFA]' : 'border-field',
          className,
        )}
        {...rest}
      />
      <Flutuante ancora={input} aberto={mostrar} onFechar={() => setAberta(false)}>
        <ul id={lid} role="listbox" className="m-0 max-h-[min(300px,45dvh)] list-none overflow-y-auto p-1.5">
          {filtradas.map((s, i) => (
            <li
              key={s}
              id={`${lid}-${i}`}
              role="option"
              aria-selected={i === ativo}
              // Antes do blur do campo, para o clique valer.
              onPointerDown={(e) => {
                e.preventDefault();
                escolher(s);
              }}
              onPointerMove={() => setAtivo(i)}
              className={cx('flex min-h-10 cursor-pointer items-center rounded-9 px-3 py-2 text-15 text-ink', i === ativo && 'bg-hover')}
            >
              {s}
            </li>
          ))}
        </ul>
      </Flutuante>
    </FieldShell>
  );
}
