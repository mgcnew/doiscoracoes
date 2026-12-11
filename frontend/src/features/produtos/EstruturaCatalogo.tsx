import { useCallback, useState } from 'react';
import { Button, Card, Checkbox, ErrorState, IconButton, Modal, MoneyField, Segmented, Switch, TextField, useToast } from '@/components/ui';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { ehCategoriaDePizza, resumoPrecos, type CategoriaAdm, type ComplementoAdm, type EstruturaCatalogo, type TamanhoAdm } from '@/domain/produtos';
import { brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');

/**
 * Estrutura do catálogo pela tela (pendência da etapa 5): categorias, tamanhos, bordas e adicionais.
 * Antes só dava para cadastrar pela API; agora a equipe monta o cardápio da virada daqui.
 */
export function EstruturaCatalogoAba({ aba }: { aba: 'estrutura' | 'complementos' }) {
  const load = useCallback(() => services.produtos.estrutura(), []);
  const res = useResource(load);
  if (res.status === 'loading') return <EsqueletoPagina formato="tabela" titulo={aba === 'estrutura' ? 'Categorias e tamanhos' : 'Bordas e adicionais'} />;
  if (res.status === 'error') return <ErrorState title="Não foi possível carregar o catálogo" onRetry={res.reload} />;
  return aba === 'estrutura' ? <CategoriasETamanhos e={res.data} recarregar={res.reload} /> : <Complementos e={res.data} recarregar={res.reload} />;
}

function useAcao(recarregar: () => void) {
  const toast = useToast();
  return async (acao: () => Promise<void>, ok?: string) => {
    try {
      await acao();
      recarregar();
      if (ok) toast.show({ message: ok });
    } catch (e) {
      toast.show({ message: msg(e) });
    }
  };
}

function CategoriasETamanhos({ e, recarregar }: { e: EstruturaCatalogo; recarregar: () => void }) {
  const fazer = useAcao(recarregar);
  // CAT-001: a categoria cujos tamanhos estão sendo escolhidos.
  const [escolhendo, setEscolhendo] = useState<CategoriaAdm | null>(null);
  const nomesDosTamanhos = (c: CategoriaAdm) =>
    e.tamanhos
      .filter((t) => c.tamanhos.includes(t.id))
      .map((t) => t.nome)
      .join(', ');
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Lista
        titulo="Categorias"
        ajuda="A ordem é a do cardápio e do Novo pedido."
        itens={e.categorias}
        detalhe={(c) => `${c.produtos} ${c.produtos === 1 ? 'produto' : 'produtos'} · ${c.tamanhos.length ? nomesDosTamanhos(c) : 'sem tamanhos'}`}
        extra={(c) =>
          c.ativo && (
            <Button size="sm" onClick={() => setEscolhendo(c)} aria-label={`Tamanhos de ${c.nome}`}>
              Tamanhos
            </Button>
          )
        }
        onRenomear={(c, nome) => fazer(() => services.produtos.alterarCategoria(c.id, { nome }), 'Categoria renomeada.')}
        onMover={(c, ordem) => fazer(() => services.produtos.alterarCategoria(c.id, { ordem }))}
        onAtivo={(c, ativo) => fazer(() => services.produtos.alterarCategoria(c.id, { ativo }), ativo ? `${c.nome} voltou ao cardápio.` : `${c.nome} saiu do cardápio.`)}
        novo={{ rotulo: 'Nova categoria', exemplo: 'Ex.: Sobremesas', criar: (nome) => fazer(() => services.produtos.criarCategoria(nome), 'Categoria criada.') }}
      />
      <Lista
        titulo="Tamanhos"
        ajuda="Cada categoria escolhe os seus: Broto e Tradicional nas pizzas, Individual e Reforçada no almoço, Lata e Garrafa nas bebidas. Fatias, só na pizza."
        itens={e.tamanhos}
        detalhe={(t) => `${t.fatias ? `${t.fatias} fatias, ` : ''}${t.produtos} ${t.produtos === 1 ? 'produto' : 'produtos'}`}
        onRenomear={(t, nome) => fazer(() => services.produtos.alterarTamanho(t.id, { nome }), 'Tamanho renomeado.')}
        onMover={(t, ordem) => fazer(() => services.produtos.alterarTamanho(t.id, { ordem }))}
        onAtivo={(t, ativo) => fazer(() => services.produtos.alterarTamanho(t.id, { ativo }), ativo ? `${t.nome} voltou.` : `${t.nome} desativado.`)}
        // Fatias, só nos tamanhos de pizza (CAT-001).
        extra={(t) =>
          e.categorias.some((c) => ehCategoriaDePizza(c.nome) && c.tamanhos.includes(t.id)) && (
            <Fatias t={t} onSalvar={(fatias) => fazer(() => services.produtos.alterarTamanho(t.id, { fatias }), 'Fatias salvas.')} />
          )
        }
        novo={{ rotulo: 'Novo tamanho', exemplo: 'Ex.: Gigante, Caixa 1 L', criar: (nome) => fazer(() => services.produtos.criarTamanho(nome, null), 'Tamanho criado. Ligue nas categorias em "Tamanhos".') }}
      />
      {escolhendo && (
        <TamanhosDaCategoria
          categoria={escolhendo}
          tamanhos={e.tamanhos.filter((t) => t.ativo || escolhendo.tamanhos.includes(t.id))}
          onClose={() => setEscolhendo(null)}
          onSalvar={(ids) =>
            fazer(async () => {
              await services.produtos.definirTamanhosDaCategoria(escolhendo.id, ids);
              setEscolhendo(null);
            }, `Tamanhos de ${escolhendo.nome} salvos.`)
          }
        />
      )}
    </div>
  );
}

