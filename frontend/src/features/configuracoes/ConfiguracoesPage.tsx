import { useState } from 'react';
import { Link } from 'react-router';
import { Banner, Button, Card, Icon, MoneyField, Switch, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { usePending } from '@/hooks/usePending';
import { copyText } from '@/lib/clipboard';
import { cx } from '@/lib/cx';

type Tab = 'rest' | 'hor' | 'ent' | 'caixa' | 'imp' | 'card';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'rest', label: 'Restaurante' },
  { id: 'hor', label: 'Horários' },
  { id: 'ent', label: 'Entrega' },
  { id: 'caixa', label: 'Caixa' },
  { id: 'imp', label: 'Impressão' },
  { id: 'card', label: 'Cardápio digital' },
];
const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

/**
 * Configurações (artboard desktop 1440). Abas laterais no desktop, roláveis no celular.
 * SIMULADO: "Salvar" não persiste; os valores voltam ao recarregar.
 */
export function ConfiguracoesPage() {
  const toast = useToast();
  const pending = usePending();
  const [tab, setTab] = useState<Tab>('hor');
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(DAYS.flatMap((d) => [[d + 'a', true], [d + 'n', d !== 'Segunda']])));
  const [fees, setFees] = useState([
    ['Até 2 km', '6,00'],
    ['De 2 a 4 km', '8,00'],
    ['De 4 a 6 km', '10,00'],
    ['De 6 a 8 km', '12,00'],
  ]);
  const [confirmar, setConfirmar] = useState(true);
  const cardapioUrl = `${window.location.origin}/cardapio`;

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Configurações"
        description="Regras que valem para todo o sistema. Só os proprietários alteram."
        actions={
          <Link to="/design-system" className="tap text-14 font-semibold no-underline">
            Ver design system
          </Link>
        }
      />
      <div className="flex flex-wrap items-start gap-5">
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label="Seções"
          className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 md:mx-0 md:w-[220px] md:flex-none md:flex-col md:rounded-16 md:border md:border-line md:bg-surface md:p-2"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={cx(
                'min-h-11 flex-none rounded-10 border-0 px-3 text-left text-15 whitespace-nowrap',
                t.id === tab ? 'bg-wine-50 font-semibold text-wine' : 'bg-transparent font-medium text-ink-2 hover:bg-hover',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Card as="section" radius={18} role="tabpanel" className="flex min-w-0 flex-[1_1_560px] flex-col gap-4 p-5 md:p-6">
          {tab === 'rest' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Dados do restaurante</h2>
              <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))' }}>
                <TextField label="Nome no cardápio" defaultValue="Dois Corações Restaurante e Pizzaria" />
                <TextField label="CNPJ" defaultValue="" placeholder="[CNPJ DO RESTAURANTE]" hint="Dado não informado no design." />
                <TextField label="Telefone para clientes" defaultValue="(35) 3221-4080" type="tel" />
                <TextField label="Endereço" defaultValue="" placeholder="[ENDEREÇO DO RESTAURANTE]" hint="Dado não informado no design." />
              </div>
            </>
          )}
          {tab === 'hor' && (
            <>
              <div className="flex flex-col gap-1">
                <h2 className="m-0 text-20 font-semibold">Horários de funcionamento</h2>
                <p className="m-0 text-14 text-body">O cardápio digital usa estes horários para escolher o que destacar e o que deixar só para consulta.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  ['Almoço, restaurante', '11h às 15h', 'Refeições em destaque'],
                  ['Noite, pizzaria', '18h às 23h30', 'Pizzas em destaque'],
                ].map(([t, h, s]) => (
                  <div key={t} className="flex flex-col gap-0.5 rounded-14 border border-line-2 bg-subtle px-4 py-3.5">
                    <strong className="font-semibold">{t}</strong>
                    <span className="text-22 font-semibold">{h}</span>
                    <span className="text-13 text-support">{s}</span>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] border-collapse text-14">
                  <thead>
                    <tr>
                      {['Dia', 'Almoço', 'Noite'].map((h) => (
                        <th key={h} scope="col" className="border-b border-line-2 px-2 py-2 text-left text-13 font-semibold text-meta">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map((d) => (
                      <tr key={d}>
                        <th scope="row" className="border-b border-line-3 px-2 py-1.5 text-left font-semibold">
                          {d}
                        </th>
                        {(['a', 'n'] as const).map((k) => {
                          const v = !!open[d + k];
                          return (
                            <td key={k} className="border-b border-line-3 px-2 py-1.5">
                              <span className="flex min-h-11 items-center gap-2.5">
                                <Switch checked={v} label={`${k === 'a' ? 'Almoço' : 'Noite'} de ${d}`} onChange={(nv) => setOpen({ ...open, [d + k]: nv })} />
                                <span className={cx('text-14', v ? 'text-ok-ink' : 'text-meta')}>{v ? 'Aberto' : 'Fechado'}</span>
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {tab === 'ent' && (
            <>
              <div className="flex flex-col gap-1">
                <h2 className="m-0 text-20 font-semibold">Taxa de entrega</h2>
                <p className="m-0 text-14 text-body">Calculada pela distância da rota, do restaurante até o endereço do cliente.</p>
              </div>
              <table className="w-full border-collapse text-15">
                <thead>
                  <tr>
                    <th scope="col" className="border-b border-line-2 px-2 py-2 text-left text-13 font-semibold text-meta">
                      Distância pela rota
                    </th>
                    <th scope="col" className="border-b border-line-2 px-2 py-2 text-right text-13 font-semibold text-meta">
                      Taxa
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {fees.map(([faixa, valor], i) => (
                    <tr key={faixa}>
                      <td className="border-b border-line-3 px-2 py-2.5">{faixa}</td>
                      <td className="border-b border-line-3 px-2 py-1.5 text-right">
                        <span className="inline-flex h-11 w-[140px] items-center gap-1.5 rounded-12 border-[1.5px] border-field px-3 focus-within:border-ink">
                          <span className="text-support">R$</span>
                          <input
                            aria-label={`Taxa ${faixa}`}
                            inputMode="decimal"
                            value={valor}
                            onChange={(e) => setFees(fees.map((f, j) => (j === i ? [f[0] ?? '', e.target.value] : f)))}
                            className="w-full min-w-0 border-0 bg-transparent text-right text-16 outline-none"
                          />
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="px-2 py-2.5">Acima de 8 km</td>
                    <td className="px-2 py-2.5 text-right font-semibold text-bad-ink">Não entregamos</td>
                  </tr>
                </tbody>
              </table>
              <Banner tone="info" title="Taxa do motoboy">
                A taxa cobrada do cliente fica acumulada para o motoboy que fez a entrega e é paga no acerto do fim do dia.
              </Banner>
              <p className="m-0 text-13 text-meta">O cálculo da distância pela rota depende de um serviço de mapas no backend (pendente).</p>
            </>
          )}
          {tab === 'caixa' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Caixa por turno</h2>
              <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))' }}>
                <MoneyField label="Fundo fixo" defaultValue="200,00" hint="Fica na gaveta de um turno para o outro." />
                <MoneyField label="Limite por despesa paga pelo caixa" defaultValue="150,00" hint="Acima disso, só proprietários registram." />
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-14 font-semibold">Categorias de pequenas despesas</span>
                <div className="flex flex-wrap gap-1.5">
                  {['Gelo', 'Gás de cozinha', 'Hortifrúti', 'Embalagens', 'Limpeza'].map((c) => (
                    <span key={c} className="rounded-full bg-chip px-3 py-1.5 text-14">
                      {c}
                    </span>
                  ))}
                  <button type="button" onClick={() => pending('Nova categoria')} className="min-h-9 rounded-full border-[1.5px] border-dashed border-field bg-transparent px-3 text-14 text-body">
                    Nova categoria
                  </button>
                </div>
              </div>
            </>
          )}
          {tab === 'imp' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Impressão</h2>
              {[
                { nome: 'Impressora da cozinha', uso: 'Comandas dos pedidos confirmados', ok: true, sit: 'Conectada' },
                { nome: 'Impressora do balcão', uso: 'Cupom do cliente e resumo do caixa', ok: false, sit: 'Sem papel' },
              ].map((p) => (
                <div key={p.nome} className="flex flex-wrap items-center gap-3 rounded-14 border border-line-2 px-4 py-3.5">
                  <Icon name="imprimir" size={22} />
                  <span className="flex min-w-[180px] flex-1 flex-col">
                    <strong className="font-semibold">{p.nome}</strong>
                    <span className="text-13 text-support">{p.uso}</span>
                  </span>
                  <span className={cx('rounded-full px-2.5 py-[3px] text-12 font-bold', p.ok ? 'bg-ok-bg text-ok-ink' : 'bg-warn-bg text-warn-ink')}>{p.sit}</span>
                  <Button size="sm" onClick={() => pending('Imprimir teste')}>
                    Imprimir teste
                  </Button>
                </div>
              ))}
              <p className="m-0 text-13 text-meta">A situação das impressoras é ilustrativa: a integração com impressoras térmicas ainda não existe.</p>
            </>
          )}
          {tab === 'card' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Cardápio digital</h2>
              <div className="flex flex-wrap items-center gap-4">
                <span aria-hidden className="flex size-[120px] items-center justify-center rounded-14 border-[1.5px] border-dashed border-field bg-subtle p-2 text-center text-13 text-meta">
                  QR code do cardápio
                </span>
                <div className="flex min-w-[240px] flex-1 flex-col gap-2">
                  <TextField label="Endereço do cardápio" value={cardapioUrl} readOnly hint="No protótipo é o endereço local; o definitivo depende do domínio na VPS." />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      icon="copiar"
                      onClick={async () => {
                        const ok = await copyText(cardapioUrl);
                        toast.show({ message: ok ? 'Link do cardápio copiado.' : 'O navegador não permitiu copiar.', actionLabel: 'Ok' });
                      }}
                    >
                      Copiar link
                    </Button>
                    <Button size="sm" onClick={() => pending('Baixar QR para imprimir')}>
                      Baixar QR para imprimir
                    </Button>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-14 border border-line-2 px-4 py-3.5">
                <span className="flex flex-col">
                  <strong className="font-semibold">Confirmar pedidos do cardápio antes de preparar</strong>
                  <span className="text-13 text-support">O pedido entra como "Aguardando confirmação" para a equipe conferir.</span>
                </span>
                <Switch checked={confirmar} onChange={setConfirmar} label="Confirmar pedidos do cardápio antes de preparar" />
              </div>
            </>
          )}
          <div className="flex justify-end border-t border-line-2 pt-2">
            <Button variant="primary" className="h-12 px-5" onClick={() => toast.show({ message: 'Configurações salvas nesta sessão (simulado: não são gravadas).', actionLabel: 'Ok' })}>
              Salvar alterações
            </Button>
          </div>
        </Card>
      </div>
    </Page>
  );
}
