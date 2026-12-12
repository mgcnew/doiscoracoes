import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { setasNoGrupo } from '@/lib/atalhos';
import { Icon } from './Icon';
import type { IconName } from './icons';

export interface Option<T extends string> {
  value: T;
  label: ReactNode;
}

interface SegmentedProps<T extends string> {
  label: string;
  options: Array<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Seletor de período em trilho cinza (desktop). */
export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} onKeyDown={setasNoGrupo} className={cx('flex max-w-full gap-0.5 rounded-12 bg-track p-1', className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cx(
              // Sem espaço (celular estreito), o texto quebra em duas linhas em vez de estourar a tela.
              'min-h-9 min-w-0 rounded-9 border-0 px-3 py-1 text-center text-14 leading-tight text-balance sm:px-3.5',
              on ? 'bg-surface font-semibold text-ink shadow-seg' : 'bg-transparent font-medium text-body',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

interface ChipsProps<T extends string> {
  label: string;
  options: Array<Option<T> & { count?: number }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
  scroll?: boolean;
  /** Elemento extra ao fim da fila (ex.: botão "Datas"). */
  trailing?: ReactNode;
}

/** Filtros em pílula: ativo escuro, demais com contorno. */
export function Chips<T extends string>({ label, options, value, onChange, className, size = 'sm', scroll, trailing }: ChipsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      onKeyDown={setasNoGrupo}
      className={cx('flex gap-2', scroll ? 'no-scrollbar -mx-4 overflow-x-auto px-4 py-0.5' : 'flex-wrap', className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex flex-none items-center gap-1.5 rounded-full border text-14 whitespace-nowrap',
              size === 'sm' ? 'h-9 px-3.5' : 'h-10 px-4',
              on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink',
            )}
          >
            {o.label}
            {o.count !== undefined && <span className={cx('text-13', on ? 'text-white/80' : 'text-meta')}>{o.count}</span>}
          </button>
        );
      })}
      {trailing}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        // ::before amplia a área de toque para 44 px sem mudar o desenho do design.
        "relative h-[30px] w-[52px] flex-none rounded-[15px] border-0 transition-colors disabled:opacity-50 before:absolute before:-inset-[7px] before:content-['']",
        checked ? 'bg-ok' : 'bg-[#CFC6C3]',
      )}
    >
      <span
        className={cx('absolute top-[3px] size-6 rounded-full bg-white transition-[left]', checked ? 'left-[25px]' : 'left-[3px]')}
      />
    </button>
  );
}

interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  size?: 'sm' | 'md';
}

/** Quantidade com − e +, áreas de toque de 44 px. */
export function Stepper({ value, onChange, min = 0, max = 999, label, size = 'md' }: StepperProps) {
  const h = size === 'md' ? 'h-11 w-12' : 'h-10 w-10';
  return (
    <span role="group" aria-label={label} className="inline-flex items-center rounded-12 border-[1.5px] border-field bg-surface">
      <button
        type="button"
        aria-label={'Diminuir ' + label}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className={cx(h, 'flex items-center justify-center border-0 bg-transparent text-ink disabled:text-dash')}
      >
        <Icon name="menos" size={18} />
      </button>
      <span aria-live="polite" className="min-w-10 text-center text-17 font-bold">
        {value}
      </span>
      <button
        type="button"
        aria-label={'Aumentar ' + label}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className={cx(h, 'flex items-center justify-center border-0 bg-transparent text-ink disabled:text-dash')}
      >
        <Icon name="novo" size={18} />
      </button>
    </span>
  );
}

interface CheckProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
}

export function Checkbox({ checked, onChange, children, className }: CheckProps) {
  return (
    <label className={cx('flex min-h-11 cursor-pointer items-center gap-2.5', className)}>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className={cx(
          'flex size-[22px] flex-none items-center justify-center rounded-6 peer-focus-visible:outline-2 peer-focus-visible:outline-focus',
          checked ? 'bg-wine text-white' : 'border-[1.5px] border-dash bg-surface',
        )}
      >
        {checked && <Icon name="ok" size={14} strokeWidth={3} />}
      </span>
      {children}
    </label>
  );
}

interface RadioProps {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
  className?: string;
}

export function Radio({ name, checked, onChange, children, className }: RadioProps) {
  return (
    <label className={cx('flex min-h-11 cursor-pointer items-center gap-2.5', className)}>
      <input type="radio" name={name} className="peer sr-only" checked={checked} onChange={onChange} />
      <span
        aria-hidden
        className={cx(
          'size-[22px] flex-none rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-focus',
          checked ? 'border-[6px] border-wine' : 'border-[1.5px] border-dash',
        )}
      />
      {children}
    </label>
  );
}

export interface PayOption<T extends string> {
  value: T;
  label: string;
  icon: IconName;
}

interface PayPickerProps<T extends string> {
  label: string;
  options: Array<PayOption<T>>;
  value: T | null;
  onChange: (value: T) => void;
  columns?: 2 | 3 | 4 | 5 | 6;
  height?: number;
}

/** Forma de pagamento em botões grandes com ícone. */
export function PayPicker<T extends string>({ label, options, value, onChange, columns = 3, height = 68 }: PayPickerProps<T>) {
  const cols = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-3 sm:grid-cols-6' }[columns];
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={setasNoGrupo} className={cx('grid gap-2', cols)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            style={{ minHeight: height }}
            className={cx(
              'flex flex-col items-center justify-center gap-1 rounded-12 px-1 text-14 font-semibold',
              on ? 'border-2 border-wine bg-[#FBF3F3] text-wine' : 'border-[1.5px] border-line bg-surface text-ink',
            )}
          >
            <Icon name={o.icon} size={20} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
