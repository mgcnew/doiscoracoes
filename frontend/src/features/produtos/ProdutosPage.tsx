import { saboresPorMarca, marcaESabor } from '@/domain/marcas';
import { agruparProdutos, corresponde, type LinhaProduto } from './agruparProdutos';
import { opcao } from '@/domain/produtos';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink, Card, ErrorState, EscolherFoto, dicaDaFoto, FiltroResponsivo, Icon, LoadingRows, Modal, MoneyField, SearchField, Segmented, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { type CanalVenda, DIAS_SEMANA, diasDaSemana, ehCategoriaDePizza, nomeComNumero, porTamanho, TURNO_LABEL, type Catalogo, type PrecoDe, type Produto, type TipoProduto, type Turno } from '@/domain/produtos';
import { brlCentavos, brlInput, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { combina } from '@/lib/busca';
import { EstruturaCatalogoAba } from './EstruturaCatalogo';
import { useLive } from '@/hooks/useLive';
import { enderecoDaFoto } from '@/lib/foto';

/** Como é vendido, na tela: "Com tamanhos" vira pizza ou tamanhos pela categoria (CAT-001). */
type Modo = 'tamanhos' | 'item' | 'peso';

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');
const TURNOS: Turno[] = ['almoco', 'noite'];
const TODOS_DIAS = DIAS_SEMANA.map((_, i) => i);

function horarioProduto(p: LinhaProduto) {
  const dias = p.diasVenda ?? TODOS_DIAS;
  if (p.membros?.some(({ produto }) => produto.turnos.join() !== p.turnos.join() ||
    (produto.diasVenda ?? TODOS_DIAS).join() !== dias.join())) return 'Por sabor';
  const turno = p.turnos.length === TURNOS.length ? 'Almoço e noite' : `Só ${TURNO_LABEL[p.turnos[0] ?? 'almoco'].toLowerCase()}`;
  return dias.length === 7 ? turno : `${turno} · ${diasDaSemana(dias)}`;
}

/** FOT-001: miniatura do produto; sem foto, um quadro neutro com o ícone, para ver o que ainda falta. */
function Miniatura({ foto, tamanho = 44 }: { foto?: string | null; tamanho?: number }) {
  const src = enderecoDaFoto(foto);
  const estilo = { width: tamanho, height: Math.round((tamanho * 3) / 4) };
  return src ? (
    <img src={src} alt="" aria-hidden style={estilo} className="flex-none rounded-8 bg-chip object-cover" />
  ) : (
    <span aria-hidden style={estilo} className="flex flex-none items-center justify-center rounded-8 bg-chip text-meta">
      <Icon name="camera" size={Math.round(tamanho / 3)} />
    </span>
  );
}

/**
 * Produtos e cardápio (artboard desktop 1440): o catálogo único (D-02). Pizza tem preço
 * por tamanho; bebidas e refeições, preço único. O preço com promoção vem do backend.
 */
type Aba = 'produtos' | 'estrutura' | 'complementos';

export function ProdutosPage() {
  const [aba, setAba] = useState<Aba>('produtos');
  return (
    <Page className="xl:px-8 xl:pb-10">
      {/* No celular as três abas não cabem: a faixa rola para o lado, sem alargar a página. */}
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Segmented
          label="Partes do cardápio"
          value={aba}
          onChange={setAba}
          options={[
            { value: 'produtos', label: 'Produtos' },
            { value: 'estrutura', label: 'Categorias e tamanhos' },
            { value: 'complementos', label: 'Bordas e adicionais' },
          ]}
          className="w-max"
        />
      </div>
      {/* Cada aba busca o próprio dado ao abrir; voltar a Produtos relê o catálogo com o que mudou. */}
      {aba === 'produtos' ? <ProdutosAba onComplementos={() => setAba('complementos')} onTamanhos={() => setAba('estrutura')} /> : <EstruturaCatalogoAba aba={aba} />}
    </Page>
  );
}

function ProdutosAba({ onComplementos, onTamanhos }: { onComplementos: () => void; onTamanhos: () => void }) {
  const load = useCallback(() => services.produtos.catalogo(), []);
  const catalogo = useResource(load);
  return (
    <>
      {catalogo.status === 'loading' && <LoadingRows label="Carregando produtos" />}
      {catalogo.status === 'error' && <ErrorState title="Não foi possível carregar os produtos" onRetry={catalogo.reload} />}
      {catalogo.status === 'ready' && <Produtos inicial={catalogo.data} onComplementos={onComplementos} onTamanhos={onTamanhos} />}
    </>
  );
}

function resumoPreco(p: Produto) {
  const valores = p.variacoes.map((v) => v.preco);
  if (!valores.length) return 'Sem preço';
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  if (min !== max) return [min, max].map((valor) => brlCentavos(valor)).join(' – ');
  return brlCentavos(min) + (p.tipo === 'peso' ? ' o quilo' : '');
}

type Selecao = { tipo: 'editar'; id: string } | { tipo: 'novo'; nome?: string; categoriaId?: string };

function Produtos({ inicial, onComplementos, onTamanhos }: { inicial: Catalogo; onComplementos: () => void; onTamanhos: () => void }) {
  const toast = useToast();
  const [catalogo, setCatalogo] = useState(inicial);
  const [cat, setCat] = useState(inicial.categorias[0]?.id ?? '');
  // A edição abre na janela lateral; a tabela fica com a largura toda.
  const [sel, setSel] = useState<Selecao | null>(null);

  // Busca em todas as categorias: pelo número ("19"), pelo nome ou pelo ingrediente, sem acento.
  const [busca, setBusca] = useState('');
  const buscando = busca.trim().length > 0;
  const categorias = catalogo.categorias.map((c) => ({ ...c, produtos: agruparProdutos(c) }));
  const todas = categorias.flatMap((c) => c.produtos);
  const categoria = categorias.find((c) => c.id === cat);
  const rows = buscando ? todas.filter((p) => corresponde(p, busca)) : categoria?.produtos ?? [];
  const [marcaId, setMarcaId] = useState<string>();
  const marca = todas.find((p) => p.id === marcaId);
  const abrirMarca = (p: LinhaProduto) => {
    setErro('');
    setMarcaId(p.id);
  };
  const editar = (p: LinhaProduto) => p.membros ? abrirMarca(p) : setSel({ tipo: 'editar', id: p.id });
  const editando = sel?.tipo === 'editar' ? catalogo.categorias.flatMap((c) => c.produtos).find((p) => p.id === sel.id) : undefined;

  const recarregar = async () => setCatalogo(await services.produtos.catalogo());

  const [produtoAberto, setProdutoAberto] = useState<string>();
  const [filtro, setFiltro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const aberto = catalogo.categorias.flatMap((c) => c.produtos).find((p) => p.id === produtoAberto);
  const grupos = new Map<string, Produto['variacoes']>();
  for (const v of aberto?.variacoes ?? []) {
    if (!combina(opcao(v), filtro)) continue;
    const sabor = v.sabor ?? '';
    const grupo = grupos.get(sabor) ?? [];
    grupo.push(v);
    grupos.set(sabor, grupo);
  }

  const geral = (p: Produto) => (
    <Switch checked={p.disponivel} disabled={salvando} onChange={() => void toggle(p)} label={`Disponível no cardápio: ${p.nome}`} />
  );

  const controle = (p: LinhaProduto) => {
    const total = p.variacoes.length;
    if (!p.membros && (p.variacoes.some((v) => v.disponivel === undefined) || total <= 1) && !p.variacoes.some((v) => v.disponivel === false)) {
      return (
        <span className="flex flex-col items-center gap-1 md:flex-row md:gap-2">
          {geral(p)}
          <span className={cx('text-12 font-semibold md:text-14', p.disponivel ? 'text-ok-ink' : 'text-bad-ink')}>{p.disponivel ? 'Disponível' : 'Indisponível'}</span>
        </span>
      );
    }
    const ativas = p.disponivel ? p.variacoes.filter((v) => v.disponivel !== false).length : 0;
    const resumo = !p.disponivel ? 'Indisponível' : `${ativas} de ${total} disponíveis`;
    return (
      <button type="button" aria-haspopup="dialog" aria-label={`Disponibilidade de ${p.nome}, ${resumo}`}
        className="inline-flex min-h-11 items-center gap-1 rounded-12 border border-line bg-surface px-2 text-13 font-semibold hover:bg-hover md:px-3"
        onClick={() => { if (p.membros) return abrirMarca(p); setProdutoAberto(p.id); setFiltro(''); setErro(''); }}>
        <span className={cx(!ativas ? 'text-bad-ink' : ativas === total ? 'text-ok-ink' : 'text-warn-ink')}>{resumo}</span>
        <Icon name="chevronDireita" size={16} />
      </button>
    );
  };

  const toggle = async (p: Produto, v?: Produto['variacoes'][number]) => {
    if (salvando) return;
    setSalvando(true);
    setErro('');
    const atual = v ? v.disponivel !== false : p.disponivel;
    const mudar = (valor: boolean) => v ? services.produtos.definirDisponivel(p.id, valor, v.id) : services.produtos.definirDisponivel(p.id, valor);
    try {
      await mudar(!atual);
      await recarregar();
      if (aberto || marca) return;
      toast.show({
        message: `${p.nome}${v ? " " + opcao(v) : ""}${atual ? ' agora aparece como indisponível.' : ' voltou ao cardápio.'}`,
        undo: () => void mudar(atual).then(recarregar),
      });
    } catch (e) {
      if (aberto || marca) setErro(msg(e));
      else toast.show({ message: msg(e) });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      {marca?.membros && !sel && (
        <Modal open title={marca.nome} width={520}
          subtitle={`${marca.membros.length} ${marca.membros.length === 1 ? 'sabor' : 'sabores'} · ${marca.variacoes.length} ${marca.variacoes.length === 1 ? 'variação cadastrada' : 'variações cadastradas'}`}
          onClose={() => setMarcaId(undefined)}
          footer={<Button block onClick={() => setMarcaId(undefined)}>Concluir</Button>}>
          <div className="flex flex-col gap-3">
            <p className="m-0 text-14 text-support">O interruptor controla o sabor inteiro e salva na hora. Para corrigir preços ou incluir tamanhos, use Editar.</p>
            {erro && <p role="alert" className="text-14 text-bad-ink">{erro}</p>}
            {marca.membros.map(({ produto, sabor }) => (
              <section key={produto.id} aria-label={sabor} className="rounded-12 border border-line-2 p-3">
                <div className="flex items-center gap-2">
                  <strong className="flex-1">{sabor}</strong>
                  <Button size="sm" variant="quiet" disabled={salvando} aria-label={`Editar ${produto.nome}`} onClick={() => setSel({ tipo: 'editar', id: produto.id })}>Editar</Button>
                  {geral(produto)}
                </div>
                {produto.variacoes.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 border-t border-line-3 py-2 text-14">
                    <span>{opcao(v)}{v.disponivel === false && ' · Indisponível'}</span>
                    <span className="ml-auto tabular-nums">
                      {v.promocao && <span className="mr-2 text-meta line-through">{brlCentavos(v.base)}</span>}
                      {brlCentavos(v.preco)}
                    </span>
                    {v.disponivel !== undefined && <Switch checked={produto.disponivel && v.disponivel} disabled={salvando || !produto.disponivel}
                      label={`Disponível: ${produto.nome} ${opcao(v)}`} onChange={() => void toggle(produto, v)} />}
                  </div>
                ))}
              </section>
            ))}
            {saboresPorMarca[marca.nome]?.filter((sabor) => !marca.membros?.some((m) => m.sabor === sabor)).map((sabor) => (
              <div key={sabor} className="flex flex-wrap items-center justify-between gap-2 rounded-12 border border-dashed border-line p-3">
                <span className="text-14 text-support">{sabor} · Sem cadastro</span>
                <Button size="sm" icon="novo" onClick={() => setSel({ tipo: 'novo', nome: marca.nome + ' ' + sabor, categoriaId: marca.categoriaId })}>Cadastrar {sabor}</Button>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {aberto && (
        <Modal open title={nomeComNumero(aberto)} subtitle="Disponibilidade no cardápio"
          onClose={() => setProdutoAberto(undefined)}
          footer={<Button block variant="primary" disabled={salvando} onClick={() => setProdutoAberto(undefined)}>Concluir</Button>}>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 rounded-12 bg-chip p-3">
              <div>
                <strong>Produto inteiro</strong>
                <p className="m-0 text-13 text-support">{aberto.disponivel ? 'Cada alteração é salva na hora.' : 'Ao reativar, as opções anteriores serão mantidas.'}</p>
              </div>
              {geral(aberto)}
            </div>
            {aberto.variacoes.length > 6 && (
              <SearchField label="Buscar variação" placeholder="Buscar sabor ou tamanho" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
            )}
            {erro && <p role="alert" className="m-0 text-14 text-bad-ink">{erro}</p>}
            {!grupos.size && <p className="text-14 text-meta">Nenhuma variação encontrada.</p>}
            {[...grupos].map(([sabor, linhas]) => (
              <section key={sabor}>
                {sabor && linhas.some((v) => v.tamanho) && <h3 className="m-0 text-14 font-bold text-wine">{sabor}</h3>}
                {linhas.map((v) => (
                  <div key={v.id} className="flex min-h-14 items-center gap-3 border-b border-line-3 py-2 last:border-b-0">
                    <span className="min-w-0 flex-1 font-semibold">{v.tamanho?.nome ?? sabor}</span>
                    <span className="text-14 tabular-nums">
                      {v.promocao && <span className="mr-2 text-13 text-meta line-through">{brlCentavos(v.base)}</span>}
                      {brlCentavos(v.preco)}
                    </span>
                    <Switch checked={aberto.disponivel && v.disponivel !== false}
                      disabled={salvando || !aberto.disponivel || v.disponivel === undefined}
                      label={`Disponível: ${aberto.nome} ${opcao(v)}`} onChange={() => void toggle(aberto, v)} />
                  </div>
                ))}
              </section>
            ))}
            {aberto.variacoes.some((v) => v.disponivel === undefined) && (
              <p className="m-0 text-13 text-warn-ink">Este servidor só permite alterar o produto inteiro.</p>
            )}
          </div>
        </Modal>
      )}
      <PageHeader
        title="Produtos e cardápio"
        description="Disponível desligado: o produto some do cardápio e da mesa, e ninguém vende, com ou sem estoque. Pizzas têm preço por tamanho; o preço com promoção aparece ao lado."
      />
      {/* Busca à esquerda e as ações do outro lado, na mesma linha; no celular, empilham. */}
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          label="Buscar produto"
          placeholder="Buscar produto, sabor, tamanho ou ingrediente"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          wrapperClassName="min-w-[240px] flex-1 md:max-w-[520px]"
        />
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <ButtonLink to="/cardapio" target="_blank" rel="noopener" className="flex-1 sm:flex-none">
            Ver como o cliente vê
          </ButtonLink>
          <Button variant="primary" icon="novo" onClick={() => setSel({ tipo: 'novo' })} className="flex-1 sm:flex-none">
            Novo produto
          </Button>
        </div>
      </div>
      {buscando ? (
        <p className="m-0 text-14 text-body" aria-live="polite">
          {rows.length === 0 ? 'Nenhum produto encontrado' : `${rows.length} ${rows.length === 1 ? 'produto encontrado' : 'produtos encontrados'}`} para “{busca.trim()}”, em todas as categorias.
        </p>
      ) : (
      <FiltroResponsivo label="Categoria" value={cat} onChange={setCat} options={categorias.map((c) => ({ value: c.id, label: c.nome, count: c.produtos.length }))}>
      <div role="tablist" aria-label="Categorias" className="flex flex-wrap gap-2">
        {categorias.map((c) => {
          const on = c.id === cat;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setCat(c.id)}
              className={cx('flex h-10 items-center gap-2 rounded-full border px-3.5 text-14', on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink')}
            >
              {c.nome}
              <span className={cx('rounded-full px-[7px] py-px text-12 font-bold', on ? 'bg-white/20' : 'bg-chip text-body')}>{c.produtos.length}</span>
            </button>
          );
        })}
      </div>
      </FiltroResponsivo>
      )}
      <Card as="section" aria-label={buscando ? 'Produtos encontrados' : `Produtos de ${categoria?.nome ?? 'categoria'}`} className="min-w-0 overflow-x-auto px-3 py-1.5 md:px-4">
        {rows.length === 0 && buscando ? (
          <p className="m-0 px-4 py-12 text-center text-15 text-body">Nenhum produto com “{busca.trim()}”. Confira o número ou tente outra palavra.</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p className="m-0 text-15 text-body">Nenhum produto em {categoria?.nome ?? 'esta categoria'} ainda.</p>
            <Button icon="novo" onClick={() => setSel({ tipo: 'novo' })}>
              Cadastrar produto
            </Button>
          </div>
        ) : (
          <>
          {/* Celular: um cartão por produto, com o liga e desliga à mão. */}
          <ul className="m-0 list-none p-0 md:hidden">
            {rows.map((p) => (
              <li key={p.id} className={cx('flex flex-wrap items-center gap-3 border-b border-line-3 py-3 last:border-b-0', !p.disponivel && 'text-meta')}>
                <Miniatura foto={p.foto} tamanho={52} />
                <button type="button" onClick={() => editar(p)} className="flex min-w-0 flex-1 flex-col items-start gap-0.5 border-0 bg-transparent p-0 text-left text-ink">
                  <span className="font-semibold">{nomeComNumero(p)}</span>
                  {p.membros && <span className="text-13 text-meta">{p.descricao}</span>}
                  <span className="text-14 text-body tabular-nums">
                    {resumoPreco(p)}
                  </span>
                  <span className="text-13 text-meta">
                    {horarioProduto(p)}
                    {p.controlaEstoque ? ' · baixa no estoque' : ''}
                    {p.variacoes.some((v) => v.promocao) ? ' · em promoção' : ''}
                  </span>
                </button>
                {controle(p)}
              </li>
            ))}
          </ul>
          <table className="w-full min-w-[680px] border-collapse text-14 max-md:hidden">
            <thead>
              <tr>
                {['Produto', 'Preço', 'Vende em', 'Estoque', 'No cardápio'].map((h) => (
                  <th key={h} scope="col" className={cx('border-b border-line-2 px-3 py-3 text-13 font-semibold text-meta', h === 'Preço' ? 'text-right' : 'text-left')}>
                    {h}
                  </th>
                ))}
                <th scope="col" className="relative w-12 border-b border-line-2">
                  <span className="sr-only">Editar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={cx('group transition-colors hover:bg-hover', !p.disponivel && 'text-meta')}>
                  <td className="border-b border-line-3 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => editar(p)}
                      className="flex min-h-11 items-center gap-3 border-0 bg-transparent p-0 text-left text-ink hover:text-wine focus-visible:text-wine"
                    >
                      <Miniatura foto={p.foto} />
                      <span className="flex flex-col items-start">
                        <span className="font-semibold">{nomeComNumero(p)}</span>
                        {p.descricao && <span className="text-13 text-meta">{p.descricao}</span>}
                      </span>
                    </button>
                  </td>
                  <td className="border-b border-line-3 px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                    {p.membros || p.variacoes.length > 2 ? resumoPreco(p) : p.variacoes.map((v) => (
                      <span key={v.id} className="flex items-baseline justify-end gap-1.5">
                        <span className="text-13 text-meta">{opcao(v)}</span>
                        {v.promocao && <span className="text-13 text-meta line-through">{brlCentavos(v.base)}</span>}
                        <span className={cx('font-semibold', v.promocao && 'text-wine')} title={v.promocao ? `Promoção: ${v.promocao.nome}` : undefined}>
                          {brlCentavos(v.preco)}
                          {p.tipo === 'peso' && <span className="text-13 font-normal text-meta">/kg</span>}
                        </span>
                      </span>
                    ))}
                  </td>
                  <td className="border-b border-line-3 px-3 py-2.5 text-body">{horarioProduto(p)}</td>
                  <td className="border-b border-line-3 px-3 py-2.5 text-13 text-body">{p.membros?.some((m) => m.produto.controlaEstoque !== p.controlaEstoque) ? 'Por sabor' : p.controlaEstoque ? 'Baixa automática' : 'Sem controle'}</td>
                  <td className="border-b border-line-3 px-3 py-2.5">
                    {controle(p)}
                  </td>
                  <td className="border-b border-line-3 px-1 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Editar ${p.nome}`}
                      onClick={() => editar(p)}
                      className="inline-flex size-10 items-center justify-center rounded-10 border-0 bg-transparent text-meta transition-colors group-hover:text-ink hover:bg-surface hover:text-wine"
                    >
                      <Icon name="chevronDireita" size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
      </Card>
      {sel?.tipo === 'novo' && (
        <EditPanel
          key="novo"
          catalogo={catalogo}
          categoriaInicial={sel.categoriaId ?? cat}
          nomeInicial={sel.nome}
          onComplementos={onComplementos}
          onTamanhos={onTamanhos}
          onClose={() => setSel(null)}
          onSalvo={async (nome) => {
            await recarregar();
            setSel(null);
            toast.show({ message: `${nome} cadastrado.` });
          }}
        />
      )}
      {editando && (
        <EditPanel
          key={editando.id}
          catalogo={catalogo}
          produto={editando}
          onFotoMudou={recarregar}
          onComplementos={onComplementos}
          onTamanhos={onTamanhos}
          onClose={() => setSel(null)}
          onSalvo={async (nome) => {
            await recarregar();
            setSel(null);
            toast.show({ message: `${nome} salvo.` });
          }}
        />
      )}
    </>
  );
}

/** Editar um produto, ou cadastrar um novo quando não recebe `produto`. */
const LOCAIS: Record<CanalVenda, string> = {
  salao: 'Salão e QR da mesa', balcao: 'Balcão', retirada: 'Retirada pela equipe',
  delivery: 'Delivery pela equipe', cardapio: 'Cardápio do cliente',
};
const TODOS_LOCAIS = Object.keys(LOCAIS) as CanalVenda[];

function EditPanel({
  catalogo,
  produto,
  categoriaInicial,
  nomeInicial,
  onClose,
  onSalvo,
  onFotoMudou,
  onComplementos,
  onTamanhos,
}: {
  catalogo: Catalogo;
  /** Atalho para a aba Bordas e adicionais. */
  onComplementos: () => void;
  /** Atalho para Categorias e tamanhos (CAT-001). */
  onTamanhos: () => void;
  produto?: Produto;
  categoriaInicial?: string;
  nomeInicial?: string;
  onClose: () => void;
  onSalvo: (nome: string) => Promise<void>;
  /** A foto salva na hora, sem esperar o "Salvar alterações". */
  onFotoMudou?: () => Promise<void>;
}) {
  const toast = useToast();
  const [foto, setFoto] = useState(false);
  // CAR-003 (d): no cadastro novo, a foto escolhida espera o produto existir e sobe logo depois.
  const [fotoNova, setFotoNova] = useState<{ base64: string; dataUrl: string } | null>(null);
  const novo = !produto;
  // Ao editar, começa na categoria em que o produto está.
  const [categoriaId, setCategoriaId] = useState(
    (produto && catalogo.categorias.find((c) => c.produtos.some((x) => x.id === produto.id))?.id) ?? categoriaInicial ?? catalogo.categorias[0]?.id ?? '',
  );
  // CAT-001: "Com tamanhos" usa os tamanhos da categoria; na categoria de pizza vira pizza, com
  // meio a meio e borda. Produto novo numa categoria com tamanhos já vem com tamanhos.
  const categoriaDe = (id: string | undefined) => catalogo.categorias.find((c) => c.id === id);
  const ehDePizza = (id: string | undefined) => ehCategoriaDePizza(categoriaDe(id)?.nome ?? '');
  const temTamanhos = (id: string | undefined) => !!categoriaDe(id)?.tamanhos?.length;
  const [modo, setModo] = useState<Modo>(produto ? (porTamanho(produto.tipo) ? 'tamanhos' : (produto.tipo as Modo)) : temTamanhos(categoriaInicial ?? catalogo.categorias[0]?.id) ? 'tamanhos' : 'item');
  const tipo: TipoProduto = modo === 'tamanhos' ? (ehDePizza(categoriaId) ? 'pizza' : 'tamanhos') : modo;
  const [tipoMexido, setTipoMexido] = useState(!!produto);
  const tamanhosDaCategoria = catalogo.tamanhos.filter((t) => categoriaDe(categoriaId)?.tamanhos?.includes(t.id) ?? true);
  const [nome, setNome] = useState(produto?.nome ?? nomeInicial ?? '');
  const [descricao, setDescricao] = useState(produto?.descricao ?? '');
  // CAR-006: número no cardápio (01 a 65), único entre os produtos ativos.
  const [numero, setNumero] = useState(produto?.numero ? String(produto.numero) : '');
  // Um campo por tamanho na pizza; a chave '' é o preço único do item.
  const [precos, setPrecos] = useState<Record<string, string>>(() =>
    Object.fromEntries((produto?.variacoes ?? []).map((v) => [v.tamanho?.id ?? '', brlInput(v.base / 100)])),
  );
  // Pizza: cada tamanho com "vende" ligado ou não; ligado sem preço é erro.
  const [vende, setVende] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(catalogo.tamanhos.map((t) => [t.id, novo ? !nomeInicial : !produto.variacoes.some((v) => v.tamanho) ? true : produto.variacoes.some((v) => v.tamanho?.id === t.id)])),
  );
  const [turnos, setTurnos] = useState<Turno[]>(produto?.turnos ?? ['almoco', 'noite']);
  const [locais, setLocais] = useState<Record<string, CanalVenda[]>>(() =>
    Object.fromEntries((produto?.variacoes ?? []).map(v => [v.tamanho?.id ?? '', v.canaisVenda ?? TODOS_LOCAIS])));
  const [diasVenda, setDiasVenda] = useState(produto?.diasVenda ?? TODOS_DIAS);
  const [estoque, setEstoque] = useState(produto?.controlaEstoque ?? false);
  // PED-005: produto novo vai para a cozinha, menos as bebidas; o interruptor muda.
  const ehBebida = (id: string) => /bebida/i.test(catalogo.categorias.find((c) => c.id === id)?.nome ?? '');
  const [cozinha, setCozinha] = useState(produto?.vaiCozinha ?? !(tipo !== 'pizza' && ehBebida(categoriaId)));
  const [cozinhaMexida, setCozinhaMexida] = useState(!!produto);
  // C-12: a venda baixa N unidades de um item do estoque (decisão de 03/12/2026).
  const itensEstoque = useLive(services.estoque);
  const [estoqueItem, setEstoqueItem] = useState(produto?.estoqueItemId ?? '');
  const [estoqueQtd, setEstoqueQtd] = useState(String((produto?.estoqueQuantidade ?? 1000) / 1000).replace('.', ','));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [sabores, setSabores] = useState(() => (produto?.variacoes ?? []).filter((v) => v.sabor).map((v) => ({
    canais: v.canaisVenda ?? TODOS_LOCAIS, sabor: v.sabor ?? '', tamanho: v.tamanho?.id ?? '', preco: brlInput(v.base / 100),
  })));
  const suporteSabor = catalogo.categorias.some((c) => c.produtos.some((p) => p.variacoes.some((v) => v.disponivel !== undefined)));
  const permiteSabor = suporteSabor && (!marcaESabor(nome) || !!sabores.length) && !nomeInicial && (tipo === 'item' || tipo === 'tamanhos');
  const comSabores = permiteSabor && sabores.length > 0;
  const campos = modo === 'tamanhos' ? tamanhosDaCategoria.map((t) => ({ key: t.id, label: `Preço ${t.nome.toLowerCase()}` })) : [{ key: '', label: modo === 'peso' ? 'Preço do quilo' : 'Preço' }];
  // O que o cliente vai poder escolher nesta pizza (bordas e adicionais da categoria).
  const opcoes = (catalogo.complementos ?? []).filter((c) => c.disponivel && c.categorias.includes(categoriaId));
  const bordas = opcoes.filter((c) => c.tipo === 'borda').map((c) => c.nome);
  const adicionais = opcoes.filter((c) => c.tipo === 'adicional').map((c) => c.nome);

  const opcoesVenda = comSabores ? sabores.map((s, i) => ({
    nome: [s.sabor || 'Sabor ' + (i + 1), tamanhosDaCategoria.find(t => t.id === s.tamanho)?.nome].filter(Boolean).join(' · '),
    canais: s.canais, mudar: (canais: CanalVenda[]) => setSabores(atuais => atuais.map((x, j) => i === j ? { ...x, canais } : x)),
  })) : campos.filter(c => modo !== 'tamanhos' || vende[c.key]).map(c => ({
    nome: tamanhosDaCategoria.find(t => t.id === c.key)?.nome ?? 'Produto',
    canais: locais[c.key] ?? TODOS_LOCAIS,
    mudar: (canais: CanalVenda[]) => setLocais(atuais => ({ ...atuais, [c.key]: canais })),
  }));
  const save = async () => {
    if (nomeInicial && categoriaDe(categoriaId)?.produtos.some((p) => p.nome.trim().toLowerCase() === nome.trim().toLowerCase())) return setError('Esse sabor já está cadastrado. Edite o cadastro existente.');
    if (!nome.trim()) return setError('O produto precisa de um nome.');
    const lista: PrecoDe[] = [];
    if (comSabores) {
      for (const linha of sabores) {
        const sabor = linha.sabor.trim();
        const tamanhoId = tipo === 'tamanhos' ? linha.tamanho : null;
        const valor = parseBRL(linha.preco);
        if (!sabor || sabor.length > 60) return setError('Informe o sabor com até 60 caracteres.');
        if (tipo === 'tamanhos' && !tamanhosDaCategoria.some((t) => t.id === tamanhoId)) return setError('Escolha um tamanho para ' + sabor + '.');
        if (!valor || valor <= 0) return setError('Informe o preço de ' + sabor + '.');
        if (lista.some((x) => x.sabor?.toLowerCase() === sabor.toLowerCase() && x.tamanhoId === tamanhoId)) return setError('Esta combinação de sabor e tamanho já existe.');
        lista.push({ canaisVenda: linha.canais, sabor, tamanhoId, centavos: Math.round(valor * 100) });
      }
    } else for (const c of campos) {
      if (modo === 'tamanhos' && !vende[c.key]) continue;
      const texto = (precos[c.key] ?? '').trim();
      if (!texto) {
        if (modo === 'tamanhos') return setError(`${c.label}: informe o valor ou desligue "Vende" neste tamanho.`);
        continue;
      }
      const v = parseBRL(texto);
      if (v === null || v <= 0) return setError(`${c.label}: informe um valor válido.`);
      lista.push({ canaisVenda: locais[c.key] ?? TODOS_LOCAIS, tamanhoId: c.key || null, centavos: Math.round(v * 100) });
    }
    if (lista.some(x => !x.canaisVenda?.length)) return setError('Escolha onde vender cada variação.');
    if (lista.length === 0) return setError(modo === 'tamanhos' ? (tamanhosDaCategoria.length ? 'Ligue pelo menos um tamanho e informe o preço.' : 'Escolha os tamanhos desta categoria em Categorias e tamanhos.') : 'Informe o preço.');
    if (turnos.length === 0) return setError('Escolha pelo menos um horário de venda.');
    if (!diasVenda.length) return setError('Escolha pelo menos um dia de venda.');
    const n = numero.trim() ? Number(numero.trim()) : null;
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 999)) return setError('Número: use de 1 a 999, ou deixe vazio.');
    const qtd = parseBRL(estoqueQtd);
    if (estoque && estoqueItem && (qtd === null || qtd <= 0)) return setError('Informe quantas unidades do estoque cada venda tira.');
    setError('');
    setBusy(true);
    const dados = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      numero: n,
      turnos,
      diasVenda,
      controlaEstoque: estoque,
      vaiCozinha: cozinha,
      estoqueItemId: estoque ? estoqueItem || null : null,
      estoqueQuantidade: Math.round((estoque && estoqueItem ? (qtd ?? 1) : 1) * 1000),
    };
    try {
      if (produto) await services.produtos.salvar(produto.id, { ...dados, categoriaId, tipo }, lista);
      else {
        const { id } = await services.produtos.criar({ ...dados, categoriaId, tipo, precos: lista });
        if (fotoNova) {
          try {
            await services.fotos.doProduto(id, fotoNova);
          } catch {
            toast.show({ message: 'Produto cadastrado, mas a foto não subiu. Abra o produto e ponha de novo.' });
          }
        }
      }
      await onSalvo(dados.nome);
    } catch (e) {
      toast.show({ message: msg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={480}
      title={novo ? nomeInicial ?? 'Novo produto' : produto.nome}
      subtitle={novo ? 'Aparece no cardápio assim que for cadastrado.' : 'Mudanças valem para os próximos pedidos.'}
      footer={
        <Button variant="primary" size="lg" block loading={busy} onClick={() => void save()}>
          {novo ? 'Cadastrar produto' : 'Salvar alterações'}
        </Button>
      }
    >
      {nomeInicial && <p className="m-0 rounded-12 bg-chip p-3 text-14">Ligue somente os tamanhos disponíveis para este sabor e informe os preços. Ao salvar, o sabor entra em venda imediatamente.</p>}
      <div className="flex items-center gap-3.5">
        <Miniatura foto={fotoNova?.dataUrl ?? produto?.foto} tamanho={96} />
        <div className="flex flex-col items-start gap-1">
          <Button size="sm" icon="camera" onClick={() => setFoto(true)}>
            {fotoNova || produto?.foto ? 'Trocar foto' : 'Pôr foto'}
          </Button>
          <span className="text-13 text-meta">{novo && fotoNova ? 'Sobe junto ao cadastrar.' : 'Aparece no cardápio do cliente e no Novo pedido.'}</span>
          <span className="text-12 text-meta">{dicaDaFoto('produto')}</span>
        </div>
        <EscolherFoto
          aberto={foto}
          titulo={novo ? 'Foto do produto' : `Foto de ${produto.nome}`}
          formato="produto"
          atual={fotoNova?.dataUrl ?? produto?.foto}
          onClose={() => setFoto(false)}
          onEscolher={async (base64, dataUrl) => {
            if (novo) return setFotoNova({ base64, dataUrl });
            await services.fotos.doProduto(produto.id, { base64, dataUrl });
            await onFotoMudou?.();
            toast.show({ message: `Foto de ${produto.nome} salva.` });
          }}
          onTirar={async () => {
            if (novo) return setFotoNova(null);
            await services.fotos.doProduto(produto.id, null);
            await onFotoMudou?.();
            toast.show({ message: `Foto de ${produto.nome} retirada.` });
          }}
        />
      </div>
      <SelectField
        label="Categoria"
        value={categoriaId}
        onChange={(e) => {
          setCategoriaId(e.target.value);
          // Sem mexer no interruptor, a categoria decide: bebida não vai para a cozinha.
          if (!cozinhaMexida) setCozinha(!(tipo !== 'pizza' && ehBebida(e.target.value)));
          if (!tipoMexido) setModo(temTamanhos(e.target.value) ? 'tamanhos' : 'item');
        }}
        options={catalogo.categorias.map((c) => ({ value: c.id, label: c.nome }))}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-14 font-semibold">Como é vendido</span>
        <Segmented<Modo>
          label="Como é vendido"
          value={modo}
          onChange={(v) => {
            setModo(v);
            setTipoMexido(true);
          }}
          options={[
            { value: 'item', label: 'Preço único' },
            { value: 'tamanhos', label: 'Com tamanhos' },
            { value: 'peso', label: 'Por peso (kg)' },
          ]}
        />
        <span className="text-13 text-support">
          {tipo === 'pizza'
            ? 'Um preço para cada tamanho; o cliente escolhe o tamanho, meio a meio, borda, adicionais e observação.'
            : tipo === 'tamanhos'
              ? 'Um preço para cada tamanho da categoria (ex.: Individual e Reforçada, Lata e Garrafa 2 L). Sem meio a meio.'
              : tipo === 'peso'
                ? 'O preço é o do quilo; quem pesa digita o peso.'
                : 'Informe um preço único ou adicione sabores com preços próprios.'}
        </span>
        {!novo && porTamanho(tipo) !== porTamanho(produto.tipo) && (
          <span className="text-13 text-warn-ink">
            {porTamanho(tipo)
              ? 'Passa a ter um preço por tamanho: preencha abaixo. Os pedidos antigos não mudam.'
              : porTamanho(produto.tipo)
                ? 'Os preços por tamanho saem e fica um preço só. Os pedidos antigos não mudam.'
                : tipo === 'peso'
                  ? 'O preço abaixo passa a ser o do quilo.'
                  : 'O preço abaixo passa a ser o de cada unidade.'}
          </span>
        )}
      </div>
      <div className="flex gap-3">
        <TextField
          label="Número"
          value={numero}
          onChange={(ev) => setNumero(ev.target.value.replace(/\D/g, '').slice(0, 3))}
          inputMode="numeric"
          placeholder="Ex.: 19"
          wrapperClassName="w-24 shrink-0"
        />
        <TextField label="Nome" value={nome} onChange={(ev) => setNome(ev.target.value)} wrapperClassName="flex-1" />
      </div>
      <TextField label="Descrição" value={descricao} onChange={(ev) => setDescricao(ev.target.value)} placeholder="Opcional, aparece no cardápio" />
      {permiteSabor && (
        <section className="flex flex-col gap-2">
          {sabores.map((linha, i) => {
            const alterar = (dados: Partial<typeof linha>) => setSabores(sabores.map((x) => x === linha ? { ...x, ...dados } : x));
            return (
              <div key={i} className="flex flex-wrap items-end gap-2 rounded-12 border border-line-2 p-3">
                <TextField label="Sabor" placeholder="Ex. Guaraná" value={linha.sabor} onChange={(e) => alterar({ sabor: e.target.value })} wrapperClassName="min-w-32 flex-1" />
                {tipo === 'tamanhos' && <label className="flex flex-col gap-1 text-14">Tamanho
                  <select className="h-11 rounded-10 border border-line bg-surface px-2" value={linha.tamanho} onChange={(e) => alterar({ tamanho: e.target.value })}>
                    <option value="">Escolha</option>
                    {tamanhosDaCategoria.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </select>
                </label>}
                <MoneyField label="Preço" value={linha.preco} onChange={(e) => alterar({ preco: e.target.value })} wrapperClassName="w-28" />
                <button type="button" className="min-h-11 text-13 text-wine" onClick={() => setSabores(sabores.filter((x) => x !== linha))}>Remover</button>
              </div>
            );
          })}
          <button type="button" className="min-h-11 self-start font-semibold text-wine" onClick={() => {
            if (!sabores.length && tipo === 'tamanhos') {
              const existentes = tamanhosDaCategoria.filter((t) => vende[t.id] && precos[t.id]);
              if (existentes.length) {
                setSabores(existentes.map((t) => ({ canais: locais[t.id] ?? TODOS_LOCAIS, sabor: '', tamanho: t.id, preco: precos[t.id] ?? '' })));
                return;
              }
            }
            const tamanho = tipo === 'tamanhos' ? tamanhosDaCategoria[0]?.id ?? '' : '';
            setSabores([...sabores, { canais: TODOS_LOCAIS, sabor: '', tamanho, preco: precos[tamanho] ?? '' }]);
          }}>+ Adicionar sabor</button>
          {comSabores && tipo === 'tamanhos' && !tamanhosDaCategoria.length && <button type="button" onClick={onTamanhos}>Escolher em Categorias e tamanhos</button>}
          {comSabores && tipo === 'tamanhos' && <span className="text-13 text-meta">Adicione uma linha para cada combinação de sabor e tamanho.</span>}
        </section>
      )}
      {comSabores ? null : modo === 'tamanhos' ? (
        <div role="group" aria-label="Preço por tamanho" className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Preço por tamanho</span>
          {tamanhosDaCategoria.length === 0 && (
            <span className="flex flex-col items-start gap-1 text-13 text-warn-ink">
              {categoriaDe(categoriaId)?.nome ?? 'Esta categoria'} ainda não tem tamanhos.
              <button type="button" onClick={onTamanhos} className="tap border-0 bg-transparent p-0 text-14 font-semibold text-wine">
                Escolher em Categorias e tamanhos
              </button>
            </span>
          )}
          {tamanhosDaCategoria.map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-12 border border-line-2 px-3 py-2">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{t.nome}</span>
                <span className="text-13 text-support">{vende[t.id] ? 'Vende neste tamanho' : 'Não vende neste tamanho'}</span>
              </span>
              {vende[t.id] && (
                <MoneyField label={`Preço ${t.nome.toLowerCase()}`} value={precos[t.id] ?? ''} onChange={(ev) => setPrecos({ ...precos, [t.id]: ev.target.value })} wrapperClassName="w-[140px]" />
              )}
              <Switch checked={!!vende[t.id]} onChange={(v) => setVende({ ...vende, [t.id]: v })} label={`Vende ${t.nome}`} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {campos.map((c) => (
            <MoneyField key={c.key} label={c.label} value={precos[c.key] ?? ''} onChange={(ev) => setPrecos({ ...precos, [c.key]: ev.target.value })} />
          ))}
        </div>
      )}
      {tipo === 'pizza' && (
        <section aria-label="O que o cliente pode escolher" className="flex flex-col gap-1 rounded-12 bg-chip px-3 py-2.5 text-13 text-body">
          <span className="text-14 font-semibold text-ink">O que o cliente pode escolher</span>
          <span>Tamanho e meio a meio com qualquer outro sabor do mesmo tamanho.</span>
          <span>{bordas.length ? `Bordas: ${bordas.join(', ')}.` : 'Nenhuma borda para esta categoria.'}</span>
          <span>{adicionais.length ? `Adicionais: ${adicionais.join(', ')}.` : 'Nenhum adicional para esta categoria.'}</span>
          <span>Observação para a cozinha.</span>
          <button type="button" onClick={onComplementos} className="tap self-start border-0 bg-transparent p-0 text-14 font-semibold text-wine">
            Cadastrar bordas e adicionais
          </button>
        </section>
      )}
      <div role="group" aria-label="Horário de venda" className="flex flex-col gap-1.5">
        <span className="text-14 font-semibold">Horário de venda</span>
        <div className="flex flex-wrap gap-1.5">
          {TURNOS.map((h) => {
            const on = turnos.includes(h);
            return (
              <button
                key={h}
                type="button"
                aria-pressed={on}
                onClick={() => setTurnos(on ? turnos.filter((x) => x !== h) : [...turnos, h])}
                className={cx('h-11 rounded-full px-3 text-13 font-semibold', on ? 'border-2 border-wine bg-[#FBF3F3] text-wine' : 'border border-line bg-surface text-body')}
              >
                {TURNO_LABEL[h]}
              </button>
            );
          })}
        </div>
        <span className="text-13 text-support">Fora do turno, a equipe ainda pode vender com aviso.</span>
      </div>
      <details className="rounded-12 border border-line p-3">
        <summary className="cursor-pointer text-14 font-semibold">Onde vender · {opcoesVenda.every(o => o.canais.length === TODOS_LOCAIS.length) ? 'Todos os canais' : 'Canais selecionados'}</summary>
        <p className="text-13 text-support">O cardápio do cliente inclui entrega e retirada online. O salão inclui pedidos do garçom e pelo QR da mesa.</p>
        {opcoesVenda.map((o, i) => (
          <fieldset key={i} className="m-0 mb-2 min-w-0 rounded-12 border border-line p-3">
            <legend className="px-1 text-14 font-semibold">{o.nome}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="min-h-11 text-14 font-semibold text-wine" onClick={() => o.mudar(TODOS_LOCAIS)}>Todos</button>
              <button type="button" className="min-h-11 text-14 font-semibold text-wine" onClick={() => o.mudar(['salao'])}>Só salão</button>
              {opcoesVenda.length > 1 && <button type="button" className="min-h-11 text-14 font-semibold text-wine" onClick={() => opcoesVenda.forEach(x => x.mudar(o.canais))}>Aplicar a todas</button>}
            </div>
            <div className="grid gap-x-2 sm:grid-cols-2">
              {TODOS_LOCAIS.map(c => <label key={c} className="flex min-h-11 items-center gap-2 text-14">
                <input type="checkbox" className="size-5 accent-wine" checked={o.canais.includes(c)}
                  onChange={e => o.mudar(e.target.checked ? [...o.canais, c] : o.canais.filter(x => x !== c))} />
                {LOCAIS[c]}
              </label>)}
            </div>
            {!o.canais.length && <span className="text-14 text-bad">Escolha ao menos um canal.</span>}
          </fieldset>
        ))}
      </details>
      <div role="group" aria-label="Dias de venda" className="flex flex-col gap-2">
        <span className="text-14 font-semibold">Dias de venda</span>
        <div className="flex flex-wrap gap-1.5">
          {['Todos os dias', ...DIAS_SEMANA].map((nome, i) => {
            const dia = i - 1;
            const todos = diasVenda.length === 7;
            const ativo = dia < 0 ? todos : !todos && diasVenda.includes(dia);
            return (
              <button key={nome} type="button" aria-pressed={ativo}
                onClick={() => setDiasVenda(dia < 0 ? TODOS_DIAS : todos ? [dia] : ativo
                  ? diasVenda.filter(d => d !== dia) : [...diasVenda, dia].sort((a, b) => a - b))}
                className={cx('min-h-11 rounded-full px-3 text-13 font-semibold', ativo
                  ? 'border-2 border-wine bg-wine-50 text-wine' : 'border border-line bg-surface text-body')}>
                {nome}
              </button>
            );
          })}
        </div>
        <span aria-live="polite" className="text-14 font-semibold text-ink">{diasVenda.length ? diasDaSemana(diasVenda) : 'Escolha pelo menos um dia.'}</span>
        <span className="text-13 text-support">Nos outros dias, o produto fica oculto no cardápio e a venda é bloqueada para toda a equipe.</span>
      </div>
      <div className="flex items-center justify-between gap-2.5 border-t border-line-2 py-3">
        <span className="flex flex-col">
          <span className="text-14 font-semibold">Vai para a cozinha</span>
          <span className="text-13 text-support">{cozinha ? 'Aparece na tela da cozinha e na comanda impressa' : 'Não aparece na cozinha: sai direto para o garçom ou o balcão (bebidas)'}</span>
        </span>
        <Switch
          checked={cozinha}
          onChange={(v) => {
            setCozinha(v);
            setCozinhaMexida(true);
          }}
          label="Vai para a cozinha"
        />
      </div>
      <div className="flex items-center justify-between gap-2.5 border-t border-line-2 py-3">
        <span className="flex flex-col">
          <span className="text-14 font-semibold">Controlar no estoque</span>
          <span className="text-13 text-support">{estoque ? 'Aparece no Estoque para contar, e cada venda tira do item abaixo' : 'Desligado: produto feito na cozinha, fora do estoque'}</span>
        </span>
        <Switch checked={estoque} onChange={setEstoque} label="Controlar no estoque" />
      </div>
      {estoque && (
        <div className="-mt-2 grid grid-cols-[1fr_96px] gap-2.5">
          <SelectField
            label="Item do estoque"
            value={estoqueItem}
            onChange={(e) => setEstoqueItem(e.target.value)}
            // EST-002: sem escolher, o item é criado com o nome do produto (só para produto vendido por unidade).
            options={[{ value: '', label: tipo === 'item' ? 'Criar um item com o nome do produto' : 'Escolha o item' }, ...itensEstoque.map((i) => ({ value: i.id, label: `${i.nome} (${i.u})` }))]}
          />
          <TextField label="Por venda" value={estoqueQtd} inputMode="decimal" onChange={(e) => setEstoqueQtd(e.target.value)} />
          <span className="col-span-2 text-13 text-support">
            {estoqueItem || tipo === 'item'
              ? 'Baixa quando o pedido vai para preparo; cancelar devolve. Sem saldo, some só do cardápio digital (a mesa continua vendendo, com aviso).'
              : 'Sem item escolhido, a venda não mexe no estoque.'}
          </span>
        </div>
      )}
      {error && (
        <span role="alert" className="text-13 font-medium text-bad-ink">
          {error}
        </span>
      )}
      {!novo && (
        <Link to="/promocoes" className="tap self-start text-14 font-semibold no-underline">
          Ver promoções deste produto
        </Link>
      )}
    </Modal>
  );
}
