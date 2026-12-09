import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Button, Checkbox, ErrorState, Icon, LoadingRows, Modal, Radio, Segmented, TextField } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { services } from '@/services';
import { useResource } from '@/hooks/useResource';
import { nomeDoItem, type Acompanhamento, type Cardapio, type MenuCat, type MenuProduct } from '@/domain/cardapio';
import { brl, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { iniciaisDe } from '@/domain/equipe';
import { enderecoDaFoto } from '@/lib/foto';
import { JanelaEndereco } from '@/components/endereco/JanelaEndereco';
import { guardarEnderecos, lerEnderecos, type EnderecoDoAparelho } from './enderecosDoAparelho';
import { ENDERECO_VAZIO, faltaNoEndereco, montarEndereco } from '@/domain/endereco';
import { useTitulo } from '@/hooks/useTitulo';

type Screen = 'nome' | 'menu' | 'checkout' | 'ok';
type Pay = 'pix' | 'dinheiro' | 'cartao';
const PAY_LABEL: Record<Pay, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  cartao: 'Cartão',
};

export function PizzaThumb({ off, foto }: { off: boolean; foto?: string }) {
  // FOT-001: com foto, ela no lugar do desenho; cinza quando o produto não está à venda agora.
  const src = enderecoDaFoto(foto);
  if (src) return <img src={src} alt="" aria-hidden loading="lazy" className={cx('aspect-[4/3] w-[104px] flex-none rounded-12 bg-chip object-cover', off && 'opacity-50 grayscale')} />;
  return (
    <span aria-hidden className={cx('flex size-16 flex-none items-center justify-center rounded-14', off ? 'bg-chip text-dash' : 'bg-gold-50 text-focus')}>
      <svg viewBox="0 0 40 40" width="40" height="40" fill="none" stroke="currentColor">
        <circle cx="20" cy="20" r="15" strokeWidth="2.5" />
        <path d="M20 20V5M20 20l13 7.5M20 20L7 27.5" strokeWidth="2" />
      </svg>
    </span>
  );
}

/**
 * Cardápio digital do cliente (link público, artboard celular 390).
 * Em telas maiores fica centralizado como coluna de celular.
 */
export function CardapioClientePage() {
  useTitulo('Cardápio');
  const load = useCallback(() => services.cardapio.getCardapio(), []);
  const res = useResource(load);
  if (res.status === 'ready') return <CardapioCliente cardapio={res.data} />;
  return (
    <div className="flex min-h-dvh justify-center bg-bg px-4 py-8">
      <div className="w-full max-w-[480px]">
        {res.status === 'loading' ? <LoadingRows label="Carregando o cardápio" /> : <ErrorState title="O cardápio não carregou" onRetry={res.reload} />}
      </div>
    </div>
  );
}

