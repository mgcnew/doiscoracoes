import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink, Card, ErrorState, EscolherFoto, dicaDaFoto, FiltroResponsivo, Icon, LoadingRows, Modal, MoneyField, SearchField, Segmented, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { ehCategoriaDePizza, nomeComNumero, porTamanho, TURNO_LABEL, type Catalogo, type PrecoDe, type Produto, type TipoProduto, type Turno } from '@/domain/produtos';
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

type Selecao = { tipo: 'editar'; id: string } | { tipo: 'novo' };

function Produtos({ inicial, onComplementos, onTamanhos }: { inicial: Catalogo; onComplementos: () => void; onTamanhos: () => void }) {
  const toast = useToast();
  const [catalogo, setCatalogo] = useState(inicial);
  const [cat, setCat] = useState(inicial.categorias[0]?.id ?? '');
  // A edição abre na janela lateral; a tabela fica com a largura toda.
  const [sel, setSel] = useState<Selecao | null>(null);

  // Busca em todas as categorias: pelo número ("19"), pelo nome ou pelo ingrediente, sem acento.
  const [busca, setBusca] = useState('');
  const buscando = busca.trim().length > 0;
  const categoria = catalogo.categorias.find((c) => c.id === cat);
  const rows = buscando
    ? catalogo.categorias.flatMap((c) => c.produtos).filter((p) => combina(`${nomeComNumero(p)} ${p.descricao ?? ''}`, busca))
    : (categoria?.produtos ?? []);
  const editando = sel?.tipo === 'editar' ? catalogo.categorias.flatMap((c) => c.produtos).find((p) => p.id === sel.id) : undefined;

  const recarregar = async () => setCatalogo(await services.produtos.catalogo());

  const toggle = async (p: Produto) => {
    try {
      await services.produtos.definirDisponivel(p.id, !p.disponivel);
      await recarregar();
      toast.show({
        message: `${p.nome}${p.disponivel ? ' agora aparece como indisponível.' : ' voltou ao cardápio.'}`,
        undo: () => void services.produtos.definirDisponivel(p.id, p.disponivel).then(recarregar),
      });
    } catch (e) {
      toast.show({ message: msg(e) });
    }
  };

  return (
    <>
      <PageHeader
        title="Produtos e cardápio"
        description="Disponível desligado: o produto some do cardápio e da mesa, e ninguém vende, com ou sem estoque. Pizzas têm preço por tamanho; o preço com promoção aparece ao lado."
      />
      {/* Busca à esquerda e as ações do outro lado, na mesma linha; no celular, empilham. */}
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          label="Buscar produto"
          placeholder="Buscar pelo número, nome ou ingrediente"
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
      <FiltroResponsivo label="Categoria" value={cat} onChange={setCat} options={catalogo.categorias.map((c) => ({ value: c.id, label: c.nome, count: c.produtos.length }))}>
      <div role="tablist" aria-label="Categorias" className="flex flex-wrap gap-2">
        {catalogo.categorias.map((c) => {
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
              <li key={p.id} className={cx('flex items-center gap-3 border-b border-line-3 py-3 last:border-b-0', !p.disponivel && 'text-meta')}>
                <Miniatura foto={p.foto} tamanho={52} />
                <button type="button" onClick={() => setSel({ tipo: 'editar', id: p.id })} className="flex min-w-0 flex-1 flex-col items-start gap-0.5 border-0 bg-transparent p-0 text-left text-ink">
                  <span className="font-semibold">{nomeComNumero(p)}</span>
                  <span className="text-14 text-body tabular-nums">
                    {p.variacoes.map((v) => `${v.tamanho ? `${v.tamanho.nome} ` : ''}${brlCentavos(v.preco)}${p.tipo === 'peso' ? ' o quilo' : ''}`).join(' · ')}
                  </span>
                  <span className="text-13 text-meta">
                    {p.turnos.length === TURNOS.length ? 'Almoço e noite' : `Só ${TURNO_LABEL[p.turnos[0] ?? 'almoco'].toLowerCase()}`}
                    {p.controlaEstoque ? ' · baixa no estoque' : ''}
                    {p.variacoes.some((v) => v.promocao) ? ' · em promoção' : ''}
                  </span>
                </button>
                <span className="flex flex-none flex-col items-center gap-0.5">
                  <Switch checked={p.disponivel} onChange={() => void toggle(p)} label={`Disponível no cardápio: ${p.nome}`} />
                  <span className={cx('text-12 font-semibold', p.disponivel ? 'text-ok-ink' : 'text-bad-ink')}>{p.disponivel ? 'Disponível' : 'Indisponível'}</span>
                </span>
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
                      onClick={() => setSel({ tipo: 'editar', id: p.id })}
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
                    {p.variacoes.map((v) => (
                      <span key={v.id} className="flex items-baseline justify-end gap-1.5">
                        {v.tamanho && <span className="text-13 text-meta">{v.tamanho.nome}</span>}
                        {v.promocao && <span className="text-13 text-meta line-through">{brlCentavos(v.base)}</span>}
                        <span className={cx('font-semibold', v.promocao && 'text-wine')} title={v.promocao ? `Promoção: ${v.promocao.nome}` : undefined}>
                          {brlCentavos(v.preco)}
                          {p.tipo === 'peso' && <span className="text-13 font-normal text-meta">/kg</span>}
                        </span>
                      </span>
                    ))}
                  </td>
                  <td className="border-b border-line-3 px-3 py-2.5 text-body">{p.turnos.length === TURNOS.length ? 'Almoço e noite' : `Só ${TURNO_LABEL[p.turnos[0] ?? 'almoco'].toLowerCase()}`}</td>
                  <td className="border-b border-line-3 px-3 py-2.5 text-13 text-body">{p.controlaEstoque ? 'Baixa automática' : 'Sem controle'}</td>
                  <td className="border-b border-line-3 px-3 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <Switch checked={p.disponivel} onChange={() => void toggle(p)} label={`Disponível no cardápio: ${p.nome}`} />
                      <span className={cx('text-14 font-semibold', p.disponivel ? 'text-ok-ink' : 'text-bad-ink')}>{p.disponivel ? 'Disponível' : 'Indisponível'}</span>
                    </span>
                  </td>
                  <td className="border-b border-line-3 px-1 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Editar ${p.nome}`}
                      onClick={() => setSel({ tipo: 'editar', id: p.id })}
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
          categoriaInicial={cat}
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
function EditPanel({
  catalogo,
  produto,
  categoriaInicial,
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
  const [nome, setNome] = useState(produto?.nome ?? '');
  const [descricao, setDescricao] = useState(produto?.descricao ?? '');
  // CAR-006: número no cardápio (01 a 65), único entre os produtos ativos.
  const [numero, setNumero] = useState(produto?.numero ? String(produto.numero) : '');
  // Um campo por tamanho na pizza; a chave '' é o preço único do item.
  const [precos, setPrecos] = useState<Record<string, string>>(() =>
    Object.fromEntries((produto?.variacoes ?? []).map((v) => [v.tamanho?.id ?? '', brlInput(v.base / 100)])),
  );
  // Pizza: cada tamanho com "vende" ligado ou não; ligado sem preço é erro.
  const [vende, setVende] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(catalogo.tamanhos.map((t) => [t.id, novo || !produto.variacoes.some((v) => v.tamanho) ? true : produto.variacoes.some((v) => v.tamanho?.id === t.id)])),
  );
  const [turnos, setTurnos] = useState<Turno[]>(produto?.turnos ?? ['almoco', 'noite']);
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

  const campos = modo === 'tamanhos' ? tamanhosDaCategoria.map((t) => ({ key: t.id, label: `Preço ${t.nome.toLowerCase()}` })) : [{ key: '', label: modo === 'peso' ? 'Preço do quilo' : 'Preço' }];
  // O que o cliente vai poder escolher nesta pizza (bordas e adicionais da categoria).
  const opcoes = (catalogo.complementos ?? []).filter((c) => c.disponivel && c.categorias.includes(categoriaId));
  const bordas = opcoes.filter((c) => c.tipo === 'borda').map((c) => c.nome);
  const adicionais = opcoes.filter((c) => c.tipo === 'adicional').map((c) => c.nome);

  const save = async () => {
    if (!nome.trim()) return setError('O produto precisa de um nome.');
    const lista: PrecoDe[] = [];
    for (const c of campos) {
      if (modo === 'tamanhos' && !vende[c.key]) continue;
      const texto = (precos[c.key] ?? '').trim();
      if (!texto) {
        if (modo === 'tamanhos') return setError(`${c.label}: informe o valor ou desligue "Vende" neste tamanho.`);
        continue;
      }
      const v = parseBRL(texto);
      if (v === null || v <= 0) return setError(`${c.label}: informe um valor válido.`);
      lista.push({ tamanhoId: c.key || null, centavos: Math.round(v * 100) });
    }
    if (lista.length === 0) return setError(modo === 'tamanhos' ? (tamanhosDaCategoria.length ? 'Ligue pelo menos um tamanho e informe o preço.' : 'Escolha os tamanhos desta categoria em Categorias e tamanhos.') : 'Informe o preço.');
    if (turnos.length === 0) return setError('Escolha pelo menos um horário de venda.');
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
      title={novo ? 'Novo produto' : produto.nome}
      subtitle={novo ? 'Aparece no cardápio assim que for cadastrado.' : 'Mudanças valem para os próximos pedidos.'}
      footer={
        <Button variant="primary" size="lg" block loading={busy} onClick={() => void save()}>
          {novo ? 'Cadastrar produto' : 'Salvar alterações'}
        </Button>
      }
    >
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
                : 'Um preço só, com − e + direto no cardápio. Para vender em tamanhos, escolha "Com tamanhos".'}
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
      {modo === 'tamanhos' ? (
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
        <span className="text-13 text-support">Fora destes turnos, some do cardápio digital; a equipe ainda vende, com aviso.</span>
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