/** CAT-001: os tamanhos que a categoria usa; o cadastro do produto mostra só estes. */
function TamanhosDaCategoria({ categoria, tamanhos, onClose, onSalvar }: { categoria: CategoriaAdm; tamanhos: TamanhoAdm[]; onClose: () => void; onSalvar: (ids: string[]) => Promise<void> }) {
  const [marcados, setMarcados] = useState(categoria.tamanhos);
  const [salvando, setSalvando] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      width={420}
      title={`Tamanhos de ${categoria.nome}`}
      subtitle="Os produtos desta categoria têm preço nestes tamanhos. Nenhum: só preço único ou por peso."
      footer={
        <Button
          variant="primary"
          size="lg"
          block
          loading={salvando}
          onClick={() => {
            setSalvando(true);
            void onSalvar(marcados).finally(() => setSalvando(false));
          }}
        >
          Salvar
        </Button>
      }
    >
      <div role="group" aria-label={`Tamanhos de ${categoria.nome}`} className="flex flex-col gap-1">
        {tamanhos.map((t) => (
          <Checkbox key={t.id} checked={marcados.includes(t.id)} onChange={(v) => setMarcados(v ? [...marcados, t.id] : marcados.filter((x) => x !== t.id))}>
            {t.nome}
          </Checkbox>
        ))}
        {tamanhos.length === 0 && <p className="m-0 text-14 text-meta">Nenhum tamanho cadastrado: crie em Tamanhos.</p>}
      </div>
    </Modal>
  );
}

function Fatias({ t, onSalvar }: { t: TamanhoAdm; onSalvar: (f: number | null) => void }) {
  const [v, setV] = useState(t.fatias ? String(t.fatias) : '');
  const salvar = () => {
    const n = v.trim() ? Number(v) : null;
    if (n === t.fatias || (n !== null && (!Number.isInteger(n) || n <= 0))) return setV(t.fatias ? String(t.fatias) : '');
    onSalvar(n);
  };
  return (
    <input
      aria-label={`Fatias da ${t.nome}`}
      value={v}
      inputMode="numeric"
      placeholder="fatias"
      onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 2))}
      onBlur={salvar}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className="h-9 w-16 rounded-9 border border-field bg-surface px-2 text-center text-14 tabular-nums outline-none focus:border-ink"
    />
  );
}

type ItemLista = Pick<CategoriaAdm, 'id' | 'nome' | 'ordem' | 'ativo' | 'produtos'>;

