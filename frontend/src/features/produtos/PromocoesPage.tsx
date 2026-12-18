import { useCallback, useId, useRef, useState, type MouseEvent } from 'react';
import { FieldShell } from '@/components/ui/Field';
import { Flutuante } from '@/components/ui/Flutuante';
import { combina } from '@/lib/busca';
import { Button, Card, Checkbox, DateField, EscolherFoto, ErrorState, Icon, IconButton, LoadingRows, Modal, MoneyField, Segmented, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { enderecoDaFoto } from '@/lib/foto';
import { Logo } from '@/components/layout/Logo';
import { Page, PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { CANAIS, DIAS_SEMANA, dataCurta, dataISO, diasDaSemana, nomeDaVariacao, opcao, vigencia, type Canal, type Catalogo, type Produto, type Promocao, type SituacaoPromocao } from '@/domain/produtos';
import { brlCentavos, parseBRL } from '@/lib/format';
import { isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';

function abrirRelogio(e: MouseEvent<HTMLInputElement>) {
  try {
    e.currentTarget.showPicker?.();
  } catch {
    // Alguns navegadores permitem abrir somente pelo ícone nativo.
    e.currentTarget.focus();
  }
}

function BuscaProduto({ label, value, options, onEscolher, hint }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onEscolher: (id: string) => void;
  hint?: string;
}) {
  const id = useId();
  const lista = id + '-lista';
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [ativo, setAtivo] = useState(0);
  const resultados = texto ? options.filter(o => combina(o.label, texto)) : options;
  const abrir = () => { setTexto(''); setAtivo(0); };
  const fechar = () => setTexto(null);
  const escolher = (valor: string) => {
    onEscolher(valor);
    fechar();
    campo.current?.blur();
  };
  return (
    <FieldShell label={label} htmlFor={id} hint={hint}>
      <input ref={campo} id={id} role="combobox" autoComplete="off" aria-autocomplete="list"
        aria-expanded={texto !== null} aria-controls={lista}
        aria-activedescendant={texto !== null && resultados[ativo] ? lista + ativo : undefined}
        className="h-12 w-full rounded-12 border-[1.5px] border-field bg-surface px-3 text-16 text-ink outline-none focus:border-ink"
        placeholder="Digite o nome do produto"
        value={texto ?? options.find(o => o.value === value)?.label ?? ''}
        onFocus={abrir} onClick={() => { if (texto === null) abrir(); }}
        onChange={e => { setTexto(e.target.value); setAtivo(0); }}
        onKeyDown={e => {
          if (e.key === 'Tab') return fechar();
          if (texto === null || !['ArrowDown', 'ArrowUp', 'Escape', 'Enter'].includes(e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'Escape') return fechar();
          if (e.key === 'Enter') {
            if (resultados[ativo]) escolher(resultados[ativo].value);
            return;
          }
          const i = Math.max(0, Math.min(resultados.length - 1, ativo + (e.key === 'ArrowDown' ? 1 : -1)));
          setAtivo(i);
          document.getElementById(lista + i)?.scrollIntoView({ block: 'nearest' });
        }}
      />
      <Flutuante ancora={campo} aberto={texto !== null} onFechar={fechar}>
        <ul id={lista} role="listbox" aria-label={label} className="m-0 max-h-[min(320px,40dvh)] list-none overflow-y-auto overscroll-contain p-1.5">
          {!resultados.length && <li className="p-3 text-meta">Nenhum produto encontrado.</li>}
          {resultados.map((o, i) => (
            <li key={o.value} role="option" id={lista + i} aria-selected={value === o.value}
              onMouseDown={e => e.preventDefault()} onClick={() => escolher(o.value)}
              className={cx('cursor-pointer rounded-9 p-3 text-15 hover:bg-hover', ativo === i && 'bg-hover')}>
              {o.label}
            </li>
          ))}
        </ul>
      </Flutuante>
    </FieldShell>
  );
}

const PILL: Record<SituacaoPromocao, { label: string; cls: string }> = {
  ativa: { label: 'Ativa', cls: 'bg-ok-bg text-ok-ink' },
  pausada: { label: 'Pausada', cls: 'bg-warn-bg text-warn-ink' },
  encerrada: { label: 'Encerrada', cls: 'bg-chip text-body' },
  agendada: { label: 'Agendada', cls: 'bg-info-bg text-info-ink' },
  rascunho: { label: 'Rascunho', cls: 'bg-chip text-body' },
};

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');
const hojeBR = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const isoParaBR = (iso: string) => iso.split('-').reverse().join('/');

/** O que abre o formulário: nova, editar uma existente ou duplicar (nova a partir de outra). */
type Abrir = { modo: 'nova' } | { modo: 'editar' | 'duplicar'; promo: Promocao };

/**
 * Promoções (artboard desktop 1440): campanhas + nova promoção com prévia (C-11).
 * O preço com promoção é calculado no backend, igual para todas as telas (PRC-002).
 */
export function PromocoesPage() {
  const load = useCallback(() => Promise.all([services.promocoes.listar(), services.produtos.catalogo()]), []);
  const dados = useResource(load);
  const [abrir, setAbrir] = useState<Abrir | null>(null);
  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Promoções"
        description="A oferta vale só dentro das datas, no horário e nos canais escolhidos, e enquanto o produto estiver disponível."
        actions={
          dados.status === 'ready' && (
            <Button variant="primary" icon="novo" onClick={() => setAbrir({ modo: 'nova' })}>
              Nova promoção
            </Button>
          )
        }
      />
      {dados.status === 'loading' && <LoadingRows label="Carregando promoções" />}
      {dados.status === 'error' && <ErrorState title="Não foi possível carregar as promoções" onRetry={dados.reload} />}
      {dados.status === 'ready' && <Promocoes inicial={dados.data[0]} catalogo={dados.data[1]} abrir={abrir} onAbrir={setAbrir} />}
    </Page>
  );
}

function Promocoes({ inicial, catalogo, abrir, onAbrir }: { inicial: Promocao[]; catalogo: Catalogo; abrir: Abrir | null; onAbrir: (a: Abrir | null) => void }) {
  const toast = useToast();
  const [promos, setPromos] = useState(inicial);
  const [excluindo, setExcluindo] = useState<Promocao | null>(null);
  const recarregar = async () => setPromos(await services.promocoes.listar());

  const agir = async (f: () => Promise<void>, mensagem: string) => {
    try {
      await f();
      await recarregar();
      toast.show({ message: mensagem });
    } catch (e) {
      toast.show({ message: msg(e) });
    }
  };

  const alternar = async (p: Promocao, ativa: boolean) => {
    try {
      await services.promocoes.definirEstado(p.id, ativa ? 'ativa' : 'pausada');
      await recarregar();
    } catch (e) {
      toast.show({ message: msg(e) });
    }
  };

  const alvoDe = (p: Promocao) => {
    const nomes = p.alvos.map((a) => nomeDoAlvo(catalogo, a));
    // Muitos produtos: os três primeiros e quantos mais, para a linha não virar um parágrafo.
    return nomes.length > 3 ? `${nomes.slice(0, 3).join('; ')} e mais ${nomes.length - 3}` : nomes.join('; ');
  };

  // Ativas e agendadas primeiro: são as que mexem no preço de hoje e dos próximos dias.
  const ORDEM: Record<SituacaoPromocao, number> = { ativa: 0, agendada: 1, pausada: 2, rascunho: 3, encerrada: 4 };
  const lista = [...promos].sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao]);

  return (
    <>
      <Card as="section" aria-label="Campanhas" className="min-w-0 overflow-hidden">
        {lista.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p className="m-0 max-w-[46ch] text-15 text-body">Nenhuma promoção ainda. Crie uma oferta com preço fixo ou desconto, por datas, horário e canal.</p>
            <Button icon="novo" onClick={() => onAbrir({ modo: 'nova' })}>
              Nova promoção
            </Button>
          </div>
        ) : (
          <>
            <div aria-hidden className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_96px] gap-4 border-b border-line-2 px-5 py-3 text-13 font-semibold text-meta md:grid">
              <span>Campanha</span>
              <span>Produto e preço</span>
              <span>Quando e onde</span>
              <span className="text-right">Ativa</span>
            </div>
            <ul className="m-0 list-none p-0">
              {lista.map((p) => {
                // Encerrada ou agendada depende das datas, não do interruptor.
                const podeAlternar = p.situacao === 'ativa' || p.situacao === 'pausada';
                const encerrada = p.situacao === 'encerrada';
                return (
                  <li
                    key={p.id}
                    className={cx(
                      'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b border-line-3 px-4 py-3.5 last:border-b-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_96px] md:items-center md:px-5',
                      encerrada && 'text-meta',
                    )}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <strong className="font-semibold text-ink">{p.nome}</strong>
                      <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', PILL[p.situacao].cls)}>{PILL[p.situacao].label}</span>
                    </span>
                    <span className="col-start-1 text-14 text-body md:col-start-auto">
                      {alvoDe(p)}
                      <span className="block font-semibold text-ink tabular-nums">{p.tipo === 'divulgacao' ? 'Só divulgação' : p.tipo === 'preco_fixo' ? `por ${brlCentavos(p.valor)}` : `${p.valor / 100}% de desconto`}</span>
                    </span>
                    <span className="col-start-1 text-13 text-meta md:col-start-auto">
                      {vigencia(p)}
                      <span className="block">{p.canais.map((c) => CANAIS.find((x) => x.id === c)?.label).join(', ')}</span>
                    </span>
                    <span className="col-start-2 row-span-3 row-start-1 flex items-center justify-end md:col-start-auto md:row-span-1 md:row-start-auto">
                      {podeAlternar ? <Switch checked={p.estado === 'ativa'} label={`Promoção ativa: ${p.nome}`} onChange={(v) => void alternar(p, v)} /> : <span className="text-13 text-meta">—</span>}
                    </span>
                    <span className="col-span-full -ml-2 flex flex-wrap gap-1 pt-1">
                      <Button size="sm" variant="ghost" className="h-8 px-2.5" onClick={() => onAbrir({ modo: 'editar', promo: p })}>
                        Editar
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 px-2.5" icon="copiar" onClick={() => onAbrir({ modo: 'duplicar', promo: p })}>
                        Duplicar
                      </Button>
                      {!encerrada && p.situacao !== 'rascunho' && (
                        <Button size="sm" variant="ghost" className="h-8 px-2.5" onClick={() => void agir(() => services.promocoes.encerrar(p.id), `"${p.nome}" encerrada. Fica no histórico.`)}>
                          Encerrar agora
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="h-8 px-2.5 text-bad-ink hover:bg-bad-bg" icon="lixeira" onClick={() => setExcluindo(p)}>
                        Excluir
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
      {abrir && (
        <PromocaoForm
          key={abrir.modo === 'nova' ? 'nova' : `${abrir.modo}-${abrir.promo.id}`}
          abrir={abrir}
          catalogo={catalogo}
          onClose={() => onAbrir(null)}
          onSalva={async (mensagem) => {
            await recarregar();
            onAbrir(null);
            toast.show({ message: mensagem });
          }}
        />
      )}
      {excluindo && (
        <Modal
          open
          onClose={() => setExcluindo(null)}
          variant="dialog"
          width={440}
          title="Excluir promoção?"
          footer={
            <>
              <Button onClick={() => setExcluindo(null)}>Voltar</Button>
              <Button
                variant="danger"
                onClick={() => {
                  const p = excluindo;
                  setExcluindo(null);
                  void agir(() => services.promocoes.excluir(p.id), `"${p.nome}" excluída.`);
                }}
              >
                Excluir
              </Button>
            </>
          }
        >
          <p className="m-0 text-15 text-body">
            <strong className="text-ink">{excluindo.nome}</strong> sai da lista e não volta. Se ela já foi usada em algum pedido, o sistema não exclui: use <strong className="text-ink">Encerrar agora</strong>, que tira do preço e guarda no histórico.
          </p>
        </Modal>
      )}
    </>
  );
}

type Alvo = Promocao['alvos'][number];
const chaveDoAlvo = (a: Alvo) => `${a.produtoId}|${a.variacaoId ?? ''}`;
const produtosDo = (catalogo: Catalogo) => catalogo.categorias.flatMap((c) => c.produtos);

/** Nome do alvo na tela: "Calabresa, Grande", ou "Calabresa, todos os tamanhos" quando vale para o produto inteiro. */
function nomeDoAlvo(catalogo: Catalogo, a: Alvo): string {
  const prod = produtosDo(catalogo).find((x) => x.id === a.produtoId);
  if (!prod) return 'Produto removido';
  const v = prod.variacoes.find((x) => x.id === a.variacaoId);
  if (v) return nomeDaVariacao(prod, v);
  return prod.variacoes.length > 1 ? `${prod.nome}, todos os tamanhos` : prod.nome;
}

/** As variações que o alvo cobre (o produto inteiro cobre todas), com o preço normal de cada uma. */
function variacoesDoAlvo(catalogo: Catalogo, a: Alvo): Array<{ id: string; nome: string; base: number }> {
  const prod = produtosDo(catalogo).find((x) => x.id === a.produtoId);
  if (!prod) return [];
  const doAlvo = a.variacaoId === null ? prod.variacoes : prod.variacoes.filter((v) => v.id === a.variacaoId);
  return doAlvo.map((v) => ({ id: v.id, nome: opcao(v) || prod.nome, base: v.base }));
}

/** Opções do campo de adicionar: cada tamanho e, no produto com mais de um, "todos os tamanhos". Tira o que já está na lista. */
function opcoesParaAdicionar(catalogo: Catalogo, escolhidos: Alvo[]) {
  const tem = new Set(escolhidos.map(chaveDoAlvo));
  const inteiro = new Set(escolhidos.filter((a) => a.variacaoId === null).map((a) => a.produtoId));
  return produtosDo(catalogo).flatMap((p: Produto) => {
    if (inteiro.has(p.id)) return [];
    const todos = p.variacoes.length > 1 ? [{ value: `${p.id}|`, label: `${p.nome}, todos os tamanhos` }] : [];
    const cada = p.variacoes.map((v) => ({ value: `${p.id}|${v.id}`, label: nomeDaVariacao(p, v) }));
    return [...todos, ...cada].filter((o) => !tem.has(o.value));
  });
}

/** Criar, editar ou duplicar. Editar muda na hora, só para o que for lançado depois (PRC-004). */
function PromocaoForm({ abrir, catalogo, onClose, onSalva }: { abrir: Abrir; catalogo: Catalogo; onClose: () => void; onSalva: (mensagem: string) => Promise<void> }) {
  const de = abrir.modo === 'nova' ? null : abrir.promo;
  const editando = abrir.modo === 'editar' ? abrir.promo : null;
  // Um ou mais produtos (ou tamanhos): cada um fica mais barato sozinho, com o mesmo desconto (PRC-002).
  const [alvos, setAlvos] = useState<Alvo[]>(de?.alvos ?? []);
  const paraAdicionar = opcoesParaAdicionar(catalogo, alvos);
  const adicionar = (valor: string) => {
    const [produtoId = '', variacao = ''] = valor.split('|');
    if (!produtoId) return;
    const novo: Alvo = { produtoId, variacaoId: variacao || null };
    // O produto inteiro cobre os tamanhos dele que já estavam na lista.
    setAlvos((atuais) => [...(novo.variacaoId === null ? atuais.filter((a) => a.produtoId !== produtoId) : atuais), novo]);
  };
  const [titulo, setTitulo] = useState(de ? (abrir.modo === 'duplicar' ? `${de.nome} (cópia)` : de.nome) : '');
  const [tipo, setTipo] = useState<'preco_fixo' | 'percentual' | 'divulgacao'>(de?.tipo ?? 'preco_fixo');
  const divulgacao = tipo === 'divulgacao';
  // PRM-001: imagem do carrossel (sobe ao salvar) e para onde o toque leva.
  const [imagem, setImagem] = useState<{ base64: string; dataUrl: string } | 'tirar' | null>(null);
  const [escolhendoImagem, setEscolhendoImagem] = useState(false);
  const imagemAtual = imagem === 'tirar' ? null : (imagem?.dataUrl ?? (abrir.modo === 'editar' ? de?.imagem : null) ?? null);
  const [linkTipo, setLinkTipo] = useState<'padrao' | 'produto' | 'categoria' | 'nenhum'>(de?.link?.tipo ?? 'padrao');
  const [linkId, setLinkId] = useState(de?.link?.id ?? '');
  const produtosDoLink = catalogo.categorias.flatMap((c) => c.produtos.map((p) => ({ value: p.id, label: p.nome })));
  const [valor, setValor] = useState(de ? (de.tipo === 'preco_fixo' ? brlCentavos(de.valor).replace('R$', '').trim() : String(de.valor / 100).replace('.', ',')) : '');
  const [quando, setQuando] = useState<'datas' | 'dias'>(de && de.diasSemana.length > 0 ? 'dias' : 'datas');
  const [dias, setDias] = useState<number[]>(de?.diasSemana ?? []);
  const [inicio, setInicio] = useState(de && de.diasSemana.length === 0 && abrir.modo === 'editar' ? isoParaBR(de.inicio) : hojeBR());
  const [fim, setFim] = useState(de && de.diasSemana.length === 0 && abrir.modo === 'editar' && de.fim ? isoParaBR(de.fim) : '');
  const [horaInicio, setHoraInicio] = useState(de?.horaInicio?.slice(0, 5) ?? '');
  const [horaFim, setHoraFim] = useState(de?.horaFim?.slice(0, 5) ?? '');
  const [canais, setCanais] = useState<Canal[]>(de?.canais ?? CANAIS.map((c) => c.id));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const cobertos = alvos.flatMap((a) => variacoesDoAlvo(catalogo, a));
  const base = cobertos[0]?.base ?? 0;
  const numero = tipo === 'preco_fixo' ? parseBRL(valor) : Number(valor.replace(',', '.'));
  const valido = !!numero && numero > 0;
  // Mesma conta do backend: o preço fixo nunca sobe o preço de quem já custa menos.
  const precoDe = (b: number) => (!valido ? null : tipo === 'preco_fixo' ? Math.min(b, Math.round((numero ?? 0) * 100)) : Math.max(0, b - Math.round((b * (numero ?? 0)) / 100)));
  const precoPromo = precoDe(base);
  const primeiroNome = alvos[0] ? nomeDoAlvo(catalogo, alvos[0]) : null;
  const porDias = quando === 'dias';
  const futura = !porDias && isValidDate(inicio) && dataISO(inicio) > dataISO(hojeBR());
  const continuaRascunho = editando?.estado === 'rascunho';

  const save = async (estado: 'ativa' | 'rascunho') => {
    const hora = /^\d{2}:\d{2}$/;
    if (alvos.length === 0 && !divulgacao) return setError('Escolha pelo menos um produto.');
    if (!titulo.trim()) return setError('Escreva o texto do destaque.');
    if (!divulgacao) {
      if (!valido) return setError(tipo === 'preco_fixo' ? 'Informe o preço da promoção.' : 'Informe o percentual de desconto.');
      if (tipo === 'percentual' && (numero ?? 0) > 100) return setError('O desconto vai até 100%.');
      if (!cobertos.some((c) => (precoDe(c.base) ?? c.base) < c.base))
        return setError(alvos.length > 1 ? 'O preço da promoção precisa ser menor que o preço normal de pelo menos um produto.' : 'O preço da promoção precisa ser menor que o preço normal.');
    }
    if ((linkTipo === 'produto' || linkTipo === 'categoria') && !linkId) return setError(linkTipo === 'produto' ? 'Escolha o produto para onde o toque leva.' : 'Escolha a categoria para onde o toque leva.');
    if (divulgacao && linkTipo === 'padrao' && alvos.length === 0) return setError('Escolha um produto ou para onde o toque leva.');
    if (porDias && dias.length === 0) return setError('Escolha pelo menos um dia da semana.');
    if (!porDias && !isValidDate(inicio)) return setError('Data de início no formato dd/mm/aaaa.');
    if (!porDias && fim && !isValidDate(fim)) return setError('Data final no formato dd/mm/aaaa, ou deixe em branco.');
    if (!porDias && fim && dataISO(fim) < dataISO(inicio)) return setError('A data final vem depois do início.');
    if ((horaInicio || horaFim) && !(hora.test(horaInicio) && hora.test(horaFim))) return setError('Horário no formato hh:mm, com início e fim, ou deixe os dois em branco.');
    if (canais.length === 0) return setError('Escolha pelo menos um canal.');
    setError('');
    setBusy(true);
    // Por dias: vale desde hoje (ou desde quando já valia), sem data final.
    const inicioDias = editando && editando.diasSemana.length > 0 && editando.inicio <= dataISO(hojeBR()) ? editando.inicio : dataISO(hojeBR());
    const dados = {
      nome: titulo.trim(),
      tipo,
      valor: divulgacao ? 0 : Math.round((numero ?? 0) * 100),
      inicio: porDias ? inicioDias : dataISO(inicio),
      fim: porDias || !fim ? null : dataISO(fim),
      diasSemana: porDias ? [...dias].sort((a, b) => a - b) : [],
      horaInicio: horaInicio || null,
      horaFim: horaFim || null,
      canais,
      estado,
      alvos,
      link: linkTipo === 'padrao' ? null : { tipo: linkTipo, id: linkTipo === 'nenhum' ? null : linkId },
    };
    try {
      let id = editando?.id;
      if (editando) await services.promocoes.alterar(editando.id, dados);
      else id = (await services.promocoes.criar(dados)).id;
      if (id && imagem) {
        try {
          await services.fotos.daPromocao(id, imagem === 'tirar' ? null : imagem);
        } catch {
          setError('A promoção foi salva, mas a imagem não subiu. Abra a promoção e ponha de novo.');
        }
      }
      const quandoTexto = porDias ? `, ${diasDaSemana(dados.diasSemana).toLowerCase()}` : '';
      await onSalva(
        estado === 'rascunho'
          ? 'Rascunho salvo.'
          : editando && !continuaRascunho
            ? 'Promoção alterada. Vale para o que for lançado daqui em diante.'
            : futura
              ? `Promoção agendada para ${inicio.slice(0, 5)}.`
              : `Promoção ativa${quandoTexto}.`,
      );
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={760}
      title={editando ? 'Editar promoção' : abrir.modo === 'duplicar' ? 'Duplicar promoção' : 'Nova promoção'}
      subtitle={
        editando
          ? 'A mudança vale na hora para o que for lançado daqui em diante. Pedidos já feitos não mudam.'
          : 'O preço com promoção aparece igual no salão, no balcão e no cardápio digital.'
      }
      footer={
        editando && !continuaRascunho ? (
          <Button variant="primary" className="px-5" loading={busy} onClick={() => void save('ativa')}>
            Salvar alterações
          </Button>
        ) : (
          <>
            <Button disabled={busy} onClick={() => void save('rascunho')}>
              Salvar rascunho
            </Button>
            <Button variant="primary" className="px-5" loading={busy} onClick={() => void save('ativa')}>
              {futura ? `Agendar para ${inicio.slice(0, 5)}` : 'Ativar promoção'}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-wrap gap-6">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
        <TextField label="Texto do destaque" value={titulo} placeholder="Ex.: Marguerita média por R$ 44,90" onChange={(e) => setTitulo(e.target.value)} />
        <div className="flex flex-col gap-1.5">
          {alvos.length > 0 && (
            <>
              <span className="text-14 font-semibold">{alvos.length === 1 ? 'Produto' : `Produtos (${alvos.length})`}</span>
              <ul aria-label="Produtos da promoção" className="m-0 flex list-none flex-col rounded-12 border border-line p-0">
                {alvos.map((a) => {
                  const nome = nomeDoAlvo(catalogo, a);
                  const vars = variacoesDoAlvo(catalogo, a);
                  return (
                    <li key={chaveDoAlvo(a)} className="flex items-center gap-3 border-b border-line-3 py-2 pr-2 pl-3 last:border-b-0">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <strong className="truncate text-14 font-semibold text-ink">{nome}</strong>
                        {!divulgacao &&
                          vars.map((v) => {
                            const novo = precoDe(v.base);
                            const muda = novo !== null && novo < v.base;
                            return (
                              <span key={v.id} className="text-13 text-meta tabular-nums">
                                {vars.length > 1 && `${v.nome}: `}
                                {brlCentavos(v.base)}
                                {novo !== null && (muda ? <strong className="text-ink"> → {brlCentavos(novo)}</strong> : ' · sem desconto, já custa menos')}
                              </span>
                            );
                          })}
                      </span>
                      <IconButton icon="fechar" size={36} iconSize={16} label={`Tirar ${nome}`} onClick={() => setAlvos(alvos.filter((x) => chaveDoAlvo(x) !== chaveDoAlvo(a)))} />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <BuscaProduto
            label={alvos.length === 0 ? 'Produto' : 'Adicionar outro produto'}
            value=""
            onEscolher={adicionar}
            options={paraAdicionar}
            hint={
              alvos.length === 0
                ? divulgacao
                  ? 'Opcional na divulgação: é para onde o toque leva, se você não escolher outro lugar abaixo.'
                  : 'Pode escolher mais de um: cada produto fica com o mesmo desconto.'
                : undefined
            }
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Tipo</span>
          <Segmented<'preco_fixo' | 'percentual' | 'divulgacao'>
            label="Tipo"
            value={tipo}
            onChange={(t) => {
              setTipo(t);
              setValor('');
            }}
            options={[
              { value: 'preco_fixo', label: 'Preço fixo' },
              { value: 'percentual', label: 'Desconto em %' },
              { value: 'divulgacao', label: 'Só divulgação' },
            ]}
          />
          {divulgacao && <span className="text-13 text-support">Não muda preço nenhum: só aparece no carrossel do cardápio, nos dias e horários escolhidos (ex.: quarta da feijoada).</span>}
        </div>
        <div className={cx('grid grid-cols-2 gap-2.5', divulgacao && 'hidden')}>
          {cobertos.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-14 font-semibold">Preço normal</span>
              <span className="flex h-11 items-center text-14 text-meta">Em cada produto, acima</span>
            </div>
          ) : (
            <MoneyField label="Preço normal" value={brlCentavos(base).replace('R$', '').trim()} disabled readOnly className="text-meta" />
          )}
          {tipo === 'preco_fixo' ? (
            <MoneyField label="Preço na promoção" value={valor} onChange={(e) => setValor(e.target.value)} />
          ) : (
            <TextField label="Desconto (%)" value={valor} inputMode="decimal" onChange={(e) => setValor(e.target.value)} />
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">
            Imagem no carrossel <span className="font-normal text-meta">(opcional)</span>
          </span>
          <div className="flex items-center gap-3">
            {imagemAtual ? (
              <img src={enderecoDaFoto(imagemAtual)} alt="" className="aspect-[2/1] w-[160px] rounded-12 bg-chip object-cover" />
            ) : (
              <span className="flex aspect-[2/1] w-[160px] items-center justify-center rounded-12 bg-chip text-meta">
                <Icon name="camera" size={22} />
              </span>
            )}
            <span className="flex flex-col items-start gap-1">
              <Button size="sm" icon="camera" onClick={() => setEscolhendoImagem(true)}>
                {imagemAtual ? 'Trocar imagem' : 'Pôr imagem'}
              </Button>
              <span className="text-12 text-meta">Horizontal (2 por 1). Sem imagem, aparece no cartão vinho da casa.</span>
            </span>
          </div>
          <EscolherFoto
            aberto={escolhendoImagem}
            titulo="Imagem da promoção"
            formato="banner"
            atual={imagemAtual}
            onClose={() => setEscolhendoImagem(false)}
            onEscolher={async (base64, dataUrl) => setImagem({ base64, dataUrl })}
            onTirar={async () => setImagem('tirar')}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <SelectField
            label="Ao tocar no cardápio, levar para"
            value={linkTipo}
            onChange={(e) => {
              setLinkTipo(e.target.value as typeof linkTipo);
              setLinkId('');
            }}
            options={[
              { value: 'padrao', label: alvos.length > 1 ? 'O primeiro produto da promoção' : 'O produto da promoção' },
              { value: 'produto', label: 'Outro produto' },
              { value: 'categoria', label: 'Uma categoria' },
              { value: 'nenhum', label: 'Nada, só o aviso' },
            ]}
          />
          {linkTipo === 'produto' && <BuscaProduto label="Produto" value={linkId} onEscolher={setLinkId} options={[{ value: '', label: 'Escolha' }, ...produtosDoLink]} />}
          {linkTipo === 'categoria' && (
            <SelectField label="Categoria" value={linkId} onChange={(e) => setLinkId(e.target.value)} options={[{ value: '', label: 'Escolha' }, ...catalogo.categorias.map((c) => ({ value: c.id, label: c.nome }))]} />
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Quando vale</span>
          <Segmented<'datas' | 'dias'>
            label="Quando vale"
            value={quando}
            onChange={setQuando}
            options={[
              { value: 'datas', label: 'Por datas' },
              { value: 'dias', label: 'Dias da semana' },
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {porDias ? (
            <div role="group" aria-label="Dias da semana" className="col-span-2 flex flex-col gap-1.5">
              <div className="flex flex-wrap gap-1.5">
                {DIAS_SEMANA.map((nome, i) => {
                  const on = dias.includes(i);
                  return (
                    <button
                      key={nome}
                      type="button"
                      aria-pressed={on}
                      title={nome}
                      onClick={() => setDias(on ? dias.filter((d) => d !== i) : [...dias, i])}
                      className={cx(
                        'h-10 min-w-[52px] rounded-full border px-3 text-14',
                        on ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink hover:bg-hover',
                      )}
                    >
                      {nome.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
              <span className="text-13 text-support">{dias.length > 0 ? `${diasDaSemana(dias)}, toda semana, sem data final. Para parar, pause ou encerre.` : 'Toque nos dias em que a promoção vale.'}</span>
            </div>
          ) : (
            <>
              <DateField label="Começa em" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              <DateField
                label={
                  <>
                    Termina em <span className="font-normal text-meta">(opcional)</span>
                  </>
                }
                value={fim}
                hint="Em branco, sem data final."
                onChange={(e) => setFim(e.target.value)}
              />
            </>
          )}
          <TextField label="Das (opcional)" type="time" value={horaInicio} onClick={abrirRelogio} onChange={(e) => setHoraInicio(e.target.value)} />
          <TextField label="Até" type="time" value={horaFim} onClick={abrirRelogio} onChange={(e) => setHoraFim(e.target.value)} />
        </div>
        <div role="group" aria-label="Canais" className="flex flex-col gap-1">
          <span className="text-14 font-semibold">Vale em</span>
          <div className="flex flex-wrap gap-x-4">
            {CANAIS.map((c) => (
              <Checkbox key={c.id} checked={canais.includes(c.id)} onChange={(on) => setCanais(on ? [...canais, c.id] : canais.filter((x) => x !== c.id))}>
                {c.label}
              </Checkbox>
            ))}
          </div>
        </div>
        {error && (
          <span role="alert" className="text-13 font-medium text-bad-ink">
            {error}
          </span>
        )}
      </div>

      <div className="flex flex-[0_0_248px] flex-col gap-2 max-sm:flex-1 sm:sticky sm:top-0 sm:self-start">
        <span className="text-13 font-semibold text-meta">Prévia no celular do cliente</span>
        <div aria-hidden className="flex flex-col gap-2 rounded-[28px] border-[6px] border-ink bg-bg p-3">
          <Logo width={96} />
          {imagemAtual ? (
            <img src={enderecoDaFoto(imagemAtual)} alt="" className="aspect-[2/1] w-full rounded-14 object-cover" />
          ) : (
          <div className="flex flex-col gap-[3px] rounded-14 bg-wine p-3 text-white">
            <span className="text-11 font-semibold text-gold-light">{porDias ? (dias.length > 0 ? diasDaSemana(dias) : 'Promoção') : isValidDate(inicio) ? `A partir de ${dataCurta(dataISO(inicio))}` : 'Promoção'}</span>
            <strong className="font-display text-16 leading-[1.2] font-semibold">{titulo || 'Texto do destaque'}</strong>
            {!divulgacao && cobertos.length <= 1 && <span className="text-11 text-[#F3D9DB]">Antes {brlCentavos(base)}</span>}
          </div>
          )}
          {!divulgacao && (
          <div className="flex items-center gap-2 border-b border-line-2 py-2">
            <span className="size-10 flex-none rounded-10 bg-gold-50" />
            <span className="flex flex-1 flex-col text-12">
              <strong className="font-semibold">{primeiroNome ?? 'Produto'}</strong>
              {alvos.length > 1 && <span className="text-meta">e mais {alvos.length - 1}</span>}
              <span>
                <strong>{brlCentavos(precoPromo ?? base)}</strong> <span className="text-meta line-through">{brlCentavos(base)}</span>
              </span>
            </span>
            <span className="max-w-[90px] truncate rounded-full bg-gold-50 px-1.5 py-0.5 text-[10px] font-bold text-gold-ink">{titulo || 'Promoção'}</span>
          </div>
          )}
        </div>
      </div>
      </div>
    </Modal>
  );
}
