import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Button, Card, Checkbox, Chips, DateField, EmptyState, Icon, Kbd, LoadingRows, Modal, MoneyField, PayPicker, Segmented, SelectField, TextField, buttonClasses, useToast } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { services } from '@/services';
import type { Conta, DestinoPagamento, NovoPagamento, PagamentoConta } from '@/services/contracts/contas';
import { PAY_LABEL, textoDoDesconto, type PayMethod } from '@/domain/pagamento';
import { brlCentavos, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { useAtalho } from '@/lib/atalhos';
import { cupomHtml } from '@/domain/impressao';
import { PerguntaImpressao } from './PerguntaImpressao';
import { imprimirComandaDoCartao, imprimirHtml } from '@/lib/imprimir';
import { tem } from '@/domain/user';
import type { Customer } from '@/domain/clientes';
import { ClienteForm } from '../cadastros/ClienteForm';
import { DescontoContaModal } from './DescontoConta';

const METHODS: Array<{ value: PayMethod; label: string; icon: 'dinheiro' | 'pix' | 'cartao' }> = [
  { value: 'dinheiro', label: 'Dinheiro', icon: 'dinheiro' },
  { value: 'pix', label: 'Pix', icon: 'pix' },
  { value: 'credito', label: 'Crédito', icon: 'cartao' },
  { value: 'debito', label: 'Débito', icon: 'cartao' },
  { value: 'vale', label: 'Vale-refeição', icon: 'cartao' },
];

/** Seção 5.2 do Mestre: para onde cada meio pode ir. */
const DESTINOS: Record<PayMethod, DestinoPagamento[]> = {
  dinheiro: ['caixa', 'entregador'],
  pix: ['conta', 'maquininha', 'entregador'],
  credito: ['maquininha'],
  debito: ['maquininha'],
  vale: ['maquininha'],
};
const DESTINO_LABEL: Record<DestinoPagamento, string> = { caixa: 'No caixa', conta: 'Na conta da casa', maquininha: 'Na maquininha', entregador: 'Com o entregador' };

const centavos = (text: string) => Math.round((parseBRL(text) ?? 0) * 100);
const reais = (c: number) => brlInput(c / 100);
const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `pg-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const mensagem = (e: unknown, padrao: string) => (e instanceof Error ? e.message : padrao);

/** FIN-067: "20:10" de hoje, no relógio do aparelho. */
function horarioDeHoje(hhmm: string): string | null {
  const m = /^(\d{1,2})[:h](\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const d = new Date();
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d.toISOString();
}

/** Partes iguais em centavos; a última ajusta. */
const parteIgual = (total: number, partes: number) => Math.floor(total / partes);

export function ReceberPagamentoPage() {
  const { id } = useParams();
  const numero = Number(id);
  const vendaRapida = useLocation().state?.vendaRapida === numero;
  const toast = useToast();
  const navigate = useNavigate();

  const [oferecerCupom, setOferecerCupom] = useState(false);
  const [conta, setConta] = useState<Conta | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [method, setMethod] = useState<PayMethod>('dinheiro');
  // PAG-002: bandeiras de vale aceitas; com lista, o vale pede a bandeira.
  const [bandeiras, setBandeiras] = useState<string[]>([]);
  const [bandeira, setBandeira] = useState('');
  useEffect(() => {
    void services.configuracoes.bandeirasVale().then(setBandeiras, () => setBandeiras([]));
  }, []);
  const [destino, setDestino] = useState<DestinoPagamento>('caixa');
  const [valText, setValText] = useState<string | null>(null);
  const [gorjetaText, setGorjetaText] = useState('');
  const [givenText, setGivenText] = useState<string | null>(null);
  const [depois, setDepois] = useState(false);
  const [horaReal, setHoraReal] = useState('');
  // Os atalhos usam números. O campo personalizado mantém o texto enquanto se digita.
  const [divisao, setDivisao] = useState<number | string>(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [semelhante, setSemelhante] = useState<NovoPagamento | null>(null);
  const [desfazer, setDesfazer] = useState<PagamentoConta | null>(null);
  const [tirarServico, setTirarServico] = useState(false);
  const [descontando, setDescontando] = useState(false);
  const [devolver, setDevolver] = useState(false);
  const [fiado, setFiado] = useState(false);
  const user = useUser();
  // FIN-051: a mesma chave enquanto a tentativa não der certo; nova depois de gravar.
  const chave = useRef(novaChave());

  const carregar = useCallback(() => {
    services.contas
      .doPedido(numero)
      .then((c) => (setConta(c), setErroCarga(null)))
      .catch((e: unknown) => setErroCarga(mensagem(e, 'Não foi possível carregar a conta.')));
  }, [numero]);
  useEffect(carregar, [carregar]);
  // Ctrl+Enter registra o valor na forma escolhida, como o botão (que já sabe se está liberado).
  useAtalho('Ctrl+Enter', () => document.querySelector<HTMLButtonElement>('button[data-atalho="registrar"]:not(:disabled)')?.click());

  if (erroCarga) {
    return (
      <Page>
        <EmptyState icon="pedidos" title="Conta não encontrada" action={<Link to="/pedidos" className={buttonClasses('primary')}>Ver pedidos</Link>}>
          {erroCarga}
        </EmptyState>
      </Page>
    );
  }
  if (!conta) {
    return (
      <Page>
        <LoadingRows rows={4} label="Carregando a conta" />
      </Page>
    );
  }

  const destinos = DESTINOS[method].filter((d) => d !== 'entregador' || (conta.entregador && (method !== 'pix' || tem(user, 'cx_proprio'))));
  const dest = destinos.includes(destino) ? destino : (destinos[0] ?? 'maquininha');
  const personalizado = typeof divisao === 'string';
  const parts = personalizado ? (/^\d+$/.test(divisao) ? Number(divisao) : 0) : divisao;
  const erroDivisao = divisao === 0 ? null
    : !Number.isSafeInteger(parts) || parts < 2 ? 'Informe pelo menos 2 pessoas.'
    : parts > conta.falta ? 'Cada pessoa precisa pagar pelo menos R$ 0,01.' : null;
  const parcela = erroDivisao ? 0 : parts ? parteIgual(conta.falta, parts) : conta.falta;
  const resto = parts && !erroDivisao ? conta.falta % parts : 0;
  const val = valText !== null ? centavos(valText) : parcela;
  const dividir = (opcao: number | string) => {
    setDivisao(opcao);
    setValText(null);
    setGivenText(null);
  };
  const gorjeta = centavos(gorjetaText);
  const cobrado = val + gorjeta;
  const dinheiroNoCaixa = method === 'dinheiro' && dest === 'caixa';
  const given = givenText !== null ? centavos(givenText) : cobrado;
  const change = dinheiroNoCaixa ? Math.max(0, given - cobrado) : 0;
  const ocorridoEm = depois ? horarioDeHoje(horaReal) : null;
  const motivoBloqueio =
    conta.fechada ? 'Conta fechada'
    : erroDivisao ? 'Confira a quantidade de pessoas'
    : cobrado <= 0 ? 'Informe o valor'
    : val > conta.falta ? 'Valor maior que o que falta'
    : dinheiroNoCaixa && given < cobrado ? 'Entregue menor que o valor'
    : depois && !ocorridoEm ? 'Informe o horário real'
    : method === 'vale' && bandeiras.length > 0 && !bandeira ? 'Escolha a bandeira do vale'
    : null;

  const limparForm = () => {
    setValText(null);
    setGorjetaText('');
    setGivenText(null);
    setDepois(false);
    setHoraReal('');
    setDivisao(0);
  };

  const enviar = async (p: NovoPagamento) => {
    setEnviando(true);
    try {
      const c = await services.contas.receber(conta.ref, p);
      setConta(c);
      if (vendaRapida && c.retirado) setOferecerCupom(true);
      chave.current = novaChave();
      limparForm();
      // Após a confirmação, prepara somente a próxima parte, sem cobrar automaticamente.
      if (parts > 2 && p.valor === parcela && c.falta === conta.falta - parcela) {
        setDivisao(parts > 5 ? String(parts - 1) : parts - 1);
      }
      setErro('');
      setSemelhante(null);
      if (c.falta > 0 || c.aDevolver > 0 || !c.totalPago) toast.show({ message: `${PAY_LABEL[p.meio]} ${brlCentavos(p.valor + p.gorjeta)} registrado${p.meio === 'dinheiro' && dest === 'caixa' ? ', entrou no caixa' : ''}` });
    } catch (e) {
      if ((e as { codigo?: string }).codigo === 'pagamento_semelhante') setSemelhante(p);
      else setErro(mensagem(e, 'Não foi possível registrar o pagamento.'));
    } finally {
      setEnviando(false);
    }
  };

  const register = () => {
    if (motivoBloqueio) return;
    void enviar({
      chave: chave.current,
      ...(vendaRapida && { vendaRapida: true }),
      meio: method,
      destino: dest,
      valor: val,
      gorjeta,
      ...(dinheiroNoCaixa && { recebido: given }),
      ...(ocorridoEm && { ocorridoEm }),
      ...(method === 'vale' && bandeira && { bandeira }),
    });
  };

  const acao = async (f: () => Promise<Conta>, ok: string, padrao: string) => {
    try {
      setConta(await f());
      if (divisao !== 0) dividir(0);
      toast.show({ message: ok });
      return true;
    } catch (e) {
      toast.show({ message: mensagem(e, padrao) });
      return false;
    }
  };

  const vivos = conta.pagamentos.filter((p) => !p.reversao);
  const resumo = vivos.filter((p) => !p.revertido);
  const pendentes = conta.devolucoes.filter((d) => d.pendente);
  const ehMesa = conta.ref.tipo === 'comanda';
  // PRC-005: o desconto manual é dado aqui, na conta toda.
  const podeDesconto = tem(user, 'ped_desc');
  const pedido = !ehMesa ? services.pedidos.snapshot().find(o => o.id === numero) : undefined;
  const quantidade = conta.itens.reduce((n, l) => n + l.quantidade, 0);
  const quitada = conta.falta === 0 && conta.aDevolver === 0 && conta.totalPago > 0;

  const saldoPendente = conta.aDevolver > 0 || pendentes.length > 0;
  const confirmado = quitada && !saldoPendente;
  return (
    <Page className="flex-1 gap-3! px-3! py-3! md:gap-4! md:px-5! md:py-5! xl:px-7! [@media(min-width:1024px)_and_(max-height:800px)]:py-2! [@media(min-width:1024px)_and_(max-height:800px)]:gap-2!">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link to={ehMesa ? '/mesas' : '/pedidos'} className="inline-flex min-h-11 items-center gap-1 rounded-12 border border-line bg-surface px-3 text-14 font-semibold text-wine no-underline hover:bg-hover">
          <Icon name="chevronEsquerda" size={18} /> {ehMesa ? 'Mesas' : 'Pedidos'}
        </Link>
        <h1 className="m-0 flex flex-1 flex-wrap items-baseline gap-x-3 font-display text-20 font-bold md:text-26">
          {conta.titulo}
          <span className="hidden font-sans text-15 font-medium text-support sm:inline">{conta.fechada ? 'Conta fechada' : quitada ? 'Pagamento recebido' : 'Receber pagamento'}</span>
        </h1>
        <span className="hidden items-center gap-2 text-14 text-body md:flex">
          <Icon name="caixa" size={20} /> Caixa · {user.name}
        </span>
        {vendaRapida && !quitada && conta.prontoParaRetirar && <span className="w-full text-14 text-support">Venda rápida · Ao quitar, o pedido será concluído. Se sair antes, ele ficará em Pronto.</span>}
      </header>

      {conta.fechada ? (
        <Card radius={18} className="mx-auto my-auto flex w-full max-w-[680px] flex-col items-center gap-5 p-6 text-center md:p-12">
          <span aria-hidden className="flex size-[52px] items-center justify-center rounded-full bg-ok-bg text-ok-ink">
            <Icon name="ok" size={26} />
          </span>
          <h2 className="m-0 font-display text-26 font-semibold">{conta.titulo} paga</h2>
          <p className="m-0 text-body">
            {resumo.map((p) => `${PAY_LABEL[p.meio]} ${brlCentavos(p.valor)}`).join(', ')}. {destinoResumo(resumo)} A {conta.titulo.toLowerCase()} está livre.
          </p>
          <div className="grid w-full gap-2.5 sm:grid-cols-2">
            <Button className="h-12 px-[18px]" icon="imprimir" onClick={() => void imprimirCupom(conta)}>
              Imprimir cupom
            </Button>
            <Link to="/mesas" className={buttonClasses('primary', 'md', false, 'h-12 px-[18px]')}>
              Voltar às mesas
            </Link>
          </div>
        </Card>
      ) : (
        <div className={cx('grid min-w-0 gap-3 tabular-nums md:flex-1 md:gap-4',
          confirmado ? 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)]')}>

          <Card as="section" radius={18} aria-labelledby="ct-t" className="flex flex-col gap-3 p-4 md:p-5 xl:p-6 [@media(max-height:800px)]:gap-2 [@media(max-height:800px)]:px-4! [@media(max-height:800px)]:py-3!">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="ct-t" className="m-0 text-18 font-bold">Resumo da conta</h2>
              <span className="rounded-full bg-chip px-3 py-1 text-13 font-semibold text-body">
                {quantidade} {quantidade === 1 ? 'item' : 'itens'}
              </span>
            </div>
            {pedido && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-14">
                <span className="rounded-9 bg-wine-50 px-2.5 py-1 font-semibold text-wine">{pedido.onde}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{pedido.cliente || pedido.quem}</span>
                <span className="text-support">{pedido.hora}</span>
              </div>
            )}
            {ehMesa && <span className="text-13 text-meta">{conta.pedidos.map(n => '#' + n).join(', ')}</span>}
            <div className="flex justify-between rounded-9 bg-bg px-3 py-2 text-13 font-semibold text-support">
              <span>Descrição</span><span>Valor</span>
            </div>
            <div className="lg:max-h-[36dvh] lg:overflow-y-auto" role="list" aria-label="Itens da conta">
            {conta.itens.map((l, i) => (
              <div role="listitem" key={i} className="flex justify-between gap-3 border-b border-line-3 px-2 py-3 text-15 [overflow-wrap:anywhere]">
                <span>{l.quantidade > 1 ? `${l.quantidade}x ${l.descricao}` : l.descricao}</span>
                <span className="shrink-0 font-semibold whitespace-nowrap">{brlCentavos(l.total)}</span>
              </div>
            ))}
            </div>
            {conta.desconto ? (
              <div className="flex items-center justify-between gap-2 border-t border-line-3 py-1.5 text-14">
                <span className="flex flex-col">
                  <span>Desconto na conta{conta.desconto.tipo === 'percentual' && ` (${textoDoDesconto(conta.desconto)})`}</span>
                  <span className="text-13 text-support">
                    {conta.desconto.motivo}
                    {conta.desconto.por && `, por ${conta.desconto.por}`}
                  </span>
                  {podeDesconto && !conta.fechada && (
                    <button type="button" className="tap self-start border-0 bg-transparent p-0 text-13 font-semibold text-wine" onClick={() => setDescontando(true)}>
                      Trocar ou tirar
                    </button>
                  )}
                </span>
                <span className="whitespace-nowrap">−{brlCentavos(conta.desconto.centavos)}</span>
              </div>
            ) : (
              podeDesconto &&
              !quitada && !conta.fechada &&
              conta.produtosBrutos > 0 && (
                <button type="button" className="tap self-start border-0 bg-transparent py-1 text-13 font-semibold text-wine" onClick={() => setDescontando(true)}>
                  Dar desconto na conta
                </button>
              )
            )}
            {conta.devido.entrega > 0 && <Linha rotulo="Taxa de entrega" valor={conta.devido.entrega} />}
            {conta.servico.percentual > 0 && (
              <div className="flex items-center justify-between gap-2 border-t border-line-3 py-1.5 text-14">
                <span className="flex flex-col">
                  <span>Taxa de serviço ({conta.servico.percentual}%)</span>
                  {conta.servico.removido ? (
                    <>
                      <span className="text-13 text-support">Removida a pedido do cliente: {conta.servico.removido.motivo}</span>
                      {conta.ajusteServico > 0 && <span className="text-13 text-support">{brlCentavos(conta.ajusteServico)} já pagos de serviço passaram para os produtos.</span>}
                    </>
                  ) : (
                    <button type="button" className="tap self-start border-0 bg-transparent p-0 text-13 font-semibold text-wine" onClick={() => setTirarServico(true)}>
                      Remover a pedido do cliente
                    </button>
                  )}
                </span>
                <span className={cx('whitespace-nowrap', conta.servico.removido && 'text-support line-through')}>
                  {brlCentavos(conta.servico.removido ? 0 : conta.devido.servico)}
                </span>
              </div>
            )}
            {conta.devido.gorjeta > 0 && <Linha rotulo="Gorjeta" valor={conta.devido.gorjeta} />}
            <div className="mt-auto flex items-baseline justify-between gap-2 border-t border-dashed border-line pt-4">
              <strong className="font-semibold">Total</strong>
              <strong className="font-display text-30 font-semibold">{brlCentavos(conta.total)}</strong>
            </div>
            {quitada && !conta.desconto && podeDesconto && conta.produtosBrutos > 0 && (
              <details className="text-14 text-support">
                <summary className="cursor-pointer py-2">Ajustar conta</summary>
                <button type="button" className="tap border-0 bg-transparent p-0 font-semibold text-wine" onClick={() => setDescontando(true)}>Dar desconto na conta</button>
              </details>
            )}
            {conta.falta > 0 && <div className="flex flex-col gap-2 rounded-12 bg-bg p-3">
              <span className="text-14 font-semibold" id="split-l">
                Dividir o que falta em partes iguais
              </span>
              <div role="group" aria-labelledby="split-l" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                {[0, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={n === divisao}
                    onClick={() => dividir(n)}
                    className={cx(
                      'h-10 flex-1 rounded-10 bg-surface text-14',
                      n === divisao ? 'border-2 border-wine font-bold text-wine' : 'border border-line font-medium text-ink',
                    )}
                  >
                    {n ? `${n} pessoas` : 'Não'}
                  </button>
                ))}
                <button type="button" aria-pressed={personalizado} onClick={() => dividir('')}
                  className={cx('col-span-full min-h-11 rounded-10 bg-surface text-14',
                    personalizado ? 'border-2 border-wine font-bold text-wine' : 'border border-line font-medium text-ink')}>
                  Personalizado
                </button>
              </div>
              {personalizado && (
                <TextField label="Quantidade de pessoas" autoFocus inputMode="numeric" placeholder="Ex. 6"
                  value={divisao} onChange={e => dividir(e.target.value)}
                  error={divisao && erroDivisao ? erroDivisao : undefined} />
              )}
              {parts > 0 && !erroDivisao && (
                <span aria-live="polite" className="text-14 text-body">
                  {parts - resto} × {brlCentavos(parcela)}{resto > 0 && ` + ${resto} × ${brlCentavos(parcela + 1)}`}
                </span>
              )}
            </div>}
            {vivos.length > 0 && (
              <div className="flex flex-col border-t border-line-2 pt-3">
                <span className="pb-3 text-16 font-semibold text-ink">Pagamentos registrados</span>
                {vivos.map((p) => (
                  <div key={p.id} className={cx('flex flex-wrap items-center gap-2.5 rounded-12 bg-bg p-3 mb-1.5', p.revertido && 'text-support')}>
                    <span className="flex min-w-28 flex-1 flex-col">
                      <span className={cx('font-semibold', p.revertido && 'line-through')}>
                        {PAY_LABEL[p.meio]} · {DESTINO_LABEL[p.destino].toLowerCase()}
                      </span>
                      <span className="text-13 text-support">
                        {p.hora}, {p.autor}
                        {p.lancadoDepois ? ', lançado depois' : ''}
                        {p.componentes.gorjeta > 0 ? `, gorjeta ${brlCentavos(p.componentes.gorjeta)}` : ''}
                        {p.troco > 0 ? `, troco ${brlCentavos(p.troco)}` : ''}
                        {p.revertido ? ', desfeito' : ''}
                      </span>
                    </span>
                    <strong className={cx('font-bold', p.revertido && 'line-through')}>{brlCentavos(p.valor)}</strong>
                    {!p.revertido && (
                      <Button size="sm" variant="ghost" onClick={() => setDesfazer(p)} aria-label={`Desfazer ${PAY_LABEL[p.meio]} ${brlCentavos(p.valor)}`}>
                        Desfazer
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

          </Card>

          <Card as="section" radius={18} aria-labelledby="pg-t" className={cx('flex min-w-0 flex-col gap-4 p-4 md:p-5 xl:p-6 [@media(max-height:800px)]:gap-2.5 [@media(max-height:800px)]:px-4! [@media(max-height:800px)]:py-3!',
            confirmado && 'order-first md:order-none border-ok-ink/15! bg-linear-to-b from-ok-bg to-surface to-95%')}>
            {confirmado ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-1 text-center md:gap-4 md:py-8" role="status">
                <span className="flex size-14 items-center justify-center rounded-full bg-ok-ink text-white shadow-sm md:size-16">
                  <Icon name="ok" size={32} />
                </span>
                <h2 id="pg-t" className="m-0 font-display text-20 font-semibold text-ok-ink md:text-24">Conta quitada</h2>
                <strong className="font-display text-[clamp(2rem,4vw,4rem)] leading-tight tracking-tight text-ink">{brlCentavos(conta.totalPago)}</strong>
                <div className="flex flex-wrap justify-center gap-2">
                  {resumo.map(p => (
                    <span key={p.id} className="inline-flex items-center gap-2 rounded-full border border-ok-ink/15 bg-surface px-3 py-1.5 text-14 font-semibold text-ok-ink">
                      <Icon name={METHODS.find(m => m.value === p.meio)?.icon ?? 'cartao'} size={18} />
                      {PAY_LABEL[p.meio]}{resumo.length > 1 && ' · ' + brlCentavos(p.valor)}
                    </span>
                  ))}
                </div>
                <p className="m-0 max-w-sm text-15 leading-relaxed text-body">
                  {resumo.length === 1 && resumo[0]?.meio === 'pix' && resumo[0].destino === 'conta'
                    ? 'Pix recebido na conta da casa. Sem movimentação na gaveta.'
                    : destinoResumo(resumo)}
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-14 bg-ink px-4 py-3 text-white">
                <h2 id="pg-t" className="m-0 text-16 font-semibold">{conta.falta > 0 ? 'Forma de pagamento' : 'Conferir pagamento'}</h2>
                <span className="flex flex-col text-right text-14 font-medium">
                  {conta.falta > 0 ? 'Falta receber ' : saldoPendente ? 'A devolver ' : 'Saldo '}
                  <strong className="font-display text-26 leading-tight md:text-30">{brlCentavos(conta.falta || conta.aDevolver || pendentes.reduce((s, d) => s + d.valor, 0))}</strong>
                </span>
              </div>
            )}

            {conta.falta > 0 && (
              <>
                <div className="[&_[role=radiogroup]]:grid-cols-3! min-[620px]:[&_[role=radiogroup]]:grid-cols-5! [&_[role=radio]]:min-w-0 [&_[role=radio]]:text-13 [&_[role=radio]]:[overflow-wrap:anywhere]">
                  <PayPicker label="Forma de pagamento" options={METHODS} value={method} onChange={setMethod} height={72} />
                </div>
                {method === 'vale' && bandeiras.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-14 font-semibold">Bandeira do vale</span>
                    <Chips label="Bandeira do vale" value={bandeira} onChange={setBandeira} options={bandeiras.map((b) => ({ value: b, label: b }))} />
                  </div>
                )}
                {destinos.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-14 font-semibold">Onde ficou o dinheiro</span>
                    <Segmented label="Onde ficou o dinheiro" value={dest} onChange={setDestino} options={destinos.map((d) => ({ value: d, label: DESTINO_LABEL[d] }))} />
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 [&>*]:min-w-0 max-sm:[&_input]:text-18! max-sm:[&>div>span]:px-2!">
                  <MoneyField label="Valor nesta forma" size="lg" value={valText ?? (erroDivisao ? '' : reais(parcela))} onChange={(e) => { setDivisao(0); setValText(e.target.value); }} />
                  <MoneyField label="Gorjeta (opcional)" size="lg" value={gorjetaText} placeholder="0,00" onChange={(e) => setGorjetaText(e.target.value)} />
                  {dinheiroNoCaixa && <MoneyField label="Cliente entregou" size="lg" value={givenText ?? reais(cobrado)} onChange={(e) => setGivenText(e.target.value)} />}
                  {dinheiroNoCaixa && (
                    <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-1.5">
                      <span className="text-14 font-semibold">Troco a devolver</span>
                      <span className={cx('flex min-h-14 items-center rounded-12 px-3 font-display text-18 font-bold sm:text-24',
                        change > 0 ? 'bg-info-bg text-info-ink' : 'bg-bg text-support')}>
                        {brlCentavos(change)}
                      </span>
                    </div>
                  )}
                </div>
                {dinheiroNoCaixa && cobrado > 0 && (
                  <div role="group" aria-label="Preencher valor entregue" className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setGivenText(null)} aria-pressed={given === cobrado}
                      className="min-h-11 rounded-10 border border-line bg-surface px-3 text-14 font-semibold aria-pressed:border-wine aria-pressed:bg-wine-50 aria-pressed:text-wine">
                      Valor exato
                    </button>
                    {[500, 1000, 2000, 5000, 10000, 20000].filter(n => n > cobrado).slice(0, 4).map(n => (
                      <button key={n} type="button" onClick={() => setGivenText(reais(n))} aria-pressed={given === n}
                        className="min-h-11 rounded-10 border border-line bg-surface px-3 text-14 font-semibold hover:bg-hover aria-pressed:border-wine aria-pressed:bg-wine-50 aria-pressed:text-wine">
                        R$ {n / 100}
                      </button>
                    ))}
                  </div>
                )}
                {dest === 'entregador' && (
                  <span className="text-13 text-support">Fica com {conta.entregador} e entra no acerto do entregador. Não passa pelo caixa agora.</span>
                )}
                <div className="flex flex-wrap items-end gap-3">
                  <Checkbox checked={depois} onChange={setDepois}>
                    Lançar depois, com o horário real
                  </Checkbox>
                  {depois && (
                    <TextField label="Horário real" value={horaReal} placeholder="20:10" inputMode="numeric" onChange={(e) => setHoraReal(e.target.value)} wrapperClassName="w-[140px]" />
                  )}
                </div>
                {erro && (
                  <span role="alert" className="flex items-center gap-1.5 text-13 font-medium text-bad-ink">
                    <Icon name="infoAlerta" size={14} />
                    {erro}
                  </span>
                )}
                <button
                  type="button"
                  data-atalho="registrar"
                  disabled={!!motivoBloqueio || enviando}
                  onClick={register}
                  className={cx(
                    'mt-auto min-h-14 rounded-14 px-2 text-16 font-semibold',
                    motivoBloqueio || enviando ? 'border-0 bg-[#EDE8E5] text-icon' : 'border-0 bg-wine text-white hover:brightness-95',
                  )}
                >
                  {motivoBloqueio ?? `Registrar ${brlCentavos(cobrado)} em ${PAY_LABEL[method].toLowerCase()}`}
                  {!motivoBloqueio && <Kbd className="ml-2">Ctrl+Enter</Kbd>}
                </button>
              </>
            )}

            {(conta.aDevolver > 0 || conta.devolucoes.length > 0) && (
              <div className="flex flex-col gap-2 rounded-14 border border-warn/40 bg-warn-bg p-3.5 text-warn-ink">
                {conta.aDevolver > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="font-semibold">Pago a mais: {brlCentavos(conta.aDevolver)} a devolver ao cliente</strong>
                    <Button size="sm" onClick={() => setDevolver(true)}>
                      Registrar devolução
                    </Button>
                  </div>
                )}
                {conta.devolucoes.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-14">
                    <span>
                      Devolução {brlCentavos(d.valor)} em {PAY_LABEL[d.meio].toLowerCase()}: {d.motivo}
                      {d.pendente ? ' (ainda não saiu)' : ' (devolvida)'}
                    </span>
                    {d.pendente && (
                      <Button size="sm" variant="primary" onClick={() => void acao(() => services.contas.confirmarDevolucao(d.id), 'Devolução confirmada', 'Não foi possível confirmar.')}>
                        Confirmar que devolveu
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {conta.falta > 0 && (user.profile === 'proprietario' || tem(user, 'cl_restr')) && (
              <button type="button" className="tap self-start border-0 bg-transparent p-0 text-14 font-semibold text-wine" onClick={() => setFiado(true)}>
                Deixar {brlCentavos(conta.falta)} no fiado
              </button>
            )}
            {ehMesa ? (
              <Button
                variant="primary"
                size="lg"
                disabled={!quitada || conta.naCozinha || pendentes.length > 0}
                onClick={() => void acao(() => services.contas.fechar(conta.ref), `Conta da ${conta.titulo.toLowerCase()} fechada`, 'Não foi possível fechar a conta.')}
              >
                {conta.naCozinha && quitada ? 'Ainda há pedido na cozinha' : `Fechar a conta da ${conta.titulo.toLowerCase()}`}
              </Button>
            ) : quitada ? (
              <div className="mt-auto flex flex-col gap-3">
                {vendaRapida && conta.retirado && <strong className="text-center font-semibold text-ok-ink">Venda concluída.</strong>}
                <div className="grid gap-2.5 min-[1150px]:grid-cols-2 [&>*]:min-h-14 [&>*]:justify-center [&>*]:text-16">
                  <Button className="h-11 px-4" icon="imprimir" onClick={() => void imprimirCupom(conta)}>
                    Imprimir cupom
                  </Button>
                  {vendaRapida && conta.retirado ? (
                    <Link to="/pedidos/novo?balcao=1" replace className={buttonClasses('primary', 'md', false, 'h-11 px-4')}>Nova venda</Link>
                  ) : conta.prontoParaRetirar ? (
                    // PED-003: pago, o pedido pronto já pode sair como retirado.
                    <Button
                      variant="primary"
                      className="h-11 px-4"
                      onClick={() =>
                        void services.pedidos
                          .update(conta.pedidos[0] ?? numero, { stage: 'concluido' })
                          .then(() => (toast.show({ message: `Pedido #${conta.pedidos[0] ?? numero} retirado e concluído.` }), navigate('/pedidos')))
                          .catch((e: unknown) => toast.show({ message: mensagem(e, 'Não foi possível concluir.') }))
                      }
                    >
                      Marcar como retirado
                    </Button>
                  ) : (
                    <Link to="/pedidos" className={buttonClasses('primary', 'md', false, 'h-11 px-4')}>
                      Voltar aos pedidos
                    </Link>
                  )}
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      )}

      <Modal open={oferecerCupom} onClose={() => setOferecerCupom(false)} title="Pagamento recebido" width={420} variant="dialog">
        <PerguntaImpressao
          documento="o cupom não fiscal"
          imprimir={() => imprimirCupom(conta, true)}
          finalizar={(message) => {
            setOferecerCupom(false);
            toast.show({ message });
          }}
        />
      </Modal>

      <Modal
        open={!!semelhante}
        onClose={() => setSemelhante(null)}
        title="Pagamento igual a um recente"
        footer={
          <div className="flex gap-2.5">
            <Button className="flex-1" onClick={() => setSemelhante(null)}>
              Não, foi engano
            </Button>
            <Button variant="primary" className="flex-1" disabled={enviando} onClick={() => semelhante && void enviar({ ...semelhante, confirmarSemelhante: true })}>
              Sim, é outro pagamento
            </Button>
          </div>
        }
      >
        <p className="m-0 text-body">
          Já há {semelhante ? `${PAY_LABEL[semelhante.meio].toLowerCase()} de ${brlCentavos(semelhante.valor + semelhante.gorjeta)}` : 'um pagamento igual'} nesta conta há poucos minutos. Registre só se o cliente pagou de novo.
        </p>
      </Modal>

      <MotivoModal
        open={!!desfazer}
        titulo={desfazer ? `Desfazer ${PAY_LABEL[desfazer.meio].toLowerCase()} de ${brlCentavos(desfazer.valor)}` : ''}
        explicacao={desfazer?.destino === 'caixa' ? 'O valor sai do caixa como lançamento desfeito. O pagamento original fica no histórico.' : 'O pagamento original fica no histórico, riscado.'}
        confirmar="Desfazer pagamento"
        onClose={() => setDesfazer(null)}
        onConfirm={async (motivo) => desfazer && (await acao(() => services.contas.desfazer(desfazer.id, motivo), 'Pagamento desfeito', 'Não foi possível desfazer.')) && setDesfazer(null)}
      />
      <MotivoModal
        open={tirarServico}
        titulo="Remover a taxa de serviço"
        explicacao="Só a pedido do cliente. Fica registrado quem removeu e por quê."
        confirmar="Remover taxa"
        onClose={() => setTirarServico(false)}
        onConfirm={async (motivo) => (await acao(() => services.contas.removerServico(conta.ref, motivo), 'Taxa de serviço removida', 'Não foi possível remover.')) && setTirarServico(false)}
      />
      {descontando && (
        <DescontoContaModal
          open
          conta={conta}
          onClose={() => setDescontando(false)}
          onConfirm={async (d) => (await acao(() => services.contas.darDesconto(conta.ref, d), `Desconto de ${textoDoDesconto(d)} na conta`, 'Não foi possível dar o desconto.')) && setDescontando(false)}
          onTirar={async () => (await acao(() => services.contas.tirarDesconto(conta.ref), 'Desconto tirado', 'Não foi possível tirar o desconto.')) && setDescontando(false)}
        />
      )}
      <FiadoModal
        open={fiado}
        valor={conta.falta}
        onClose={() => setFiado(false)}
        onConfirm={async (f) => (await acao(() => services.contas.deixarNoFiado(conta.ref, f), `${brlCentavos(conta.falta)} no fiado de ${f.clienteNome}. Aparece em Financeiro, Contas a receber.`, 'Não foi possível deixar no fiado.')) && setFiado(false)}
      />
      <DevolucaoModal
        open={devolver}
        valor={conta.aDevolver}
        meios={[...new Set(resumo.map((p) => p.meio))]}
        onClose={() => setDevolver(false)}
        onConfirm={async (d) => (await acao(() => services.contas.pedirDevolucao(conta.ref, d), 'Devolução registrada. Confirme quando o dinheiro sair.', 'Não foi possível registrar.')) && setDevolver(false)}
      />
    </Page>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="flex justify-between gap-2 border-t border-line-3 py-1.5 text-14">
      <span>{rotulo}</span>
      <span className="whitespace-nowrap">{brlCentavos(valor)}</span>
    </div>
  );
}

