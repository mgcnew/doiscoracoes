import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { hojeDdMmAaaa, isValidDate } from '@/lib/date';
import { FieldShell } from './Field';
import { Flutuante } from './Flutuante';
import { Icon } from './Icon';

/** "dd/mm/aaaa" → número comparável (aaaammdd), ou null. */
const chave = (t: string) => (isValidDate(t) ? Number(t.slice(6, 10) + t.slice(3, 5) + t.slice(0, 2)) : null);
const doisDig = (n: number) => String(n).padStart(2, '0');
const formatar = (a: number, m: number, d: number) => `${doisDig(d)}/${doisDig(m + 1)}/${a}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = [
  ['D', 'domingo'],
  ['S', 'segunda'],
  ['T', 'terça'],
  ['Q', 'quarta'],
  ['Q', 'quinta'],
  ['S', 'sexta'],
  ['S', 'sábado'],
] as const;

/** Põe as barras enquanto a pessoa digita: "0212" → "02/12". */
function mascarar(t: string): string {
  const n = t.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4, 8)].filter(Boolean).join('/');
}

interface DateFieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  /** "dd/mm/aaaa" (pode estar incompleta enquanto a pessoa digita). */
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  /** Limites, em "dd/mm/aaaa". */
  min?: string;
  max?: string;
  disabled?: boolean;
  wrapperClassName?: string;
}

/**
 * Campo de data com o tema do sistema: digita-se "dd/mm/aaaa" ou escolhe-se no calendário
 * (no lugar do seletor de data do navegador).
 */
export function DateField({ label, hint, error, id, value, onChange, min, max, disabled, wrapperClassName }: DateFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  const ancora = useRef<HTMLSpanElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <FieldShell label={label} hint={hint} error={error} htmlFor={fid} className={wrapperClassName}>
      <span ref={ancora} className="relative flex">
        <input
          id={fid}
          value={value}
          disabled={disabled}
          inputMode="numeric"
          placeholder="dd/mm/aaaa"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange({ target: { value: mascarar(e.target.value) } })}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && e.altKey) {
              e.preventDefault();
              setAberto(true);
            }
          }}
          className={cx(
            'h-12 w-full rounded-12 border-[1.5px] bg-surface pr-12 pl-3.5 text-16 text-ink tabular-nums outline-none focus:border-ink',
            error ? 'border-bad bg-[#FFFBFA]' : 'border-field',
            'disabled:bg-subtle disabled:text-meta',
          )}
        />
        <button
          ref={botao}
          type="button"
          aria-label="Abrir calendário"
          aria-haspopup="dialog"
          aria-expanded={aberto}
          disabled={disabled}
          onClick={() => setAberto((a) => !a)}
          className={cx(
            'absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-9 border-0 bg-transparent text-body hover:bg-hover hover:text-ink',
            aberto && 'bg-hover text-ink',
          )}
        >
          <Icon name="calendario" size={18} />
        </button>
      </span>
      <Flutuante ancora={ancora} aberto={aberto} onFechar={() => setAberto(false)} largura={304}>
        <Calendario
          valor={value}
          min={min}
          max={max}
          onEscolher={(v) => {
            onChange({ target: { value: v } });
            setAberto(false);
            botao.current?.focus();
          }}
          onFechar={() => {
            setAberto(false);
            botao.current?.focus();
          }}
        />
      </Flutuante>
    </FieldShell>
  );
}

/** Calendário de um mês, com o tema do sistema. Teclado: setas, PageUp/PageDown (mês), Home/End (semana), Enter, Esc. */
export function Calendario({ valor, min, max, onEscolher, onFechar }: { valor: string; min?: string; max?: string; onEscolher: (v: string) => void; onFechar?: () => void }) {
  const hoje = hojeDdMmAaaa();
  const base = isValidDate(valor) ? valor : hoje;
  const [foco, setFoco] = useState(() => new Date(Date.UTC(Number(base.slice(6, 10)), Number(base.slice(3, 5)) - 1, Number(base.slice(0, 2)))));
  const grade = useRef<HTMLDivElement>(null);
  const [usarFoco, setUsarFoco] = useState(true);

  const ano = foco.getUTCFullYear();
  const mes = foco.getUTCMonth();
  const kMin = min ? chave(min) : null;
  const kMax = max ? chave(max) : null;
  const kValor = chave(valor);
  const kHoje = chave(hoje);
  const fora = (d: Date) => {
    const k = chave(formatar(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    return k === null || (kMin !== null && k < kMin) || (kMax !== null && k > kMax);
  };

  // Seis semanas a partir do domingo antes do dia 1.
  const primeiro = new Date(Date.UTC(ano, mes, 1));
  const inicio = new Date(primeiro.getTime() - primeiro.getUTCDay() * 86_400_000);
  const dias = Array.from({ length: 42 }, (_, i) => new Date(inicio.getTime() + i * 86_400_000));

  useEffect(() => {
    if (!usarFoco) return;
    grade.current?.querySelector<HTMLButtonElement>('[data-foco="true"]')?.focus();
  }, [foco, usarFoco]);

  const somar = (n: number) => setFoco((f) => new Date(f.getTime() + n * 86_400_000));
  const mudarMes = (n: number) =>
    setFoco((f) => {
      const alvo = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + n, 1));
      const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
      return new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth(), Math.min(f.getUTCDate(), ultimo)));
    });

  const tecla = (e: KeyboardEvent) => {
    const tratadas: Record<string, () => void> = {
      ArrowRight: () => somar(1),
      ArrowLeft: () => somar(-1),
      ArrowDown: () => somar(7),
      ArrowUp: () => somar(-7),
      PageDown: () => mudarMes(1),
      PageUp: () => mudarMes(-1),
      Home: () => somar(-foco.getUTCDay()),
      End: () => somar(6 - foco.getUTCDay()),
      Escape: () => onFechar?.(),
    };
    const acao = tratadas[e.key];
    if (acao) {
      e.preventDefault();
      // O calendário trata a tecla sozinho: Esc não fecha o modal por trás.
      e.stopPropagation();
      setUsarFoco(true);
      acao();
    }
  };

  const titulo = `${MESES[mes]} de ${ano}`;
  return (
    <div role="dialog" aria-label={`Calendário, ${titulo}`} className="flex flex-col gap-2 p-3" onKeyDown={tecla}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => {
            setUsarFoco(false);
            mudarMes(-1);
          }}
          className="flex size-9 items-center justify-center rounded-9 border-0 bg-transparent text-body hover:bg-hover hover:text-ink"
        >
          <Icon name="chevronEsquerda" size={18} />
        </button>
        <span aria-live="polite" className="text-15 font-semibold first-letter:uppercase">
          {titulo}
        </span>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => {
            setUsarFoco(false);
            mudarMes(1);
          }}
          className="flex size-9 items-center justify-center rounded-9 border-0 bg-transparent text-body hover:bg-hover hover:text-ink"
        >
          <Icon name="chevronDireita" size={18} />
        </button>
      </div>
      <div ref={grade} role="grid" aria-label={titulo} className="grid grid-cols-7 gap-0.5">
        <div role="row" className="contents">
          {SEMANA.map(([letra, nome]) => (
            <span key={nome} role="columnheader" aria-label={nome} className="flex h-7 items-center justify-center text-12 font-semibold text-meta">
              {letra}
            </span>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, s) => (
          <div key={s} role="row" className="contents">
            {dias.slice(s * 7, s * 7 + 7).map((d) => {
              const texto = formatar(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
              const k = chave(texto);
              const doMes = d.getUTCMonth() === mes;
              const escolhido = k === kValor;
              const eHoje = k === kHoje;
              const desabilitado = fora(d);
              const focado = d.getTime() === foco.getTime();
              return (
                <span key={texto} role="gridcell" className="flex">
                  <button
                    type="button"
                    tabIndex={focado ? 0 : -1}
                    data-foco={focado}
                    disabled={desabilitado}
                    aria-pressed={escolhido}
                    aria-current={eHoje ? 'date' : undefined}
                    aria-label={`${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`}
                    onClick={() => onEscolher(texto)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!desabilitado) onEscolher(texto);
                      }
                    }}
                    className={cx(
                      'flex h-9 w-full items-center justify-center rounded-9 border-0 text-14 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-focus',
                      escolhido ? 'bg-wine font-semibold text-white' : eHoje ? 'bg-wine-50 font-semibold text-wine' : 'bg-transparent hover:bg-hover',
                      !escolhido && !doMes && 'text-meta',
                      !escolhido && doMes && !eHoje && 'text-ink',
                      desabilitado && 'cursor-not-allowed text-dash line-through decoration-1 hover:bg-transparent',
                    )}
                  >
                    {d.getUTCDate()}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex justify-between border-t border-line-2 pt-2">
        <button
          type="button"
          disabled={(kMin !== null && kHoje !== null && kHoje < kMin) || (kMax !== null && kHoje !== null && kHoje > kMax)}
          onClick={() => onEscolher(hoje)}
          className="h-9 rounded-9 border-0 bg-transparent px-2.5 text-14 font-semibold text-wine hover:bg-wine-50 disabled:text-meta disabled:hover:bg-transparent"
        >
          Hoje
        </button>
        {onFechar && (
          <button type="button" onClick={onFechar} className="h-9 rounded-9 border-0 bg-transparent px-2.5 text-14 font-medium text-body hover:bg-hover">
            Fechar
          </button>
        )}
      </div>
    </div>
  );
}
