import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/ui';
import { combina } from '@/lib/busca';
import { cx } from '@/lib/cx';
import { brl } from '@/lib/format';

export interface OpcaoComPreco {
  id: string;
  nome: string;
  preco: number;
}

/**
 * Borda e adicionais no painel da pizza: um campo que sugere enquanto a pessoa digita, em vez
 * de todas as opções de uma vez. O escolhido vira uma etiqueta com o preço e o ✕ para tirar.
 * `max` 1 (borda): escolher outra troca. A lista abre logo abaixo, dentro do painel, para não
 * ser cortada pela rolagem da folha.
 */
export function EscolherComBusca({
  rotulo,
  placeholder,
  opcoes,
  escolhidos,
  max,
  onMudar,
}: {
  rotulo: string;
  placeholder: string;
  opcoes: OpcaoComPreco[];
  escolhidos: string[];
  max?: number;
  onMudar: (ids: string[]) => void;
}) {
  const id = useId();
  const lista = `${id}-lista`;
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);

  const filtradas = opcoes.filter((o) => combina(o.nome, texto));
  const umSo = max === 1;
  const selecionadas = opcoes.filter((o) => escolhidos.includes(o.id));

  const escolher = (o: OpcaoComPreco) => {
    const ja = escolhidos.includes(o.id);
    onMudar(ja ? escolhidos.filter((x) => x !== o.id) : umSo ? [o.id] : [...escolhidos, o.id]);
    setTexto('');
    setAtivo(0);
    // Borda: escolheu, fecha. Adicionais: continua aberto para marcar outro.
    if (umSo) {
      setAberta(false);
      campo.current?.blur();
    }
  };

  const tecla = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAberta(true);
      setAtivo((a) => (e.key === 'ArrowDown' ? Math.min(filtradas.length - 1, a + 1) : Math.max(0, a - 1)));
    } else if (e.key === 'Enter' && aberta && filtradas[ativo]) {
      e.preventDefault();
      escolher(filtradas[ativo]);
    } else if (e.key === 'Escape' && aberta) {
      // Fecha a lista sem fechar o painel.
      e.preventDefault();
      e.stopPropagation();
      setAberta(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {selecionadas.length > 0 && (
        <ul aria-label={`${rotulo} escolhidos`} className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {selecionadas.map((o) => (
            <li key={o.id} className="flex items-center gap-1 rounded-full bg-wine-50 py-1 pr-1 pl-3 text-14 font-semibold text-wine">
              {o.nome}
              <span className="font-medium">{o.preco ? `+ ${brl(o.preco)}` : 'Inclusa'}</span>
              <button type="button" aria-label={`Tirar ${o.nome}`} onClick={() => onMudar(escolhidos.filter((x) => x !== o.id))} className="flex size-8 items-center justify-center rounded-full border-0 bg-transparent text-wine hover:bg-white/60">
                <Icon name="fechar" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Icon name="busca" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-meta" />
        <input
          ref={campo}
          role="combobox"
          aria-label={rotulo}
          aria-expanded={aberta}
          aria-controls={lista}
          aria-autocomplete="list"
          aria-activedescendant={aberta && filtradas[ativo] ? `${id}-${filtradas[ativo].id}` : undefined}
          value={texto}
          placeholder={placeholder}
          onChange={(e) => {
            setTexto(e.target.value);
            setAberta(true);
            setAtivo(0);
          }}
          onFocus={() => setAberta(true)}
          onBlur={() => setAberta(false)}
          onKeyDown={tecla}
          className="h-12 w-full rounded-12 border-[1.5px] border-field bg-surface pr-3 pl-10 text-16 text-ink outline-none placeholder:text-meta focus:border-ink"
        />
      </div>
      {aberta && (
        <ul id={lista} role="listbox" aria-label={rotulo} aria-multiselectable={!umSo} className="animate-dc-flutuante m-0 flex max-h-[232px] list-none flex-col overflow-y-auto rounded-12 border border-line bg-surface p-1 shadow-pop">
          {filtradas.length === 0 && <li className="px-3 py-2.5 text-14 text-meta">Nada com "{texto}".</li>}
          {filtradas.map((o, i) => {
            const marcada = escolhidos.includes(o.id);
            return (
              <li
                key={o.id}
                id={`${id}-${o.id}`}
                role="option"
                aria-selected={marcada}
                // mousedown: escolhe antes de o campo perder o foco e fechar a lista.
                onMouseDown={(e) => {
                  e.preventDefault();
                  escolher(o);
                }}
                onMouseEnter={() => setAtivo(i)}
                className={cx('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-10 px-3', i === ativo && 'bg-hover')}
              >
                <span className={cx('flex size-5 flex-none items-center justify-center', umSo ? 'rounded-full' : 'rounded-6', marcada ? 'bg-wine text-white' : 'border-[1.5px] border-dash')}>
                  {marcada && <Icon name="ok" size={12} strokeWidth={3} />}
                </span>
                <span className="flex-1 font-semibold">{o.nome}</span>
                <span className="text-14 text-body">{o.preco ? `+ ${brl(o.preco)}` : 'Inclusa'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
