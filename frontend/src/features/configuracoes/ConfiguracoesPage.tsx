import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { Banner, Button, Card, ErrorState, Icon, LoadingRows, MoneyField, Switch, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { usePending } from '@/hooks/usePending';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { DIAS, type Configuracoes } from '@/domain/configuracoes';
import { brlInput, parseBRL } from '@/lib/format';
import { copyText } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { AcessoRede } from './AcessoRede';

type Tab = 'rest' | 'hor' | 'ent' | 'caixa' | 'imp' | 'card' | 'acesso';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'rest', label: 'Restaurante' },
  { id: 'hor', label: 'Horários' },
  { id: 'ent', label: 'Entrega' },
  { id: 'caixa', label: 'Caixa' },
  { id: 'imp', label: 'Impressão' },
  { id: 'card', label: 'Cardápio digital' },
  { id: 'acesso', label: 'Acesso' },
];

/**
 * Configurações (artboard desktop 1440). Abas laterais no desktop, roláveis no celular.
 * Dados em `services.configuracoes` (simulado: o que é salvo vale até recarregar a página).
 */
export function ConfiguracoesPage() {
  const load = useCallback(() => services.configuracoes.get(), []);
  const res = useResource(load);
  if (res.status === 'loading')
    return (
      <Page>
        <Card className="p-5">
          <LoadingRows label="Carregando configurações" />
        </Card>
      </Page>
    );
  if (res.status === 'error')
    return (
      <Page>
        <ErrorState title="As configurações não carregaram" onRetry={res.reload} />
      </Page>
    );
  return <ConfiguracoesForm inicial={res.data} />;
}