function Lista<T extends ItemLista>({
  titulo,
  ajuda,
  itens,
  detalhe,
  onRenomear,
  onMover,
  onAtivo,
  extra,
  novo,
}: {
  titulo: string;
  ajuda: string;
  itens: T[];
  detalhe: (x: T) => string;
  onRenomear: (x: T, nome: string) => void;
  onMover: (x: T, ordem: number) => void;
  onAtivo: (x: T, ativo: boolean) => void;
  extra?: (x: T) => React.ReactNode;
  novo: { rotulo: string; exemplo: string; criar: (nome: string) => void };
}) {
  const [editando, setEditando] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [novoNome, setNovoNome] = useState('');
  const ativos = itens.filter((x) => x.ativo);
  // Trocar de lugar com o vizinho: as duas ordens passam a ser a posição na lista.
  const mover = (x: T, dir: -1 | 1) => {
    const i = ativos.findIndex((a) => a.id === x.id);
    const outro = ativos[i + dir];
    if (!outro) return;
    onMover(x, (i + dir) * 10);
    onMover(outro, i * 10);
  };
  return (
    <Card as="section" radius={18} className="flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="m-0 text-17 font-semibold">{titulo}</h2>
        <p className="m-0 text-13 text-support">{ajuda}</p>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {itens.map((x) => {
          const i = ativos.findIndex((a) => a.id === x.id);
          return (
            <li key={x.id} className={cx('flex flex-wrap items-center gap-2.5 border-t border-line-3 py-2.5', !x.ativo && 'opacity-60')}>
              {editando === x.id ? (
                <form
                  className="flex min-w-[180px] flex-1 gap-2"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    if (nome.trim() && nome.trim() !== x.nome) onRenomear(x, nome.trim());
                    setEditando(null);
                  }}
                >
                  <input
                    aria-label={`Novo nome de ${x.nome}`}
                    value={nome}
                    autoFocus
                    onChange={(ev) => setNome(ev.target.value)}
                    onKeyDown={(ev) => ev.key === 'Escape' && setEditando(null)}
                    className="h-9 min-w-0 flex-1 rounded-9 border border-ink bg-surface px-2.5 text-15 outline-none"
                  />
                  <Button size="sm" type="submit">
                    Salvar
                  </Button>
                </form>
              ) : (
                <button
                  type="button"
                  title="Renomear"
                  onClick={() => {
                    setEditando(x.id);
                    setNome(x.nome);
                  }}
                  className="flex min-w-[160px] flex-1 flex-col border-0 bg-transparent p-0 text-left text-ink"
                >
                  <span className="font-semibold">{x.nome}</span>
                  <span className="text-13 text-meta">{x.ativo ? detalhe(x) : 'Desativado'}</span>
                </button>
              )}
              {extra?.(x)}
              {x.ativo && (
                <span className="flex">
                  <IconButton icon="setaCima" label={`Subir ${x.nome}`} size={36} iconSize={16} className="border-0 disabled:opacity-30" disabled={i <= 0} onClick={() => mover(x, -1)} />
                  <IconButton icon="setaCima" label={`Descer ${x.nome}`} size={36} iconSize={16} className="rotate-180 border-0 disabled:opacity-30" disabled={i === ativos.length - 1} onClick={() => mover(x, 1)} />
                </span>
              )}
              <Switch checked={x.ativo} onChange={(v) => onAtivo(x, v)} label={`${x.nome} ativo`} />
            </li>
          );
        })}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2 border-t border-line-2 pt-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!novoNome.trim()) return;
          novo.criar(novoNome.trim());
          setNovoNome('');
        }}
      >
        <TextField label={novo.rotulo} value={novoNome} placeholder={novo.exemplo} onChange={(ev) => setNovoNome(ev.target.value)} wrapperClassName="min-w-[180px] flex-1" />
        <Button type="submit" icon="novo" disabled={!novoNome.trim()}>
          Criar
        </Button>
      </form>
    </Card>
  );
}

