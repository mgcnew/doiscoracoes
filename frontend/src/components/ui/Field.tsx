import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from '@/lib/cx';
import { Icon } from './Icon';

const CONTROL =
  'h-12 w-full rounded-12 border-[1.5px] border-field bg-surface px-3.5 text-16 font-normal text-ink outline-none focus:border-ink';
const INVALID = 'border-bad bg-[#FFFBFA]';

interface FieldShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor: string;
  className?: string;
  children: ReactNode;
}

/** Rótulo em cima, ajuda ou erro embaixo. Erro sempre com ícone e texto. */
export function FieldShell({ label, hint, error, htmlFor, className, children }: FieldShellProps) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-14 font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <span id={htmlFor + '-err'} className="flex items-center gap-1.5 text-13 font-medium text-bad-ink">
          <Icon name="infoAlerta" size={14} />
          {error}
        </span>
      ) : (
        hint && (
          <span id={htmlFor + '-hint'} className="text-13 text-support">
            {hint}
          </span>
        )
      )}
    </div>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  wrapperClassName?: string;
}

export function TextField({ label, hint, error, id, wrapperClassName, className, ...rest }: TextFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <input
        id={fid}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? fid + '-err' : hint ? fid + '-hint' : undefined}
        className={cx(CONTROL, !!error && INVALID, className)}
        {...rest}
      />
    </FieldShell>
  );
}

interface MoneyFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'size'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  /** "lg" = campo de destaque de caixa (56 px, borda escura). */
  size?: 'md' | 'lg';
  wrapperClassName?: string;
}

export function MoneyField({ label, hint, error, id, size = 'md', wrapperClassName, className, ...rest }: MoneyFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  const lg = size === 'lg';
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <span
        className={cx(
          'flex items-center gap-2 rounded-12 bg-surface px-3.5 focus-within:border-ink',
          lg ? 'h-14 border-2 border-ink' : 'h-12 border-[1.5px] border-field',
          !!error && INVALID,
        )}
      >
        <span className={cx('font-medium text-support', lg ? 'text-18' : 'text-16')}>R$</span>
        <input
          id={fid}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? fid + '-err' : hint ? fid + '-hint' : undefined}
          className={cx(
            'w-full min-w-0 border-0 bg-transparent p-0 text-ink outline-none',
            lg ? 'text-24 font-bold' : 'text-16',
            className,
          )}
          {...rest}
        />
      </span>
    </FieldShell>
  );
}

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  wrapperClassName?: string;
}

export function TextArea({ label, hint, error, id, rows = 2, wrapperClassName, className, ...rest }: TextAreaProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <textarea
        id={fid}
        rows={rows}
        aria-invalid={error ? true : undefined}
        className={cx(
          'w-full resize-none rounded-12 border-[1.5px] border-field bg-surface px-3.5 py-3 text-15 text-ink outline-none focus:border-ink',
          !!error && INVALID,
          className,
        )}
        {...rest}
      />
    </FieldShell>
  );
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  options: Array<{ value: string; label: string }>;
  wrapperClassName?: string;
}

export function SelectField({ label, hint, error, id, options, wrapperClassName, className, ...rest }: SelectFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <span className="relative flex">
        <select id={fid} className={cx(CONTROL, 'appearance-none pr-10', !!error && INVALID, className)} {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevronBaixo" size={18} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2" />
      </span>
    </FieldShell>
  );
}

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  wrapperClassName?: string;
}

/** Busca com lupa. O rótulo vai para leitores de tela. */
export function SearchField({ label, wrapperClassName, className, ...rest }: SearchFieldProps) {
  return (
    <span
      className={cx(
        'flex h-11 items-center gap-2.5 rounded-12 border border-line bg-surface px-3.5 text-meta focus-within:border-ink',
        wrapperClassName,
      )}
    >
      <Icon name="busca" size={18} />
      <input
        type="search"
        aria-label={label}
        className={cx('w-full min-w-0 border-0 bg-transparent text-ink outline-none placeholder:text-meta', className)}
        {...rest}
      />
    </span>
  );
}
