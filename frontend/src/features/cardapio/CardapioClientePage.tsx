import { grupos, pertence } from './grupos';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Button, Checkbox, ErrorState, Icon, LoadingRows, Radio, Segmented, TextField } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { services } from '@/services';
import { useResource } from '@/hooks/useResource';
import { chaveDoItem, descricaoDoItem, precoDoItem, type Acompanhamento, type Cardapio, type ItemCarrinho, type MenuCat, type MenuProduct, type PromocaoDoCardapio } from '@/domain/cardapio';
import { MontarNoCardapio, type GrupoDoCardapio } from './MontarNoCardapio';
import { combina } from '@/lib/busca';
import { BarraDoCardapio, CarrosselDePromocoes, CategoriasComIcone, MaisPedidos, MeusPedidos, type AbaDoCardapio } from './PartesDoCardapio';
import { alternarFavorito, atualizarEtapas, ETAPAS_FINAIS, guardarCliente, guardarPedido, lerCliente, lerFavoritos, lerPedidos, type PedidoDoAparelho } from './doAparelho';
import { iconeDaCategoria } from './iconeDaCategoria';
import { AlbumDoCliente } from './AlbumDoCliente';
import { ConquistaNova, PerdaDeConquista } from './ConquistaNova';
import { conquistasDoPedidoNovas, novasConquistas, perdaDoPedido, type Conquista, type Perda } from './conquistas';
import { imagemDoAdesivo, nomeDoAdesivo, SEM_FIDELIDADE, type Fidelidade } from '@/domain/fidelidade';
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
const carrinhoInicial = (produtos: Cardapio['produtos']): ItemCarrinho[] => ['portuguesa|tradicional', 'b1'].filter((id) => produtos.some((p) => p.id === id)).map((id) => ({ id, complementos: [], obs: '', q: 1 }));

