import { useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button, ButtonLink, Card, DateField, Icon, IconButton, Modal, SearchField, SelectField, Switch, TextField, buttonClasses, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { STOCK_FILTERS, abaixoDoMinimo, ajuste, fmtQtd, type StockCat, type StockFilter, type StockItem, type StockUnit } from '@/domain/estoque';
import { brl, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { combina } from '@/lib/busca';
import { TrazerDoCardapio } from './TrazerDoCardapio';

function useStock() {
  return useSyncExternalStore(services.estoque.subscribe, services.estoque.snapshot);
}

const FILTERS: Array<{ id: StockFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'baixo', label: 'Abaixo do mínimo' },
  { id: 'bebida', label: 'Bebidas' },
  { id: 'ingr', label: 'Ingredientes e embalagens' },
];

/**
 * Estoque: no tablet/desktop, tabela com movimentações (artboard desktop);
 * no celular, lista com contagem rápida (artboard 390).
 */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function EstoquePage() {
  const carregando = useCarregando(services.estoque);
  return carregando ? <EsqueletoPagina formato="tabela" titulo="Estoque" /> : <EstoquePageConteudo />;
}

function EstoquePageConteudo() {
  const items = useStock();
  return (
    <>
      <div className="hidden md:block">
        <EstoqueDesktop items={items} />
      </div>
      <div className="md:hidden">
        <EstoqueLista items={items} />
      </div>
    </>
  );
}

function EstoqueDesktop({ items }: { items: StockItem[] }) {
  const [f, setF] = useState<StockFilter>('todos');
  const [sel, setSel] = useState('coca');
  const [novo, setNovo] = useState(false);
  const [trazendo, setTrazendo] = useState(false);
  const d = items.find((i) => i.id === sel) ?? items[0];
  const rows = items.filter(STOCK_FILTERS[f]);
  return (
    <Page className="xl:px-8 xl:pb-10">
      <PageHeader
        title="Estoque"
        description="Tudo entra pelas compras conferidas e é ajustado quando alguém conta. O saldo nunca é digitado: a contagem registra a diferença."
        actions={
          <>
            <Button icon="produtos" onClick={() => setTrazendo(true)}>
              Trazer produtos do cardápio
            </Button>
            <Button onClick={() => setNovo(true)}>Novo item</Button>
            {d && <ButtonLink to={`/estoque/${d.id}`}>Contar ou registrar perda</ButtonLink>}
            <ButtonLink to="/compras" variant="primary">
              Registrar entrada
            </ButtonLink>
          </>
        }
      />
      <div role="group" aria-label="Filtro" className="flex flex-wrap gap-2">
        {FILTERS.map((x) => {
          const on = x.id === f;
          return (
            <button
              key={x.id}
              type="button"
              aria-pressed={on}
              onClick={() => setF(x.id)}
              className={cx(
                'flex h-10 items-center gap-2 rounded-full border px-3.5 text-14',
                on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface text-ink',
              )}
            >
              {x.label}
              <span className={cx('rounded-full px-[7px] py-px text-12 font-bold', on ? 'bg-white/20' : 'bg-chip text-body')}>
                {items.filter(STOCK_FILTERS[x.id]).length}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" className="min-w-0 flex-[2_1_560px] overflow-x-auto px-3 py-1.5">
          <table className="w-full min-w-[600px] border-collapse text-14">
            <thead>
              <tr>
                {['Item', 'Quantidade', 'Mínimo', 'Última contagem', 'Baixa'].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={cx('border-b border-line-2 px-2 py-3 text-13 font-semibold text-meta', i === 1 || i === 2 ? 'text-right' : 'text-left')}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id} className={cx('hover:bg-[#FBF9F8]', i.id === d?.id && 'bg-[#FBF3F3]')}>
                  <td className="border-b border-line-3 px-2 py-2.5">
                    <button
                      type="button"
                      aria-pressed={i.id === d?.id}
                      onClick={() => setSel(i.id)}
                      className="flex min-h-11 flex-col items-start justify-center border-0 bg-transparent p-0 text-left text-ink"
                    >
                      <span className="font-semibold">{i.nome}</span>
                      <span className="flex items-center gap-1.5 text-13 text-meta">
                        {i.cat}
                        <SeloValidade item={i} />
                      </span>
                    </button>
                  </td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-right">
                    <span className={cx('font-bold', abaixoDoMinimo(i) && 'rounded-[8px] bg-warn-bg px-2 py-0.5 text-warn-ink')}>
                      {abaixoDoMinimo(i) && <span className="sr-only">Abaixo do mínimo: </span>}
                      {fmtQtd(i.q, i.u)}
                    </span>
                  </td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-right text-body">{fmtQtd(i.min, i.u)}</td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-body">{i.contagem}</td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-body">{i.autoBaixa ? 'Automática na venda' : 'Por contagem'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {d && (
          <Card as="aside" aria-labelledby="mv-t" className="flex w-full flex-[1_1_300px] flex-col gap-1.5 p-5 lg:max-w-[380px]">
            <h2 id="mv-t" className="m-0 text-18 font-semibold">
              {d.nome}
            </h2>
            <span className="text-14 text-body">
              Agora: <strong className="text-ink">{fmtQtd(d.q, d.u)}</strong>. Mínimo {fmtQtd(d.min, d.u)}.
              {d.custoMedio ? ` Custo médio ${brl(d.custoMedio)} por ${d.u}.` : ''}
            </span>
            <span className="pt-2.5 text-13 font-semibold text-meta">Movimentações</span>
            {d.movs.length === 0 && <span className="text-14 text-meta">Nenhuma movimentação ainda.</span>}
            {d.movs.map((m, k) => (
              <div key={k} className="flex items-center gap-2.5 border-t border-line-3 py-[9px]">
                <span className="flex flex-1 flex-col">
                  <span className="text-14 font-semibold">{m.tipo}</span>
                  <span className="text-13 text-support">{m.onde}</span>
                </span>
                <strong className={cx('font-bold whitespace-nowrap', m.valor > 0 ? 'text-ok-ink' : m.valor < 0 ? 'text-bad-ink' : 'text-body')}>
                  {m.valor === 0 ? 'Conferido' : `${m.valor > 0 ? '+ ' : '− '}${fmtQtd(Math.abs(m.valor), d.u)}`}
                </strong>
              </div>
            ))}
          </Card>
        )}
        {items.length === 0 && (
          <Card className="w-full p-6 text-center text-body">
            Nenhum item de estoque. Cadastre os insumos e as bebidas, ou receba uma nota fiscal e crie os itens na conferência.
          </Card>
        )}
      </div>
      {novo && <NovoItem onClose={() => setNovo(false)} />}
      {trazendo && <TrazerDoCardapio onClose={() => setTrazendo(false)} />}
    </Page>
  );
}

const CATS: StockCat[] = ['Bebida', 'Ingrediente', 'Embalagem', 'Limpeza', 'Outro'];

function NovoItem({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [cat, setCat] = useState<StockCat>('Ingrediente');
  const [u, setU] = useState<StockUnit>('un');
  const [min, setMin] = useState('');
  const [error, setError] = useState('');
  const salvar = async () => {
    const m = parseBRL(min || '0');
    if (!nome.trim()) return setError('Informe o nome.');
    if (m === null || m < 0) return setError('Mínimo inválido.');
    try {
      await services.estoque.criarItem({ nome: nome.trim(), cat, u, min: m });
      toast.show({ message: `${nome.trim()} cadastrado no estoque.` });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível cadastrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Novo item de estoque"
      subtitle="Insumo, bebida ou embalagem. Não é o produto do cardápio."
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void salvar()}>
            Cadastrar
          </Button>
        </>
      }
    >
      <TextField label="Nome" value={nome} placeholder="Ex.: Mussarela" onChange={(e) => setNome(e.target.value)} error={error || undefined} />
      <div className="grid grid-cols-2 gap-2.5">
        <SelectField label="Tipo" value={cat} onChange={(e) => setCat(e.target.value as StockCat)} options={CATS.map((c) => ({ value: c, label: c }))} />
        <SelectField
          label="Unidade"
          value={u}
          onChange={(e) => setU(e.target.value as StockUnit)}
          options={[
            { value: 'un', label: 'Unidade' },
            { value: 'kg', label: 'Quilo' },
            { value: 'l', label: 'Litro' },
          ]}
        />
      </div>
      <TextField label={`Estoque mínimo (${u})`} value={min} inputMode="decimal" placeholder="0" onChange={(e) => setMin(e.target.value)} />
    </Modal>
  );
}

function EstoqueLista({ items }: { items: StockItem[] }) {
  const user = useUser();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const visible = items.filter((i) => !t || combina(i.nome, t));
  const low = visible.filter(abaixoDoMinimo);
  const rest = visible.filter((i) => !abaixoDoMinimo(i));
  return (
    <Page>
      <div className="flex flex-col">
        <span className="text-14 text-support">{user.name}</span>
        <h1 className="m-0 font-display text-26 font-semibold">Estoque</h1>
      </div>
      <div className="flex gap-2">
        <SearchField label="Buscar produto" placeholder="Buscar produto" value={q} onChange={(e) => setQ(e.target.value)} wrapperClassName="h-12 flex-1" />
        <IconButton icon="codigoBarras" iconSize={22} size={48} label="Ler código de barras" onClick={() => navigate('/estoque/coca?via=scan')} />
      </div>
      {low.length > 0 && (
        <section aria-labelledby="low-t" className="flex flex-col gap-2">
          <h2 id="low-t" className="m-0 flex items-center gap-1.5 text-14 font-semibold text-warn-ink">
            <Icon name="alerta" size={16} />
            Abaixo do mínimo
          </h2>
          {low.map((p) => (
            <Link
              key={p.id}
              to={`/estoque/${p.id}`}
              className="flex min-h-[60px] items-center gap-2.5 rounded-14 border border-warn-line bg-warn-surface px-3.5 py-2 text-ink no-underline hover:text-ink"
            >
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{p.nome}</span>
                <span className="text-13 text-support">Mínimo {fmtQtd(p.min, p.u)}</span>
              </span>
              <strong className="font-bold">{fmtQtd(p.q, p.u)}</strong>
              <Icon name="chevronDireita" size={18} className="text-icon" />
            </Link>
          ))}
        </section>
      )}
      <Card as="section" aria-labelledby="all-t" className="px-3.5 py-1.5">
        <h2 id="all-t" className="m-0 mt-2 mb-1 text-14 font-semibold text-body">
          Todos os itens
        </h2>
        {rest.length === 0 && <p className="m-0 py-3 text-14 text-meta">Nenhum item encontrado.</p>}
        {rest.map((p) => (
          <Link key={p.id} to={`/estoque/${p.id}`} className="flex min-h-[60px] items-center gap-2.5 border-t border-line-3 py-2 text-ink no-underline hover:text-ink">
            <span className="flex flex-1 flex-col">
              <span className="font-semibold">{p.nome}</span>
              <span className="text-13 text-meta">Contado {p.contadoCurto}</span>
            </span>
            <strong className="font-semibold">{fmtQtd(p.q, p.u)}</strong>
            <Icon name="chevronDireita" size={18} className="text-icon" />
          </Link>
        ))}
      </Card>
      <p className="m-0 text-center text-13 text-support">Conte só o que precisar. Não há contagem diária obrigatória.</p>
    </Page>
  );
}

/** Contagem rápida de um item (celular, também usada no desktop por "Ajustar quantidade"). */
export function ContagemPage() {
  const { id } = useParams();
  const items = useStock();
  const user = useUser();
  const toast = useToast();
  const pending = usePending();
  const navigate = useNavigate();
  const it = items.find((i) => i.id === id);
  const [params] = useSearchParams();
  const via = params.get('via');
  const [countS, setCountS] = useState('');
  const [perda, setPerda] = useState(false);
  // EST-003: contagem às cegas; o que o sistema tinha só aparece depois de salvar.
  const [resultado, setResultado] = useState<{ contado: number; tinha: number } | null>(null);

  if (!it) {
    return (
      <Page>
        <p className="m-0 text-body">Item não encontrado.</p>
        <Link to="/estoque" className={buttonClasses('secondary', 'md', false, 'self-start')}>
          Voltar ao estoque
        </Link>
      </Page>
    );
  }

  const kg = it.u !== 'un';
  const text = countS;
  const cnt = text.trim() ? parseBRL(text) : null;
  const hasMenu = it.noCardapio !== null;
  const avail = !!it.noCardapio;

  const save = async () => {
    if (cnt === null || cnt < 0) return;
    const tinha = it.q;
    try {
      await services.estoque.salvarContagem(it.id, cnt, user.name);
    } catch (e) {
      toast.show({
        message: e instanceof Error ? e.message : 'Não foi possível salvar.',
      });
      return;
    }
    setResultado({ contado: cnt, tinha });
  };

  if (resultado) {
    const diff = ajuste(resultado.contado, resultado.tinha);
    return (
      <Page className="max-w-[640px]">
        <h1 className="m-0 font-display text-26 font-semibold">{it.nome}</h1>
        <Card as="section" radius={18} className="flex flex-col gap-2.5 p-[18px]">
          <div className="flex justify-between text-15">
            <span className="text-body">Você contou</span>
            <strong className="font-semibold">{fmtQtd(resultado.contado, it.u)}</strong>
          </div>
          <div className="flex justify-between text-15">
            <span className="text-body">O sistema tinha</span>
            <strong className="font-semibold">{fmtQtd(resultado.tinha, it.u)}</strong>
          </div>
          <span className={cx('rounded-10 px-3 py-2 text-14', diff === 0 ? 'bg-ok-bg font-semibold text-ok-ink' : 'bg-info-bg font-semibold text-info-ink')}>
            {diff === 0 ? 'Bateu com o sistema.' : `Ajuste de ${diff > 0 ? '+' : '−'}${fmtQtd(Math.abs(diff), it.u)} registrado no histórico, contado por ${user.name}.`}
          </span>
        </Card>
        <button type="button" onClick={() => navigate('/estoque')} className={buttonClasses('primary', 'lg', true)}>
          Voltar ao estoque
        </button>
      </Page>
    );
  }

  return (
    <Page className="max-w-[640px]">
      <div className="-mt-1 flex items-center gap-1">
        <Link to="/estoque" aria-label="Voltar para a lista" className="-ml-3 flex size-11 items-center justify-center text-ink hover:text-ink">
          <Icon name="chevronEsquerda" size={22} />
        </Link>
        <span className="text-14 text-support">{via === 'scan' ? 'Encontrado pelo código de barras' : 'Estoque'}</span>
      </div>
      <div className="flex flex-col">
        <h1 className="m-0 font-display text-26 font-semibold">{it.nome}</h1>
        <span className="text-14 text-support">
          Unidade: {it.u === 'kg' ? 'quilo, com 3 casas' : it.u === 'l' ? 'litro, com 3 casas' : 'unidade'}. Mínimo {fmtQtd(it.min, it.u)}.
        </span>
      </div>
      {via === 'scan' && (
        <button type="button" onClick={() => pending('Leitor de código de barras')} className="self-start border-0 bg-transparent p-0 text-13 text-meta underline">
          No protótipo a leitura é simulada e sempre abre a Coca-Cola 2 L.
        </button>
      )}
      <Card as="section" radius={18} className="flex flex-col gap-3.5 p-[18px]">
        <div className="flex flex-col gap-2">
          <label htmlFor="contado" className="text-14 font-semibold">
            Quantidade contada
          </label>
          <span className="flex items-center gap-2">
            {!kg && (
              <IconButton
                icon="menos"
                iconSize={22}
                size={56}
                className="rounded-14 border-[1.5px] border-field"
                label="Menos um"
                onClick={() => setCountS(String(Math.max(0, Math.round(cnt ?? 0) - 1)))}
              />
            )}
            <span className="flex h-14 flex-1 items-center gap-2 rounded-14 border-2 border-ink bg-surface px-4">
              <input
                id="contado"
                type="text"
                inputMode="decimal"
                value={text}
                placeholder="0"
                onChange={(e) => setCountS(e.target.value)}
                aria-describedby="contado-hint"
                className="w-full min-w-0 border-0 bg-transparent p-0 text-center text-26 font-bold text-ink outline-none"
              />
              <span className="text-18 font-medium text-support">{it.u}</span>
            </span>
            {!kg && (
              <IconButton
                icon="novo"
                iconSize={22}
                size={56}
                className="rounded-14 border-[1.5px] border-field"
                label="Mais um"
                onClick={() => setCountS(String(Math.round(cnt ?? 0) + 1))}
              />
            )}
          </span>
          <span id="contado-hint" className="text-13 text-support">
            {kg ? 'Pese o que sobrou e digite, por exemplo 4,350.' : 'Use os botões ou digite o número.'}
          </span>
        </div>
        <span className={cx('rounded-10 px-3 py-2 text-14', text.trim() && cnt === null ? 'bg-bad-bg font-semibold text-bad-ink' : 'bg-chip text-body')}>
          {text.trim() && cnt === null ? 'Digite um número válido.' : 'Conte tudo o que há e digite. O que o sistema tinha aparece depois de salvar.'}
        </span>
      </Card>
      <ValidadeCard item={it} />
      {!!it.produtos?.length && (
        <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">
          Baixa sozinha na venda: {it.produtos.map((p) => `${p.nome} (${fmtQtd(p.quantidade, it.u)})`).join(', ')}. O ajuste de produto e quantidade fica em Produtos e cardápio.
        </p>
      )}
      {hasMenu && (
        <Card as="section" radius={18} className="flex flex-col gap-1.5 px-[18px] py-4">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="font-semibold">Disponível no cardápio digital</span>
              <span className={cx('text-13', !hasMenu ? 'text-meta' : avail ? 'text-ok-ink' : 'font-semibold text-bad-ink')}>
                {!hasMenu ? 'Ingrediente, não aparece no cardápio' : avail ? 'Clientes podem pedir' : 'Aparece como indisponível'}
              </span>
            </span>
            <Switch checked={avail} disabled={!hasMenu} label="Disponível no cardápio digital" onChange={(v) => void services.estoque.definirDisponivel(it.id, v)} />
          </div>
          <span className="text-13 text-support">Separado da contagem: dá para pausar a venda mesmo com estoque registrado.</span>
        </Card>
      )}
      <button type="button" disabled={cnt === null} onClick={() => void save()} className={buttonClasses('primary', 'lg', true)}>
        Salvar contagem
      </button>
      <button type="button" onClick={() => setPerda(true)} className={buttonClasses('secondary', 'md', true)}>
        Registrar perda ou quebra
      </button>
      {perda && <PerdaDialog item={it} onClose={() => setPerda(false)} />}
    </Page>
  );
}

/** FIN-020: perda, quebra ou vencimento, com motivo; sem lançamento financeiro. */
function PerdaDialog({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const salvar = async () => {
    const v = parseBRL(q);
    if (v === null || v <= 0) return setError('Informe a quantidade.');
    if (!motivo.trim()) return setError('Diga o motivo.');
    try {
      await services.estoque.registrarPerda(item.id, v, motivo.trim());
      toast.show({
        message: `Perda de ${fmtQtd(v, item.u)} de ${item.nome} registrada.`,
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível registrar.');
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Perda de ${item.nome}`}
      width={420}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void salvar()}>
            Registrar perda
          </Button>
        </>
      }
    >
      <TextField label={`Quantidade (${item.u})`} value={q} inputMode="decimal" onChange={(e) => setQ(e.target.value)} />
      <TextField label="Motivo" value={motivo} placeholder="Ex.: garrafa quebrou, venceu" onChange={(e) => setMotivo(e.target.value)} error={error || undefined} />
    </Modal>
  );
}

const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** FIN-024: aviso perto do vencimento e depois dele; a venda não é bloqueada. */
function SeloValidade({ item }: { item: StockItem }) {
  if (!item.validade || (item.validadeSituacao !== 'perto' && item.validadeSituacao !== 'vencida')) return null;
  const vencida = item.validadeSituacao === 'vencida';
  return (
    <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', vencida ? 'bg-bad-bg text-bad-ink' : 'bg-warn-bg text-warn-ink')}>
      {vencida ? 'Vencido' : 'Vence'} {dataBR(item.validade).slice(0, 5)}
    </span>
  );
}

/** Uma data de validade de referência por item, sem lotes (FIN-023, FIN-024). */
function ValidadeCard({ item }: { item: StockItem }) {
  const toast = useToast();
  const [texto, setTexto] = useState(item.validade ? dataBR(item.validade) : '');
  const [salvando, setSalvando] = useState(false);
  const iso = /^\d{2}\/\d{2}\/\d{4}$/.test(texto) ? `${texto.slice(6)}-${texto.slice(3, 5)}-${texto.slice(0, 2)}` : null;
  const mudou = (iso ?? null) !== (item.validade ?? null) && (iso !== null || texto === '');
  const salvar = async () => {
    setSalvando(true);
    try {
      await services.estoque.definirValidade(item.id, iso);
      toast.show({ message: iso ? `Validade de ${item.nome}: ${texto}.` : `Validade de ${item.nome} retirada.` });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível salvar a validade.' });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Card as="section" radius={18} className="flex flex-col gap-2 px-[18px] py-4">
      <div className="flex items-end gap-2.5">
        <DateField label="Validade de referência" value={texto} onChange={(e) => setTexto(e.target.value)} wrapperClassName="flex-1" />
        <Button loading={salvando} disabled={!mudou} onClick={() => void salvar()}>
          Salvar
        </Button>
      </div>
      <span className="text-13 text-support">
        {item.validadeSituacao === 'vencida'
          ? 'Passou da validade: confira e registre a perda se for o caso. A venda não é bloqueada.'
          : 'Uma data só, a do mais próximo de vencer. Avisa no Início alguns dias antes; não bloqueia a venda.'}
      </span>
    </Card>
  );
}
