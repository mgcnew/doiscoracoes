import { useState } from 'react';
import { Button, ButtonLink, Card, Modal, MoneyField, SelectField, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { usePending } from '@/hooks/usePending';
import { services } from '@/services';
import { SUPPLIERS, type SupplierPurchase } from '@/mocks/fornecedores';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';

type Way = 'caixa' | 'pix' | 'cartao';
const WAY_LABEL: Record<Way, string> = { caixa: 'Dinheiro do caixa', pix: 'Pix', cartao: 'Cartão' };

/** Fornecedores e compra paga na hora (artboard desktop 1440), lista + detalhe empilham no celular. */
export function FornecedoresPage() {
  const user = useUser();
  const toast = useToast();
  const pending = usePending();
  const [cur, setCur] = useState('serra');
  const [extra, setExtra] = useState<Record<string, SupplierPurchase[]>>({});
  const [quick, setQuick] = useState(false);
  const [forn, setForn] = useState('horti');
  const [valor, setValor] = useState(brlInput(186.4));
  const [oque, setOque] = useState('Tomate, cebola, pimentão');
  const [way, setWay] = useState<Way>('caixa');
  const [error, setError] = useState('');

  const c = SUPPLIERS.find((x) => x.id === cur) ?? SUPPLIERS[0];
  if (!c) return null;
  const hist = [...(extra[c.id] ?? []), ...c.hist];

  const save = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError('Informe o valor pago.');
    if (!oque.trim()) return setError('Diga o que foi comprado.');
    const nome = SUPPLIERS.find((s) => s.id === forn)?.nome ?? '';
    if (way === 'caixa') {
      await services.caixa.registrar({ hora: '20h41', kind: 'despesa', desc: `${oque.trim()}, ${nome}`, valor: -v });
    } else {
      await services.financeiro.registrarDespesa({ descricao: `${nome}: ${oque.trim()}`, valor: v, data: '28/11/2026', categoria: 'Alimentos', tipo: 'Variável', paga: true });
    }
    setExtra({ ...extra, [forn]: [{ data: '28/11', titulo: oque.trim(), sub: `Registrado por ${user.name} agora`, forma: WAY_LABEL[way], valor: v }, ...(extra[forn] ?? [])] });
    setCur(forn);
    setQuick(false);
    setError('');
    toast.show({ message: `Compra de ${brl(v)} registrada para ${nome}.` });
  };

  return (
    <Page className="xl:px-8 xl:pb-10">
      <PageHeader
        title="Compras e fornecedores"
        description="Cada fornecedor reúne as compras e as contas ligadas a ele."
        actions={
          <>
            <Button onClick={() => pending('Cadastrar fornecedor')}>Cadastrar fornecedor</Button>
            <Button onClick={() => setQuick(true)}>Compra paga na hora</Button>
            <ButtonLink to="/compras/nota-fiscal" variant="primary" icon="nota">
              Receber nota fiscal
            </ButtonLink>
          </>
        }
      />
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-label="Fornecedores" className="w-full flex-[1_1_280px] p-2 md:max-w-[340px]">
          {SUPPLIERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === cur}
              onClick={() => setCur(f.id)}
              className={cx('flex min-h-[60px] w-full items-center gap-2.5 rounded-12 border-0 px-3 py-2 text-left text-ink', f.id === cur ? 'bg-wine-50' : 'bg-transparent hover:bg-hover')}
            >
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{f.nome}</span>
                <span className="text-13 text-meta">{f.tipo}</span>
              </span>
              {f.aberto && <span className="rounded-full bg-chip px-2 py-0.5 text-12 font-bold whitespace-nowrap text-body">{f.aberto}</span>}
            </button>
          ))}
        </Card>
        <section className="flex min-w-0 flex-[3_1_560px] flex-col gap-4">
          <Card radius={18} className="flex flex-col gap-1.5 p-5">
            <h2 className="m-0 font-display text-24 font-semibold">{c.nome}</h2>
            <span className="text-14 text-body">{c.dados}</span>
          </Card>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))' }}>
            {c.cards.map(([l, v]) => (
              <Card key={l} radius={14} className="flex flex-col px-4 py-3.5">
                <span className="text-13 text-support">{l}</span>
                <strong className="text-22 font-semibold">{v}</strong>
              </Card>
            ))}
          </div>
          <Card radius={18} className="flex flex-col px-4 py-4 md:px-5">
            <h3 className="m-0 mb-2 text-16 font-semibold">Compras</h3>
            {hist.map((h, i) => (
              <div key={i} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-3 py-2.5">
                <span className="w-12 flex-none text-13 text-meta">{h.data}</span>
                <span className="flex min-w-[160px] flex-1 flex-col">
                  <span className="text-14 font-semibold">{h.titulo}</span>
                  <span className="text-13 text-support">{h.sub}</span>
                </span>
                <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold whitespace-nowrap', h.forma.startsWith('Boleto') ? 'bg-chip text-body' : 'bg-ok-bg text-ok-ink')}>{h.forma}</span>
                <strong className="font-bold whitespace-nowrap">{brl(h.valor)}</strong>
              </div>
            ))}
          </Card>
        </section>
      </div>

      <Modal
        open={quick}
        onClose={() => setQuick(false)}
        title="Compra paga na hora"
        subtitle="Para compras sem nota eletrônica ou pagas no ato. Não cria conta a pagar."
        width={480}
        footer={
          <>
            <Button className="h-12 px-[18px]" onClick={() => setQuick(false)}>
              Cancelar
            </Button>
            <Button variant="primary" className="h-12 px-5" onClick={() => void save()}>
              Registrar compra
            </Button>
          </>
        }
      >
        <SelectField label="Fornecedor" value={forn} onChange={(e) => setForn(e.target.value)} options={SUPPLIERS.map((s) => ({ value: s.id, label: s.nome }))} />
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <MoneyField label="Valor" value={valor} onChange={(e) => setValor(e.target.value)} className="font-semibold" />
          <TextField label="O que foi comprado" value={oque} onChange={(e) => setOque(e.target.value)} />
        </div>
        <div role="radiogroup" aria-label="Pago com" className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Pago com</span>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(WAY_LABEL) as Way[]).map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={w === way}
                onClick={() => setWay(w)}
                className={cx('min-h-12 rounded-12 px-1 text-14 font-semibold', w === way ? 'border-2 border-wine bg-[#FBF3F3] text-wine' : 'border border-line bg-surface text-ink')}
              >
                {WAY_LABEL[w]}
              </button>
            ))}
          </div>
          <span className="text-13 text-support">{way === 'caixa' ? 'Sai da gaveta do turno aberto e aparece no fechamento.' : 'Registrada como despesa paga pela conta principal.'}</span>
        </div>
        {error && <span className="text-13 font-medium text-bad-ink">{error}</span>}
      </Modal>
    </Page>
  );
}