function CardapioCliente({ cardapio }: { cardapio: Cardapio }) {
  const { produtos, categorias, cliente, telefoneRestaurante, aberto, ateHora } = cardapio;
  const byId = (id: string) => produtos.find((p) => p.id === id);
  // FID-003: quem já entrou neste celular vai direto ao cardápio, com o nome e o telefone guardados.
  const [guardado] = useState(lerCliente);
  const [screen, setScreen] = useState<Screen>(cliente.nome || guardado.nome ? 'menu' : 'nome');
  const [nome, setNome] = useState(cliente.nome || guardado.nome);
  const [cat, setCat] = useState<MenuCat>(categorias[0]?.id ?? '');
  const [cart, setCart] = useState<ItemCarrinho[]>(() => carrinhoInicial(produtos));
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
  // CAR-004: abas de baixo; pedidos e favoritos guardados neste celular.
  const [aba, setAba] = useState<AbaDoCardapio>('cardapio');
  const [meusPedidos, setMeusPedidos] = useState<PedidoDoAparelho[]>(lerPedidos);
  const [favoritos, setFavoritos] = useState<string[]>(lerFavoritos);
  /** O pedido aberto na tela de acompanhamento (o recém-feito ou um da aba Pedidos). */
  const [seguindo, setSeguindo] = useState<{ chave: string; modo: 'delivery' | 'retirada' } | null>(null);
  /** O pedido feito agora há pouco: a tela dele agradece; os abertos pela aba Pedidos, não. */
  const [ultimoEnviado, setUltimoEnviado] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [pay, setPay] = useState<Pay>('dinheiro');
  const [tel, setTel] = useState(cliente.telefone || guardado.telefone);
  const [troco, setTroco] = useState('R$ 100,00');
  const [telError, setTelError] = useState('');
  const [order, setOrder] = useState<Acompanhamento | null>(null);
  // CAR-003: o painel de montar o item; `chave` é a linha do carrinho que está sendo alterada.
  const [montando, setMontando] = useState<{ grupo: GrupoDoCardapio; inicial?: ItemCarrinho; chave?: string } | null>(null);

  // FID-004: adesivo comemorado que o pedido perdeu (recusado ou cancelado), avisado uma vez.
  const [perdas, setPerdas] = useState<Perda[]>([]);
  const verPerda = (a: Acompanhamento) => {
    const perda = perdaDoPedido(a);
    if (perda) setPerdas((l) => [...l, perda]);
  };

  // Acompanhamento: relê a etapa a cada 15 s enquanto a tela de confirmação está aberta.
  useEffect(() => {
    if (screen !== 'ok' || !order) return;
    const t = setInterval(() => {
      void services.cardapio
        .acompanhar(seguindo?.chave ?? chave)
        .then((a) => {
          setOrder(a);
          verPerda(a);
        })
        .catch(() => undefined);
    }, 15_000);
    return () => clearInterval(t);
  }, [screen, order, chave, seguindo]);

  const complementos = cardapio.complementos;
  /** Põe no carrinho: igual a uma linha que já está, soma; `trocar` substitui a linha alterada. */
  const juntar = (item: ItemCarrinho, trocar?: string) =>
    setCart((c) => {
      const resto = trocar ? c.filter((x) => chaveDoItem(x) !== trocar) : c;
      const k = chaveDoItem(item);
      const igual = resto.find((x) => chaveDoItem(x) === k);
      if (igual) return resto.map((x) => (x === igual ? { ...x, q: Math.min(20, x.q + item.q) } : x));
      if (!trocar) return [...resto, item];
      // Alterar mantém a posição da linha no carrinho.
      const i = c.findIndex((x) => chaveDoItem(x) === trocar);
      const lista = [...resto];
      lista.splice(Math.max(0, i), 0, item);
      return lista;
    });
  const add = (id: string) => juntar({ id, complementos: [], obs: '', q: 1 });
  /** − no cartão: tira primeiro do item sem observação, depois do último com observação. */
  const menos = (id: string) =>
    setCart((c) => {
      const alvo = c.find((x) => x.id === id && !x.obs && !x.complementos.length && !x.segundo) ?? [...c].reverse().find((x) => x.id === id);
      return c.flatMap((x) => (x !== alvo ? [x] : x.q > 1 ? [{ ...x, q: x.q - 1 }] : []));
    });
  const mudarQtd = (k: string, d: number) => setCart((c) => c.flatMap((x) => (chaveDoItem(x) !== k ? [x] : x.q + d > 0 ? [{ ...x, q: Math.min(20, x.q + d) }] : [])));
  const qtdDe = (id: string) => cart.reduce((t, x) => t + (x.id === id ? x.q : 0), 0);
  const precoDe = (c: ItemCarrinho) => precoDoItem(produtos, complementos, c);
  const sub = cart.reduce((t, c) => t + precoDe(c) * c.q, 0);
  const grupoDe = (id: string) => {
    const p = byId(id);
    return p ? grupos(produtos.filter((x) => x.cat === p.cat)).find((g) => pertence(g, p.id)) : undefined;
  };
  const count = cart.reduce((t, c) => t + c.q, 0);
  const todosOsGrupos = grupos(produtos);
  const nomeDaCategoria = (id: string) => categorias.find((c) => c.id === id)?.label ?? '';
  const iconeDoGrupo = (g: GrupoDoCardapio) => iconeDaCategoria(nomeDaCategoria(g.linhas[0]?.cat ?? ''));
  // CAR-004: os mais pedidos (até 5), na ordem do servidor.
  const maisPedidos = [...new Set((cardapio.maisPedidos ?? []).map((id) => todosOsGrupos.find((g) => pertence(g, id))).filter((g): g is GrupoDoCardapio => !!g))];
  const emAndamento = meusPedidos.filter((p) => !ETAPAS_FINAIS.includes(p.etapa)).length;
  const grupoFavorito = (g: GrupoDoCardapio) => favoritos.some((id) => pertence(g, id));
  const favoritar = (g: GrupoDoCardapio) => {
    const ids = favoritos.filter((id) => pertence(g, id));
    for (const id of ids.length ? ids : [g.id]) setFavoritos(alternarFavorito(id));
  };
  /** PRM-001: produto abre o painel de montar; categoria rola até ela já escolhida. */
  const abrirPromocao = (p: PromocaoDoCardapio) => {
    if (p.link.tipo === 'produto') {
      const g = todosOsGrupos.find((x) => pertence(x, p.link.id ?? undefined));
      if (g) setMontando({ grupo: g });
    } else if (p.link.tipo === 'categoria' && p.link.id && categorias.some((c) => c.id === p.link.id)) {
      setBusca('');
      setCat(p.link.id);
      requestAnimationFrame(() => document.getElementById('categorias-do-cardapio')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };
  const [busca, setBusca] = useState('');
  // FID-001: o álbum é lido pelas chaves dos pedidos deste celular, ao abrir o cardápio (para a
  // comemoração e o adesivo favorito) e de novo a cada vez que a aba Álbum abre.
  const [album, setAlbum] = useState<Fidelidade | null>(null);
  const [comemorar, setComemorar] = useState<Conquista[]>([]);
  const albumLido = useRef(false);
  useEffect(() => {
    if (screen !== 'menu' || (aba !== 'album' && albumLido.current)) return;
    let vivo = true;
    void services.cardapio
      .fidelidade(lerPedidos().map((p) => p.chave))
      .then((f) => {
        if (!vivo) return;
        albumLido.current = true;
        setAlbum(f);
        // FID-002: conquista nova desde a última visita abre a comemoração.
        const novas = novasConquistas(f);
        if (novas.length) setComemorar(novas);
      })
      .catch(() => vivo && setAlbum(SEM_FIDELIDADE));
    return () => {
      vivo = false;
    };
  }, [aba, screen]);
  // FID-002: adesivo favorito, escolhido no álbum e guardado neste celular; aparece no topo.
  const [favorito, setFavorito] = useState(lerAdesivoFavorito);
  const escolherFavorito = (id: string) => {
    const novo = id === favorito ? '' : id;
    setFavorito(novo);
    try {
      window.localStorage.setItem(ADESIVO_FAVORITO, novo);
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
  };
  const favoritoNoTopo = favorito && album?.adesivos.some((a) => a.id === favorito) ? favorito : '';
  const achados = busca.trim() ? todosOsGrupos.filter((g) => g.linhas.some((l) => combina([g.nome, l.sabor, l.tamanho, l.desc, nomeDaCategoria(l.cat)].join(" "), busca))) : [];

  // Ao abrir o cardápio, Pedidos ou Histórico, relê a etapa dos pedidos que ainda não terminaram
  // (e avisa o adesivo perdido, FID-004).
  const etapasLidas = useRef(false);
  useEffect(() => {
    if (screen !== 'menu' || (aba !== 'pedidos' && aba !== 'historico' && etapasLidas.current)) return;
    etapasLidas.current = true;
    const abertos = lerPedidos().filter((p) => !ETAPAS_FINAIS.includes(p.etapa)).slice(0, 10);
    if (!abertos.length) return;
    let vivo = true;
    void Promise.all(abertos.map((p) => services.cardapio.acompanhar(p.chave).then((a) => [p.chave, a] as const, () => null))).then((r) => {
      if (!vivo) return;
      const lidos = r.filter((x): x is readonly [string, Acompanhamento] => !!x);
      lidos.forEach(([, a]) => verPerda(a));
      setMeusPedidos(atualizarEtapas(Object.fromEntries(lidos.map(([k, a]) => [k, a.etapa]))));
    });
    return () => {
      vivo = false;
    };
  }, [aba, screen]);

  const acompanharPedido = async (p: PedidoDoAparelho) => {
    try {
      const a = await services.cardapio.acompanhar(p.chave);
      setOrder(a);
      verPerda(a);
      setSeguindo({ chave: p.chave, modo: p.modo });
      setMode(p.modo === 'delivery' ? 'entrega' : 'retirada');
      setScreen('ok');
    } catch {
      setErro('Não foi possível abrir o pedido agora. Tente de novo.');
    }
  };

  // INT-002: o link dos avisos pelo WhatsApp (?pedido=chave) abre o acompanhamento, mesmo em outro
  // celular. Pedido não encontrado: segue para o cardápio.
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get('pedido');
    if (!k) return;
    void services.cardapio.acompanhar(k).then(
      (a) => {
        setOrder(a);
        setSeguindo({ chave: k, modo: a.modo });
        setMode(a.modo === 'delivery' ? 'entrega' : 'retirada');
        setScreen('ok');
      },
      () => undefined,
    );
  }, []);
  /** Histórico: o que ainda existe e está à venda volta ao carrinho, e segue para a finalização. */
  const pedirDeNovo = (p: PedidoDoAparelho) => {
    const vende = (id?: string) => !id || produtos.some((x) => x.id === id && !x.off && !x.hour);
    const validos = p.itens.filter((i) => vende(i.id) && vende(i.segundo)).map((i) => ({ ...i, complementos: i.complementos.filter((c) => complementos?.some((x) => x.id === c)) }));
    validos.forEach((i) => juntar(i));
    setErro(validos.length < p.itens.length ? `${p.itens.length - validos.length} item(ns) do pedido #${p.numero} não estão à venda agora e ficaram de fora.` : '');
    setScreen(validos.length ? 'checkout' : 'menu');
    if (!validos.length) setAba('cardapio');
  };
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
        itens: cart.map((c) => ({ ...c, nome: descricaoDoItem(produtos, complementos, c), preco: precoDe(c) })),
        whatsapp,
      });
      setOrder(o);
      // FID-004: o adesivo vale desde já; comemora na tela do pedido.
      const novas = conquistasDoPedidoNovas(o, album);
      if (novas.length) setComemorar(novas);
      guardarCliente({ nome: nome.trim(), telefone: tel });
      // CAR-004: fica em Pedidos neste celular; a próxima compra ganha outra chave.
      setMeusPedidos(
        guardarPedido({
          chave,
          numero: o.numero,
          modo: o.modo,
          em: Date.now(),
          total: o.total,
          etapa: o.etapa,
          itens: cart,
          resumo: cart.map((c) => `${c.q}× ${descricaoDoItem(produtos, complementos, c)}`),
        }),
      );
      setSeguindo({ chave, modo: o.modo });
      setUltimoEnviado(chave);
      setChave(novaChave());
      // O que foi pedido sai do carrinho na hora, para não ir de novo sem querer.
      setCart([]);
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
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                // Outro nome é outra pessoa: o telefone guardado não vale mais.
                const antes = lerCliente();
                const novo = nome.trim();
                if (novo) {
                  const mesmo = novo.toLowerCase() === antes.nome.trim().toLowerCase();
                  guardarCliente({ nome: novo, telefone: mesmo ? antes.telefone : '' });
                  if (!mesmo && antes.nome) setTel('');
                }
                setScreen('menu');
              }}
            >
              Ver cardápio
            </Button>
            <p className="m-0 text-center text-13 text-meta">Telefone e endereço só são pedidos no final.</p>
          </div>
        )}

        {screen === 'menu' && (
          <>
            <header className="flex items-center justify-between gap-2.5 px-4 pt-3.5 pb-1.5">
              <Logo width={120} />
              <span className="flex items-center gap-1.5">
              {favoritoNoTopo && (
                <button
                  type="button"
                  onClick={() => {
                    setAba('album');
                    window.scrollTo({ top: 0 });
                  }}
                  aria-label={`Seu adesivo favorito: ${nomeDoAdesivo(favoritoNoTopo)}. Abrir o álbum`}
                  className="-my-1 flex size-10 items-center justify-center rounded-full border-0 bg-transparent p-0"
                >
                  <img src={imagemDoAdesivo(favoritoNoTopo)} alt="" className="size-9 object-contain drop-shadow-[0_1px_2px_rgb(0_0_0/.18)]" />
                </button>
              )}
              <span
                className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-13 font-semibold', aberto ? 'bg-ok-bg text-ok-ink' : 'bg-chip text-body')}
              >
                <span aria-hidden className={cx('size-[7px] rounded-full', aberto ? 'bg-ok' : 'bg-dash')} />
                {aberto ? `Aberto até ${(ateHora ?? '').replace(':', 'h')}` : 'Fechado agora'}
              </span>
              </span>
            </header>
            <div className="px-4 pt-1.5 empty:hidden">
              <AvisoDatas avisos={cardapio.avisos} />
            </div>
            {aba === 'cardapio' && (
              <>
            <div className="flex flex-col gap-0.5 px-4 pt-1.5">
              <h1 className="m-0 font-display text-24 font-semibold">Olá, {shown}</h1>
              <button type="button" onClick={() => setScreen('nome')} className="min-h-8 self-start border-0 bg-transparent p-0 text-14 font-semibold text-wine">
                Não é {shown}?
              </button>
            </div>
            {/* PRM-001: promoções que valem agora, acima da busca. */}
            <CarrosselDePromocoes promocoes={cardapio.promocoes ?? []} onAbrir={abrirPromocao} />
            {/* CAR-004: busca em todo o cardápio (nome e descrição), sem acento. */}
            <div className="sticky top-0 z-10 bg-bg/95 px-4 pt-3 pb-2 backdrop-blur">
              <div className="relative">
                <Icon name="busca" size={19} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-meta" />
                <input
                  type="search"
                  aria-label="Buscar no cardápio"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar pizza, bebida, ingrediente…"
                  enterKeyHint="search"
                  className="h-12 w-full rounded-14 border-[1.5px] border-field bg-surface pr-11 pl-11 text-16 text-ink outline-none placeholder:text-meta focus:border-ink [&::-webkit-search-cancel-button]:hidden"
                />
                {busca && (
                  <button type="button" aria-label="Limpar a busca" onClick={() => setBusca('')} className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center border-0 bg-transparent text-support">
                    <Icon name="fechar" size={18} />
                  </button>
                )}
              </div>
            </div>
            {busca.trim() ? (
              <section aria-label="Resultados da busca" className="flex flex-col px-4 pb-44">
                <p aria-live="polite" className="m-0 py-1 text-14 text-support">
                  {achados.length ? `${achados.length} ${achados.length === 1 ? 'resultado' : 'resultados'} para "${busca.trim()}"` : ''}
                </p>
                {achados.length === 0 ? (
                  <div className="mt-2 flex flex-col items-center gap-3 rounded-16 border border-dashed border-line bg-surface px-5 py-8 text-center">
                    <span className="font-semibold">Nada com "{busca.trim()}".</span>
                    <span className="text-14 text-support">Tente outra palavra, como um ingrediente ou o tamanho.</span>
                    <button type="button" onClick={() => setBusca('')} className="min-h-11 rounded-12 border-0 bg-wine px-4 font-semibold text-white">
                      Ver o cardápio todo
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col lg:grid lg:grid-cols-2 lg:gap-x-8">
                    {achados.map((g) => (
                      <CartaoProduto key={g.id} grupo={g} qtd={qtdDe} onMais={add} onMenos={menos} onAbrir={() => setMontando({ grupo: g })} favorito={grupoFavorito(g)} onFavoritar={() => favoritar(g)} />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <>
            <MaisPedidos grupos={maisPedidos} icone={iconeDoGrupo} qtd={qtdDe} podePedir={aberto} onAbrir={(g) => setMontando({ grupo: g })} onAdicionar={add} />
                <div id="categorias-do-cardapio" className="scroll-mt-16">
                  <CategoriasComIcone categorias={categorias} atual={cat} icone={iconeDaCategoria} onEscolher={setCat} />
                </div>
            {cat === 'refeicoes' && (
              <p className="mx-4 mt-1 mb-0 rounded-12 bg-chip px-3 py-2.5 text-14 text-body">
                As refeições são servidas no almoço, das 11h às 15h. Dá para ver, mas não pedir agora.
              </p>
            )}
            {/* Celular: uma coluna, a foto à direita e a descrição embaixo do nome. Tela larga: duas colunas. */}
            <div className="flex flex-col px-4 pt-1 pb-44 lg:grid lg:grid-cols-2 lg:gap-x-8">
              {grupos(produtos.filter((p) => p.cat === cat)).map((g) => (
                <CartaoProduto key={g.id} grupo={g} qtd={qtdDe} onMais={add} onMenos={menos} onAbrir={() => setMontando({ grupo: g })} favorito={grupoFavorito(g)} onFavoritar={() => favoritar(g)} />
              ))}
            </div>
              </>
            )}
              </>
            )}
            {(aba === 'pedidos' || aba === 'historico') && (
              <MeusPedidos tipo={aba} lista={meusPedidos} onAcompanhar={(p) => void acompanharPedido(p)} onPedirDeNovo={pedirDeNovo} onCardapio={() => setAba('cardapio')} />
            )}
            {aba === 'album' && <AlbumDoCliente dados={album} onCardapio={() => setAba('cardapio')} favorito={favorito} onFavorito={escolherFavorito} />}
            {aba === 'favoritos' && (
              <section className="flex flex-col px-4 pt-4 pb-44">
                <h1 className="m-0 font-display text-24 font-semibold">Favoritos</h1>
                <p className="m-0 mb-1 text-14 text-support">Toque no coração de um produto para guardar aqui. Fica salvo neste celular.</p>
                {todosOsGrupos.filter((g) => grupoFavorito(g)).length === 0 ? (
                  <div className="mt-2 flex flex-col items-center gap-3 rounded-16 border border-dashed border-line bg-surface px-5 py-8 text-center">
                    <span className="flex size-14 items-center justify-center rounded-full bg-wine-50 text-wine">
                      <Icon name="coracao" size={26} />
                    </span>
                    <span className="font-semibold">Nenhum favorito ainda.</span>
                    <button type="button" onClick={() => setAba('cardapio')} className="min-h-11 rounded-12 border-0 bg-wine px-4 font-semibold text-white">
                      Ver o cardápio
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col lg:grid lg:grid-cols-2 lg:gap-x-8">
                    {todosOsGrupos
                      .filter((g) => grupoFavorito(g))
                      .map((g) => (
                        <CartaoProduto key={g.id} grupo={g} qtd={qtdDe} onMais={add} onMenos={menos} onAbrir={() => setMontando({ grupo: g })} favorito onFavoritar={() => favoritar(g)} />
                      ))}
                  </div>
                )}
              </section>
            )}
            {cart.length > 0 && (
              <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-[456px] md:absolute">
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
            <BarraDoCardapio
              aba={aba}
              emAndamento={emAndamento}
              onTrocar={(a) => {
                setAba(a);
                window.scrollTo({ top: 0 });
              }}
            />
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
                  const k = chaveDoItem(c);
                  const nomeItem = descricaoDoItem(produtos, complementos, c);
                  const g = grupoDe(c.id);
                  return (
                    <div key={k} className="flex items-center gap-2.5 border-b border-line-3 py-2.5">
                      <span className="flex min-w-0 flex-1 flex-col items-start">
                        <span className="font-semibold">{nomeItem}</span>
                        {c.obs && <span className="text-13 text-support">Obs.: {c.obs}</span>}
                        <span className="text-13 text-meta">{brl(precoDe(c) * c.q)}</span>
                        {g && (
                          <button type="button" aria-label={`Alterar ${nomeItem}`} onClick={() => setMontando({ grupo: g, inicial: c, chave: k })} className="tap min-h-8 border-0 bg-transparent p-0 text-13 font-semibold text-wine">
                            Alterar
                          </button>
                        )}
                      </span>
                      <span className="flex items-center rounded-12 border-[1.5px] border-field">
                        <button
                          type="button"
                          aria-label={c.q === 1 ? `Remover ${nomeItem}` : 'Menos um'}
                          onClick={() => mudarQtd(k, -1)}
                          className="flex h-11 w-11 items-center justify-center border-0 bg-transparent text-ink"
                        >
                          <Icon name={c.q === 1 ? 'lixeira' : 'menos'} size={16} />
                        </button>
                        <span className="min-w-[22px] text-center font-bold">{c.q}</span>
                        <button type="button" aria-label="Mais um" onClick={() => mudarQtd(k, 1)} className="flex h-11 w-11 items-center justify-center border-0 bg-transparent text-ink">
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
                    <span className="text-13 text-support">Taxa de entrega: {brl(fee)}</span>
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
                <span className="flex flex-col">
                  Quero receber avisos deste pedido pelo WhatsApp
                  <span className="text-13 text-support">Para parar, é só responder PARAR.</span>
                </span>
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
          <div className="flex flex-1 flex-col gap-[18px] px-6 pt-3 pb-10">
            <button
              type="button"
              onClick={() => {
                setScreen('menu');
                setAba('pedidos');
              }}
              className="-ml-3 flex min-h-11 items-center gap-1 self-start border-0 bg-transparent px-2 font-semibold text-wine"
            >
              <Icon name="chevronEsquerda" size={20} />
              Seus pedidos
            </button>
            <span aria-hidden className="flex size-[60px] items-center justify-center rounded-full bg-ok-bg text-ok-ink">
              <Icon name="ok" size={30} />
            </span>
            <h1 className="m-0 font-display text-28 leading-[1.15] font-semibold">
              {order.etapa === 'cancelado'
                ? `Pedido #${order.numero} cancelado`
                : order.etapa === 'recusado'
                  ? `Pedido #${order.numero} não foi aceito`
                  : seguindo?.chave === ultimoEnviado
                    ? `Obrigado, ${shown}! Pedido #${order.numero} enviado`
                    : `Pedido #${order.numero}`}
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
                  setScreen('menu');
                  setAba('cardapio');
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
      {comemorar.length > 0 && (
        <ConquistaNova
          lista={comemorar}
          onFim={() => setComemorar([])}
          // Na tela do pedido não leva ao álbum: com o pedido esperando confirmação ele ainda não abre (FID-003 c).
          {...(screen === 'menu' && {
            onAlbum: () => {
              setComemorar([]);
              setAba('album');
              window.scrollTo({ top: 0 });
            },
          })}
        />
      )}
      {!comemorar.length && perdas[0] && <PerdaDeConquista perda={perdas[0]} onFim={() => setPerdas((l) => l.slice(1))} />}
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
      {montando && (
        <MontarNoCardapio
          key={montando.chave ?? montando.grupo.id}
          grupo={montando.grupo}
          produtos={produtos}
          complementos={complementos}
          inicial={montando.inicial}
          podePedir={aberto}
          onFechar={() => setMontando(null)}
          onPronto={(item) => {
            juntar(item, montando.chave);
            setMontando(null);
          }}
        />
      )}
    </div>
  );
}

export { grupos };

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
/** Coração: sobre a foto (canto) ou sozinho, quando o produto não tem foto. */
export function BotaoFavorito({ nome, ativo, onClick, sobreFoto }: { nome: string; ativo: boolean; onClick: () => void; sobreFoto?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      aria-label={ativo ? `Tirar ${nome} dos favoritos` : `Favoritar ${nome}`}
      onClick={onClick}
      className={cx(
        'flex size-11 items-center justify-center border-0 bg-transparent p-0',
        sobreFoto && 'absolute -top-2 -right-2',
        ativo ? 'text-wine' : sobreFoto ? 'text-white' : 'text-meta',
      )}
    >
      <span className={cx('flex size-8 items-center justify-center rounded-full transition-transform active:scale-90', sobreFoto && 'bg-black/35 backdrop-blur-sm', sobreFoto && ativo && 'bg-white')}>
        <Icon name="coracao" size={18} className={cx(ativo && 'fill-current')} />
      </span>
    </button>
  );
}

function FotoDoCartao({ foto, off }: { foto?: string; off: boolean }) {
  const src = enderecoDaFoto(foto);
  if (!src) return null;
  return <img src={src} alt="" aria-hidden loading="lazy" className={cx('aspect-[4/3] w-24 flex-none rounded-12 lg:w-28 bg-chip object-cover', off && 'opacity-50 grayscale')} />;
}

export function CartaoProduto({
  grupo: g,
  qtd,
  onMais,
  onMenos,
  onAbrir,
  podePedir = true,
  favorito,
  onFavoritar,
}: {
  grupo: GrupoDoCardapio;
  qtd: (id: string) => number;
  onMais: (id: string) => void;
  onMenos: (id: string) => void;
  onAbrir: () => void;
  podePedir?: boolean;
  /** CAR-004: coração dos favoritos (guardados no celular). */
  favorito?: boolean;
  onFavoritar?: () => void;
}) {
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
        {unica?.sabor ? (
          <span className="flex flex-col gap-1 text-14">
            <span className="text-support">{[...new Set((off ? g.linhas : vendaveis).map((p) => p.sabor))].join(' · ')}</span>
            {!off && <strong>A partir de {brl(Math.min(...vendaveis.map((p) => p.preco)))}</strong>}
          </span>
        ) : tamanhos ? (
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
        <div className="relative">
          <FotoDoCartao foto={g.foto} off={off} />
          {onFavoritar && <BotaoFavorito nome={g.nome} ativo={!!favorito} onClick={onFavoritar} sobreFoto={!!enderecoDaFoto(g.foto)} />}
        </div>
        {!off && podePedir &&
          (tamanhos ? (
            <button
              type="button"
              onClick={onAbrir}
              aria-label={unica?.sabor ? `Escolher sabor de ${g.nome}` : noCarrinho ? `${g.nome}: ${noCarrinho} no carrinho, escolher tamanho` : `Escolher o tamanho de ${g.nome}`}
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

const ADESIVO_FAVORITO = 'dc.cardapio.adesivo.favorito';
function lerAdesivoFavorito() {
  try {
    return window.localStorage.getItem(ADESIVO_FAVORITO) ?? '';
  } catch {
    return '';
  }
}