/** Seção 5.2: só o dinheiro recebido no caixa entra na gaveta. */
function destinoResumo(pagamentos: PagamentoConta[]): string {
  const noCaixa = pagamentos.filter((p) => p.destino === 'caixa').reduce((t, p) => t + p.valor, 0);
  const entregador = pagamentos.some((p) => p.destino === 'entregador');
  const partes = [
    noCaixa > 0 ? `${brlCentavos(noCaixa)} em dinheiro entrou no caixa.` : 'Nada entrou na gaveta do caixa.',
    pagamentos.some((p) => p.destino === 'conta' || p.destino === 'maquininha') ? 'Pix e cartão não passam pela gaveta.' : '',
    entregador ? 'O que ficou com o entregador entra no acerto dele.' : '',
  ];
  return partes.filter(Boolean).join(' ');
}

function MotivoModal({
  open,
  titulo,
  explicacao,
  confirmar,
  onClose,
  onConfirm,
}: {
  open: boolean;
  titulo: string;
  explicacao: string;
  confirmar: string;
  onClose: () => void;
  onConfirm: (motivo: string) => Promise<unknown>;
}) {
  const [motivo, setMotivo] = useState('');
  const fechar = () => {
    setMotivo('');
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={fechar}
      title={titulo}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={!motivo.trim()} onClick={() => void onConfirm(motivo.trim()).then(() => setMotivo(''))}>
          {confirmar}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body">{explicacao}</p>
        <TextField label="Motivo" value={motivo} placeholder="Fica registrado" onChange={(e) => setMotivo(e.target.value)} />
      </div>
    </Modal>
  );
}

