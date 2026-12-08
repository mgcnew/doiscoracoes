import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Card, Checkbox, Icon, Modal, MoneyField, Radio, Segmented, SelectField, StatusPill, TextField, buttonClasses, useToast, type IconName } from '@/components/ui';
import { useOrders } from '@/hooks/useOrders';
import { Page } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { imprimirHtml } from '@/lib/imprimir';
import { services } from '@/services';
import {
  KIND_INFO,
  diferenca,
  esperadoNaGaveta,
  ficaNaGaveta,
  fundoDeAbertura,
  podeFechar,
  rotuloDiferenca,
  temDiferenca,
  type CaixaTurno,
  type CashFormKind,
  type CashMove,
  type CashStep,
  type Fechamento,
  type Motivo,
} from '@/domain/caixa';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { TONE_CLASSES } from '@/components/ui/tone';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';

const STEPS: Array<{ id: CashStep; label: string }> = [
  { id: 'abrir', label: 'Abrir' },
  { id: 'turno', label: 'Movimentar' },
  { id: 'fechar', label: 'Conferir' },
  { id: 'fechado', label: 'Fechado' },
];

/** Textos dos diálogos de movimento. Os valores pré-preenchidos vêm de `services.caixa` (info.sugestoes). */
const CASH_FORMS = {
  troco: { title: 'Adicionar troco', help: 'Dinheiro que entra na gaveta para facilitar o troco.', motivoLabel: 'De onde veio', cta: 'Adicionar troco', sign: 1, effect: 'O dinheiro esperado na gaveta aumenta. Não conta como venda.' },
  sangria: { title: 'Fazer sangria', help: 'Retirada de dinheiro da gaveta durante o turno.', motivoLabel: 'Para onde vai', cta: 'Registrar sangria', sign: -1, effect: 'O dinheiro esperado na gaveta diminui. Não é despesa.' },
  despesa: { title: 'Pagar despesa', help: 'Pequena compra paga com dinheiro da gaveta.', motivoLabel: 'O que foi pago', cta: 'Registrar despesa', sign: -1, effect: 'O dinheiro esperado diminui e a despesa já aparece no financeiro, com data, hora e seu nome.' },
} as const satisfies Record<CashFormKind, unknown>;

const KIND_ICON: Record<string, IconName> = {
  abertura: 'abertura',
  venda: 'venda',
  devolucao: 'devolucao',
  troco: 'troco',
  sangria: 'sangria',
  despesa: 'despesa',
  reversao: 'devolucao',
};

function useCaixa() {
  return useSyncExternalStore(services.caixa.subscribe, services.caixa.snapshot);
}

/**
 * Caixa do turno (artboards desktop 1440 e celular 390): abrir contando o fundo (FIN-009),
 * movimentar (troco, sangria, despesa), conferir e fechar com sangria opcional (C-Q07).
 */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function CaixaPage() {
  const carregando = useCarregando(services.caixa);
  return carregando ? <EsqueletoPagina formato="cartoes" titulo="Caixa do turno" /> : <CaixaPageConteudo />;
}

