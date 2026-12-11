import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Checkbox, ErrorState, Icon, LoadingRows, SearchField, SelectField, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { nomeDoCampo, type FiltrosLog, type PeriodoRel, type RegistroLog } from '@/domain/relatorios';
import { brl } from '@/lib/format';
import { downloadText } from '@/lib/download';
import { cx } from '@/lib/cx';

const FUSO = 'America/Sao_Paulo';
const quando = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(', ', ' ').replace(':', 'h');

/** Um valor do antes e depois, legível: centavos em reais, sim e não, vazio como traço. */
function valor(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number' && /centavos$/.test(campo)) return brl(v / 100);
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

const linhaDoLog = (r: RegistroLog) => `${r.autor} ${r.texto}${r.alvo ? ` ${r.alvo}` : ''}`;

/**
 * LOG-001: a aba Logs, só dos proprietários: cada alteração do sistema, com filtros por pessoa,
 * assunto, busca e "só com motivo ou autorização", 50 por página. Tocar abre o que mudou.
 */
export function LogsDoPeriodo({ periodo }: { periodo: PeriodoRel }) {
  const toast = useToast();
  const [pessoa, setPessoa] = useState('');
  const [assunto, setAssunto] = useState('');
  const [busca, setBusca] = useState('');
  // A busca vai ao servidor um pouco depois de parar de digitar.
  const [buscaFeita, setBuscaFeita] = useState('');
  const [comMotivo, setComMotivo] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [aberto, setAberto] = useState<number | null>(null);
  const [baixando, setBaixando] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setBuscaFeita(busca);
      setPagina(1);
    }, 400);
    return () => clearTimeout(t);
  }, [busca]);
  // Mudou um filtro: volta à primeira página (o período novo recria a aba inteira).
  const filtrar = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPagina(1);
  };

  const filtros: FiltrosLog = { periodo, pessoa: pessoa || undefined, assunto: assunto || undefined, busca: buscaFeita || undefined, comMotivo, pagina };
  const chave = JSON.stringify(filtros);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `chave` resume os filtros
  const load = useCallback(() => services.relatorios.logs(filtros), [chave]);
  const res = useResource(load);

  const baixar = async () => {
    setBaixando(true);
    try {
      const todos: RegistroLog[] = [];
      // Até 40 páginas (2.000 registros) por planilha.
      for (let p = 1; p <= 40; p++) {
        const r = await services.relatorios.logs({ ...filtros, pagina: p });
        todos.push(...r.registros);
        if (p * r.porPagina >= r.total) break;
      }
      const esc = (t: string) => `"${t.replace(/"/g, '""')}"`;
      const linhas = [['Quando', 'Quem', 'O que fez', 'Motivo', 'Autorizado por', 'Mudanças'].join(';')];
      for (const r of todos)
        linhas.push([quando(r.em), r.autor, linhaDoLog(r).slice(r.autor.length + 1), r.motivo ?? '', r.autorizador ?? '', r.mudancas.map((m) => `${nomeDoCampo(m.campo)}: ${valor(m.campo, m.antes)} → ${valor(m.campo, m.depois)}`).join(', ')].map(esc).join(';'));
      downloadText(`logs-${periodo.de}-a-${periodo.ate}.csv`, '﻿' + linhas.join('\r\n'));
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível baixar os logs.' });
    } finally {
      setBaixando(false);
    }
  };

  const d = res.data;
  const de = d ? (d.pagina - 1) * d.porPagina + 1 : 0;
  const ate = d ? Math.min(d.pagina * d.porPagina, d.total) : 0;
  const paginas = d ? Math.max(1, Math.ceil(d.total / d.porPagina)) : 1;

  return (
    <Card as="section" aria-labelledby="lg-t" className="flex flex-col gap-3 px-4 py-[18px] md:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="lg-t" className="m-0 text-16 font-semibold">
            Logs do sistema
          </h2>
          <p className="m-0 text-13 text-support">Cada alteração feita no sistema, por quem for. Ninguém edita nem apaga estes registros. Toque num registro para ver o que mudou.</p>
        </div>
        <Button size="sm" icon="baixar" loading={baixando} disabled={!d?.total} onClick={() => void baixar()} className="print:hidden">
          Baixar planilha
        </Button>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(220px,2fr)_repeat(2,minmax(160px,1fr))] print:hidden">
        <SearchField label="Buscar nos logs" placeholder="Número do pedido, produto ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} wrapperClassName="self-end" />
        <SelectField label="Quem fez" value={pessoa} onChange={(e) => filtrar(setPessoa)(e.target.value)} options={[{ value: '', label: 'Todos' }, ...(d?.pessoas ?? []).map((p) => ({ value: p.id, label: p.nome }))]} />
        <SelectField
          label="Assunto"
          value={assunto}
          onChange={(e) => filtrar(setAssunto)(e.target.value)}
          options={[{ value: '', label: 'Todos (sem as entradas)' }, ...(d?.assuntos ?? []).map((a) => ({ value: a.id, label: a.nome }))]}
        />
      </div>
      <Checkbox checked={comMotivo} onChange={filtrar(setComMotivo)} className="print:hidden">
        Só com motivo ou autorização (cancelamentos, descontos, exceções)
      </Checkbox>

      {res.status === 'loading' && !d && <LoadingRows rows={6} />}
      {res.status === 'error' && <ErrorState title="Os logs não carregaram" onRetry={res.reload} />}
      {d && (
        <>
          <ul aria-label="Registros" className="m-0 list-none p-0">
            {d.registros.length === 0 && <li className="border-t border-line-3 py-6 text-center text-14 text-meta">Nenhum registro com estes filtros.</li>}
            {d.registros.map((r) => {
              const aqui = aberto === r.id;
              return (
                <li key={r.id} className="border-t border-line-3">
                  <button
                    type="button"
                    aria-expanded={aqui}
                    onClick={() => setAberto(aqui ? null : r.id)}
                    className="grid w-full grid-cols-[1fr_20px] items-start gap-x-3 gap-y-0.5 border-0 bg-transparent px-1 py-2.5 text-left text-14 text-ink hover:bg-subtle md:grid-cols-[96px_1fr_20px]"
                  >
                    <span className="text-13 text-meta tabular-nums md:text-14 md:text-body">{quando(r.em)}</span>
                    <Icon name="chevronBaixo" size={18} className={cx('row-span-2 self-center text-meta md:order-3 md:row-span-1', aqui && 'rotate-180')} />
                    <span className="min-w-0 md:order-2">
                      <strong className="font-semibold">{r.autor}</strong> {r.texto}
                      {r.alvo && <strong className="font-semibold"> {r.alvo}</strong>}
                      {r.motivo && <span className="text-support"> · {r.motivo}</span>}
                      {r.autorizador && <span className="text-support"> · autorizado por {r.autorizador}</span>}
                    </span>
                  </button>
                  {aqui && (
                    <div className="mb-3 flex flex-col gap-1.5 rounded-12 bg-subtle px-3 py-2.5 text-14">
                      {r.mudancas.length > 0 ? (
                        <table className="w-full border-collapse text-14">
                          <thead>
                            <tr>
                              {['Campo', 'Antes', 'Depois'].map((h) => (
                                <th key={h} scope="col" className="border-b border-line-2 px-1.5 py-1 text-left text-13 font-semibold text-meta">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {r.mudancas.map((m) => (
                              <tr key={m.campo}>
                                <td className="border-b border-line-3 px-1.5 py-1 font-semibold">{nomeDoCampo(m.campo)}</td>
                                <td className="border-b border-line-3 px-1.5 py-1 break-all text-body">{valor(m.campo, m.antes)}</td>
                                <td className="border-b border-line-3 px-1.5 py-1 break-all">{valor(m.campo, m.depois)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <span className="text-13 text-support">Sem campos de antes e depois para comparar.</span>
                      )}
                      <details className="text-13">
                        <summary className="cursor-pointer font-semibold text-wine">Ver os dados completos</summary>
                        <pre className="m-0 mt-1 max-h-60 overflow-auto rounded-9 bg-surface p-2 text-12 whitespace-pre-wrap break-all">{JSON.stringify({ antes: r.antes, depois: r.depois }, null, 2)}</pre>
                      </details>
                      <span className="text-12 text-meta">Registro nº {r.id} · ação {r.acao}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <nav aria-label="Páginas dos logs" className="flex flex-wrap items-center justify-between gap-2 border-t border-line-2 pt-3 print:hidden">
            <span className="text-13 text-support tabular-nums">{d.total ? `Mostrando ${de} a ${ate} de ${d.total.toLocaleString('pt-BR')}` : 'Nenhum registro'}</span>
            <span className="flex items-center gap-2">
              <Button size="sm" disabled={d.pagina <= 1} onClick={() => setPagina(d.pagina - 1)}>
                Anterior
              </Button>
              <span className="text-13 text-body tabular-nums">
                Página {d.pagina} de {paginas}
              </span>
              <Button size="sm" disabled={d.pagina >= paginas} onClick={() => setPagina(d.pagina + 1)}>
                Próxima
              </Button>
            </span>
          </nav>
        </>
      )}
    </Card>
  );
}