function Complementos({ e, recarregar }: { e: EstruturaCatalogo; recarregar: () => void }) {
  const fazer = useAcao(recarregar);
  const [editando, setEditando] = useState<ComplementoAdm | 'borda' | 'adicional' | null>(null);
  const tamanhos = e.tamanhos.filter((t) => t.ativo);
  return (
    <>
      {(['borda', 'adicional'] as const).map((tipo) => {
        const lista = e.complementos.filter((c) => c.tipo === tipo);
        return (
          <Card key={tipo} as="section" radius={18} className="flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="m-0 text-17 font-semibold">{tipo === 'borda' ? 'Bordas' : 'Adicionais'}</h2>
                <p className="m-0 text-13 text-support">
                  {tipo === 'borda' ? 'Uma por pizza, com preço por tamanho.' : 'Vários por item; preço por tamanho ou preço único.'} Sem estoque, desligue em "Disponível".
                </p>
              </div>
              <Button icon="novo" onClick={() => setEditando(tipo)}>
                {tipo === 'borda' ? 'Nova borda' : 'Novo adicional'}
              </Button>
            </div>
            {lista.length === 0 && <p className="m-0 border-t border-line-3 py-3 text-14 text-meta">Nenhum cadastrado.</p>}
            {lista.map((c) => (
              <div key={c.id} className={cx('flex flex-wrap items-center gap-3 border-t border-line-3 py-2.5', !c.ativo && 'opacity-60')}>
                <span className="flex min-w-[200px] flex-1 flex-col">
                  <span className="font-semibold">
                    {c.nome}
                    {c.padrao && <span className="ml-2 rounded-full bg-gold-50 px-2 py-0.5 text-12 font-semibold text-gold-ink">Vem marcada</span>}
                    {!c.ativo && <span className="ml-2 text-13 font-normal text-meta">desativado</span>}
                  </span>
                  <span className="text-13 text-meta">
                    {resumoPrecos(c.precos, e.tamanhos)} · {c.categorias.map((id) => e.categorias.find((x) => x.id === id)?.nome ?? '?').join(', ')}
                  </span>
                </span>
                {c.ativo && (
                  <span className="flex items-center gap-2 text-13 text-body">
                    Disponível
                    <Switch
                      checked={c.disponivel}
                      onChange={(v) => fazer(() => services.produtos.definirDisponivelComplemento(c.id, v), v ? `${c.nome} voltou.` : `${c.nome} saiu do pedido até voltar.`)}
                      label={`${c.nome} disponível`}
                    />
                  </span>
                )}
                <Button size="sm" onClick={() => setEditando(c)}>
                  Editar
                </Button>
              </div>
            ))}
          </Card>
        );
      })}
      {editando && (
        <ComplementoForm
          inicial={typeof editando === 'string' ? null : editando}
          tipo={typeof editando === 'string' ? editando : editando.tipo}
          e={e}
          tamanhos={tamanhos}
          onClose={() => setEditando(null)}
          onSalvo={() => {
            setEditando(null);
            recarregar();
          }}
        />
      )}
    </>
  );
}