function CaixaPageConteudo() {
  const { step, moves, fechamento, info, conferencia: conf } = useCaixa();
  const turno = info.turno;
  const toast = useToast();
  const [form, setForm] = useState<CashFormKind | null>(null);
  const [counted, setCounted] = useState(turno.contadoPadrao);
  const [motivo, setMotivo] = useState<Motivo>('');
  const [ciente, setCiente] = useState(false);
  const [just, setJust] = useState('');
  const [sangria, setSangria] = useState('');
  const [destino, setDestino] = useState('Cofre');
  const [erro, setErro] = useState('');

  // CX-001: às cegas, o operador não vê o esperado até conferir a contagem.
  const asCegas = conf?.asCegas ?? false;
  const esperadoVisivel: number | null = asCegas ? null : (conf?.esperado ?? esperadoNaGaveta(moves));
  const esperado = esperadoVisivel ?? 0;
  const [modoContagem, setModoContagem] = useState<'total' | 'notas'>('total');
  const [notas, setNotas] = useState<Record<string, string>>({});
  const totalNotas = somaDasNotas(notas);
  const digitado = modoContagem === 'notas' ? totalNotas : (parseBRL(counted) ?? 0);
  const conferido = !!conf && conf.contagens > 0 && conf.ultima !== null;
  // Conferida a contagem, vale a última conferida (o servidor fecha com ela).
  const encontrado = conferido ? (conf.ultima ?? 0) : digitado;
  const precisaConferir = asCegas;
  const podeRecontar = conferido && (conf?.contagens ?? 0) < 2;
  const [conferindo, setConferindo] = useState(false);
  const conferir = async () => {
    setConferindo(true);
    try {
      await services.caixa.conferir(digitado);
      setErro('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível conferir.');
    } finally {
      setConferindo(false);
    }
  };
  const dif = diferenca(encontrado, esperado);
  const hasDif = temDiferenca(dif);
  const valorSangria = parseBRL(sangria) ?? 0;
  const sangriaOk = valorSangria >= 0 && valorSangria <= encontrado && (valorSangria === 0 || destino.trim().length > 0);
  const canClose = !precisaConferir && podeFechar(dif, motivo, ciente, just) && sangriaOk;
  const fica = ficaNaGaveta(encontrado, valorSangria);
  const fundo = fundoDeAbertura(moves);
  const idx = STEPS.findIndex((s) => s.id === step);
  const difText = hasDif ? `${dif < 0 ? '− ' : '+ '}${brl(Math.abs(dif))}` : 'R$ 0,00';
  const outrosTotal = info.outrasFormas.reduce((s, o) => s + o.valor, 0);

  const close = async () => {
    if (!canClose) return;
    try {
      await services.caixa.fechar({
        encontrado,
        motivo: hasDif ? (motivo === 'sei' ? 'sei' : 'nao') : null,
        justificativa: hasDif && motivo === 'sei' ? just.trim() : '',
        sangria: valorSangria > 0 ? { valor: valorSangria, destino: destino.trim() } : null,
      });
      setErro('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível fechar o caixa.');
    }
  };

  const restart = () => {
    services.caixa.novoTurno();
    setCounted(turno.contadoPadrao);
    setMotivo('');
    setCiente(false);
    setJust('');
    setSangria('');
    setNotas({});
    setModoContagem('total');
  };

  return (
    <Page className="xl:px-9 xl:pb-10">
      {/* Etapas (tablet/desktop) */}
      <ol aria-label="Etapas do turno" className="m-0 hidden list-none flex-wrap gap-2 p-0 md:flex">
        {STEPS.map((s, i) => (
          <li
            key={s.id}
            aria-current={i === idx ? 'step' : undefined}
            className={cx(
              'flex h-9 items-center gap-2 rounded-full pr-3.5 pl-1.5 text-14',
              i === idx ? 'bg-ink font-semibold text-white' : i < idx ? 'border border-line bg-surface font-semibold text-ok-ink' : 'border border-line bg-surface text-meta',
            )}
          >
            <span
              aria-hidden
              className={cx(
                'flex size-6 items-center justify-center rounded-full text-12 font-bold',
                i === idx ? 'bg-surface text-ink' : i < idx ? 'bg-ok-bg text-ok-ink' : 'bg-chip text-body',
              )}
            >
              {i + 1}
            </span>
            {s.label}
          </li>
        ))}
      </ol>

      {step === 'abrir' && <AbrirCaixa />}

      {step === 'turno' && (
        <div className="flex flex-col gap-3.5 md:gap-5">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-14 text-support md:hidden">
                {turno.operador}, turno da {turno.turno}
              </span>
              <h1 className="m-0 font-display text-26 font-semibold md:text-30">Caixa do turno</h1>
              <span className="hidden items-center gap-2.5 text-14 text-body md:flex">
                <StatusPill tone="success">Aberto</StatusPill>
                {turno.operador}, {turno.turno}, desde {turno.abertoAs}
              </span>
            </div>
            <span className="md:hidden">
              <StatusPill tone="success" size="md">
                Aberto {turno.abertoAs}
              </StatusPill>
            </span>
          </header>

          {/* Desktop: o valor da gaveta e as ações numa faixa só, com ícones pequenos. */}
          <Card as="section" radius={18} aria-labelledby="esp-d" className="hidden flex-wrap items-center justify-between gap-x-8 gap-y-4 p-[22px] md:flex">
            <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1">
              {esperadoVisivel === null ? (
                <AsCegas fundo={fundo} />
              ) : (
                <>
                  <h2 id="esp-d" className="m-0 text-14 font-semibold text-body">
                    Dinheiro que deve estar na gaveta
                  </h2>
                  <span className={cx('font-display text-[44px] leading-[1.05] font-semibold tabular-nums', esperado < 0 && 'text-bad-ink')}>{brl(esperado)}</span>
                  <span className="text-13 text-support">Inclui o fundo de abertura de {brl(fundo)}. Pix e cartões não entram na gaveta.</span>
                </>
              )}
            </div>
            <div className="flex flex-none flex-wrap items-center gap-2">
              <Button icon="troco" onClick={() => setForm('troco')}>
                Adicionar troco
              </Button>
              <Button icon="sangria" onClick={() => setForm('sangria')}>
                Sangria
              </Button>
              <Button icon="despesa" onClick={() => setForm('despesa')}>
                Pagar despesa
              </Button>
              <Button variant="primary" icon="cadeado" className="px-5" onClick={() => services.caixa.irParaConferencia()}>
                Fechar caixa
              </Button>
            </div>
            {esperadoVisivel !== null && esperado < 0 && <GavetaNegativa className="basis-full" />}
          </Card>

          <div className="flex flex-wrap items-stretch gap-2.5 md:hidden">
            <Card as="section" radius={18} aria-labelledby="esp-t" className="flex w-full flex-[1_1_300px] flex-col gap-1 p-[18px]">
              {esperadoVisivel === null ? (
                <AsCegas fundo={fundo} />
              ) : (
                <>
                  <h2 id="esp-t" className="m-0 text-14 font-semibold text-body">
                    Dinheiro que deve estar na gaveta
                  </h2>
                  <span className={cx('font-display text-40 leading-[1.05] font-semibold tabular-nums', esperado < 0 && 'text-bad-ink')}>{brl(esperado)}</span>
                  <span className="text-13 text-support">Inclui o fundo de abertura de {brl(fundo)}</span>
                  {esperado < 0 && <GavetaNegativa className="mt-2" />}
                </>
              )}
            </Card>
            <div className="grid w-full grid-cols-2 gap-2.5">
              <Tile icon="troco" tone="info" label="Adicionar troco" sub="Entra dinheiro na gaveta" onClick={() => setForm('troco')} />
              <Tile icon="sangria" tone="warning" label="Sangria" sub="Retirar dinheiro para o cofre" onClick={() => setForm('sangria')} />
              <Tile icon="despesa" tone="danger" label="Pagar despesa" sub="Pequena compra com dinheiro do caixa" onClick={() => setForm('despesa')} />
              <Tile icon="cadeado" strong label="Fechar caixa" sub="Contar a gaveta e encerrar o turno" onClick={() => services.caixa.irParaConferencia()} />
            </div>
          </div>

          <Card as="section" radius={18} className="flex items-center justify-between gap-2.5 px-4 py-3.5 md:hidden">
            <span className="flex flex-col">
              <span className="text-14 font-semibold">Pix e cartões no turno</span>
              <span className="text-13 text-support">Não entram na gaveta</span>
            </span>
            <strong className="font-bold">{brl(outrosTotal)}</strong>
          </Card>

          <ParaReceber />

          <Devolucoes />

          {/* Movimentos ocupam a largura; outros meios e fechamentos ficam empilhados ao lado. */}
          <div className="grid items-start gap-3.5 md:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
            <Card as="section" radius={18} aria-labelledby="mov-t" className="flex min-w-0 flex-col px-4 pt-3.5 pb-1.5 md:px-[22px] md:pt-5 md:pb-2">
              <div className="mb-1.5 flex items-baseline justify-between gap-3 md:mb-2">
                <h2 id="mov-t" className="m-0 text-15 font-semibold md:text-16">
                  <span className="md:hidden">Movimentos na gaveta</span>
                  <span className="hidden md:inline">Movimentos de dinheiro na gaveta</span>
                </h2>
                <span className="text-13 text-meta">
                  {moves.length} {moves.length === 1 ? 'movimento' : 'movimentos'}
                </span>
              </div>
              {asCegas && <p className="m-0 pb-2 text-13 text-support">Vendas e recebimentos em dinheiro aparecem depois da contagem do fechamento.</p>}
              {[...moves].reverse().map((m, i) => {
                const info = KIND_INFO[m.kind];
                return (
                  <div key={i} className="flex items-center gap-2.5 border-t border-line-3 py-2.5 md:gap-3.5">
                    <span className="hidden w-12 flex-none text-13 text-meta tabular-nums md:inline">{m.hora}</span>
                    <span aria-hidden className={cx('flex size-9 flex-none items-center justify-center rounded-12', TONE_CLASSES[info.tone].pill)}>
                      <Icon name={KIND_ICON[m.kind] ?? 'dinheiro'} size={18} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-14 font-semibold">{info.tipo}</span>
                      <span className="text-13 text-support">
                        <span className="md:hidden">{m.hora}, </span>
                        {m.desc}
                      </span>
                    </span>
                    <span
                      className={cx('font-bold whitespace-nowrap tabular-nums', m.valor >= 0 ? 'text-ok-ink' : 'text-bad-ink', m.revertido && 'line-through opacity-60')}
                      title={m.revertido ? 'Desfeito' : undefined}
                    >
                      {m.valor >= 0 ? '+ ' : '− '}
                      {brl(Math.abs(m.valor))}
                    </span>
                  </div>
                );
              })}
            </Card>

            <div className="hidden min-w-0 items-start gap-5 md:grid md:grid-cols-2 lg:flex lg:flex-col lg:items-stretch">
              <Card as="section" radius={18} aria-labelledby="out-t" className="flex flex-col px-[22px] pt-5 pb-4">
                <h2 id="out-t" className="m-0 mb-2 text-16 font-semibold">
                  Recebido por outros meios
                </h2>
                {info.outrasFormas.map((o) => (
                  <div key={o.nome} className={cx('flex justify-between gap-2 py-1 text-14', o.valor === 0 && 'text-meta')}>
                    <span className={o.valor === 0 ? undefined : 'text-body'}>{o.nome}</span>
                    <span className={cx('tabular-nums', o.valor > 0 && 'font-semibold text-ink')}>{brl(o.valor)}</span>
                  </div>
                ))}
                <div className="mt-1.5 flex justify-between gap-2 border-t border-line-2 pt-2.5 text-14">
                  <span className="font-semibold">Fora da gaveta</span>
                  <strong className="font-bold tabular-nums">{brl(outrosTotal)}</strong>
                </div>
                <p className="m-0 mt-2 text-13 text-support">Pix e cartão são conferidos no extrato e na maquininha; o que ficou com os entregadores é acertado com eles.</p>
              </Card>
              <div id="historico">
                <History historico={info.historico} />
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 'fechar' && (
        <div className="flex flex-col gap-3.5 md:gap-5">
          <header className="flex items-start gap-1">
            <button
              type="button"
              aria-label="Voltar ao turno"
              onClick={() => services.caixa.voltarAoTurno()}
              className="-ml-3 flex size-11 flex-none items-center justify-center border-0 bg-transparent text-ink md:hidden"
            >
              <Icon name="chevronEsquerda" size={22} />
            </button>
            <div className="flex flex-col gap-1 max-md:mt-1.5">
              <h1 className="m-0 font-display text-24 font-semibold md:text-30">
                <span className="md:hidden">Conferir e fechar</span>
                <span className="hidden md:inline">Conferir e fechar o caixa</span>
              </h1>
              <p className="m-0 hidden text-body md:block">Conte todo o dinheiro da gaveta, inclusive o fundo, e digite o total.</p>
            </div>
          </header>
          <div className="flex flex-wrap items-start gap-5">
            <section className="flex w-full flex-[1_1_440px] flex-col gap-4 md:rounded-18 md:border md:border-line md:bg-surface md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-14 font-semibold">Como quer contar?</span>
                <Segmented
                  label="Como quer contar"
                  value={modoContagem}
                  onChange={setModoContagem}
                  options={[
                    { value: 'total', label: 'Pelo total' },
                    { value: 'notas', label: 'Por notas e moedas' },
                  ]}
                />
              </div>
              {modoContagem === 'notas' && <NotasEMoedas valor={notas} onChange={setNotas} />}
              <label className={cx('flex flex-col gap-1.5 text-14 font-semibold', modoContagem === 'notas' && 'hidden')}>
                Dinheiro contado na gaveta
                <span className="flex h-[60px] items-center gap-2 rounded-14 border-2 border-ink bg-surface px-4 md:h-16">
                  <span className="text-18 font-medium text-support md:text-20">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={counted}
                    onChange={(e) => setCounted(e.target.value)}
                    aria-describedby="dif-box"
                    className="w-full min-w-0 border-0 bg-transparent p-0 text-[26px] font-bold text-ink outline-none md:text-30"
                  />
                </span>
              </label>
              {modoContagem === 'notas' && (
                <div className="flex items-baseline justify-between rounded-14 bg-bg px-4 py-3">
                  <span className="text-14 font-semibold">Total contado</span>
                  <strong className="font-display text-26 font-semibold tabular-nums">{brl(totalNotas)}</strong>
                </div>
              )}
              {precisaConferir ? (
                <div className="flex flex-col gap-2.5 rounded-14 border border-line bg-bg p-4">
                  <span className="flex items-start gap-2 text-14 text-body">
                    <Icon name="cadeado" size={18} className="mt-px text-meta" />
                    Contagem às cegas: conte tudo, inclusive o fundo, e toque em Conferir. Só então aparecem o esperado e a diferença. Dá para contar de novo uma vez.
                  </span>
                  <Button variant="primary" size="lg" loading={conferindo} disabled={digitado <= 0} onClick={() => void conferir()}>
                    Conferir contagem de {brl(digitado)}
                  </Button>
                </div>
              ) : (
              <>
              {conferido && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-14 text-body">
                  <span>
                    Contagem conferida: <strong className="text-ink">{brl(encontrado)}</strong>
                    {conf && conf.contagens > 1 && conf.primeira !== null && ` (a primeira foi ${brl(conf.primeira)})`}
                  </span>
                  {podeRecontar && (
                    <Button size="sm" loading={conferindo} disabled={digitado <= 0 || Math.abs(digitado - encontrado) < 0.005} onClick={() => void conferir()}>
                      Contei de novo: {brl(digitado)}
                    </Button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-2.5">
                <Metric label="Esperado" value={brl(esperado)} />
                <Metric label="Encontrado" value={brl(encontrado)} className="hidden md:flex" />
                <div className={cx('flex flex-col rounded-12 px-3 py-2.5 md:px-3.5 md:py-3', hasDif ? 'bg-warn-bg text-warn-ink' : 'bg-ok-bg text-ok-ink')}>
                  <span className="text-13">Diferença</span>
                  <strong className="font-bold md:text-18">{difText}</strong>
                </div>
              </div>
              {hasDif ? (
                <div id="dif-box" className="flex flex-col gap-3 rounded-14 border border-warn-line bg-warn-surface p-3.5 md:p-4">
                  <span className="flex items-start gap-2 text-14 text-body">
                    <Icon name="alerta" size={18} className="mt-px hidden text-warn-ink md:block" />
                    <span>
                      A diferença não impede o fechamento.<span className="hidden md:inline"> Conte de novo se quiser; depois registre o que aconteceu.</span>
                      <span className="md:hidden"> Registre o que aconteceu.</span>
                    </span>
                  </span>
                  <div role="radiogroup" aria-label="Motivo da diferença" className="flex flex-col gap-2">
                    <Radio name="motivo" checked={motivo === 'sei'} onChange={() => setMotivo('sei')} className={radioBox(motivo === 'sei')}>
                      Sei o motivo
                    </Radio>
                    {motivo === 'sei' && (
                      <TextField
                        label="Justificativa"
                        value={just}
                        onChange={(e) => setJust(e.target.value)}
                        placeholder="Ex.: troco a mais para a mesa 4"
                        className="h-11 rounded-10 text-15"
                        wrapperClassName="pl-1 [&>label]:text-13"
                      />
                    )}
                    <Radio name="motivo" checked={motivo === 'nao'} onChange={() => setMotivo('nao')} className={radioBox(motivo === 'nao')}>
                      Não sei o motivo
                    </Radio>
                  </div>
                  <Checkbox checked={ciente} onChange={setCiente} className="text-14 font-semibold">
                    Estou ciente da diferença de {rotuloDiferenca(dif, brl)} no meu turno
                  </Checkbox>
                </div>
              ) : (
                <div id="dif-box" className="flex items-center gap-2 rounded-14 bg-ok-bg px-4 py-3.5 font-semibold text-ok-ink">
                  <Icon name="ok" size={18} />
                  Os valores conferem.
                </div>
              )}
              </>
              )}
              <div className="flex flex-col gap-2.5 rounded-14 border border-line bg-surface p-3.5 md:border-0 md:bg-bg md:p-4">
                <span className="text-14 font-semibold">Sangria no fechamento (opcional)</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <MoneyField label="Retirar agora" value={sangria} placeholder="0,00" onChange={(e) => setSangria(e.target.value)} />
                  <TextField label="Para onde vai" value={destino} onChange={(e) => setDestino(e.target.value)} />
                </div>
                {!sangriaOk && <span className="text-13 font-medium text-bad-ink">A sangria não pode passar do dinheiro contado e precisa do destino.</span>}
                <div className="flex justify-between text-14">
                  <span className="text-body">Fica na gaveta para o próximo turno</span>
                  <strong>{brl(fica)}</strong>
                </div>
              </div>
              {erro && (
                <span role="alert" className="text-13 font-medium text-bad-ink">
                  {erro}
                </span>
              )}
            </section>
            <Card as="section" radius={18} className="hidden flex-[1_1_320px] flex-col gap-3 p-[22px] md:flex">
              <h2 className="m-0 text-16 font-semibold">O que acontece ao fechar</h2>
              <div className="flex justify-between gap-2 text-14">
                <span className="text-body">Sangria agora</span>
                <strong className="font-semibold">{brl(valorSangria)}</strong>
              </div>
              <div className="flex justify-between gap-2 border-b border-line-2 pb-2.5 text-14">
                <span className="text-body">Fica na gaveta</span>
                <strong className="text-18 font-bold">{brl(fica)}</strong>
              </div>
              <span className="text-13 font-semibold text-meta">Conferido com a maquininha</span>
              {info.outrasFormas.map((o) => (
                <div key={o.nome} className="flex items-center justify-between gap-2 text-14">
                  <span className="flex items-center gap-2">
                    <Icon name="ok" size={16} className="text-ok-ink" />
                    {o.nome}
                  </span>
                  <span>{brl(o.valor)}</span>
                </div>
              ))}
              <Button variant="primary" size="lg" className="mt-1.5" disabled={!canClose} onClick={() => void close()}>
                Fechar caixa
              </Button>
              <Button onClick={() => services.caixa.voltarAoTurno()}>Voltar ao turno</Button>
              {!canClose && (
                <span className="text-center text-13 text-support">
                  {precisaConferir ? 'Conte e toque em Conferir antes de fechar.' : sangriaOk ? 'Escolha o motivo e confirme a ciência para fechar.' : 'Confira a sangria.'}
                </span>
              )}
            </Card>
          </div>
          <div className="sticky bottom-[84px] -mx-4 border-t border-line bg-surface px-4 pt-3 pb-4 md:hidden">
            <Button variant="primary" size="lg" block disabled={!canClose} onClick={() => void close()}>
              Fechar caixa
            </Button>
          </div>
        </div>
      )}

      {step === 'fechado' && fechamento && (
        <div className="flex flex-wrap items-start gap-6">
          <Card as="section" radius={18} className="flex max-w-[600px] flex-[1_1_460px] flex-col gap-3.5 p-6 md:p-7">
            <span aria-hidden className="flex size-[52px] items-center justify-center rounded-full bg-ok-bg text-ok-ink">
              <Icon name="ok" size={26} />
            </span>
            <h1 className="m-0 font-display text-26 font-semibold md:text-28">Caixa fechado</h1>
            <p className="m-0 text-body">
              Turno da {turno.turno} de {turno.operador}, das {turno.abertoAs} às {turno.fechaAs}.{' '}
              {fechamento.sangria > 0 ? `Leve ${brl(fechamento.sangria)} da sangria e deixe ` : 'Deixe '}
              {brl(ficaNaGaveta(fechamento.encontrado, fechamento.sangria))} na gaveta para o próximo turno.
            </p>
            <div className="flex flex-col gap-2 rounded-14 bg-bg p-4 text-14">
              <Row label="Esperado na gaveta" value={brl(esperado)} />
              <Row label="Encontrado" value={brl(fechamento.encontrado)} />
              <Row label="Sangria no fechamento" value={brl(fechamento.sangria)} />
              <Row label="Fica na gaveta" value={brl(ficaNaGaveta(fechamento.encontrado, fechamento.sangria))} />
              <Row label="Diferença" value={rotuloDiferenca(diferenca(fechamento.encontrado, esperado), brl)} />
              <Row label="Registro" value={fechamento.registro} />
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                className="h-12 flex-1"
                icon="imprimir"
                onClick={() =>
                  void imprimirComprovante({
                    turno,
                    moves,
                    esperado,
                    encontrado: fechamento.encontrado,
                    primeira: conf && conf.contagens > 1 ? conf.primeira : null,
                    sangria: fechamento.sangria,
                    registro: fechamento.registro,
                    outras: info.outrasFormas,
                  })
                }
              >
                Imprimir comprovante
              </Button>
              <Button variant="primary" className="h-12 flex-1" onClick={restart}>
                Abrir próximo turno
              </Button>
            </div>
          </Card>
          <div className="flex-[1_1_340px]">
            <History
              historico={info.historico}
              // Na demonstração o fechamento de agora não está no histórico; com a API, já está.
              extra={services.auth.demo ? { quando: 'Sáb 28/11, noite', quem: `${turno.operador}, agora`, dif: diferenca(fechamento.encontrado, esperado) } : undefined}
            />
          </div>
        </div>
      )}

      <MoveDialog
        kind={form}
        onClose={() => setForm(null)}
        onDone={(msg) => {
          setForm(null);
          toast.show({ message: msg, undo: () => void services.caixa.desfazerUltimo().catch((e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível desfazer.' })) });
        }}
      />
    </Page>
  );
}

const radioBox = (on: boolean) =>
  cx('rounded-12 bg-surface px-3 text-15 font-medium', on ? 'border-2 border-wine' : 'border border-line');

function Metric({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cx('flex flex-col rounded-12 border border-line bg-surface px-3 py-2.5 md:border-0 md:bg-bg md:px-3.5 md:py-3', className)}>
      <span className="text-13 text-support">{label}</span>
      <strong className="font-semibold md:text-18">{value}</strong>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-body">{label}</span>
      <strong className="text-right font-semibold">{value}</strong>
    </div>
  );
}

function Tile({ icon, tone, label, sub, onClick, strong }: { icon: IconName; tone?: 'info' | 'warning' | 'danger'; label: string; sub: string; onClick: () => void; strong?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex min-h-[88px] flex-col items-start gap-2 rounded-16 p-3.5 text-left md:min-h-[132px] md:p-4',
        strong ? 'border-0 bg-wine text-white hover:bg-wine-700' : 'border-[1.5px] border-line bg-surface text-ink hover:bg-subtle',
      )}
    >
      <span
        aria-hidden
        className={cx('flex size-10 items-center justify-center rounded-12 md:size-11', strong ? 'bg-white/15 text-white' : tone && TONE_CLASSES[tone].pill)}
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="text-15 font-bold md:text-16">{label}</span>
      <span className={cx('hidden text-13 leading-[1.35] md:block', strong ? 'text-[#F3D9DB]' : 'text-support')}>{sub}</span>
    </button>
  );
}

function History({ historico, extra }: { historico: Fechamento[]; extra?: Fechamento }) {
  const rows = extra ? [extra, ...historico] : historico;
  return (
    <Card as="section" radius={18} className="flex flex-col px-[22px] pt-5 pb-2">
      <h2 className="m-0 mb-2 text-16 font-semibold">{extra ? 'Histórico de fechamentos' : 'Últimos fechamentos'}</h2>
      {rows.length === 0 && <p className="m-0 border-t border-line-3 py-3 text-14 text-meta">Nenhum turno fechado ainda.</p>}
      {rows.map((h) => (
        <div key={h.quando + h.quem} className="flex items-center justify-between gap-2.5 border-t border-line-3 py-2.5">
          <span className="flex flex-col">
            <span className="text-14 font-semibold">{h.quando}</span>
            <span className="text-13 text-meta">{h.quem}</span>
          </span>
          <span
            className={cx(
              'inline-flex items-center rounded-full px-2.5 py-[3px] text-13 font-semibold whitespace-nowrap',
              temDiferenca(h.dif) ? 'bg-warn-bg text-warn-ink' : 'bg-ok-bg text-ok-ink',
            )}
          >
            {rotuloDiferenca(h.dif, brl)}
          </span>
        </div>
      ))}
    </Card>
  );
}

function AbrirCaixa() {
  const { info } = useCaixa();
  const toast = useToast();
  const a = info.turno.anterior;
  const deixou = a?.deixou ?? null;
  const [fundo, setFundo] = useState(deixou === null ? '' : brlInput(deixou));
  const [justificativa, setJustificativa] = useState('');
  // CX-001: às cegas, o valor deixado não vem; o servidor avisa a diferença depois de informar.
  const asCegas = !!a && deixou === null;
  const [divergencia, setDivergencia] = useState<string | null>(null);
  const value = parseBRL(fundo);
  const confere = value !== null && deixou !== null && Math.abs(value - deixou) < 0.005;
  // FIN-009: diferente do que ficou exige justificativa, mas não bloqueia a abertura.
  const precisaJustificar = !!divergencia || (value !== null && deixou !== null && !confere);
  const agora = new Date();
  const hora = services.auth.demo ? '17h48' : new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(agora).replace(':', 'h');
  const abrir = async () => {
    if (value === null) return;
    try {
      await services.caixa.abrir(value, precisaJustificar ? justificativa.trim() : undefined);
    } catch (e) {
      if ((e as { codigo?: string }).codigo === 'justificativa_obrigatoria' && e instanceof Error) return setDivergencia(e.message);
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível abrir o caixa.' });
    }
  };
  return (
    <div className="flex flex-wrap items-start gap-6">
      <Card as="section" radius={18} aria-labelledby="ab-t" className="flex max-w-[560px] flex-[1_1_460px] flex-col gap-[18px] p-6 md:p-7">
        <div className="flex flex-col gap-1">
          <h1 id="ab-t" className="m-0 font-display text-26 font-semibold md:text-28">
            Abrir caixa
          </h1>
          <p className="m-0 text-body">
            {services.auth.demo ? 'Turno da noite, sábado 28/11.' : 'Conte o dinheiro da gaveta antes de começar.'} Você fica responsável por tudo o que entrar e sair da gaveta até fechar.
          </p>
        </div>
        <div className="flex gap-3 rounded-14 bg-bg px-4 py-3.5">
          <Icon name="caixaSimples" size={20} className="mt-0.5 text-body" />
          <span className="text-14 text-body">
            {a && asCegas ? (
              <>
                {a.quem} fechou o turno da {a.turno} às {a.fechouAs}. Conte o dinheiro sem saber quanto ficou: se não bater, o sistema avisa depois de você informar.
              </>
            ) : a ? (
              <>
                {a.quem} fechou o turno da {a.turno} às {a.fechouAs} e deixou <strong className="text-ink">{brl(deixou ?? 0)}</strong> na gaveta.
              </>
            ) : (
              'Primeiro turno do sistema: conte o dinheiro que está na gaveta.'
            )}
          </span>
        </div>
        <label className="flex flex-col gap-1.5 text-14 font-semibold">
          Dinheiro contado na gaveta
          <span className="flex h-[60px] items-center gap-2 rounded-14 border-2 border-ink px-4">
            <span className="text-18 font-medium text-support">R$</span>
            <input
              type="text"
              inputMode="decimal"
              value={fundo}
              onChange={(e) => {
                setFundo(e.target.value);
                setDivergencia(null);
              }}
              aria-describedby="fundo-hint"
              className="w-full min-w-0 border-0 bg-transparent p-0 text-26 font-bold text-ink outline-none"
            />
          </span>
          {confere && (
            <span id="fundo-hint" className="flex items-center gap-1.5 text-13 font-normal text-ok-ink">
              <Icon name="ok" size={14} />
              Confere com o valor deixado pelo turno anterior.
            </span>
          )}
          {precisaJustificar && (
            <span id="fundo-hint" className="flex items-center gap-1.5 text-13 font-medium text-warn-ink">
              <Icon name="alerta" size={14} />
              {divergencia ?? `Diferente dos ${brl(deixou ?? 0)} deixados. Explique a diferença; a abertura não fica bloqueada.`}
            </span>
          )}
        </label>
        {precisaJustificar && <TextField label="O que aconteceu" value={justificativa} placeholder="Ex.: faltou uma nota de R$ 10" onChange={(e) => setJustificativa(e.target.value)} />}
        <Button variant="primary" size="lg" disabled={value === null || (precisaJustificar && !justificativa.trim())} onClick={() => void abrir()}>
          Abrir caixa às {hora}
        </Button>
      </Card>
      <div className="flex-[1_1_340px]">
        <History historico={info.historico} />
      </div>
    </div>
  );
}

function MoveDialog({ kind, onClose, onDone }: { kind: CashFormKind | null; onClose: () => void; onDone: (msg: string) => void }) {
  const caixa = useCaixa().info;
  const f = kind ? CASH_FORMS[kind] : null;
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [categoria, setCategoria] = useState(caixa.categoriasDespesa[0] ?? '');
  const [error, setError] = useState('');
  const [lastKind, setLastKind] = useState<CashFormKind | null>(null);

  // Ao abrir outro tipo, carrega os valores sugeridos do design.
  if (kind !== lastKind) {
    setLastKind(kind);
    if (kind) {
      setValor(caixa.sugestoes[kind].valor);
      setMotivo(caixa.sugestoes[kind].motivo);
      setError('');
    }
  }
  if (!f || !kind) return null;
  const info = KIND_INFO[kind];

  const confirm = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) {
      setError(kind === 'despesa' ? 'Informe quanto saiu do caixa.' : 'Informe o valor.');
      return;
    }
    if (!motivo.trim()) return setError(kind === 'sangria' ? 'Diga para onde vai o dinheiro.' : 'Descreva o movimento.');
    try {
      const aviso = await services.caixa.registrar({ hora: '20h41', kind, desc: motivo.trim(), valor: v * f.sign, ...(kind === 'despesa' && { categoria }) });
      const msg = { troco: `Troco de ${brl(v)} adicionado.`, sangria: `Sangria de ${brl(v)} registrada.`, despesa: `Despesa registrada. ${brl(v)} saiu do caixa.` }[kind];
      onDone(aviso ? `${msg} ${aviso}.` : msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível registrar.');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      width={460}
      title={
        <span className="flex items-center gap-3">
          <span aria-hidden className={cx('hidden size-12 flex-none items-center justify-center rounded-12 sm:flex', TONE_CLASSES[info.tone].pill)}>
            <Icon name={KIND_ICON[kind] ?? 'dinheiro'} size={22} />
          </span>
          {f.title}
        </span>
      }
      subtitle={f.help}
      footer={
        <>
          <Button className="h-12 px-[18px]" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" className="h-12 px-5" onClick={() => void confirm()}>
            {f.cta}
          </Button>
        </>
      }
    >
      <label className="flex flex-col gap-1.5 text-14 font-semibold">
        Valor
        <span className={cx('flex h-[60px] items-center gap-2 rounded-14 border-2 px-4', error ? 'border-bad bg-[#FFFBFA]' : 'border-ink')}>
          <span className="text-18 font-medium text-support">R$</span>
          <input
            type="text"
            inputMode="decimal"
            value={valor}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setValor(e.target.value);
              setError('');
            }}
            className="w-full min-w-0 border-0 bg-transparent p-0 text-26 font-bold text-ink outline-none"
          />
        </span>
        {error && (
          <span className="flex items-center gap-1.5 text-13 font-medium text-bad-ink">
            <Icon name="infoAlerta" size={14} />
            {error}
          </span>
        )}
      </label>
      <TextField label={f.motivoLabel} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      {kind === 'despesa' && (
        <SelectField label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} options={caixa.categoriasDespesa.map((c) => ({ value: c, label: c }))} />
      )}
      <p className="m-0 rounded-12 bg-bg px-3.5 py-3 text-14 text-body">{f.effect}</p>
      {kind === 'despesa' && services.auth.demo && (
        <p className="m-0 text-13 text-meta">
          No protótipo a despesa fica só neste caixa; o envio ao <Link to="/financeiro">financeiro</Link> depende do backend.
        </p>
      )}
    </Modal>
  );
}

/** A gaveta não fica negativa de verdade: falta registrar alguma entrada ou uma saída foi a mais. */
function GavetaNegativa({ className }: { className?: string }) {
  return (
    <p role="alert" className={cx('m-0 flex items-start gap-2 rounded-12 bg-bad-bg px-3.5 py-2.5 text-14 text-bad-ink', className)}>
      <Icon name="alerta" size={18} className="mt-0.5 flex-none" />
      <span>Saiu mais dinheiro do que entrou no registro. Confira os movimentos: falta lançar uma entrada, ou uma saída foi registrada a mais.</span>
    </p>
  );
}

/** CX-001: o turno às cegas mostra só que o valor aparece no fechamento. */
function AsCegas({ fundo }: { fundo: number }) {
  return (
    <>
      <h2 className="m-0 text-14 font-semibold text-body">Dinheiro na gaveta</h2>
      <span className="flex items-center gap-2 font-display text-24 leading-tight font-semibold">
        <Icon name="cadeado" size={22} className="text-meta" />
        Contagem às cegas
      </span>
      <span className="text-13 text-support">O valor esperado aparece no fechamento, depois de você contar. Você abriu com {brl(fundo)}.</span>
    </>
  );
}

const NOTAS = [200, 100, 50, 20, 10, 5, 2] as const;
const MOEDAS = [1, 0.5, 0.25, 0.1, 0.05] as const;

/** Total das notas e moedas: quantidade × valor, em centavos para não errar na soma. */
function somaDasNotas(q: Record<string, string>): number {
  return [...NOTAS, ...MOEDAS].reduce((t, v) => t + Math.round(v * 100) * (Number(q[String(v)]) || 0), 0) / 100;
}

/** CX-001: contar por notas e moedas, se o caixa preferir; o total sai sozinho. */
function NotasEMoedas({ valor, onChange }: { valor: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  const campo = (v: number) => {
    const qtd = Number(valor[String(v)]) || 0;
    return (
      <label key={v} className="flex items-center gap-2 rounded-12 border border-line bg-surface px-2.5 py-1.5 text-14">
        <span className="w-[66px] flex-none font-semibold tabular-nums">{brl(v).replace(',00', '')}</span>
        <span className="text-meta">×</span>
        <input
          type="text"
          inputMode="numeric"
          aria-label={`Quantidade de ${brl(v)}`}
          value={valor[String(v)] ?? ''}
          placeholder="0"
          onChange={(e) => onChange({ ...valor, [String(v)]: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          className="h-9 w-16 min-w-0 rounded-8 border border-field px-2 text-right text-15 font-semibold tabular-nums outline-none focus:border-ink"
        />
        <span className="ml-auto text-13 text-support tabular-nums">{qtd ? brl(qtd * v) : ''}</span>
      </label>
    );
  };
  return (
    <div className="flex flex-col gap-2">
      <span className="text-13 font-semibold text-meta">Notas</span>
      <div className="grid gap-1.5 sm:grid-cols-2">{NOTAS.map(campo)}</div>
      <span className="text-13 font-semibold text-meta">Moedas</span>
      <div className="grid gap-1.5 sm:grid-cols-2">{MOEDAS.map(campo)}</div>
    </div>
  );
}

/** CX-001, FIN-016: devoluções ao cliente que esperam a saída do dinheiro, e o atalho para devolver. */
/**
 * UX-43: o que está esperando pagamento agora, para o caixa não procurar no quadro: mesas que pediram
 * a conta (MES-002) e balcão ou retirada prontos com valor em aberto (PED-003).
 */
function ParaReceber() {
  const orders = useOrders();
  const load = useCallback(() => services.pedidos.mesas(), []);
  const mesas = useResource(load);
  const { reload } = mesas;
  useEffect(() => {
    if (!services.auth.demo) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders]);
  const itens = [
    ...(mesas.data ?? [])
      .filter((m) => m.estado === 'conta')
      .map((m) => {
        const pedido = m.pedidoId ?? orders.find((o) => o.mesa === m.n && o.stage !== 'concluido' && o.stage !== 'recusado' && o.stage !== 'cancelado')?.id;
        return { chave: `m${m.n}`, titulo: `Mesa ${m.n} pediu a conta`, valor: m.totalComServico ?? m.total ?? 0, para: pedido ? `/pedidos/${pedido}/pagamento` : `/mesas/${m.n}` };
      }),
    ...orders
      .filter((o) => o.tipo === 'balcao' && o.stage === 'pronto' && (o.falta ?? 0) > 0)
      .map((o) => ({ chave: `p${o.id}`, titulo: `${o.onde} #${o.id}${o.cliente ? `, ${o.cliente}` : ''}: pronto, falta pagar`, valor: (o.falta ?? 0) / 100, para: `/pedidos/${o.id}/pagamento` })),
  ];
  return (
    <Card as="section" radius={18} aria-labelledby="receber-t" className="flex flex-col gap-2.5 px-4 py-3.5 md:px-[22px] md:py-4">
      <h2 id="receber-t" className="m-0 text-15 font-semibold md:text-16">
        Para receber agora {itens.length > 0 && <span className="ml-1 rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">{itens.length}</span>}
      </h2>
      {itens.length === 0 ? (
        <p className="m-0 text-13 text-support">Nenhuma mesa pediu a conta e nenhum pedido pronto está esperando pagamento.</p>
      ) : (
        itens.map((i) => (
          <div key={i.chave} className="flex flex-wrap items-center gap-2.5 border-t border-line-3 pt-2.5">
            <span className="min-w-[200px] flex-1 text-14 font-semibold">{i.titulo}</span>
            <strong className="font-bold tabular-nums">{brl(i.valor)}</strong>
            <Link to={i.para} className={buttonClasses('primary', 'sm')}>
              Receber
            </Link>
          </div>
        ))
      )}
    </Card>
  );
}

function Devolucoes() {
  const toast = useToast();
  const navigate = useNavigate();
  const load = useCallback(() => services.caixa.devolucoesPendentes(), []);
  const res = useResource(load);
  const [numero, setNumero] = useState('');
  const [abrindo, setAbrindo] = useState(false);
  const lista = res.data ?? [];
  const confirmar = async (id: string, valor: number) => {
    try {
      await services.contas.confirmarDevolucao(id);
      toast.show({ message: `Devolução de ${brl(valor)} confirmada.` });
      res.reload();
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível confirmar.' });
    }
  };
  return (
    <Card as="section" radius={18} aria-labelledby="dev-t" className="flex flex-col gap-2.5 px-4 py-3.5 md:px-[22px] md:py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="dev-t" className="m-0 text-15 font-semibold md:text-16">
          Devoluções ao cliente {lista.length > 0 && <span className="ml-1 rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">{lista.length} a fazer</span>}
        </h2>
        {abrindo ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(numero.replace(/\D/g, ''));
              if (n) navigate(`/pedidos/${n}/pagamento`);
            }}
          >
            <TextField label="Número do pedido" value={numero} inputMode="numeric" placeholder="Ex.: 1046" autoFocus onChange={(e) => setNumero(e.target.value)} wrapperClassName="w-[150px]" />
            <Button type="submit" variant="primary" disabled={!numero.trim()}>
              Abrir a conta
            </Button>
          </form>
        ) : (
          <Button size="sm" icon="devolucao" onClick={() => setAbrindo(true)}>
            Devolver a um cliente
          </Button>
        )}
      </div>
      {lista.length === 0 ? (
        <p className="m-0 text-13 text-support">Nenhuma devolução esperando. Para devolver, abra a conta do pedido: o que foi pago a mais aparece lá, com o botão Devolver.</p>
      ) : (
        lista.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center gap-2.5 border-t border-line-3 pt-2.5">
            <span className="flex min-w-[200px] flex-1 flex-col">
              <span className="text-14 font-semibold">
                {brl(d.valor)} em {d.meio === 'dinheiro' ? 'dinheiro, sai da gaveta' : d.meio}
              </span>
              <span className="text-13 text-support">
                {d.conta}: {d.motivo}. Pedida por {d.pedidaPor} às {d.quando}.
              </span>
            </span>
            {d.numero && (
              <Link to={`/pedidos/${d.numero}/pagamento`} className="text-14 font-semibold no-underline">
                Ver conta
              </Link>
            )}
            <Button size="sm" variant="primary" onClick={() => void confirmar(d.id, d.valor)}>
              Confirmar que devolveu
            </Button>
          </div>
        ))
      )}
    </Card>
  );
}

/** CX-001: comprovante do fechamento para imprimir, assinar e guardar. */
function imprimirComprovante(c: { turno: CaixaTurno; moves: CashMove[]; esperado: number; encontrado: number; primeira: number | null; sangria: number; registro: string; outras: Array<{ nome: string; valor: number }> }) {
  const esc = (t: string) => t.replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x] ?? x);
  const linha = (a: string, b: string, forte = false) => `<div class="linha${forte ? ' grande' : ''}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  const porTipo = new Map<string, number>();
  for (const m of c.moves) if (!m.revertido) porTipo.set(KIND_INFO[m.kind].tipo, (porTipo.get(KIND_INFO[m.kind].tipo) ?? 0) + m.valor);
  const dif = diferenca(c.encontrado, c.esperado);
  const html = [
    '<h1>FECHAMENTO DO CAIXA</h1>',
    `<div class="centro">Turno da ${esc(c.turno.turno)} de ${esc(c.turno.operador)}</div>`,
    `<div class="centro">Das ${esc(c.turno.abertoAs)} às ${esc(c.turno.fechaAs)}</div>`,
    '<hr>',
    ...[...porTipo].map(([t, v]) => linha(t, `${v < 0 ? '-' : ''}${brl(Math.abs(v))}`)),
    '<hr>',
    linha('Esperado', brl(c.esperado)),
    c.primeira !== null ? linha('1a contagem', brl(c.primeira)) : '',
    linha('Contado', brl(c.encontrado), true),
    linha('Diferença', rotuloDiferenca(dif, brl), true),
    linha('Sangria', brl(c.sangria)),
    linha('Fica na gaveta', brl(ficaNaGaveta(c.encontrado, c.sangria))),
    `<div>${esc(c.registro)}</div>`,
    ...(c.outras.length ? ['<hr>', '<h2>Fora da gaveta</h2>', ...c.outras.map((o) => linha(o.nome, brl(o.valor))), '<div>Conferir na maquininha e no extrato.</div>'] : []),
    '<br><br><hr>',
    `<div class="centro">${esc(c.turno.operador)}</div>`,
    '<br><br><hr>',
    '<div class="centro">Quem conferiu</div>',
  ].join('');
  return imprimirHtml(html, 'Fechamento do caixa');
}

