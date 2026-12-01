import { useState } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink, Card, Icon, MoneyField, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { usePending } from '@/hooks/usePending';
import { ADMIN_PRODUCTS, PROD_CATS, TURNO_LABEL, type AdminProduct, type ProdCat, type Turno } from '@/mocks/produtos';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';

/** Produtos e cardápio (artboard desktop 1440). Estado local simulado. */
export function ProdutosPage() {
  const toast = useToast();
  const pending = usePending();
  const [products, setProducts] = useState<AdminProduct[]>(ADMIN_PRODUCTS);
  const [cat, setCat] = useState<ProdCat>('B');
  const [sel, setSel] = useState('b1');

  const rows = products.filter((p) => p.cat === cat);
  const e = products.find((p) => p.id === sel);

  const toggle = (p: AdminProduct) => {
    const before = products;
    setProducts(products.map((x) => (x.id === p.id ? { ...x, on: !x.on } : x)));
    toast.show({ message: `${p.nome}${p.on ? ' agora aparece como indisponível.' : ' voltou ao cardápio.'}`, undo: () => setProducts(before) });
  };

  return (
    <Page className="xl:px-8 xl:pb-10">
      <PageHeader
        title="Produtos e cardápio"
        description="Ligue ou desligue a venda com um toque. Arraste as linhas para mudar a ordem no cardápio."
        actions={
          <>
            <ButtonLink to="/cardapio" target="_blank" rel="noopener">
              Ver como o cliente vê
            </ButtonLink>
            <Button variant="primary" icon="novo" onClick={() => pending('Novo produto')}>
              Novo produto
            </Button>
          </>
        }
      />
      <div role="tablist" aria-label="Categorias" className="flex flex-wrap gap-2">
        {PROD_CATS.map((c) => {
          const on = c.id === cat;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setCat(c.id);
                const first = products.find((p) => p.cat === c.id);
                if (first) setSel(first.id);
              }}
              className={cx('flex h-10 items-center gap-2 rounded-full border px-3.5 text-14', on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink')}
            >
              {c.label}
              <span className={cx('rounded-full px-[7px] py-px text-12 font-bold', on ? 'bg-white/20' : 'bg-chip text-body')}>{products.filter((p) => p.cat === c.id).length}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" className="min-w-0 flex-[2_1_560px] overflow-x-auto px-3 py-1.5">
          <table className="w-full min-w-[640px] border-collapse text-14">
            <thead>
              <tr>
                <th scope="col" className="relative w-7 border-b border-line-2">
                  <span className="sr-only">Ordem</span>
                </th>
                {['Produto', 'Preço', 'Vende em', 'Estoque', 'No cardápio'].map((h) => (
                  <th key={h} scope="col" className={cx('border-b border-line-2 px-2 py-3 text-13 font-semibold text-meta', h === 'Preço' ? 'text-right' : 'text-left')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={cx('hover:bg-[#FBF9F8]', p.id === sel && 'bg-[#FBF3F3]')}>
                  <td className="border-b border-line-3 px-1 py-2.5 text-dash" title="Reordenar: ainda não disponível no protótipo">
                    <Icon name="arrastar" size={18} strokeWidth={3} />
                  </td>
                  <td className="border-b border-line-3 px-2 py-2.5">
                    <button type="button" aria-pressed={p.id === sel} onClick={() => setSel(p.id)} className="flex min-h-11 flex-col items-start justify-center border-0 bg-transparent p-0 text-left text-ink">
                      <span className="font-semibold">{p.nome}</span>
                      <span className="text-13 text-meta">{p.desc}</span>
                    </button>
                  </td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-right font-semibold whitespace-nowrap">{brl(p.preco)}</td>
                  <td className="border-b border-line-3 px-2 py-2.5 text-body">{p.hora.map((h) => (h === 'almoco' ? 'Almoço' : 'Noite')).join(' e ')}</td>
                  <td className={cx('border-b border-line-3 px-2 py-2.5 text-13', p.low ? 'font-semibold text-warn-ink' : 'text-body')}>{p.stock}</td>
                  <td className="border-b border-line-3 px-2 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <Switch checked={p.on} onChange={() => toggle(p)} label={`Disponível no cardápio: ${p.nome}`} />
                      <span className={cx('text-14 font-semibold', p.on ? 'text-ok-ink' : 'text-bad-ink')}>{p.on ? 'Disponível' : 'Indisponível'}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {e && <EditPanel key={e.id} p={e} onSave={(np) => setProducts(products.map((x) => (x.id === np.id ? np : x)))} />}
      </div>
    </Page>
  );
}

function EditPanel({ p, onSave }: { p: AdminProduct; onSave: (p: AdminProduct) => void }) {
  const toast = useToast();
  const pending = usePending();
  const [nome, setNome] = useState(p.nome);
  const [preco, setPreco] = useState(brlInput(p.preco));
  const [hora, setHora] = useState<Turno[]>(p.hora);
  const [auto, setAuto] = useState(!!p.auto);
  const [error, setError] = useState('');

  const save = () => {
    const v = parseBRL(preco);
    if (!nome.trim()) return setError('O produto precisa de um nome.');
    if (v === null || v <= 0) return setError('Informe um preço válido.');
    if (hora.length === 0) return setError('Escolha pelo menos um horário de venda.');
    setError('');
    onSave({ ...p, nome: nome.trim(), preco: v, hora, auto });
    toast.show({ message: `${nome.trim()} salvo. No protótipo a alteração vale até recarregar a página.` });
  };

  return (
    <Card as="aside" aria-labelledby="ed-t" className="flex w-full flex-[1_1_300px] flex-col gap-3.5 p-5 lg:max-w-[380px]">
      <h2 id="ed-t" className="m-0 text-17 font-semibold">
        Editar {p.nome}
      </h2>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex size-16 items-center justify-center rounded-14 bg-gold-50 text-focus">
          <svg viewBox="0 0 40 40" width="44" height="44" fill="none" stroke="currentColor">
            <circle cx="20" cy="20" r="15" strokeWidth="2.5" />
            <path d="M20 20V5M20 20l13 7.5M20 20L7 27.5" strokeWidth="2" />
          </svg>
        </span>
        <Button size="sm" onClick={() => pending('Trocar foto do produto')}>
          Trocar foto
        </Button>
      </div>
      <TextField label="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} />
      <div className="grid grid-cols-2 gap-2.5">
        <MoneyField label="Preço" value={preco} onChange={(ev) => setPreco(ev.target.value)} />
        <SelectField label="Unidade" value="un" onChange={() => undefined} options={[{ value: 'un', label: p.cat === 'B' ? 'Unidade' : 'Unidade (pizza)' }]} />
      </div>
      <div role="group" aria-label="Horário de venda" className="flex flex-col gap-1.5">
        <span className="text-14 font-semibold">Horário de venda</span>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TURNO_LABEL) as Turno[]).map((h) => {
            const on = hora.includes(h);
            return (
              <button
                key={h}
                type="button"
                aria-pressed={on}
                onClick={() => setHora(on ? hora.filter((x) => x !== h) : [...hora, h])}
                className={cx('h-11 rounded-full px-3 text-13 font-semibold', on ? 'border-2 border-wine bg-[#FBF3F3] text-wine' : 'border border-line bg-surface text-body')}
              >
                {TURNO_LABEL[h]}
              </button>
            );
          })}
        </div>
        <span className="text-13 text-support">Fora do horário, o cliente vê o produto mas não consegue pedir.</span>
      </div>
      <div className="flex items-center justify-between gap-2.5 border-t border-line-2 py-3">
        <span className="flex flex-col">
          <span className="text-14 font-semibold">Baixa automática no estoque</span>
          <span className="text-13 text-support">{auto ? 'Cada venda tira 1 un do estoque' : 'Desligado: produto feito na cozinha'}</span>
        </span>
        <Switch checked={auto} onChange={setAuto} label="Baixa automática no estoque" />
      </div>
      {error && <span className="text-13 font-medium text-bad-ink">{error}</span>}
      <Button variant="primary" className="h-12" onClick={save}>
        Salvar alterações
      </Button>
      <Link to="/promocoes" className="tap text-14 font-semibold no-underline">
        Ver promoções
      </Link>
    </Card>
  );
}