function ComplementoForm({
  inicial,
  tipo,
  e,
  tamanhos,
  onClose,
  onSalvo,
}: {
  inicial: ComplementoAdm | null;
  tipo: 'borda' | 'adicional';
  e: EstruturaCatalogo;
  tamanhos: TamanhoAdm[];
  onClose: () => void;
  onSalvo: () => void;
}) {
  const toast = useToast();
  const unico = inicial ? inicial.precos.length === 1 && inicial.precos[0]?.tamanhoId === null : tipo === 'adicional';
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [modo, setModo] = useState<'tamanho' | 'unico'>(unico && tipo === 'adicional' ? 'unico' : 'tamanho');
  const [precoUnico, setPrecoUnico] = useState(unico && inicial ? brlInput((inicial.precos[0]?.centavos ?? 0) / 100) : '');
  const [porTamanho, setPorTamanho] = useState<Record<string, string>>(() => {
    const preco = (id: string) => inicial?.precos.find((x) => x.tamanhoId === id);
    return Object.fromEntries(tamanhos.map((t) => [t.id, preco(t.id) ? brlInput((preco(t.id)?.centavos ?? 0) / 100) : '']));
  });
  const pizzas = e.categorias.filter((c) => c.ativo);
  const [categorias, setCategorias] = useState<string[]>(inicial?.categorias ?? pizzas.slice(0, 1).map((c) => c.id));
  // CAT-001: preço só nos tamanhos das categorias escolhidas (sem nenhum, todos).
  const dasCategorias = tamanhos.filter((t) => categorias.some((id) => e.categorias.find((c) => c.id === id)?.tamanhos.includes(t.id)));
  const tamanhosDoPreco = dasCategorias.length ? dasCategorias : tamanhos;
  const [ativo, setAtivo] = useState(inicial?.ativo ?? true);
  // CAR-006: borda que já vem marcada no pedido (Catupiry nas salgadas).
  const [padrao, setPadrao] = useState(inicial?.padrao ?? false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    if (!nome.trim()) return setErro('Dê um nome.');
    if (!categorias.length) return setErro('Escolha em pelo menos uma categoria.');
    let precos: Array<{ tamanhoId: string | null; centavos: number }>;
    if (modo === 'unico') {
      const v = parseBRL(precoUnico);
      if (v === null || v < 0) return setErro('Informe o preço, como 6,00.');
      precos = [{ tamanhoId: null, centavos: Math.round(v * 100) }];
    } else {
      precos = tamanhosDoPreco.flatMap((t) => {
        const v = parseBRL(porTamanho[t.id] ?? '');
        return v === null ? [] : [{ tamanhoId: t.id, centavos: Math.round(v * 100) }];
      });
      if (!precos.length) return setErro('Informe o preço em pelo menos um tamanho.');
    }
    setSalvando(true);
    try {
      const marcada = tipo === 'borda' ? { padrao } : {};
      if (inicial) await services.produtos.alterarComplemento(inicial.id, { nome: nome.trim(), precos, categorias, ativo, ...marcada });
      else await services.produtos.criarComplemento(tipo, { nome: nome.trim(), precos, categorias, ...marcada });
      toast.show({ message: `${nome.trim()} salvo.` });
      onSalvo();
    } catch (err) {
      setErro(msg(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={480}
      title={inicial ? `Editar ${inicial.nome}` : tipo === 'borda' ? 'Nova borda' : 'Novo adicional'}
      subtitle={tipo === 'borda' ? 'Uma borda por pizza, com preço em cada tamanho.' : 'Pode ir vários no mesmo item.'}
      footer={
        <div className="flex w-full flex-col gap-2">
          {erro && (
            <span role="alert" className="text-13 font-semibold text-bad-ink">
              {erro}
            </span>
          )}
          <Button variant="primary" size="lg" block loading={salvando} onClick={() => void salvar()}>
            Salvar
          </Button>
        </div>
      }
    >
      <TextField label="Nome" value={nome} placeholder={tipo === 'borda' ? 'Ex.: Catupiry' : 'Ex.: Bacon'} onChange={(ev) => setNome(ev.target.value)} />
      {tipo === 'adicional' && (
        <Segmented
          label="Como cobra"
          value={modo}
          onChange={setModo}
          options={[
            { value: 'tamanho', label: 'Por tamanho' },
            { value: 'unico', label: 'Preço único' },
          ]}
        />
      )}
      {modo === 'unico' ? (
        <MoneyField label="Preço" value={precoUnico} placeholder="0,00" onChange={(ev) => setPrecoUnico(ev.target.value)} wrapperClassName="max-w-[220px]" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tamanhosDoPreco.map((t) => (
            <MoneyField key={t.id} label={t.nome} value={porTamanho[t.id] ?? ''} placeholder="0,00" onChange={(ev) => setPorTamanho({ ...porTamanho, [t.id]: ev.target.value })} />
          ))}
        </div>
      )}
      {modo === 'tamanho' && <p className="m-0 text-13 text-meta">Tamanho em branco: a {tipo === 'borda' ? 'borda' : 'opção'} não aparece nele.</p>}
      <div className="flex flex-col gap-1">
        <span className="text-14 font-semibold">Vale nas categorias</span>
        <div className="flex flex-wrap gap-x-5">
          {pizzas.map((c) => (
            <Checkbox key={c.id} checked={categorias.includes(c.id)} onChange={(v) => setCategorias(v ? [...categorias, c.id] : categorias.filter((x) => x !== c.id))}>
              {c.nome}
            </Checkbox>
          ))}
        </div>
      </div>
      {tipo === 'borda' && (
        <div className="flex items-center justify-between gap-4 border-t border-line-3 pt-3">
          <span className="flex flex-col gap-0.5">
            <strong className="font-semibold">Vem marcada</strong>
            <span className="text-13 text-support">Já sai escolhida na pizza dessas categorias; dá para trocar ou tirar.</span>
          </span>
          <Switch checked={padrao} onChange={setPadrao} label="Vem marcada" />
        </div>
      )}
      {inicial && (
        <div className="flex items-center justify-between gap-4 border-y border-line-3 py-3">
          <span className="flex flex-col gap-0.5">
            <strong className="font-semibold">Ativo</strong>
            <span className="text-13 text-support">Desativado sai do cadastro; para falta de estoque, use "Disponível".</span>
          </span>
          <Switch checked={ativo} onChange={setAtivo} label="Ativo" />
        </div>
      )}
    </Modal>
  );
}