function DevolucaoModal({
  open,
  valor,
  meios,
  onClose,
  onConfirm,
}: {
  open: boolean;
  valor: number;
  meios: PayMethod[];
  onClose: () => void;
  onConfirm: (d: { valor: number; meio: PayMethod; motivo: string }) => Promise<unknown>;
}) {
  const [meio, setMeio] = useState<PayMethod | ''>('');
  const [motivo, setMotivo] = useState('');
  const m = meio || meios[0] || 'dinheiro';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Devolver ${brlCentavos(valor)} ao cliente`}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={!motivo.trim()} onClick={() => void onConfirm({ valor, meio: m, motivo: motivo.trim() })}>
          Registrar devolução
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body">A devolução fica pendente até o dinheiro sair de verdade. Em dinheiro, sai do caixa quando você confirmar.</p>
        <SelectField label="Devolver em" value={m} onChange={(e) => setMeio(e.target.value as PayMethod)} options={METHODS.map((x) => ({ value: x.value, label: x.label }))} />
        <TextField label="Motivo" value={motivo} placeholder="Ex.: pedido cancelado" onChange={(e) => setMotivo(e.target.value)} />
      </div>
    </Modal>
  );
}

/** FIN-004, FIN-005, CLI-002: o saldo vira conta a receber de um cliente cadastrado; não é pagamento. */
function FiadoModal({ open, valor, onClose, onConfirm }: { open: boolean; valor: number; onClose: () => void; onConfirm: (f: { clienteId: string; clienteNome: string; vencimento?: string; excecao?: string }) => Promise<unknown> }) {
  const user = useUser();
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<Customer[]>([]);
  const [cliente, setCliente] = useState<Customer | null>(null);
  const [cadastro, setCadastro] = useState(false);
  const [venc, setVenc] = useState('');
  const [excecao, setExcecao] = useState('');
  const vencIso = /^\d{2}\/\d{2}\/\d{4}$/.test(venc) ? `${venc.slice(6)}-${venc.slice(3, 5)}-${venc.slice(0, 2)}` : undefined;

  useEffect(() => {
    if (!open || cliente) return;
    const t = setTimeout(() => void services.clientes.procurar(busca).then(setAchados, () => setAchados([])), 250);
    return () => clearTimeout(t);
  }, [busca, open, cliente]);

  const bloqueio = cliente?.restricaoCredito
    ? 'Este cliente está com restrição de crédito.'
    : cliente?.limiteCredito != null && (cliente.fiadoEmAberto ?? 0) + valor > cliente.limiteCredito
      ? `Passa do limite de ${brlCentavos(cliente.limiteCredito)} (já deve ${brlCentavos(cliente.fiadoEmAberto ?? 0)}).`
      : null;

  return (
    <>
      <Modal
        open={open && !cadastro}
        onClose={onClose}
        title={`Deixar ${brlCentavos(valor)} no fiado`}
        footer={
          <Button variant="primary" className="h-12 w-full" disabled={!cliente || (!!venc && !vencIso) || (!!bloqueio && !excecao.trim())} onClick={() => cliente && void onConfirm({ clienteId: cliente.id, clienteNome: cliente.nome, vencimento: vencIso, excecao: bloqueio ? excecao.trim() : undefined })}>
            Deixar no fiado
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="m-0 text-body">Não é pagamento: vira conta a receber do cliente, e a conta fecha. Só para cliente cadastrado. Fica registrado que você autorizou.</p>
          {cliente ? (
            <div className="flex items-center gap-3 rounded-12 border border-line-2 p-3">
              <span className="flex flex-1 flex-col">
                <strong className="font-semibold">{cliente.nome}</strong>
                <span className="text-13 text-meta">
                  {cliente.tel || 'Sem telefone'}
                  {!!cliente.fiadoEmAberto && ` · deve ${brlCentavos(cliente.fiadoEmAberto)}`}
                  {cliente.limiteCredito != null && ` · limite ${brlCentavos(cliente.limiteCredito)}`}
                </span>
              </span>
              <Button variant="quiet" onClick={() => setCliente(null)}>
                Trocar
              </Button>
            </div>
          ) : (
            <>
              <TextField label="Cliente" placeholder="Nome ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
              <div className="flex max-h-[240px] flex-col overflow-y-auto">
                {achados.map((c) => (
                  <button key={c.id} type="button" onClick={() => setCliente(c)} className="flex min-h-[48px] items-center gap-2.5 rounded-10 border-0 bg-transparent px-2.5 text-left text-ink hover:bg-hover">
                    <span className="flex flex-1 flex-col">
                      <span className="font-semibold">{c.nome}</span>
                      <span className="text-13 text-meta">{c.tel}</span>
                    </span>
                    {c.restricaoCredito && <span className="rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">Sem crédito</span>}
                  </button>
                ))}
                {achados.length === 0 && <p className="m-0 py-2 text-14 text-meta">Nenhum cliente encontrado.</p>}
              </div>
              <Button icon="novo" variant="quiet" className="self-start" onClick={() => setCadastro(true)}>
                Cadastrar cliente
              </Button>
            </>
          )}
          {bloqueio && (
            <div className="flex flex-col gap-2 rounded-12 bg-warn-surface p-3">
              <p role="alert" className="m-0 text-14 font-medium text-warn-ink">
                {bloqueio} Só com exceção: diga o motivo. O cadastro do cliente não muda.
              </p>
              <TextField label="Motivo da exceção" value={excecao} placeholder="Ex.: cliente antigo, combinou pagar sexta" onChange={(e) => setExcecao(e.target.value)} />
            </div>
          )}
          <DateField label="Combinado para (opcional)" value={venc} onChange={(e) => setVenc(e.target.value)} />
        </div>
      </Modal>
      <ClienteForm open={open && cadastro} canSeeRestriction={tem(user, 'cl_restr')} onClose={() => setCadastro(false)} onSave={(c) => setCliente(c)} />
    </>
  );
}

/** Cupom não fiscal do cliente (C-Q09, INT-004), montado pelo servidor; aqui, quando alguém pede. */
async function imprimirCupom(conta: Conta, escolher = false) {
  const imprimir = escolher ? imprimirComandaDoCartao : imprimirHtml;
  return imprimir(cupomHtml(await services.contas.cupom(conta.ref), `${window.location.origin}/cardapio`), `Cupom ${conta.titulo}`);
}
