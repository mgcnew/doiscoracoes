import { useState } from 'react';
import { Button, Card, Icon, MoneyField, Radio, Switch, TextField, useToast } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { Page, PageHeader } from '@/components/layout/Page';
import { usePending } from '@/hooks/usePending';
import { useLive } from '@/hooks/useLive';
import { services } from '@/services';
import type { PromoStatus } from '@/domain/produtos';
import { brl, parseBRL } from '@/lib/format';
import { isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';

type Place = 'banner' | 'lista' | 'entrada';
const PLACES: Array<{ id: Place; label: string; help: string }> = [
  { id: 'banner', label: 'Banner no topo do cardápio', help: 'Fica visível enquanto a promoção valer' },
  { id: 'lista', label: 'Etiqueta na lista de produtos', help: 'Mais discreto, junto ao preço' },
  { id: 'entrada', label: 'Aviso ao abrir o cardápio', help: 'No máximo uma vez por dia para cada cliente' },
];
const PILL: Record<PromoStatus, { label: string; cls: string }> = {
  ativa: { label: 'Ativa', cls: 'bg-ok-bg text-ok-ink' },
  pausada: { label: 'Pausada', cls: 'bg-warn-bg text-warn-ink' },
  encerrada: { label: 'Encerrada', cls: 'bg-chip text-body' },
  agendada: { label: 'Agendada', cls: 'bg-info-bg text-info-ink' },
  rascunho: { label: 'Rascunho', cls: 'bg-chip text-body' },
};

const PRECO_NORMAL = 52.9;

/** Promoções (artboard desktop 1440): campanhas + nova promoção com prévia. Dados em `services.promocoes`. */
export function PromocoesPage() {
  const toast = useToast();
  const pending = usePending();
  const promos = useLive(services.promocoes);
  const [titulo, setTitulo] = useState('Pizza M marguerita por R$ 44,90');
  const [preco, setPreco] = useState('44,90');
  const [inicio, setInicio] = useState('01/12/2026');
  const [fim, setFim] = useState('');
  const [place, setPlace] = useState<Place>('banner');
  const [error, setError] = useState('');

  const precoN = parseBRL(preco);

  const save = async (st: 'agendada' | 'rascunho') => {
    if (!titulo.trim()) return setError('Escreva o texto do destaque.');
    if (precoN === null || precoN <= 0 || precoN >= PRECO_NORMAL) return setError('O preço da promoção precisa ser menor que o preço normal.');
    if (!isValidDate(inicio)) return setError('Data de início no formato dd/mm/aaaa.');
    if (fim && !isValidDate(fim)) return setError('Data final no formato dd/mm/aaaa, ou deixe em branco.');
    setError('');
    await services.promocoes.criar({
      nome: titulo.trim(),
      desc: `${PLACES.find((x) => x.id === place)?.label ?? ''}, Pizza M marguerita`,
      datas: `De ${inicio.slice(0, 5)}${fim ? ` a ${fim.slice(0, 5)}` : ', sem data final'}`,
      st,
    });
    toast.show({ message: st === 'agendada' ? `Promoção agendada para ${inicio.slice(0, 5)}.` : 'Rascunho salvo.' });
  };

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader title="Promoções" description="A oferta aparece no cardápio só dentro das datas, no horário de venda e enquanto os produtos estiverem disponíveis." />
      <div className="flex flex-wrap items-start gap-5">
        <section aria-labelledby="lst-t" className="flex min-w-0 flex-[2_1_400px] flex-col gap-2.5">
          <h2 id="lst-t" className="m-0 text-16 font-semibold">
            Campanhas
          </h2>
          {promos.map((p) => {
            const canToggle = p.st === 'ativa' || p.st === 'pausada';
            return (
              <Card as="article" key={p.id} className="flex items-center gap-3.5 p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <strong className="font-semibold">{p.nome}</strong>
                    <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', PILL[p.st].cls)}>{PILL[p.st].label}</span>
                  </span>
                  <span className="text-14 text-body">{p.desc}</span>
                  <span className="text-13 text-meta">{p.datas}</span>
                </div>
                {canToggle && (
                  <Switch
                    checked={p.st === 'ativa'}
                    label={`Promoção ativa: ${p.nome}`}
                    onChange={(v) => void services.promocoes.definirAtiva(p.id, v)}
                  />
                )}
              </Card>
            );
          })}
        </section>

        <Card as="section" radius={18} aria-labelledby="nv-t" className="flex w-full flex-[3_1_640px] flex-wrap gap-5 p-5 md:p-[22px]">
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
            <h2 id="nv-t" className="m-0 text-18 font-semibold">
              Nova promoção
            </h2>
            <TextField label="Texto do destaque" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            <div className="flex flex-col gap-1.5">
              <span className="text-14 font-semibold">Produtos</span>
              <div className="flex flex-wrap gap-1.5">
                <span className="flex h-10 items-center gap-1 rounded-full border border-line bg-chip pr-1 pl-3 text-14 font-semibold">
                  Pizza M marguerita
                  <button type="button" aria-label="Remover Pizza M marguerita" onClick={() => pending('Trocar produtos da promoção')} className="flex size-9 items-center justify-center rounded-full border-0 bg-transparent text-body">
                    <Icon name="fechar" size={16} />
                  </button>
                </span>
                <button type="button" onClick={() => pending('Adicionar produto à promoção')} className="h-10 rounded-full border-[1.5px] border-dashed border-field bg-transparent px-3 text-14 font-semibold text-body">
                  Adicionar produto
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <MoneyField label="Preço normal" value="52,90" disabled readOnly className="text-meta" />
              <MoneyField label="Preço na promoção" value={preco} onChange={(e) => setPreco(e.target.value)} />
              <TextField label="Começa em" value={inicio} onChange={(e) => setInicio(e.target.value)} inputMode="numeric" />
              <TextField
                label={
                  <>
                    Termina em <span className="font-normal text-meta">(opcional)</span>
                  </>
                }
                value={fim}
                placeholder="Sem data final"
                onChange={(e) => setFim(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div role="radiogroup" aria-label="Onde aparece" className="flex flex-col gap-1.5">
              <span className="text-14 font-semibold">Onde aparece</span>
              {PLACES.map((p) => (
                <Radio key={p.id} name="place" checked={place === p.id} onChange={() => setPlace(p.id)} className={cx('min-h-14 rounded-12 bg-surface px-3 py-2', place === p.id ? 'border-2 border-wine' : 'border border-line')}>
                  <span className="flex flex-col">
                    <span className="font-semibold">{p.label}</span>
                    <span className="text-13 text-support">{p.help}</span>
                  </span>
                </Radio>
              ))}
            </div>
            {error && <span className="text-13 font-medium text-bad-ink">{error}</span>}
            <div className="flex flex-wrap gap-2.5">
              <Button className="h-12 px-[18px]" onClick={() => void save('rascunho')}>
                Salvar rascunho
              </Button>
              <Button variant="primary" className="h-12 flex-1" onClick={() => void save('agendada')}>
                Agendar para {inicio.slice(0, 5)}
              </Button>
            </div>
          </div>

          <div className="flex flex-[0_0_248px] flex-col gap-2 max-sm:flex-1">
            <span className="text-13 font-semibold text-meta">Prévia no celular do cliente</span>
            <div aria-hidden className="flex flex-col gap-2 rounded-[28px] border-[6px] border-ink bg-bg p-3">
              <Logo width={96} />
              {place === 'banner' && (
                <div className="flex flex-col gap-[3px] rounded-14 bg-wine p-3 text-white">
                  <span className="text-11 font-semibold text-gold-light">A partir de {inicio.slice(0, 5)}</span>
                  <strong className="font-display text-16 leading-[1.2] font-semibold">{titulo}</strong>
                  <span className="text-11 text-[#F3D9DB]">Antes {brl(PRECO_NORMAL)}</span>
                </div>
              )}
              <div className="flex items-center gap-2 border-b border-line-2 py-2">
                <span className="size-10 flex-none rounded-10 bg-gold-50" />
                <span className="flex flex-1 flex-col text-12">
                  <strong className="font-semibold">Pizza M marguerita</strong>
                  <span>
                    <strong>{brl(precoN ?? 0)}</strong> <span className="text-meta line-through">{brl(PRECO_NORMAL)}</span>
                  </span>
                </span>
                <span className="rounded-full bg-gold-50 px-1.5 py-0.5 text-[10px] font-bold text-gold-ink">Promoção</span>
              </div>
              <div className="flex items-center gap-2 border-b border-line-2 py-2">
                <span className="size-10 flex-none rounded-10 bg-gold-50" />
                <span className="flex flex-col text-12">
                  <strong className="font-semibold">Pizza G calabresa</strong>
                  <span>R$ 64,90</span>
                </span>
              </div>
              {place === 'entrada' && (
                <div className="flex flex-col gap-0.5 rounded-12 border border-line bg-surface p-2.5">
                  <strong className="text-13">{titulo}</strong>
                  <span className="text-11 text-support">Aparece ao abrir o cardápio, no máximo uma vez por dia.</span>
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    </Page>
  );
}
