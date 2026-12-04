import type { ReactNode } from 'react';
import { SelectField } from './SelectField';

/**
 * Filtro em pílulas no desktop e, no celular, uma lista suspensa: a tela fica mais limpa e o
 * filtro ocupa uma linha só. `children` são as pílulas de cada tela (aparecem a partir de md).
 */
export function FiltroResponsivo<T extends string>({
  label,
  options,
  value,
  onChange,
  children,
  className,
}: {
  label: string;
  options: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <>
      <div className="hidden md:block">{children}</div>
      <SelectField
        label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        options={options.map((o) => ({ value: o.value, label: o.count !== undefined ? `${o.label} (${o.count})` : o.label }))}
        wrapperClassName={['md:hidden', className].filter(Boolean).join(' ')}
      />
    </>
  );
}