const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2)}-pedido`);
/** Carrinho de exemplo do design (só no simulado, quando esses produtos existem). */
const carrinhoInicial = (produtos: Cardapio['produtos']) => ['portuguesa|tradicional', 'b1'].filter((id) => produtos.some((p) => p.id === id)).map((id) => ({ id, q: 1 }));

function CardapioCliente({ cardapio }: { cardapio: Cardapio }) {
  const { produtos, categorias, cliente, telefoneRestaurante, aberto, ateHora } = cardapio;
  const byId = (id: string) => produtos.find((p) => p.id === id);
  const destaque = produtos.find((p) => p.old && !p.off && !p.hour);
  const [screen, setScreen] = useState<Screen>(cliente.nome ? 'menu' : 'nome');
  const [nome, setNome] = useState(cliente.nome);
  const [cat, setCat] = useState<MenuCat>(categorias[0]?.id ?? '');
  const [cart, setCart] = useState<Array<{ id: string; q: number }>>(() => carrinhoInicial(produtos));
  const [mode, setMode] = useState<'entrega' | 'retirada'>('entrega');
  const [addr, setAddr] = useState(cliente.enderecos[0]?.id ?? '');
  // CLI-004, CLI-005: endereços com nome, em campos com o CEP, guardados neste celular.
  const [meus, setMeus] = useState<EnderecoDoAparelho[]>(lerEnderecos);
  const [meuId, setMeuId] = useState(() => lerEnderecos()[0]?.id ?? '');
  const [janelaEndereco, setJanelaEndereco] = useState<null | 'novo' | EnderecoDoAparelho>(null);
  const meu = meus.find((m) => m.id === meuId);
  const campos = meu?.campos ?? ENDERECO_VAZIO;
  const mudarMeus = (lista: EnderecoDoAparelho[]) => {
    setMeus(lista);
    guardarEnderecos(lista);
  };
  const [taxaDoEndereco, setTaxaDoEndereco] = useState<{ taxa: number } | { foraDaArea: true } | { foraDaCidade: true } | null>(null);
  const [whatsapp, setWhatsapp] = useState(false);
  const [chave, setChave] = useState(novaChave);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [pay, setPay] = useState<Pay>('dinheiro');
  const [tel, setTel] = useState(cliente.telefone);
  const [troco, setTroco] = useState('R$ 100,00');
  const [telError, setTelError] = useState('');
  const [order, setOrder] = useState<Acompanhamento | null>(null);
  // FOT-001: a foto ampliada, ao tocar nela.
  const [vendo, setVendo] = useState<GrupoDoCardapio | null>(null);

  // Acompanhamento: relê a etapa a cada 15 s enquanto a tela de confirmação está aberta.
  useEffect(() => {
    if (screen !== 'ok' || !order) return;
    const t = setInterval(() => {
      void services.cardapio
        .acompanhar(chave)
        .then(setOrder)
        .catch(() => undefined);
    }, 15_000);
    return () => clearInterval(t);
  }, [screen, order, chave]);

  const add = (id: string) => setCart((c) => (c.some((x) => x.id === id) ? c.map((x) => (x.id === id ? { ...x, q: x.q + 1 } : x)) : [...c, { id, q: 1 }]));
  const menos = (id: string) => setCart((c) => c.flatMap((x) => (x.id !== id ? [x] : x.q > 1 ? [{ ...x, q: x.q - 1 }] : [])));
  const qtdDe = (id: string) => cart.find((x) => x.id === id)?.q ?? 0;
  const sub = cart.reduce((t, c) => t + (byId(c.id)?.preco ?? 0) * c.q, 0);
  const count = cart.reduce((t, c) => t + c.q, 0);
  const endereco = cliente.enderecos.find((a) => a.id === addr);
  const fee = mode === 'entrega' ? (endereco?.taxa ?? (taxaDoEndereco && 'taxa' in taxaDoEndereco ? taxaDoEndereco.taxa : (cardapio.taxaEntrega ?? 0))) : 0;
  const foraDaArea = mode === 'entrega' && !endereco && !!taxaDoEndereco && ('foraDaArea' in taxaDoEndereco || 'foraDaCidade' in taxaDoEndereco);
  const enderecoFinal = endereco ? `${endereco.l1}, ${endereco.l2}` : faltaNoEndereco(campos) ? '' : montarEndereco(campos);
  // A taxa é refeita quando o endereço fica completo (a prévia usa a mesma regra do pedido).
  const textoParaTaxa = !endereco && mode === 'entrega' && !faltaNoEndereco(campos) ? montarEndereco(campos) : '';
  useEffect(() => {
    if (!textoParaTaxa) return;
    const t = setTimeout(() => {
      void services.cardapio
        .taxaEntrega(textoParaTaxa, campos.cidade.trim() || undefined)
        .then(setTaxaDoEndereco)
        .catch(() => setTaxaDoEndereco(null));
    }, 500);
    return () => clearTimeout(t);
  }, [textoParaTaxa, campos.cidade]);
  const total = sub + fee;
  const payWhen = mode === 'entrega' ? 'entrega' : 'retirada';
  const shown = nome.trim() || 'você';

  const place = async () => {
    if (cart.length === 0 || enviando) return;
    if (tel.replace(/\D/g, '').length < 10) {
      setTelError('Informe o telefone com DDD para o restaurante confirmar.');
      return;
    }
    if (mode === 'entrega' && !endereco && !meu) return setErro('Escolha ou insira o endereço de entrega.');
    if (mode === 'entrega' && !enderecoFinal) return setErro('Informe o endereço de entrega.');
    setEnviando(true);
    try {
      const o = await services.cardapio.enviarPedido({
        chave,
        modo: mode === 'entrega' ? 'delivery' : 'retirada',
        nome: shown,
        telefone: tel,
        endereco: enderecoFinal,
        ...(!endereco && meu && { cidade: campos.cidade.trim() || undefined, enderecoRotulo: meu.rotulo }),
        pagamento: pay,
        trocoPara: pay === 'dinheiro' ? parseBRL(troco.replace(/^R\$\s?/, '')) : null,
        itens: cart.map((c) => {
          const p = byId(c.id);
          return {
            id: c.id,
            q: c.q,
            nome: p ? nomeDoItem(p) : c.id,
            preco: p?.preco ?? 0,
          };
        }),
        whatsapp,
      });
      setOrder(o);
      setErro('');
      setScreen('ok');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar o pedido. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-dvh justify-center bg-bg md:py-8">
      <div className={cx('relative flex w-full max-w-[480px] flex-col bg-bg md:min-h-[844px] md:overflow-hidden md:rounded-22 md:border md:border-line md:shadow-pop', screen === 'menu' && 'lg:max-w-[1040px]')}>
        {screen === 'nome' && (
          <div className="flex flex-1 flex-col justify-center gap-[18px] px-6 py-7">
            <Logo width={260} className="self-center" />
            <div className="flex flex-col gap-1 text-center">
              <h1 className="m-0 font-display text-26 font-semibold">{aberto ? 'Olá! Estamos abertos.' : 'Olá! Estamos fechados agora.'}</h1>
              <p className="m-0 text-body">{aberto ? `Pedidos até ${(ateHora ?? '').replace(':', 'h')}.` : 'Dá para ver o cardápio, mas não fazer pedido agora.'}</p>
            </div>
            <AvisoDatas avisos={cardapio.avisos} />
            <TextField
              label="Como podemos te chamar?"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              autoComplete="given-name"
              className="h-14 text-17"
              wrapperClassName="[&>label]:text-15"
            />
            <Button variant="primary" size="lg" onClick={() => setScreen('menu')}>
              Ver cardápio
            </Button>
            <p className="m-0 text-center text-13 text-meta">Telefone e endereço só são pedidos no final.</p>
          </div>
        )}

        {screen === 'menu' && (
          <>
            <header className="flex items-center justify-between gap-2.5 px-4 pt-3.5 pb-1.5">
              <Logo width={120} />
              <span
                className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-13 font-semibold', aberto ? 'bg-ok-bg text-ok-ink' : 'bg-chip text-body')}
              >
                <span aria-hidden className={cx('size-[7px] rounded-full', aberto ? 'bg-ok' : 'bg-dash')} />
                {aberto ? `Aberto até ${(ateHora ?? '').replace(':', 'h')}` : 'Fechado agora'}
              </span>
            </header>
            <div className="px-4 pt-1.5 empty:hidden">
              <AvisoDatas avisos={cardapio.avisos} />
            </div>
            <div className="flex flex-col gap-0.5 px-4 pt-1.5">
              <h1 className="m-0 font-display text-24 font-semibold">Olá, {shown}</h1>
              <button type="button" onClick={() => setScreen('nome')} className="min-h-8 self-start border-0 bg-transparent p-0 text-14 font-semibold text-wine">
                Não é {shown}?
              </button>
            </div>
            {destaque && (
              <div className="relative mx-4 mt-3 flex items-center justify-between gap-3 overflow-hidden rounded-18 bg-wine px-4 py-4 text-white">
                <div className="relative flex flex-col gap-1">
                  <span className="text-13 font-semibold text-gold-light">Promoção</span>
                  <strong className="font-display text-[21px] leading-[1.15] font-semibold">
                    {nomeDoItem(destaque)} por {brl(destaque.preco)}
                  </strong>
                  {destaque.old && <span className="text-13 text-[#F3D9DB]">Antes {brl(destaque.old)}</span>}
                </div>
                <button type="button" onClick={() => add(destaque.id)} className="relative h-11 flex-none rounded-12 border-0 bg-surface px-3.5 font-bold text-wine">
                  Adicionar
                </button>
                <svg aria-hidden viewBox="0 0 100 100" className="absolute -right-6 -bottom-[34px] size-[130px] opacity-[.14]" fill="none" stroke="#F4C870">
                  <circle cx="50" cy="50" r="46" strokeWidth="6" />
                  <path d="M50 50L50 4M50 50L90 73M50 50L10 73" strokeWidth="5" />
                </svg>
              </div>
            )}
            <div role="group" aria-label="Categorias" className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-3.5 pb-1.5">
              {categorias.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === cat}
                  onClick={() => setCat(c.id)}
                  className={cx(
                    'h-10 flex-none rounded-full border px-4 text-14',
                    c.id === cat ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink',
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {cat === 'refeicoes' && (
              <p className="mx-4 mt-1 mb-0 rounded-12 bg-chip px-3 py-2.5 text-14 text-body">
                As refeições são servidas no almoço, das 11h às 15h. Dá para ver, mas não pedir agora.
              </p>
            )}
            {/* Celular: uma coluna, a foto à direita e a descrição embaixo do nome. Tela larga: duas colunas. */}
            <div className="flex flex-col px-4 pt-1 pb-28 lg:grid lg:grid-cols-2 lg:gap-x-8">
              {grupos(produtos.filter((p) => p.cat === cat)).map((g) => (
                <CartaoProduto key={g.id} grupo={g} qtd={qtdDe} onMais={add} onMenos={menos} onAbrir={() => setVendo(g)} />
              ))}
            </div>
            {cart.length > 0 && (
              <div className="fixed inset-x-3 bottom-5 z-20 mx-auto max-w-[456px] md:absolute">
                <button
                  type="button"
                  onClick={() => setScreen('checkout')}
                  className="flex h-14 w-full items-center justify-between rounded-16 border-0 bg-ink px-4 text-white shadow-pop"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-wine px-2 text-14 font-bold">{count}</span>
                    <span className="font-semibold">Ver carrinho</span>
                  </span>
                  <strong className="font-bold">{brl(sub)}</strong>
                </button>
              </div>
            )}
          </>
        )}

        {screen === 'checkout' && (
          <>
            <div className="flex items-center gap-1 px-2 py-2.5">
              <button
                type="button"
                aria-label="Voltar ao cardápio"
                onClick={() => setScreen('menu')}
                className="flex size-11 items-center justify-center border-0 bg-transparent text-ink"
              >
                <Icon name="chevronEsquerda" size={22} />
              </button>
              <h1 className="m-0 font-display text-22 font-semibold">Finalizar pedido</h1>
            </div>
            <div className="flex flex-col gap-4 px-4 pb-32">
              <section className="rounded-16 border border-line bg-surface px-3.5 py-1">
                {cart.length === 0 && <p className="m-0 py-4 text-center text-14 text-meta">O carrinho está vazio.</p>}
                {cart.map((c) => {
                  const p = byId(c.id);
                  if (!p) return null;
                  return (
                    <div key={c.id} className="flex items-center gap-2.5 border-b border-line-3 py-2.5">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-semibold">{nomeDoItem(p)}</span>
                        <span className="text-13 text-meta">{brl(p.preco * c.q)}</span>
                      </span>
                      <span className="flex items-center rounded-12 border-[1.5px] border-field">
                        <button
                          type="button"
                          aria-label={c.q === 1 ? `Remover ${nomeDoItem(p)}` : 'Menos um'}
                          onClick={() => setCart(c.q === 1 ? cart.filter((x) => x.id !== c.id) : cart.map((x) => (x.id === c.id ? { ...x, q: x.q - 1 } : x)))}
                          className="flex h-10 w-11 items-center justify-center border-0 bg-transparent text-ink"
                        >
                          <Icon name="menos" size={16} />
                        </button>
                        <span className="min-w-[22px] text-center font-bold">{c.q}</span>
                        <button
                          type="button"
                          aria-label="Mais um"
                          onClick={() => add(c.id)}
                          className="flex h-10 w-11 items-center justify-center border-0 bg-transparent text-ink"
                        >
                          <Icon name="novo" size={16} />
                        </button>
                      </span>
                    </div>
                  );
                })}
                <button type="button" onClick={() => setScreen('menu')} className="min-h-11 border-0 bg-transparent py-3 font-semibold text-wine">
                  Adicionar mais itens
                </button>
              </section>
              <Segmented
                label="Como receber"
                value={mode}
                onChange={setMode}
                className="grid grid-cols-2 [&>button]:h-11 [&>button]:text-15"
                options={[
                  { value: 'entrega', label: 'Entrega' },
                  { value: 'retirada', label: 'Retirar no balcão' },
                ]}
              />
              <TextField
                label="Seu telefone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={tel}
                onChange={(e) => {
                  setTel(e.target.value);
                  setTelError('');
                }}
                error={telError || undefined}
              />
              {mode === 'entrega' && (
                <div role="radiogroup" aria-label="Endereço" className="flex flex-col gap-2">
                  <span className="text-14 font-semibold">Entregar em</span>
                  {cliente.enderecos.map((a) => (
                    <Radio
                      key={a.id}
                      name="addr"
                      checked={addr === a.id}
                      onChange={() => setAddr(a.id)}
                      className={cx('min-h-[60px] rounded-14 bg-surface px-3 py-2', addr === a.id ? 'border-2 border-wine' : 'border border-line')}
                    >
                      <span className="flex flex-1 flex-col">
                        <span className="font-semibold">{a.l1}</span>
                        <span className="text-13 text-support">{a.l2}</span>
                      </span>
                      <span className="text-13 font-semibold text-body">{brl(a.taxa)}</span>
                    </Radio>
                  ))}
                  {cliente.enderecos.length === 0 ? (
                    <div className="flex flex-col gap-2">
                      {meus.map((m) => (
                        <div key={m.id} className={cx('flex items-start gap-2 rounded-14 border px-3.5 py-3', m.id === meuId ? 'border-2 border-wine bg-[#FBF3F3]' : 'border-line bg-surface')}>
                          <button type="button" aria-pressed={m.id === meuId} onClick={() => (setMeuId(m.id), setTaxaDoEndereco(null))} className="flex min-w-0 flex-1 flex-col items-start border-0 bg-transparent p-0 text-left text-ink">
                            <span className="font-semibold">{m.rotulo}</span>
                            <span className="text-13 text-support">{montarEndereco(m.campos)}</span>
                          </button>
                          <button type="button" onClick={() => setJanelaEndereco(m)} className="h-9 border-0 bg-transparent px-1 text-14 font-semibold text-wine">
                            Editar
                          </button>
                        </div>
                      ))}
                      <Button icon="novo" className="self-start" onClick={() => setJanelaEndereco('novo')}>
                        {meus.length ? 'Novo endereço' : 'Inserir endereço'}
                      </Button>
                      {meus.length > 0 && <span className="text-12 text-meta">Seus endereços ficam salvos só neste celular.</span>}
                      {foraDaArea && (
                        <span role="alert" className="text-14 font-semibold text-bad-ink">
                          {taxaDoEndereco && 'foraDaCidade' in taxaDoEndereco ? 'Não entregamos nessa cidade.' : 'Este endereço fica fora da nossa área de entrega.'} Dá para retirar no balcão.
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="min-h-11 rounded-12 border-[1.5px] border-dashed border-field bg-transparent font-semibold text-meta"
                      title="Disponível quando houver cadastro de endereços no backend"
                    >
                      Usar outro endereço
                    </button>
                  )}
                  {cliente.enderecos.length === 0 && !foraDaArea && (
                    <span className="text-13 text-support">Taxa de entrega de {brl(fee)}. O restaurante confere o endereço ao confirmar.</span>
                  )}
                </div>
              )}
              <div role="radiogroup" aria-label="Pagamento" className="flex flex-col gap-2">
                <span className="text-14 font-semibold">Pagamento na {payWhen}</span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(PAY_LABEL) as Pay[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={p === pay}
                      onClick={() => setPay(p)}
                      className={cx(
                        'h-12 rounded-12 font-semibold',
                        p === pay ? 'border-2 border-wine bg-[#FBF3F3] text-wine' : 'border border-line bg-surface text-ink',
                      )}
                    >
                      {PAY_LABEL[p]}
                    </button>
                  ))}
                </div>
                {pay === 'dinheiro' && (
                  <label className="flex items-center gap-2.5 text-14 font-semibold">
                    Troco para
                    <input
                      type="text"
                      inputMode="decimal"
                      value={troco}
                      onChange={(e) => setTroco(e.target.value)}
                      className="h-11 w-40 rounded-12 border-[1.5px] border-field bg-surface px-3 text-16 font-normal outline-none focus:border-ink"
                    />
                  </label>
                )}
              </div>
              <Checkbox checked={whatsapp} onChange={setWhatsapp}>
                Quero receber avisos deste pedido pelo WhatsApp
              </Checkbox>
              <section className="flex flex-col gap-1.5 text-15">
                <div className="flex justify-between">
                  <span className="text-body">Produtos</span>
                  <span>{brl(sub)}</span>
                </div>
                {mode === 'entrega' && (
                  <div className="flex justify-between">
                    <span className="text-body">Taxa de entrega</span>
                    <span>{brl(fee)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between border-t border-line-2 pt-1.5">
                  <strong className="font-semibold">Total</strong>
                  <strong className="font-display text-24 font-semibold">{brl(total)}</strong>
                </div>
              </section>
            </div>
            <div className="fixed inset-x-3 bottom-5 z-20 mx-auto max-w-[456px] md:absolute">
              {erro && (
                <p role="alert" className="m-0 mb-2 rounded-12 bg-bad-bg px-3 py-2 text-14 font-medium text-bad-ink">
                  {erro}
                </p>
              )}
              <Button
                variant="primary"
                size="lg"
                block
                disabled={cart.length === 0 || !aberto || enviando || foraDaArea}
                className="h-14 rounded-16 shadow-pop"
                onClick={() => void place()}
              >
                {aberto ? `Fazer pedido, ${brl(total)}` : 'Fechado agora'}
              </Button>
            </div>
          </>
        )}

        {screen === 'ok' && order && (
          <div className="flex flex-1 flex-col gap-[18px] px-6 py-10">
            <span aria-hidden className="flex size-[60px] items-center justify-center rounded-full bg-ok-bg text-ok-ink">
              <Icon name="ok" size={30} />
            </span>
            <h1 className="m-0 font-display text-28 leading-[1.15] font-semibold">
              Pedido #{order.numero} enviado, {shown}
            </h1>
            <p className="m-0 text-body">
              {order.situacao}. Total {brl(order.total)}, pagamento na {payWhen}.
            </p>
            <ol className="m-0 flex list-none flex-col p-0">
              {(
                [
                  ['aguardando', 'Pedido enviado'],
                  ['preparo', 'Confirmado e em preparo'],
                  ['pronto', mode === 'entrega' ? 'Pronto, esperando o entregador' : 'Pronto para retirar'],
                  ...(mode === 'entrega' ? [['entrega', 'Saiu para entrega']] : []),
                  ['concluido', mode === 'entrega' ? 'Entregue' : 'Retirado'],
                ] as Array<[string, string]>
              ).map(([etapa, label], k, todas) => {
                const atual = todas.findIndex(([e]) => e === order.etapa);
                const st = atual < 0 ? '' : k < atual ? 'done' : k === atual ? 'now' : '';
                return (
                  <li key={etapa} className="flex min-h-[52px] items-start gap-3">
                    <span
                      aria-hidden
                      className={cx(
                        'mt-px size-[22px] flex-none rounded-full',
                        st === 'done' ? 'bg-ok' : st === 'now' ? 'border-[6px] border-gold bg-surface' : 'border-2 border-field',
                      )}
                    />
                    <span className={cx(st ? 'font-semibold text-ink' : 'font-medium text-support')}>{label}</span>
                  </li>
                );
              })}
            </ol>
            {order.entregador && (
              <div className="flex items-center gap-3 rounded-14 border border-line bg-surface p-3">
                <Avatar initials={iniciaisDe(order.entregador.nome)} tone="neutral" foto={order.entregador.foto} size={56} />
                <span className="flex flex-col">
                  <span className="text-13 text-support">Quem vai entregar</span>
                  <strong className="text-17 font-semibold">{order.entregador.nome}</strong>
                </span>
              </div>
            )}
            <p className="m-0 text-12 text-meta">Esta tela se atualiza sozinha. Não precisa recarregar.</p>
            <a href={`tel:${telefoneRestaurante.replace(/\D/g, '')}`} className="font-semibold no-underline">
              Ligar para o restaurante, {telefoneRestaurante}
            </a>
            <div className="mt-auto flex flex-col gap-2">
              <Button
                className="h-[52px] rounded-14"
                onClick={() => {
                  setScreen('nome');
                  setCart(carrinhoInicial(produtos));
                  setChave(novaChave());
                  setOrder(null);
                }}
              >
                Fazer outro pedido
              </Button>
              <Link to="/entrar" className="text-center text-13 text-meta">
                Área da equipe
              </Link>
            </div>
          </div>
        )}
      </div>
      {janelaEndereco && (
        <JanelaEndereco
          titulo={janelaEndereco === 'novo' ? 'Endereço de entrega' : `Editar ${janelaEndereco.rotulo}`}
          avisarCidade
          inicial={janelaEndereco === 'novo' ? { rotulo: meus.length ? 'Trabalho' : 'Casa' } : { rotulo: janelaEndereco.rotulo, campos: janelaEndereco.campos }}
          onClose={() => setJanelaEndereco(null)}
          onSalvar={async (e) => {
            const id = janelaEndereco === 'novo' ? `end-${Date.now()}` : janelaEndereco.id;
            const item = { id, rotulo: e.rotulo, campos: e.campos };
            mudarMeus(janelaEndereco === 'novo' ? [item, ...meus] : meus.map((m) => (m.id === id ? item : m)));
            setMeuId(id);
            setTaxaDoEndereco(null);
          }}
          onApagar={
            janelaEndereco === 'novo'
              ? undefined
              : async () => {
                  const resto = meus.filter((m) => m.id !== janelaEndereco.id);
                  mudarMeus(resto);
                  if (meuId === janelaEndereco.id) setMeuId(resto[0]?.id ?? '');
                }
          }
        />
      )}
      {vendo && <DetalheDoProduto grupo={vendo} qtd={qtdDe} onMais={add} onMenos={menos} onFechar={() => setVendo(null)} />}
    </div>
  );
}

/** Um cartão do cardápio: o produto, com as linhas de cada tamanho quando é pizza por tamanho. */
export interface GrupoDoCardapio {
  id: string;
  nome: string;
  desc: string;
  foto?: string;
  linhas: MenuProduct[];
}

/** Junta os tamanhos da mesma pizza num cartão só, na ordem em que aparecem. */
function grupos(lista: MenuProduct[]): GrupoDoCardapio[] {
  const saida: GrupoDoCardapio[] = [];
  for (const p of lista) {
    const id = p.grupo ?? p.id;
    const g = saida.find((x) => x.id === id);
    if (g) g.linhas.push(p);
    else saida.push({ id, nome: p.nome, desc: p.desc, ...(p.foto && { foto: p.foto }), linhas: [p] });
  }
  return saida;
}

const bloqueada = (p: MenuProduct) => !!(p.off || p.hour);

/** − quantidade +, para pôr e tirar sem ir ao carrinho. */
function Quantidade({ nome, q, onMais, onMenos }: { nome: string; q: number; onMais: () => void; onMenos: () => void }) {
  if (!q)
    return (
      <button type="button" aria-label={`Adicionar ${nome}`} onClick={onMais} className="flex h-11 min-w-11 items-center justify-center rounded-12 border-[1.5px] border-wine bg-surface text-wine">
        <Icon name="novo" size={20} />
      </button>
    );
  return (
    <span className="flex h-11 items-center rounded-12 bg-wine text-white">
      <button type="button" aria-label={q === 1 ? `Tirar ${nome}` : `Um a menos de ${nome}`} onClick={onMenos} className="flex h-11 w-11 items-center justify-center border-0 bg-transparent text-white">
        <Icon name={q === 1 ? 'lixeira' : 'menos'} size={17} />
      </button>
      <span aria-live="polite" className="min-w-5 text-center font-bold tabular-nums">
        {q}
      </span>
      <button type="button" aria-label={`Mais um ${nome}`} onClick={onMais} className="flex h-11 w-11 items-center justify-center border-0 bg-transparent text-white">
        <Icon name="novo" size={17} />
      </button>
    </span>
  );
}

/** Foto no formato em que foi enquadrada (4:3), à direita do cartão. */
function FotoDoCartao({ foto, off }: { foto?: string; off: boolean }) {
  const src = enderecoDaFoto(foto);
  if (!src) return null;
  return <img src={src} alt="" aria-hidden loading="lazy" className={cx('aspect-[4/3] w-[112px] flex-none rounded-12 bg-chip object-cover', off && 'opacity-50 grayscale')} />;
}

function CartaoProduto({ grupo: g, qtd, onMais, onMenos, onAbrir }: { grupo: GrupoDoCardapio; qtd: (id: string) => number; onMais: (id: string) => void; onMenos: (id: string) => void; onAbrir: () => void }) {
  const tamanhos = g.linhas.length > 1 || !!g.linhas[0]?.tamanho;
  const vendaveis = g.linhas.filter((p) => !bloqueada(p));
  const off = vendaveis.length === 0;
  const unica = g.linhas[0];
  const noCarrinho = g.linhas.reduce((t, p) => t + qtd(p.id), 0);
  const aviso = off ? (unica?.off ?? unica?.hour) : g.linhas.find((p) => p.tag)?.tag;
  return (
    <article className="flex gap-3 border-b border-line-2 py-3.5">
      <button type="button" onClick={onAbrir} aria-label={`Ver ${g.nome}`} className="flex min-w-0 flex-1 flex-col items-start gap-1 border-0 bg-transparent p-0 text-left">
        <span className={cx('text-16 font-semibold', off ? 'text-meta' : 'text-ink')}>{g.nome}</span>
        {g.desc && <span className="line-clamp-2 text-13 text-support">{g.desc}</span>}
        {tamanhos ? (
          <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-14">
            {g.linhas.map((p) => (
              <span key={p.id} className={cx(bloqueada(p) ? 'text-meta' : 'text-ink')}>
                {p.tamanho} <strong className="font-bold">{brl(p.preco)}</strong>
                {p.old && <span className="ml-1 text-12 text-meta line-through">{brl(p.old)}</span>}
              </span>
            ))}
          </span>
        ) : (
          unica && (
            <span className="mt-0.5 flex items-center gap-2">
              <strong className={cx('font-bold', off ? 'text-meta' : 'text-ink')}>{brl(unica.preco)}</strong>
              {unica.old && <span className="text-13 text-meta line-through">{brl(unica.old)}</span>}
            </span>
          )
        )}
        {aviso && (
          <span className={cx('max-w-full truncate rounded-full px-2 py-0.5 text-12 font-bold', off ? (unica?.off ? 'bg-bad-bg text-bad-ink' : 'bg-chip text-body') : 'bg-gold-50 text-gold-ink')}>{aviso}</span>
        )}
      </button>
      <div className="flex flex-none flex-col items-end gap-2">
        <FotoDoCartao foto={g.foto} off={off} />
        {!off &&
          (tamanhos ? (
            <button
              type="button"
              onClick={onAbrir}
              aria-label={noCarrinho ? `${g.nome}: ${noCarrinho} no carrinho, escolher tamanho` : `Escolher o tamanho de ${g.nome}`}
              className={cx('flex h-11 items-center gap-1.5 rounded-12 px-3 text-14 font-semibold', noCarrinho ? 'border-0 bg-wine text-white' : 'border-[1.5px] border-wine bg-surface text-wine')}
            >
              {noCarrinho ? `${noCarrinho} no carrinho` : (
                <>
                  <Icon name="novo" size={18} />
                  Escolher
                </>
              )}
            </button>
          ) : (
            unica && <Quantidade nome={g.nome} q={qtd(unica.id)} onMais={() => onMais(unica.id)} onMenos={() => onMenos(unica.id)} />
          ))}
      </div>
    </article>
  );
}

/** Ao tocar: a foto grande, a descrição e cada tamanho com − quantidade +. */
function DetalheDoProduto({ grupo: g, qtd, onMais, onMenos, onFechar }: { grupo: GrupoDoCardapio; qtd: (id: string) => number; onMais: (id: string) => void; onMenos: (id: string) => void; onFechar: () => void }) {
  const total = g.linhas.reduce((t, p) => t + qtd(p.id) * p.preco, 0);
  return (
    <Modal
      open
      onClose={onFechar}
      variant="sheet"
      title={g.nome}
      footer={
        <Button variant="primary" size="lg" block onClick={onFechar}>
          {total ? `Pronto, ${brl(total)} no carrinho` : 'Voltar ao cardápio'}
        </Button>
      }
    >
      {enderecoDaFoto(g.foto) && <img src={enderecoDaFoto(g.foto)} alt={g.nome} className="aspect-[4/3] w-full rounded-14 bg-chip object-cover" />}
      {g.desc && <p className="m-0 text-body">{g.desc}</p>}
      <div className="flex flex-col">
        {g.linhas.map((p) => (
          <div key={p.id} className="flex min-h-14 items-center gap-3 border-t border-line-3 py-2 first:border-t-0">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{p.tamanho ?? 'Preço'}</span>
              <span className="flex items-center gap-2 text-14">
                <strong className="font-bold">{brl(p.preco)}</strong>
                {p.old && <span className="text-13 text-meta line-through">{brl(p.old)}</span>}
                {(p.off ?? p.hour) && <span className="text-13 font-semibold text-bad-ink">{p.off ?? p.hour}</span>}
              </span>
            </span>
            {!bloqueada(p) && <Quantidade nome={nomeDoItem(p)} q={qtd(p.id)} onMais={() => onMais(p.id)} onMenos={() => onMenos(p.id)} />}
          </div>
        ))}
      </div>
    </Modal>
  );
}

/** C-Q16.1: aviso discreto das datas especiais da próxima semana (decisão de 03/12/2026). */
export function AvisoDatas({ avisos }: { avisos?: string[] }) {
  if (!avisos?.length) return null;
  return (
    <p role="note" className="m-0 flex items-start gap-2 rounded-12 bg-warn-surface px-3 py-2.5 text-14 text-body">
      <Icon name="calendario" size={18} className="mt-0.5 flex-none text-warn-ink" />
      <span>{avisos.join(' · ')}</span>
    </p>
  );
}
