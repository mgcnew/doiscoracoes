import { usePreferenciasDoAparelho } from '@/lib/aparelho';
import { imprimirViaPedido } from './acoesDoPedido';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Avatar, Button, ButtonLink, Card, Chips, ErrorState, Icon, Kbd, LoadingRows, useToast, Modal, MoneyField, SearchField, Segmented, TextField, SelectField } from '@/components/ui';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import type { Customer } from '@/domain/clientes';
import { Page } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { useOrders } from '@/hooks/useOrders';
import { useRascunho } from '@/hooks/useRascunho';
import { AvisoRascunho } from './AvisoRascunho';
import { useConexao } from '@/hooks/conexao';
import { atalhos, registrarRodada } from './rodadas';
import { services } from '@/services';
import type { CatalogProduct, Catalogo } from '@/domain/catalogo';
import type { Catalogo as CatalogoCompleto, ItemMontado } from '@/domain/produtos';
import { MontarItem } from './MontarItem';
import { PesoModal } from './PesoModal';
import { useAcabou } from './useAcabou';
import { textoKg, valorDoPeso } from '@/domain/peso';
import type { ContextoNovoPedido } from '@/services/contracts/pedidos';
import type { Order, OrderType } from '@/domain/pedidos';
import { brl, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { PerguntaImpressao } from './PerguntaImpressao';
import { chaveDeBusca, combina, lerBusca } from '@/lib/busca';
import { enderecoDaFoto } from '@/lib/foto';
import { JanelaEndereco, type EnderecoComNome } from '@/components/endereco/JanelaEndereco';
import { avisoDaTaxa, lerEndereco, montarEndereco } from '@/domain/endereco';
import { temTeclado, useAtalho } from '@/lib/atalhos';
import { createPortal } from 'react-dom';

interface CartLine {
  id: string;
  q: number;
  obs: string;
  /** Pizza montada (meio a meio, borda): nome e preço próprios, não os da lista. */
  montado?: { nome: string; preco: number; item: ItemMontado };
  /** Comida por peso: cada pesagem é uma linha, com o produto e as gramas. */
  peso?: { ref: string; nome: string; preco: number; gramas: number };
}

// A comanda de exemplo do design só existe na demonstração; com a API começa vazia.
const INITIAL_CART: CartLine[] = services.auth.demo
  ? [
      { id: 'calabresa|g', q: 1, obs: 'Bem passada' },
      { id: 'guarana', q: 1, obs: '' },
    ]
  : [];

function flagInfo(p: CatalogProduct) {
  if (p.flag === 'indisp') return { tag: 'Indisponível', cls: 'bg-bad-bg text-bad-ink', off: true };
  if (p.flag === 'horario') return { tag: p.soNo === 'noite' ? 'Só à noite' : 'Só no almoço', cls: 'bg-warn-bg text-warn-ink', off: false };
  if (p.flag === 'baixo') return { tag: 'Estoque baixo', cls: 'bg-warn-bg text-warn-ink', off: false };
  return { tag: '', cls: '', off: false };
}

/** Novo pedido (artboard tablet 768): produtos à esquerda, comanda à direita; empilha no celular. */
export function NovoPedidoPage() {
  const [params] = useSearchParams();
  const user = useUser();
  const load = useCallback(() => Promise.all([services.catalogo.getCatalogo(), services.pedidos.contextoNovoPedido(), services.catalogo.completo()]), []);
  const res = useResource(load);
  if (res.status === 'loading') return <Page><Card className="esqueleto-atrasado p-5"><LoadingRows label="Carregando produtos" /></Card></Page>;
  if (res.status === 'error') return <Page><ErrorState title="Os produtos não carregaram" onRetry={res.reload} /></Page>;
  const [catalogo, contexto, completo] = res.data;
  return <NovoPedido key={user.id + ':' + params.toString()} catalogo={catalogo} contexto={contexto} completo={completo} />;
}

let seqMontado = 0;

const historicos = new Map<string, ReturnType<typeof registrarRodada>>();

function NovoPedido({ catalogo, contexto, completo }: { catalogo: Catalogo; contexto: ContextoNovoPedido; completo: CatalogoCompleto }) {
  const { categorias } = catalogo;
  const { mesas: todasAsMesas, mesasOcupadas, clienteDelivery } = contexto;
  const user = useUser();
  // CLI-001: o telefone acha o cliente e os endereços salvos; telefone novo vira cadastro ao enviar.
  const [cliente, setCliente] = useState(clienteDelivery);
  const [achado, setAchado] = useState<Customer | null | undefined>(undefined);
  // CLI-003: cliente bloqueado só sai com a liberação de um proprietário, com motivo.
  const [liberacao, setLiberacao] = useState('');
  // O telefone acha o cliente sozinho, assim que fica completo (sem precisar sair do campo).
  const [buscandoTel, setBuscandoTel] = useState(false);
  const telBuscado = useRef('');
  const buscarTelefone = (tel: string) => {
    const digitos = tel.replace(/\D/g, '');
    if (digitos.length < 10) return setAchado(undefined);
    if (digitos === telBuscado.current) return;
    telBuscado.current = digitos;
    setBuscandoTel(true);
    services.clientes
      .porTelefone(tel)
      .then((c) => {
        setAchado(c);
        if (!c) return;
        const pref = c.enderecos?.find((e) => e.preferido) ?? c.enderecos?.[0];
        setCliente((x) => ({ ...x, nome: x.nome.trim() ? x.nome : c.nome, endereco: x.endereco.trim() ? x.endereco : (pref?.endereco ?? '') }));
        if (pref && !cliente.endereco.trim()) consultarRota(pref.endereco, lerEndereco(pref.endereco).cidade || undefined);
      })
      .catch(() => setAchado(undefined))
      .finally(() => setBuscandoTel(false));
  };
  // C-Q04: frete grátis ou desconto na taxa, com motivo, para quem dá desconto em pedido.
  const podeDesconto = tem(user, 'ped_desc');
  const [descontoModo, setDescontoModo] = useState<'nenhum' | 'gratis' | 'valor'>('nenhum');
  const [descontoTexto, setDescontoTexto] = useState('');
  const [descontoMotivo, setDescontoMotivo] = useState('');
  // PED-004: no delivery, como o cliente vai pagar é obrigatório; o entregador vê, com o troco.
  const [formaPag, setFormaPag] = useState('');
  const [trocoPara, setTrocoPara] = useState('');
  // C-Q14: consumo de funcionário é balcão para ele, lançado por quem dá desconto (decisão de 03/12/2026).
  const [funcionarios, setFuncionarios] = useState<Array<{ id: string; nome: string }> | null>(null);
  const [consumoDe, setConsumoDe] = useState('');
  const [taxaTexto, setTaxaTexto] = useState(clienteDelivery.taxa ? brlInput(clienteDelivery.taxa) : '');
  // EST-02, FIN-040 (INT-001): pela rota quando calcula; à mão só se falhar ou para liberar fora da área.
  const [rota, setRota] = useState<Awaited<ReturnType<typeof services.pedidos.taxaEntrega>> | null>(null);
  const [motivoTaxa, setMotivoTaxa] = useState('');
  // CLI-004: o endereço novo em campos, com o CEP; o endereço salvo do cliente entra inteiro.
  // CLI-005: o endereço é um dos salvos do cliente (um toque) ou um novo, posto pela janela.
  const [novoEndereco, setNovoEndereco] = useState<EnderecoComNome | null>(null);
  const [janela, setJanela] = useState<null | { modo: 'novo' } | { modo: 'editarNovo' } | { modo: 'editar'; id: string; rotulo: string; texto: string; preferido: boolean }>(null);
  const consultarRota = (endereco: string, cidade?: string) => {
    if (endereco.trim().length < 5) return setRota(null);
    services.pedidos
      .taxaEntrega(endereco, cidade)
      .then((r) => {
        setRota(r);
        if (r.tipo === 'rota') setTaxaTexto(brlInput(r.taxa));
      })
      .catch(() => setRota({ tipo: 'manual', motivo: 'Sem resposta do cálculo da rota' }));
  };
  const digitosTel = cliente.tel.replace(/\D/g, '');
  useEffect(() => {
    if (digitosTel.length < 10) return;
    const t = setTimeout(() => buscarTelefone(digitosTel), 400);
    return () => clearTimeout(t);
    // Só quando o número muda; a busca em si não depende de mais nada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digitosTel]);
  const escolherEndereco = (texto: string, cidade?: string) => {
    setCliente((x) => ({ ...x, endereco: texto }));
    setRota(null);
    consultarRota(texto, cidade ?? (lerEndereco(texto).cidade || undefined));
  };
  // Depois de salvar no cadastro, relê o cliente e deixa escolhido o endereço salvo.
  const relerCliente = async (escolher?: string) => {
    const c = await services.clientes.porTelefone(cliente.tel);
    setAchado(c);
    if (escolher) escolherEndereco(escolher);
    else if (!c?.enderecos?.some((e) => e.endereco === cliente.endereco)) setCliente((x) => ({ ...x, endereco: '' }));
  };
  const [erro, setErro] = useState('');
  const byId = (id: string) => catalogo.produtos.find((p) => p.id === id);
  const linha = (c: CartLine) => (c.montado ? { nome: c.montado.nome, preco: c.montado.preco } : c.peso ? { nome: c.peso.nome, preco: c.peso.preco } : byId(c.id));
  const [pesando, setPesando] = useState<CatalogProduct | null>(null);
  const [montando, setMontando] = useState<{ produtoId: string; tamanhoId: string; quantidade: number } | null>(null);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // PED-002 (b): "/pedidos/novo?acrescentar=1052" usa a mesma tela para pôr itens num pedido já lançado.
  const acrescentarA = Number(params.get('acrescentar')) || null;
  const alvo = acrescentarA ? services.pedidos.snapshot().find((o) => o.id === acrescentarA) : undefined;
  const toast = useToast();
  // "Registrar consumo" em Funcionários abre "/pedidos/novo?consumo=<id>": balcão, já com o funcionário (C-Q14).
  const consumoPedido = params.get('consumo');
  const [type, setType] = useState<OrderType>(acrescentarA ? (alvo?.tipo === 'delivery' ? 'delivery' : 'balcao') : consumoPedido || params.get('balcao') === '1' ? 'balcao' : 'mesa');
  const canalVenda = alvo?.canal ?? (type === 'mesa' ? 'salao' : type);
  const produtos = useMemo(() => catalogo.produtos.filter(p => !p.canaisVenda || p.canaisVenda.includes(canalVenda)), [catalogo, canalVenda]);
  const [chamarPor, setChamarPor] = useState(services.auth.demo ? 'Rodrigo' : '');
  const querFuncionarios = podeDesconto && type === 'balcao' && !funcionarios;
  useEffect(() => {
    if (!querFuncionarios) return;
    services.pedidos.funcionariosParaConsumo().then(
      (lista) => {
        setFuncionarios(lista);
        // Vindo de "Registrar consumo", já escolhe o funcionário.
        const f = consumoPedido ? lista.find((x) => x.id === consumoPedido) : undefined;
        if (f) {
          setConsumoDe(f.id);
          setChamarPor(f.nome);
        }
      },
      () => setFuncionarios([]),
    );
  }, [querFuncionarios, consumoPedido]);
  const [mesa, setMesa] = useState(() => Number(params.get('mesa')) || 5);
  const pedidos = useOrders();
  const [trocarMesa, setTrocarMesa] = useState(false);
  const [ordem, setOrdem] = useState<'recentes' | 'frequentes'>('recentes');
  // Abas pelas categorias reais (Pizza salgadas, Pizza doces, Bebidas...), na ordem do cardápio.
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<CartLine[]>(acrescentarA || params.has('mesa') || params.get('balcao') === '1' ? [] : INITIAL_CART);
  const [editing, setEditing] = useState('');
  const [resultado, setResultado] = useState('');
  const [sent, setSent] = useState<Order | null>(null);
  const [sending, setSending] = useState(false);
  const online = useConexao();
  const destinoRascunho = acrescentarA ? 'pedido-' + acrescentarA : consumoPedido ? 'consumo-' + consumoPedido :
    params.has('mesa') ? 'mesa-' + params.get('mesa') : params.get('balcao') === '1' ? 'balcao' : 'novo';
  const rascunho = useRascunho(user.id + ':' + destinoRascunho, sent || !cart.length || cart === INITIAL_CART ? null : {
    cart, type, mesa, chamarPor, consumoDe,
    entrega: type === 'delivery' ? { cliente, novoEndereco, taxaTexto, motivoTaxa, formaPag, trocoPara, descontoModo, descontoTexto, descontoMotivo } : null,
  });
  const pendente = rascunho.anterior?.dados;
  const [recuperando, setRecuperando] = useState(false);
  const [erroRetomar, setErroRetomar] = useState('');
  const retomar = async () => {
    if (!pendente || recuperando) return;
    setRecuperando(true);
    try {
      if (pendente.type === 'mesa' && !todasAsMesas.includes(pendente.mesa)) throw new Error('Esta mesa não está mais disponível.');
      const linhas = await Promise.all(pendente.cart.map(async c => {
        if (c.montado) {
          const preco = await services.catalogo.preco(pendente.type === 'mesa' ? 'salao' : pendente.type, c.montado.item);
          return { ...c, id: 'montado-' + ++seqMontado, montado: { ...c.montado, nome: preco.descricao, preco: preco.unitario / 100 } };
        }
        const p = byId(c.peso?.ref ?? c.id);
        if (c.peso && p) return { ...c, id: 'peso-' + ++seqMontado, peso: { ...c.peso, preco: valorDoPeso(p.preco, c.peso.gramas) } };
        return c;
      }));
      setType(pendente.type);
      setMesa(pendente.mesa);
      setChamarPor(pendente.chamarPor);
      setConsumoDe(pendente.consumoDe);
      const d = pendente.entrega;
      if (d) {
        setCliente(d.cliente);
        setNovoEndereco(d.novoEndereco);
        setTaxaTexto(d.taxaTexto);
        setMotivoTaxa(d.motivoTaxa);
        setFormaPag(d.formaPag);
        setTrocoPara(d.trocoPara);
        if (podeDesconto) {
          setDescontoModo(d.descontoModo);
          setDescontoTexto(d.descontoTexto);
          setDescontoMotivo(d.descontoMotivo);
        }
        consultarRota(d.cliente.endereco, d.novoEndereco?.campos.cidade);
      }
      setCart(linhas);
      rascunho.retomar();
    } catch (e) {
      setErroRetomar(e instanceof Error ? e.message : 'Não foi possível atualizar os preços. Tente novamente.');
    } finally {
      setRecuperando(false);
    }
  };

  const qtyOf = (id: string) => cart.find((x) => x.id === id)?.q ?? 0;
  const add = (id: string, n = 1) =>
    setCart((c) => (c.some((x) => x.id === id) ? c.map((x) => (x.id === id ? { ...x, q: x.q + n } : x)) : [...c, { id, q: n, obs: '' }]));
  const { qtd, termo } = lerBusca(q);
  const catDe = (p: CatalogProduct) => p.categoriaId ?? p.cat;
  const abas = produtos.reduce<Array<{ id: string; label: string }>>(
    (lista, p) => (lista.some((c) => c.id === catDe(p)) ? lista : [...lista, { id: catDe(p), label: p.categoriaNome ?? categorias.find((c) => c.id === p.cat)?.label ?? '' }]),
    [],
  );
  const catAtual = abas.some((c) => c.id === cat) ? cat : (abas[0]?.id ?? '');
  const busca = chaveDeBusca(termo);
  const exato = (p: CatalogProduct) => chaveDeBusca(p.sabor ?? p.nome) === busca;
  const products = busca
    ? produtos.filter((p) => combina(p.nome, termo)).sort((a, b) => Number(exato(b)) - Number(exato(a)))
    : produtos.filter((p) => catDe(p) === catAtual);
  // Uma linha por sabor: os tamanhos da mesma pizza ficam juntos, na ordem do cardápio.
  const sabores = products.reduce<Array<{ id: string; linhas: CatalogProduct[] }>>((lista, p) => {
    const id = p.produtoId ?? p.id.split('|')[0] ?? p.id;
    const g = lista.find((x) => x.id === id);
    if (g) g.linhas.push(p);
    else lista.push({ id, linhas: [p] });
    return lista;
  }, []);
  // EST-002 (d): "Acabou" ao lançar; até recarregar, o produto acabado aparece indisponível aqui.
  const acabou = useAcabou();
  const flagDe = (p: CatalogProduct) => (acabou.acabou(p.id) ? { tag: 'Acabou', cls: 'bg-bad-bg text-bad-ink', off: true } : flagInfo(p));
  // Teclado: ↑ ↓ escolhem o produto da busca e Enter adiciona (-1: nenhum escolhido, Enter pega o primeiro).
  const [destaque, setDestaque] = useState(-1);
  const buscaRef = useRef<HTMLInputElement>(null);
  const escolher = (p: CatalogProduct) => {
    if (p.porPeso && qtd > 1) {
      toast.show({ message: 'Cada pesagem é individual. Retire a quantidade da busca para pesar.' });
      return;
    }
    if (!p.montar && qtyOf(p.id) + qtd > 99) {
      toast.show({ message: 'O limite é de 99 unidades por item.' });
      return;
    }
    if (qtd > 1) {
      setQ('');
      setDestaque(-1);
    }
    // Pizza ("produto|tamanho") abre o Montar pizza; por peso abre a pesagem; o resto, inclusive a
    // marmita e a bebida com tamanho (CAT-001), entra direto.
    const [produtoId, tamanhoId] = p.id.split('|');
    if (p.porPeso) setPesando(p);
    else if (produtoId && tamanhoId && p.montar) setMontando({ produtoId, tamanhoId, quantidade: qtd });
    else add(p.id, qtd);
  };
  const teclaNaBusca = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const livres = products.filter((p) => !flagDe(p).off);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!termo.trim() || !livres.length) return;
      e.preventDefault();
      const atual = destaque < 0 ? -1 : livres.findIndex((p) => p.id === products[destaque]?.id);
      const prox = e.key === 'ArrowDown' ? Math.min(atual + 1, livres.length - 1) : Math.max(atual - 1, 0);
      setDestaque(products.findIndex((p) => p.id === livres[prox]?.id));
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      const p = (destaque >= 0 ? products[destaque] : undefined) ?? livres[0];
      if (!termo.trim() || !p || flagDe(p).off) return;
      e.preventDefault();
      escolher(p);
      if (qtd === 1) {
        setQ('');
        setDestaque(-1);
      }
    }
  };
  useEffect(() => {
    if (destaque >= 0) document.querySelector('[data-destaque="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [destaque]);
  useEffect(() => {
    if (temTeclado()) buscaRef.current?.focus();
  }, []);

  const subtotal = cart.reduce((s, c) => s + (linha(c)?.preco ?? 0) * c.q, 0);
  const fee = type === 'delivery' && !acrescentarA ? (services.auth.demo ? cliente.taxa : (parseBRL(taxaTexto) ?? 0)) : 0;
  const descontoFrete = type !== 'delivery' || descontoModo === 'nenhum' ? 0 : descontoModo === 'gratis' ? fee : Math.min(parseBRL(descontoTexto) ?? 0, fee);
  const count = cart.reduce((s, c) => s + c.q, 0);
  const empty = cart.length === 0;
  const indisponivel = (c: CartLine) => {
    if (c.montado) {
      const item = c.montado.item;
      return item.sabores.some(id => !produtos.some(p => p.produtoId === id && p.id.split('|')[1] === item.tamanhoId));
    }
    const p = byId(c.peso?.ref ?? c.id);
    return !p || !produtos.includes(p) || flagDe(p).off;
  };
  const impedido = !online || !!pendente || rascunho.incerto || cart.some(indisponivel);
  const ultimo = type === 'mesa' && !acrescentarA
    ? pedidos.filter(o => o.tipo === 'mesa' && o.mesa === mesa && o.stage !== 'cancelado' && o.stage !== 'recusado')
      .sort((a, b) => b.id - a.id)[0]
    : undefined;
  const sugestoes = atalhos(historicos.get(user.id) ?? [], produtos.filter(p => !flagDe(p).off), ultimo);
  const { modoPdv } = usePreferenciasDoAparelho();
  const preparo = new Map(completo.categorias.flatMap((c) => c.produtos.map((p) => [p.id, p.vaiCozinha !== false] as const)));
  const exigePreparo = (c: CartLine) => {
    if (c.peso) return false;
    const ids = c.montado?.item.sabores ?? [byId(c.id)?.produtoId ?? c.id.split('|')[0] ?? c.id];
    return ids.some((id) => preparo.get(id) !== false);
  };
  const balcao = type === 'balcao' && !consumoDe && !acrescentarA && !empty;
  const vaiParaFila = cart.some(exigePreparo);
  const rapida = balcao && !vaiParaFila && !modoPdv;
  const acaoPrincipal = rapida ? 'Receber agora' : balcao && !vaiParaFila ? 'Registrar pedido' : 'Enviar para preparo';
  const resumoFluxo = balcao && (
    <span role="status" className={cx('w-full rounded-10 px-3 py-2 text-13 font-semibold', vaiParaFila ? 'bg-warn-surface text-warn-ink' : 'bg-ok-bg text-ok-ink')}>
      {vaiParaFila ? 'Vai para a fila de preparo' : modoPdv ? 'Sem preparo · Pagamento no caixa' : 'Venda rápida · Sem preparo'}
    </span>
  );
  const bloqueado = type === 'delivery' && !!achado?.bloqueio;
  const troco = formaPag === 'Dinheiro' ? (parseBRL(trocoPara) ?? null) : null;
  const combinado = formaPag ? `${formaPag} na entrega${troco ? `, troco para ${brl(troco).replace('R$', '').trim()}` : ''}` : '';
  const where = acrescentarA ? `Acréscimo ao pedido #${acrescentarA}` : type === 'mesa' ? `Mesa ${mesa}` : type === 'balcao' ? `Balcão, ${chamarPor || 'sem nome'}` : `Delivery, ${cliente.nome}`;

  const itensDoCarrinho = () =>
    cart.map((c) => {
      const p = linha(c);
      return { q: c.q, nome: p?.nome ?? c.id, preco: p?.preco ?? 0, obs: c.obs, ref: c.peso ? c.peso.ref : c.id, ...(c.montado && { item: c.montado.item }), ...(c.peso && { pesoGramas: c.peso.gramas }) };
    });

  const send = async (receber = rapida) => {
    if (empty || sending || sent || impedido || !navigator.onLine) return;
    if (acrescentarA) {
      if (!rascunho.iniciar()) return;
      setErro('');
      setSending(true);
      try {
        await services.pedidos.acrescentar(acrescentarA, itensDoCarrinho());
        rascunho.concluir();
        toast.show({ message: `${count} ${count === 1 ? 'item acrescentado' : 'itens acrescentados'} ao pedido #${acrescentarA}.` });
        navigate('/pedidos');
      } catch (e) {
        rascunho.falhou(e);
        setErro(e instanceof Error ? e.message : 'Não foi possível acrescentar. Tente de novo.');
      } finally {
        setSending(false);
      }
      return;
    }
    if (type === 'delivery' && (!cliente.nome.trim() || !cliente.endereco.trim())) return setErro('Informe o nome do cliente e o endereço.');
    if (type === 'delivery' && !formaPag) return setErro('Escolha como o cliente vai pagar.');
    if (type === 'delivery' && formaPag === 'Dinheiro' && troco !== null && troco < subtotal + fee - descontoFrete) return setErro('O troco é para um valor menor que o total do pedido.');
    if (descontoFrete > 0 && !descontoMotivo.trim()) return setErro('Informe o motivo do desconto na entrega.');
    if (bloqueado && !liberacao.trim()) return setErro(user.profile === 'proprietario' ? 'Cliente bloqueado: informe o motivo para liberar este pedido.' : 'Cliente bloqueado: só um proprietário libera o pedido.');
    if (!rascunho.iniciar()) return;
    setErro('');
    setSending(true);
    try {
      const order = await services.pedidos.create({
        tipo: type,
        mesa: type === 'mesa' ? mesa : undefined,
        chamarPor: type === 'balcao' ? chamarPor : undefined,
        ...(type === 'balcao' && consumoDe && { consumoFuncionarioId: consumoDe }),
        cliente: type === 'delivery' ? { nome: cliente.nome.trim(), tel: cliente.tel.trim(), endereco: cliente.endereco.trim(), ...(novoEndereco && cliente.endereco === montarEndereco(novoEndereco.campos) && { cidade: novoEndereco.campos.cidade.trim() || undefined, rotulo: novoEndereco.rotulo }), taxa: fee, motivoTaxa: motivoTaxa.trim() || undefined, ...(descontoFrete > 0 && { descontoEntrega: { valor: descontoFrete, motivo: descontoMotivo.trim() } }) } : undefined,
        itens: itensDoCarrinho(),
        destinoComanda: 'nenhum',
        ...(type === 'delivery' && { pagamentoCombinado: combinado }),
        ...(bloqueado && liberacao.trim() && { liberarBloqueio: liberacao.trim() }),
      });
      rascunho.concluir();
      const simples = cart.filter(c => !c.montado && !c.peso && !c.obs).map(({ id, q }) => ({ id, q }));
      historicos.set(user.id, registrarRodada(historicos.get(user.id) ?? [], order, simples));
      if (receber && rapida && order.stage === 'pronto' && order.tipo === 'balcao') {
        navigate(`/pedidos/${order.id}/pagamento`, { replace: true, state: { vendaRapida: order.id } });
        return;
      }
      setResultado('');
      setSent(order);
    } catch (e) {
      rascunho.falhou(e);
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar. Tente de novo.');
    } finally {
      setSending(false);
    }
  };

  useAtalho('Ctrl+Enter', () => void send(), { ativo: !empty && !sending && !sent && !pesando && !montando });

  return (
    // No computador, formulário e produtos rolam juntos, separados da comanda.
    // No celular, uma barra fixa leva ao envio.
    <div className={cx('flex min-w-0 flex-1 flex-col md:h-dvh md:min-h-0 md:max-h-dvh', !empty && (rapida ? 'max-md:pb-52' : 'max-md:pb-32'))}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-3 py-3 md:px-5">
        <div className="flex items-center gap-1.5">
          <Link to="/pedidos" aria-label="Voltar para pedidos" className="flex size-11 items-center justify-center rounded-12 text-ink hover:bg-hover hover:text-ink">
            <Icon name="chevronEsquerda" size={22} />
          </Link>
          <h1 className="m-0 font-display text-22 font-semibold">{acrescentarA ? `Acrescentar ao pedido #${acrescentarA}` : 'Novo pedido'}</h1>
        </div>
        {!acrescentarA && <Segmented
          label="Tipo do pedido"
          value={type}
          onChange={setType}
          className="[&>button]:h-10 [&>button]:px-4 [&>button]:text-15"
          options={[
            { value: 'mesa', label: 'Mesa' },
            { value: 'balcao', label: 'Balcão' },
            { value: 'delivery', label: 'Delivery' },
          ]}
        />}
      </header>
      <AvisoRascunho
        titulo={pendente && `${acrescentarA ? 'Pedido #' + acrescentarA : pendente.type === 'mesa' ? 'Mesa ' + pendente.mesa : pendente.type === 'balcao' ? 'Balcão' : 'Delivery'} · ${pendente.cart.reduce((s,c) => s + c.q, 0)} un.`}
        pendente={rascunho.anterior?.pendente} ocupado={recuperando} erro={erroRetomar}
        retomar={() => void retomar()} descartar={rascunho.descartar} incerto={rascunho.incerto}
        conferir={() => { rascunho.conferir(); setErro(''); }} falha={rascunho.falha}
      />
      {!online && !empty && !rascunho.falha && !pendente && (
        <span role="status" className="bg-warn-surface px-4 pb-2 text-13 text-warn-ink">Rascunho nesta aba. Envie quando a conexão voltar.</span>
      )}

      <div className="flex min-w-0 flex-col md:min-h-0 md:flex-1 md:flex-row">
        <div className="@container min-w-0 md:min-h-0 md:flex-1 md:overflow-y-auto">
      {acrescentarA ? (
        <div className="flex min-h-[56px] items-center border-b border-line bg-surface px-4 py-3 text-14 text-body md:px-5">
          {alvo ? `${alvo.onde}${alvo.cliente ? `, ${alvo.cliente}` : ''}. ` : ''}Os itens entram no mesmo pedido, pelo preço de agora; os itens de preparo entram como acréscimo.
        </div>
      ) : (
      <div className="flex min-h-[72px] items-center border-b border-line bg-surface px-4 py-3 md:px-5">
        {type === 'mesa' && (
          <div className="flex w-full min-w-0 items-center gap-3">
            <button type="button" onClick={() => setTrocarMesa(true)} aria-label={`Escolher mesa, atual ${mesa}`}
              className="flex h-11 shrink-0 items-center gap-1 rounded-12 border border-wine bg-wine-50 px-2 text-14 font-bold text-wine md:hidden">
              Mesa {mesa} <Icon name="chevronBaixo" size={16} />
            </button>
            <span className="hidden flex-none text-14 font-semibold md:inline" id="mesa-label">
              Mesa
            </span>
            <div role="group" aria-labelledby="mesa-label" className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {todasAsMesas.map((n) => {
                const on = n === mesa;
                const occ = mesasOcupadas.includes(n);
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Mesa ${n}${occ ? ', ocupada' : ''}`}
                    onClick={() => setMesa(n)}
                    className={cx(
                      'size-11 flex-none rounded-12 text-15 font-semibold',
                      on ? 'border-2 border-wine bg-[#FBF3F3] text-wine' : occ ? 'border border-[#C5D7F1] bg-info-bg text-info-ink' : 'border border-line bg-surface text-ink',
                    )}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            {/* UX-26: legenda das cores das mesas. */}
            <span className="hidden flex-none items-center gap-1.5 text-12 text-meta lg:flex">
              <span aria-hidden className="size-3 rounded-[4px] border border-[#C5D7F1] bg-info-bg" />
              ocupada
            </span>
          </div>
        )}
        {type === 'balcao' && (
          <div className="flex w-full flex-wrap items-center gap-3">
            <label className="flex min-w-[220px] flex-1 items-center gap-3 text-14 font-semibold">
              Chamar por
              <input
                type="text"
                value={chamarPor}
                onChange={(e) => setChamarPor(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-12 border-[1.5px] border-field px-3.5 text-16 font-normal outline-none focus:border-ink"
              />
            </label>
            {podeDesconto && (
              <div className="min-w-[220px] flex-1">
                <SelectField
                  label="Consumo de funcionário"
                  value={consumoDe}
                  onChange={(e) => {
                    setConsumoDe(e.target.value);
                    const f = funcionarios?.find((x) => x.id === e.target.value);
                    if (f) setChamarPor(f.nome);
                  }}
                  options={[{ value: '', label: 'Não, é de cliente' }, ...(funcionarios ?? []).map((f) => ({ value: f.id, label: f.nome }))]}
                />
              </div>
            )}
            {consumoDe && <span className="w-full text-13 text-support">Preço do cardápio, sem taxa de serviço. Vai para o saldo do funcionário e é descontado no acerto dele; não passa pelo caixa.</span>}
          </div>
        )}
        {type === 'delivery' && !services.auth.demo && (
          <div className="grid min-w-0 w-full grid-cols-1 gap-2 @[620px]:grid-cols-[1fr_1fr_160px]">
            <TextField
              label={
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="busca" size={15} />
                  Telefone do cliente
                </span>
              }
              value={cliente.tel}
              inputMode="tel"
              placeholder="(35) 99999-9999"
              autoFocus
              onChange={(e) => {
                setCliente({ ...cliente, tel: e.target.value });
                setAchado(undefined);
                telBuscado.current = '';
              }}
              onBlur={(e) => buscarTelefone(e.target.value)}
              hint={
                buscandoTel
                  ? 'Procurando o cliente…'
                  : achado
                    ? `Cliente encontrado: ${achado.nome}${achado.enderecos?.length ? `, ${achado.enderecos.length} ${achado.enderecos.length === 1 ? 'endereço salvo' : 'endereços salvos'}` : ''}`
                    : achado === null
                      ? 'Telefone novo: o cliente é cadastrado ao enviar.'
                      : 'Digite o telefone: o sistema acha o cliente e os endereços salvos.'
              }
            />
            <TextField label="Nome do cliente" value={cliente.nome} onChange={(e) => setCliente({ ...cliente, nome: e.target.value })} />
            <MoneyField
              label="Taxa de entrega"
              value={taxaTexto}
              readOnly={rota?.tipo === 'rota'}
              hint={rota?.tipo === 'rota' ? `${rota.km.toFixed(1).replace('.', ',')} km pela rota` : undefined}
              onChange={(e) => setTaxaTexto(e.target.value)}
            />
            {achado !== undefined && (
              <div className="flex flex-col gap-1.5 @[620px]:col-span-3">
                {achado ? (
                  <>
                    {achado.bloqueio && (
                      <div role="alert" className="flex flex-col gap-2 rounded-12 border border-[#E8B9B4] bg-bad-bg px-3 py-2.5">
                        <span className="flex items-start gap-2 text-14 text-bad-ink">
                          <Icon name="cadeado" size={18} className="mt-px" />
                          <span>
                            <strong className="font-semibold">Cliente bloqueado desde {achado.bloqueio.desde}:</strong> {achado.bloqueio.motivo}
                          </span>
                        </span>
                        {user.profile === 'proprietario' ? (
                          <TextField label="Motivo para liberar só este pedido" value={liberacao} placeholder="Ex.: pediu desculpas, combinado por telefone" onChange={(e) => setLiberacao(e.target.value)} />
                        ) : (
                          <span className="text-13 text-body">O pedido não pode ser enviado. Só um proprietário libera.</span>
                        )}
                      </div>
                    )}
                    {achado.restrShort && (
                      <span className="self-start rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">{achado.restrShort}</span>
                    )}
                  </>
                ) : (
                  <></>
                )}
              </div>
            )}
            {/* CLI-005: os endereços aparecem compactos; os campos só abrem para pôr um novo ou editar. */}
            <div className="flex flex-col gap-2 @[620px]:col-span-3">
              <span className="text-14 font-semibold">Endereço de entrega</span>
              <div className="flex flex-wrap gap-2">
                {(achado?.enderecos ?? []).map((e) => {
                  const on = cliente.endereco === e.endereco;
                  return (
                    <div key={e.id ?? e.endereco} className={cx('flex max-w-full min-w-[220px] flex-1 items-start gap-2 rounded-12 border px-3 py-2', on ? 'border-2 border-wine bg-[#FBF3F3]' : 'border-line bg-surface')}>
                      <button type="button" aria-pressed={on} onClick={() => (setNovoEndereco(null), escolherEndereco(e.endereco))} className="flex min-w-0 flex-1 flex-col items-start border-0 bg-transparent p-0 text-left text-ink">
                        <span className="text-13 font-bold">
                          {e.rotulo}
                          {e.preferido ? ' · preferido' : ''}
                        </span>
                        <span className="text-14 leading-snug [overflow-wrap:anywhere]">{e.endereco}</span>
                      </button>
                      {e.id && (
                        <button type="button" onClick={() => setJanela({ modo: 'editar', id: e.id ?? '', rotulo: e.rotulo, texto: e.endereco, preferido: e.preferido })} className="h-8 border-0 bg-transparent px-1 text-13 font-semibold text-wine">
                          Editar
                        </button>
                      )}
                    </div>
                  );
                })}
                {novoEndereco && !achado && (
                  <div className={cx('flex max-w-full min-w-[220px] flex-1 items-start gap-2 rounded-12 border-2 border-wine bg-[#FBF3F3] px-3 py-2')}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-13 font-bold">{novoEndereco.rotulo} · novo</span>
                      <span className="text-14 leading-snug [overflow-wrap:anywhere]">{montarEndereco(novoEndereco.campos)}</span>
                    </span>
                    <button type="button" onClick={() => setJanela({ modo: 'editarNovo' })} className="h-8 border-0 bg-transparent px-1 text-13 font-semibold text-wine">
                      Editar
                    </button>
                  </div>
                )}
              </div>
              {!(novoEndereco && !achado) && (
                <Button size="sm" icon="novo" className="self-start" onClick={() => setJanela({ modo: 'novo' })}>
                  {achado?.enderecos?.length ? 'Novo endereço' : 'Inserir endereço'}
                </Button>
              )}
            </div>
            {podeDesconto && fee > 0 && (
              <div className="flex flex-wrap items-end gap-2 @[620px]:col-span-3">
                <Chips
                  label="Desconto na entrega"
                  value={descontoModo}
                  onChange={setDescontoModo}
                  options={[
                    { value: 'nenhum', label: 'Sem desconto' },
                    { value: 'gratis', label: 'Frete grátis' },
                    { value: 'valor', label: 'Desconto' },
                  ]}
                />
                {descontoModo === 'valor' && <MoneyField label="Valor do desconto" value={descontoTexto} onChange={(e) => setDescontoTexto(e.target.value)} wrapperClassName="w-[140px]" />}
                {descontoModo !== 'nenhum' && <TextField label="Motivo" value={descontoMotivo} placeholder="Ex.: cliente frequente" onChange={(e) => setDescontoMotivo(e.target.value)} wrapperClassName="min-w-[200px] flex-1" />}
              </div>
            )}
            {rota && rota.tipo !== 'rota' && (
              <div className="flex flex-col gap-1.5 @[620px]:col-span-3">
                <span role="note" className="text-13 font-medium text-warn-ink">
                  {avisoDaTaxa(rota).texto}
                </span>
                <TextField label={avisoDaTaxa(rota).exigeMotivo ? 'Motivo para entregar assim mesmo' : 'Motivo (opcional)'} value={motivoTaxa} onChange={(e) => setMotivoTaxa(e.target.value)} />
              </div>
            )}
          </div>
        )}
        {type === 'delivery' && services.auth.demo && (
          <div className="flex w-full items-center gap-3">
            <Avatar initials={cliente.iniciais} size={40} />
            <span className="flex min-w-0 flex-1 flex-col">
              <strong className="font-semibold">
                {cliente.nome}, {cliente.tel}
              </strong>
              <span className="text-13 text-support">
                {cliente.endereco}. Taxa calculada pela rota: {brl(cliente.taxa)}
              </span>
            </span>
            <ButtonLink to="/clientes" size="sm" variant="secondary">
              Trocar
            </ButtonLink>
          </div>
        )}
      </div>
      )}
      {type === 'delivery' && !acrescentarA && (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-3 md:px-5">
          <span className={cx('w-full text-14 font-semibold', !formaPag && 'text-wine')}>Como o cliente vai pagar{!formaPag && ' (obrigatório)'}</span>
          <Chips
            label="Como o cliente vai pagar"
            value={formaPag}
            onChange={setFormaPag}
            options={[
              { value: 'Dinheiro', label: 'Dinheiro' },
              { value: 'Pix', label: 'Pix' },
              { value: 'Cartão de crédito', label: 'Crédito' },
              { value: 'Cartão de débito', label: 'Débito' },
              { value: 'Vale-refeição', label: 'Vale' },
            ]}
          />
          {formaPag === 'Dinheiro' && <MoneyField label="Troco para (opcional)" value={trocoPara} placeholder="100,00" onChange={(e) => setTrocoPara(e.target.value)} wrapperClassName="w-[170px]" />}
        </div>
      )}


        <section aria-label="Produtos" className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-4 md:pr-4 md:pl-5">
          <div className={cx("flex flex-col gap-3 max-md:sticky max-md:z-10 max-md:-my-2 max-md:bg-surface max-md:py-2", online ? 'max-md:top-14' : 'max-md:top-24')}>
          <SearchField
            ref={buscaRef}
            label="Buscar produto"
            placeholder={temTeclado() ? 'Buscar produto: Enter adiciona, 10*cerveja adiciona 10' : 'Buscar produto ou 10*cerveja'}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setDestaque(-1);
            }}
            onKeyDown={teclaNaBusca}
            wrapperClassName="border-[1.5px] border-field"
          />
          {qtd > 1 && <span role="status" className="text-14 font-semibold text-body">Quantidade selecionada: {qtd} unidades</span>}
          {!termo.trim() && (
            // No celular as categorias ficam numa faixa só, que rola: trocar é um toque, sem abrir lista.
            <div role="group" aria-label="Categoria" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
              {abas.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === catAtual}
                  onClick={() => setCat(c.id)}
                  className={cx(
                    'h-10 flex-none rounded-full border px-3.5 text-14 whitespace-nowrap',
                    c.id === catAtual ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink',
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          </div>
          {!q && sugestoes.recentes.length > 0 && (
            <div className="flex flex-col gap-1 md:hidden">
              <div className="flex gap-3">
                {(['recentes', 'frequentes'] as const).map(id => (
                  <button key={id} type="button" aria-pressed={ordem === id} onClick={() => setOrdem(id)}
                    className={cx('min-h-11 border-0 bg-transparent p-0 text-14', ordem === id ? 'font-bold text-wine' : 'text-support')}>
                    {id === 'recentes' ? 'Recentes' : 'Mais pedidos aqui'}
                  </button>
                ))}
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {sugestoes[ordem].slice(0, 8).map(id => {
                  const p = byId(id);
                  if (!p) return null;
                  return <button key={id} type="button" onClick={() => escolher(p)}
                    className="flex min-h-11 max-w-48 shrink-0 flex-col items-start justify-center rounded-12 border border-line bg-surface px-3 py-2 text-left text-13">
                    <strong>{p.nome}</strong><span>{brl(p.preco)}</span>
                  </button>;
                })}
              </div>
              {empty && sugestoes.repetir.length > 0 && (
                <Button className="mt-2" onClick={() => setCart(sugestoes.repetir.map(i => ({ ...i, obs: '' })))}>
                  Repetir rodada da mesa {mesa}
                </Button>
              )}
            </div>
          )}
          {products.some((p) => p.flag === 'horario') && (
            <p className="m-0 flex items-center gap-2 rounded-12 bg-chip px-3 py-2.5 text-14 text-body">
              <Icon name="relogio" size={18} />
              Os marcados são de outro turno: não aparecem no cardápio do cliente agora, mas a equipe pode vender.
            </p>
          )}
          {products.length === 0 && <p className="m-0 py-6 text-center text-14 text-meta">Nenhum produto encontrado.</p>}
          <ul aria-label="Sabores e produtos" className="m-0 flex list-none flex-col overflow-hidden rounded-14 border border-line bg-surface p-0">
            {sabores.map((g) => {
              const [base] = g.linhas;
              if (!base) return null;
              const marcadoNaLinha = g.linhas.some((p) => {
                const i = products.indexOf(p);
                return !!termo.trim() && !flagDe(p).off && (destaque >= 0 ? i === destaque : products.findIndex((x) => !flagDe(x).off) === i);
              });
              const tags = [...new Set(g.linhas.map((p) => flagDe(p).tag).filter(Boolean))];
              const fora = g.linhas.every((p) => flagDe(p).off);
              const tagDe = (t: string) => g.linhas.map(flagDe).find((f) => f.tag === t)?.cls ?? '';
              return (
                <li
                  key={g.id}
                  data-destaque={marcadoNaLinha}
                  className={cx(
                    'group flex flex-wrap items-center gap-3 border-t border-line-3 px-3 py-2.5 first:border-t-0',
                    marcadoNaLinha && 'pointer-fine:bg-subtle pointer-fine:outline-2 pointer-fine:-outline-offset-2 pointer-fine:outline-ink',
                    fora && 'bg-bg text-meta',
                  )}
                >
                  {/* FOT-001: a foto ajuda a achar o produto de olho. */}
                  {base.foto && <img src={enderecoDaFoto(base.foto)} alt="" aria-hidden loading="lazy" className={cx('size-11 flex-none rounded-8 bg-chip object-cover', fora && 'opacity-50 grayscale')} />}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 [overflow-wrap:anywhere]">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-15 leading-[1.3] font-semibold">{base.sabor ?? base.nome}</span>
                      {tags.map((t) => (
                        <span key={t} className={cx('rounded-full px-2 py-0.5 text-12 font-bold', tagDe(t))}>
                          {t}
                        </span>
                      ))}
                    </span>
                    {base.desc && <span className="line-clamp-2 text-13 leading-snug text-meta md:line-clamp-1">{base.desc}</span>}
                    {acabou.pode && !fora && !base.variacaoId && (
                      <button
                        type="button"
                        aria-label={`${base.sabor ?? base.nome} acabou`}
                        onClick={() => void acabou.marcar({ id: g.id, nome: base.sabor ?? base.nome })}
                        className="self-start border-0 bg-transparent p-0 text-12 font-semibold text-meta hover:text-bad-ink focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
                      >
                        {/* UX-24: é um botão para marcar, não um aviso de que acabou. Com mouse, só aparece ao passar por cima. */}
                        Marcar acabou
                      </button>
                    )}
                  </span>
                  <span className="ml-auto flex max-w-full flex-wrap justify-end gap-1.5 @max-[480px]:w-full">
                    {g.linhas.map((p) => {
                      const f = flagDe(p);
                      const qty = qtyOf(p.id);
                      return (
                        <span key={p.id} className="flex flex-col">
                        <div className="flex items-center gap-1">
                        {qty > 0 && !p.montar && !p.porPeso && (
                          <button type="button" aria-label={`Diminuir ${p.nome}`}
                            className="size-11 rounded-12 border border-line bg-surface text-20 font-bold text-wine md:hidden"
                            onClick={() => setCart(cs => cs.flatMap(c => c.id !== p.id ? [c] : c.q > 1 ? [{ ...c, q: c.q - 1 }] : []))}>−</button>
                        )}
                        <button
                          type="button"
                          disabled={f.off}
                          aria-label={f.off ? `${p.nome}, ${f.tag}` : `Adicionar ${p.nome}`}
                          onClick={() => escolher(p)}
                          className={cx(
                            'relative flex min-h-11 flex-col items-center justify-center rounded-12 px-3 py-1 text-center leading-tight',
                            f.off ? 'border border-dashed border-field text-meta' : qty ? 'border-2 border-wine bg-wine-50 text-ink' : 'border border-line bg-surface text-ink hover:bg-subtle',
                          )}
                        >
                          {p.tamanho && <span className="text-12 font-medium text-body">{p.tamanho}</span>}
                          <span className="text-14 font-bold whitespace-nowrap tabular-nums">
                            {brl(p.preco)}
                            {p.porPeso && <span className="text-12 font-medium text-meta">/kg</span>}
                          </span>
                          {qty > 0 && (
                            <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-wine px-1 text-12 font-bold text-white">{qty}</span>
                          )}
                        </button>
                        </div>
                        {acabou.pode && !f.off && p.variacaoId && (
                          <button type="button" className="py-1 text-12 text-meta hover:text-bad-ink" aria-label={`${p.nome} acabou`} onClick={() => void acabou.marcar(p)}>Marcar acabou</button>
                        )}
                        </span>
                      );
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        </div>

        <aside id="comanda" aria-label="Comanda" className="flex min-w-0 scroll-mt-4 flex-col border-t border-line bg-surface md:min-h-0 md:overflow-y-auto md:w-[316px] md:flex-none md:border-t-0 md:border-l xl:w-[360px]">
          <div className="flex items-baseline justify-between px-[18px] pt-4 pb-2">
            <h2 className="m-0 min-w-0 text-17 font-semibold [overflow-wrap:anywhere]">{where}</h2>
            <span className="text-13 text-meta">
              {count} {count === 1 ? 'item' : 'itens'}
            </span>
          </div>
          <div className="px-[18px] md:min-h-28 md:flex-1 md:overflow-y-auto">
            {empty && <p className="my-6 text-center text-14 text-meta">Toque nos produtos para adicionar.</p>}
            {cart.map((c) => {
              const p = linha(c);
              if (!p || indisponivel(c)) return (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2 text-bad-ink">
                  <span>{c.q}x {p?.nome ?? 'Produto fora do catálogo'} · indisponível</span>
                  <Button onClick={() => setCart(cs => cs.filter(x => x.id !== c.id))}>Remover</Button>
                </div>
              );
              const isEditing = editing === c.id;
              return (
                <div key={c.id} className="flex flex-col gap-2 border-b border-line-3 py-3">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">{p.nome}
                      {balcao && exigePreparo(c) && <span className="block text-12 font-medium text-warn-ink">Requer preparo</span>}
                    </span>
                    <span className="font-semibold whitespace-nowrap">{brl(p.preco * c.q)}</span>
                  </div>
                  {c.peso ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-13 text-meta">Pesado, não vai para a cozinha</span>
                      <button type="button" onClick={() => setCart((cs) => cs.filter((x) => x.id !== c.id))} className="flex h-10 items-center gap-1.5 border-0 bg-transparent px-2.5 text-14 font-semibold text-wine">
                        <Icon name="lixeira" size={16} />
                        Tirar
                      </button>
                    </div>
                  ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center rounded-12 border-[1.5px] border-field">
                      <button
                        type="button"
                        aria-label={c.q === 1 ? `Remover ${p.nome}` : 'Menos um'}
                        onClick={() => setCart((cs) => (c.q === 1 ? cs.filter((x) => x.id !== c.id) : cs.map((x) => (x.id === c.id ? { ...x, q: x.q - 1 } : x))))}
                        className="flex h-10 w-11 items-center justify-center border-0 bg-transparent text-ink"
                      >
                        <Icon name={c.q === 1 ? 'lixeira' : 'menos'} size={16} />
                      </button>
                      <span className="min-w-7 text-center font-bold">{c.q}</span>
                      <button type="button" aria-label="Mais um" disabled={c.q >= 99} onClick={() => add(c.id)} className="flex h-10 w-11 items-center justify-center border-0 bg-transparent text-ink">
                        <Icon name="novo" size={16} />
                      </button>
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditing(isEditing ? '' : c.id)}
                      className="h-10 border-0 bg-transparent px-2.5 text-14 font-semibold text-wine"
                    >
                      {isEditing ? 'Pronto' : c.obs ? 'Editar obs.' : 'Observação'}
                    </button>
                  </div>
                  )}
                  {isEditing && (
                    <label className="flex flex-col gap-1 text-13 font-semibold">
                      Observação para a cozinha
                      <input
                        type="text"
                        autoFocus
                        value={c.obs}
                        placeholder="Ex.: sem cebola"
                        onChange={(e) => setCart((cs) => cs.map((x) => (x.id === c.id ? { ...x, obs: e.target.value } : x)))}
                        className="h-11 rounded-10 border-[1.5px] border-field px-3 text-15 font-normal outline-none focus:border-ink"
                      />
                    </label>
                  )}
                  {c.obs && !isEditing && <span className="self-start rounded-6 bg-warn-surface px-2 py-0.5 text-13 text-warn-ink">{c.obs}</span>}
                </div>
              );
            })}
          </div>
          <div className="flex shrink-0 flex-col gap-2 border-t border-line px-[18px] pt-3.5 pb-[18px]">
            <div className="flex justify-between text-14">
              <span className="text-body">Produtos</span>
              <span>{brl(subtotal)}</span>
            </div>
            {type === 'delivery' && (
              <div className="flex justify-between text-14">
                <span className="text-body">Taxa de entrega</span>
                <span>{brl(fee)}</span>
              </div>
            )}
            {descontoFrete > 0 && (
              <div className="flex justify-between text-14">
                <span className="text-body">{descontoFrete === fee ? 'Frete grátis' : 'Desconto na entrega'}</span>
                <span>−{brl(descontoFrete)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-1">
              <span className="font-semibold">Total</span>
              <span className="font-display text-26 font-semibold">{brl(subtotal + fee - descontoFrete)}</span>
            </div>
            {erro && (
              <span role="alert" className="text-13 font-medium text-bad-ink">
                {erro}
              </span>
            )}
            {resumoFluxo}
            <Button variant="primary" size="lg" disabled={impedido || empty || (bloqueado && !liberacao.trim())} loading={sending} onClick={() => void send()}>
              {acrescentarA ? 'Acrescentar ao pedido' : acaoPrincipal}
              <Kbd className="ml-1">Ctrl+Enter</Kbd>
            </Button>
            {rapida && <Button disabled={sending || impedido} onClick={() => void send(false)}>Receber depois</Button>}
          </div>
        </aside>
      </div>

      {/* Num portal: a animação de entrada da tela prenderia o "fixed" dentro dela. */}
      {!empty && createPortal(
        <div className="fixed inset-x-0 bottom-[calc(59px+max(22px,env(safe-area-inset-bottom)))] z-20 flex flex-wrap items-center gap-2 border-t border-line bg-surface px-3 pt-2.5 pb-5 md:hidden">
          {erro && (
            <span role="alert" className="w-full text-13 font-medium text-bad-ink">
              {erro}
            </span>
          )}
          {resumoFluxo}
          <a href="#comanda" aria-label={`${where}, ${count} ${count === 1 ? 'item' : 'itens'} · ver comanda, ${brl(subtotal + fee - descontoFrete)}`}
            className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-ink no-underline">
            <span className="text-12 text-meta">
              {type === 'mesa' && !acrescentarA && <strong className="text-ink">Mesa {mesa} · </strong>}
              {count} {count === 1 ? 'item' : 'itens'}
            </span>
            <strong className="flex items-center gap-1 font-display text-16 font-semibold">{brl(subtotal + fee - descontoFrete)} <Icon name="chevronBaixo" size={14} /></strong>
          </a>
          <Button variant="primary" disabled={impedido || (bloqueado && !liberacao.trim())} loading={sending} onClick={() => void send()}>
            {!online ? 'Sem conexão' : acrescentarA ? 'Acrescentar' : acaoPrincipal}
          </Button>
          {rapida && <Button className="w-full" disabled={sending || impedido} onClick={() => void send(false)}>Receber depois</Button>}
        </div>,
        document.body,
      )}

      <Modal open={trocarMesa} onClose={() => setTrocarMesa(false)} title="Escolher mesa" width={420}>
        <p className="mb-3 mt-0 text-14 text-support">As mesas em azul já têm comanda aberta.</p>
        <div className="grid grid-cols-4 gap-2">
          {todasAsMesas.map(n => (
            <button key={n} type="button" aria-label={`Mesa ${n}${mesasOcupadas.includes(n) ? ', ocupada' : ''}`}
              aria-pressed={mesa === n} onClick={() => { setMesa(n); setTrocarMesa(false); }}
              className={cx('h-12 rounded-12 border font-semibold', mesa === n ? 'border-wine bg-wine text-white' :
                mesasOcupadas.includes(n) ? 'border-info-ink bg-info-bg text-info-ink' : 'border-line bg-surface text-ink')}>
              {n}
            </button>
          ))}
        </div>
      </Modal>
      {janela && (
        <JanelaEndereco
          titulo={janela.modo === 'editar' ? `Editar o endereço (${janela.rotulo})` : 'Endereço de entrega'}
          comPreferido={!!achado}
          inicial={
            janela.modo === 'editar'
              ? { rotulo: janela.rotulo, campos: lerEndereco(janela.texto), preferido: janela.preferido }
              : janela.modo === 'editarNovo' && novoEndereco
                ? novoEndereco
                : { rotulo: achado?.enderecos?.length ? 'Trabalho' : 'Casa', preferido: !achado?.enderecos?.length }
          }
          onClose={() => setJanela(null)}
          onSalvar={async (e) => {
            const texto = montarEndereco(e.campos);
            // Cliente cadastrado: o endereço vai para o cadastro (CLI-005). Cliente novo: vai junto com o pedido.
            if (achado && janela.modo === 'editar') {
              await services.clientes.alterarEndereco(achado.id, janela.id, { rotulo: e.rotulo, endereco: texto, preferido: e.preferido });
              await relerCliente(texto);
            } else if (achado) {
              await services.clientes.adicionarEndereco(achado.id, { rotulo: e.rotulo, endereco: texto, preferido: e.preferido });
              await relerCliente(texto);
            } else {
              setNovoEndereco(e);
              escolherEndereco(texto, e.campos.cidade.trim() || undefined);
            }
          }}
          onApagar={
            achado && janela.modo === 'editar'
              ? async () => {
                  await services.clientes.removerEndereco(achado.id, janela.id);
                  await relerCliente();
                }
              : undefined
          }
        />
      )}
      {pesando && (
        <PesoModal
          nome={pesando.nome}
          precoKg={pesando.preco}
          onClose={() => setPesando(null)}
          onConfirm={(gramas) => {
            const p = pesando;
            setPesando(null);
            setCart((cs) => [...cs, { id: `peso-${++seqMontado}`, q: 1, obs: '', peso: { ref: p.id, nome: `${p.nome}, ${textoKg(gramas)}`, preco: valorDoPeso(p.preco, gramas), gramas } }]);
          }}
        />
      )}
      {montando && (
        <MontarItem
          // Um painel novo para cada pizza tocada: o estado começa do sabor e tamanho escolhidos.
          key={`${montando.produtoId}|${montando.tamanhoId}`}
          catalogo={completo}
          canal={canalVenda}
          inicial={montando}
          onClose={() => setMontando(null)}
          onPronto={(i) => {
            setMontando(null);
            setCart((cs) => [...cs, { id: `montado-${++seqMontado}`, q: i.quantidade, obs: i.observacao, montado: { nome: i.descricao, preco: i.unitario / 100, item: i.item } }]);
          }}
        />
      )}

      <Modal open={!!sent} onClose={() => navigate('/pedidos')} title={`Pedido #${sent?.id ?? ''} registrado`} width={420} variant="dialog" hideClose>
        <div className="flex flex-col items-center gap-3 text-center">
          <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-ok-bg text-ok-ink">
            <Icon name="ok" size={28} />
          </span>
          <p className="m-0 text-body">
            {sent?.onde}
            {sent?.tipo === 'balcao' ? `, ${sent.quem}` : sent?.tipo === 'delivery' ? `, ${sent.cliente}` : ''}, {brl(sent?.total ?? 0)}.{' '}
            {sent?.stage === 'pronto' ? 'Pedido pronto.' : 'Pedido em preparo.'}
          </p>
          {sent && !resultado ? (
            <PerguntaImpressao documento="a comanda" imprimir={() => imprimirViaPedido(sent)} finalizar={setResultado} />
          ) : (
            <>
              <span className="text-14 text-body">{resultado}</span>
              <div className="mt-1.5 flex w-full gap-2.5">
                <Button
                  className="h-12 flex-1"
                  onClick={() => {
                    setSent(null);
                    setCart([]);
                    setEditing('');
                    setFormaPag('');
                    setTrocoPara('');
                    // A janela devolve o foco a quem a abriu; no computador, o próximo pedido começa na busca.
                    if (temTeclado()) setTimeout(() => buscaRef.current?.focus());
                  }}
                >
                  Outro pedido
                </Button>
                <Button variant="primary" className="h-12 flex-1" onClick={() => navigate('/pedidos')}>
                  Ver pedidos
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