function ConfiguracoesForm({ inicial }: { inicial: Configuracoes }) {
  const toast = useToast();
  const pending = usePending();
  const [tab, setTab] = useState<Tab>('hor');
  const [cfg, setCfg] = useState(inicial);
  const [ent, setEnt] = useState(() => ({
    base: brlInput(inicial.entrega.base),
    kmBase: String(inicial.entrega.kmBase).replace('.', ','),
    porKm: brlInput(inicial.entrega.porKm),
    maxKm: String(inicial.entrega.maxKm).replace('.', ','),
    origem: inicial.entrega.origem,
  }));
  const [fundo, setFundo] = useState(brlInput(inicial.caixa.fundoFixo));
  const [limite, setLimite] = useState(brlInput(inicial.caixa.limiteDespesa));
  const [error, setError] = useState('');
  const cardapioUrl = `${window.location.origin}/cardapio`;
  const rest = cfg.restaurante;
  const setRest = (patch: Partial<Configuracoes['restaurante']>) => setCfg({ ...cfg, restaurante: { ...rest, ...patch } });

  const save = async () => {
    const num = (t: string) => {
      const v = Number(t.replace(',', '.'));
      return t.trim() && Number.isFinite(v) && v >= 0 ? v : null;
    };
    const entrega = { base: parseBRL(ent.base), kmBase: num(ent.kmBase), porKm: parseBRL(ent.porKm), maxKm: num(ent.maxKm) };
    const fundoN = parseBRL(fundo);
    const limiteN = parseBRL(limite);
    if (entrega.base === null || entrega.porKm === null || entrega.kmBase === null || !entrega.maxKm || entrega.base < 0 || entrega.porKm < 0) {
      return setError('Confira a taxa de entrega: use valores como 8,00 e distâncias como 3.');
    }
    if (entrega.maxKm < entrega.kmBase) return setError('A distância máxima precisa ser maior que a da taxa base.');
    if (fundoN === null || fundoN < 0 || limiteN === null || limiteN < 0) return setError('Confira o fundo fixo e o limite por despesa do caixa.');
    if (
      cfg.turnos.some((t) => t.id && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.inicio ?? '')) ||
      cfg.turnos.some((t) => t.id && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.fim ?? ''))
    ) {
      return setError('Use os horários no formato 18:00.');
    }
    setError('');
    try {
      await services.configuracoes.salvar({
        ...cfg,
        entrega: { base: entrega.base, kmBase: entrega.kmBase, porKm: entrega.porKm, maxKm: entrega.maxKm, origem: ent.origem.trim() },
        caixa: { ...cfg.caixa, fundoFixo: fundoN, limiteDespesa: limiteN },
      });
    } catch (e) {
      return setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
    toast.show({
      message: cfg.turnos.some((t) => t.id)
        ? 'Horários e cardápio digital salvos. As outras seções ainda são simuladas.'
        : 'Configurações salvas nesta sessão (simulado: valem até recarregar a página).',
      actionLabel: 'Ok',
    });
  };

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
              <div
                className="grid gap-3.5"
                style={{
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
                }}
              >
                <TextField label="Nome no cardápio" value={rest.nome} onChange={(e) => setRest({ nome: e.target.value })} />
                <TextField
                  label="CNPJ"
                  value={rest.cnpj}
                  onChange={(e) => setRest({ cnpj: e.target.value })}
                  placeholder="[CNPJ DO RESTAURANTE]"
                  hint="Dado não informado no design."
                />
                <TextField label="Telefone para clientes" value={rest.telefone} onChange={(e) => setRest({ telefone: e.target.value })} type="tel" />
                <TextField
                  label="Endereço"
                  value={rest.endereco}
                  onChange={(e) => setRest({ endereco: e.target.value })}
                  placeholder="[ENDEREÇO DO RESTAURANTE]"
                  hint="Dado não informado no design."
                />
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
                {cfg.turnos.map((turno, k) => (
                  <div key={turno.titulo} className="flex flex-col gap-0.5 rounded-14 border border-line-2 bg-subtle px-4 py-3.5">
                    <strong className="font-semibold">{turno.titulo}</strong>
                    {turno.id ? (
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <TextField
                          label="Abre"
                          value={turno.inicio ?? ''}
                          placeholder="18:00"
                          inputMode="numeric"
                          onChange={(e) =>
                            setCfg({
                              ...cfg,
                              turnos: cfg.turnos.map((t, j) => (j === k ? { ...t, inicio: e.target.value } : t)),
                            })
                          }
                        />
                        <TextField
                          label="Fecha"
                          value={turno.fim ?? ''}
                          placeholder="23:30"
                          inputMode="numeric"
                          onChange={(e) =>
                            setCfg({
                              ...cfg,
                              turnos: cfg.turnos.map((t, j) => (j === k ? { ...t, fim: e.target.value } : t)),
                            })
                          }
                        />
                      </div>
                    ) : (
                      <span className="text-22 font-semibold">{turno.horario}</span>
                    )}
                    <span className="text-13 text-support">{turno.destaque}</span>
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
                    {DIAS.map((d) => (
                      <tr key={d}>
                        <th scope="row" className="border-b border-line-3 px-2 py-1.5 text-left font-semibold">
                          {d}
                        </th>
                        {(['almoco', 'noite'] as const).map((k) => {
                          const v = cfg.horarios[d][k];
                          return (
                            <td key={k} className="border-b border-line-3 px-2 py-1.5">
                              <span className="flex min-h-11 items-center gap-2.5">
                                <Switch
                                  checked={v}
                                  label={`${k === 'almoco' ? 'Almoço' : 'Noite'} de ${d}`}
                                  onChange={(nv) =>
                                    setCfg({
                                      ...cfg,
                                      horarios: {
                                        ...cfg.horarios,
                                        [d]: { ...cfg.horarios[d], [k]: nv },
                                      },
                                    })
                                  }
                                />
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
                <p className="m-0 text-14 text-body">
                  Pela distância de carro, do restaurante até o cliente: um valor-base até uma distância e um valor por km excedente, arredondado para cima (EST-02).
                </p>
              </div>
              <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))' }}>
                <MoneyField label="Valor-base" value={ent.base} onChange={(e) => setEnt({ ...ent, base: e.target.value })} />
                <TextField label="Vale até (km)" value={ent.kmBase} inputMode="decimal" onChange={(e) => setEnt({ ...ent, kmBase: e.target.value })} />
                <MoneyField label="Por km excedente" value={ent.porKm} onChange={(e) => setEnt({ ...ent, porKm: e.target.value })} />
                <TextField label="Entrega até (km)" value={ent.maxKm} inputMode="decimal" onChange={(e) => setEnt({ ...ent, maxKm: e.target.value })} hint="Acima disso, só a equipe libera, com motivo." />
              </div>
              <TextField label="Endereço do restaurante (de onde a rota parte)" value={ent.origem} placeholder="Rua, número, bairro, cidade" onChange={(e) => setEnt({ ...ent, origem: e.target.value })} />
              <Banner tone={cfg.integracoes.rota ? 'success' : 'info'} title={cfg.integracoes.rota ? 'Cálculo pela rota ligado' : 'Cálculo pela rota desligado'}>
                {cfg.integracoes.rota
                  ? 'A taxa sai do cálculo pelo Google. Se o cálculo falhar, a equipe informa a taxa e o motivo fica registrado.'
                  : 'Falta a chave do Google Maps no servidor. Enquanto isso, a equipe informa a taxa em cada pedido e o cardápio do cliente usa a taxa fixa.'}
              </Banner>
              <Banner tone="info" title="Remuneração do entregador">
                O entregador recebe a taxa calculada de cada entrega, mesmo com frete grátis para o cliente, e é pago à parte, no acerto.
              </Banner>
            </>
          )}
          {tab === 'caixa' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Caixa por turno</h2>
              <div
                className="grid gap-3.5"
                style={{
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
                }}
              >
                <MoneyField label="Fundo fixo" value={fundo} onChange={(e) => setFundo(e.target.value)} hint="Fica na gaveta de um turno para o outro." />
                <MoneyField
                  label="Limite por despesa paga pelo caixa"
                  value={limite}
                  onChange={(e) => setLimite(e.target.value)}
                  hint="Acima disso, só proprietários registram."
                />
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-14 font-semibold">Categorias de pequenas despesas</span>
                <div className="flex flex-wrap gap-1.5">
                  {cfg.caixa.categorias.map((c) => (
                    <span key={c} className="rounded-full bg-chip px-3 py-1.5 text-14">
                      {c}
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={() => pending('Nova categoria')}
                    className="min-h-9 rounded-full border-[1.5px] border-dashed border-field bg-transparent px-3 text-14 text-body"
                  >
                    Nova categoria
                  </button>
                </div>
              </div>
            </>
          )}
          {tab === 'imp' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Impressão</h2>
              <div className="flex flex-wrap items-center gap-3 rounded-14 border border-line-2 px-4 py-3.5">
                <Icon name="imprimir" size={22} />
                <span className="flex min-w-[180px] flex-1 flex-col">
                  <strong className="font-semibold">Celark do caixa, bobina de 80 mm</strong>
                  <span className="text-13 text-support">Comandas da cozinha (pedido, acréscimo, cancelamento e mudança de mesa) saem sozinhas. O cupom do cliente, só quando alguém pede.</span>
                </span>
                <Link to="/impressao" className="tap text-14 font-semibold no-underline">
                  Abrir a tela da impressora
                </Link>
              </div>
              <p className="m-0 text-13 text-meta">A impressão é feita pelo navegador do computador ligado à Celark, que deve ficar com a tela da impressora aberta.</p>
            </>
          )}
          {tab === 'card' && (
            <>
              <h2 className="m-0 text-20 font-semibold">Cardápio digital</h2>
              <div className="flex flex-wrap items-center gap-4">
                <span
                  aria-hidden
                  className="flex size-[120px] items-center justify-center rounded-14 border-[1.5px] border-dashed border-field bg-subtle p-2 text-center text-13 text-meta"
                >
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
                        toast.show({
                          message: ok ? 'Link do cardápio copiado.' : 'O navegador não permitiu copiar.',
                          actionLabel: 'Ok',
                        });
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
                <Switch
                  checked={cfg.cardapio.confirmarPedidos}
                  onChange={(v) => setCfg({ ...cfg, cardapio: { confirmarPedidos: v } })}
                  label="Confirmar pedidos do cardápio antes de preparar"
                />
              </div>
              <Banner tone={cfg.integracoes.whatsapp ? 'success' : 'info'} title={cfg.integracoes.whatsapp ? 'Avisos pelo WhatsApp ligados' : 'Avisos pelo WhatsApp desligados'}>
                {cfg.integracoes.whatsapp
                  ? 'Quem aceitar no cardápio recebe: confirmado, alterado, pronto para retirar, saiu para entrega, recusado ou cancelado.'
                  : 'Falta a conta do WhatsApp oficial no servidor (item 5 da seção 8). Os avisos ficam registrados como não enviados.'}
              </Banner>
            </>
          )}
          {tab === 'acesso' && <AcessoRede />}
          {/* O acesso pela rede salva cada ação na hora; as outras abas, pelo botão. */}
          {tab !== 'acesso' && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line-2 pt-2">
              {error && <span className="text-13 font-medium text-bad-ink">{error}</span>}
              <Button variant="primary" className="h-12 px-5" onClick={() => void save()}>
                Salvar alterações
              </Button>
            </div>
          )}
        </Card>
      </div>
    </Page>
  );
}
