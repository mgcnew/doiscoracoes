import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AvisoSairSemSalvar, Banner, Button, Card, Checkbox, DateField, ErrorState, Icon, IconButton, MoneyField, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { tem } from '@/domain/user';
import {
  CANAIS,
  DIAS,
  GRUPOS_SECOES,
  QUEM_ALTERA,
  SECOES,
  alterada,
  converter,
  faixaDaDistancia,
  quilometros,
  podeAlterar,
  rascunhoDe,
  type Configuracoes,
  type Rascunho,
  type Secao,
  type SecaoEditavel,
  type SecaoId,
} from '@/domain/configuracoes';
import { brl } from '@/lib/format';
import { copyText } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { AcessoRede } from './AcessoRede';
import { WhatsappConexao } from './WhatsappConexao';
import { UsuariosEPermissoes } from '../permissoes/PermissoesPage';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { BackupSecao } from './BackupSecao';
import { QrDasMesas } from './QrDasMesas';
import { MesaDesenho } from '../mesas/MesaDesenho';
import { FORMATO_PADRAO, type FormatoMesa } from '@/domain/pedidos';
import { imprimirCartoesQr } from '@/lib/imprimirQr';
import { EsteAparelho } from '@/components/layout/EsteAparelho';
import { ImpressorasWindows } from './ImpressorasWindows';

const EDITAVEIS: readonly SecaoId[] = ['restaurante', 'horarios', 'entrega', 'servico', 'cardapio', 'salao', 'caixa', 'pagamento', 'estoque'];
const ehEditavel = (s: SecaoId): s is SecaoEditavel => EDITAVEIS.includes(s);

/**
 * Configurações. Cada seção salva sozinha e diz quem pode alterá-la (D-06, CFG-001):
 * as sensíveis só os proprietários; as do dia a dia, também quem tem a permissão.
 * O que está sendo editado fica guardado ao trocar de seção, até salvar ou desfazer.
 */
export function ConfiguracoesPage() {
  const load = useCallback(() => services.configuracoes.get(), []);
  const res = useResource(load);
  if (res.status === 'loading')
    return <EsqueletoPagina formato="lista" titulo="Configurações" />;
  if (res.status === 'error')
    return (
      <Page>
        <ErrorState title="As configurações não carregaram" onRetry={res.reload} />
      </Page>
    );
  return <Configuracoes inicial={res.data} />;
}

function aplicar(c: Configuracoes, s: SecaoEditavel, valor: unknown): Configuracoes {
  return s === 'horarios' ? { ...c, ...(valor as Rascunho['horarios']) } : { ...c, [s]: valor };
}

const SALVAR: { [K in SecaoEditavel]: (v: never) => Promise<void> } = {
  restaurante: (v) => services.configuracoes.salvarRestaurante(v),
  horarios: (v) => services.configuracoes.salvarHorarios(v),
  entrega: (v) => services.configuracoes.salvarEntrega(v),
  servico: (v) => services.configuracoes.salvarServico(v),
  cardapio: (v) => services.configuracoes.salvarCardapio(v),
  salao: (v) => services.configuracoes.salvarSalao(v),
  caixa: (v) => services.configuracoes.salvarCaixa(v),
  pagamento: (v) => services.configuracoes.salvarPagamento(v),
  estoque: (v) => services.configuracoes.salvarEstoque(v),
};

function Configuracoes({ inicial }: { inicial: Configuracoes }) {
  const user = useUser();
  const toast = useToast();
  const quem = { proprietario: user.profile === 'proprietario', diaADia: tem(user, 'cfg_dia_a_dia') };
  const [params, setParams] = useSearchParams();
  // CFG-002: sem seção escolhida, o painel de cartões; com ela, a seção na largura toda.
  const atual = SECOES.find((s) => s.id === params.get('secao')) ?? null;
  const abas = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = abas.current;
    const ativa = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !ativa) return;
    const item = ativa.getBoundingClientRect();
    const faixa = nav.getBoundingClientRect();
    if (item.left < faixa.left || item.right > faixa.right) {
      nav.scrollLeft += item.left - faixa.left - (faixa.width - item.width) / 2;
    }
  }, [atual?.id]);
  const [salvo, setSalvo] = useState(inicial);
  const [r, setR] = useState(() => rascunhoDe(inicial));
  const [erros, setErros] = useState<Partial<Record<SecaoEditavel, string>>>({});
  const [salvando, setSalvando] = useState(false);

  const pendentes = EDITAVEIS.filter((s): s is SecaoEditavel => ehEditavel(s) && alterada(s, r, salvo));
  const temPendente = pendentes.length > 0;

  // Sair da página com alteração não salva: o navegador pergunta antes.
  useEffect(() => {
    if (!temPendente) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [temPendente]);

  // Do painel para a seção entra no histórico (o "voltar" do navegador volta ao painel); entre seções do grupo, não.
  const escolher = (id: SecaoId, trocar = false) => setParams({ secao: id }, { replace: trocar });
  const voltar = () => setParams({});
  const editar = <S extends SecaoEditavel>(s: S, valor: Rascunho[S]) => {
    setR((x) => ({ ...x, [s]: valor }));
    setErros((e) => ({ ...e, [s]: undefined }));
  };

  const salvar = async (s: SecaoEditavel) => {
    const c = converter(s, r);
    if (!c.ok) return setErros((e) => ({ ...e, [s]: c.erro }));
    setSalvando(true);
    try {
      await SALVAR[s](c.valor as never);
      const novo = aplicar(salvo, s, c.valor);
      setSalvo(novo);
      // Volta ao formato salvo (listas sem repetição, valores com centavos).
      setR((x) => ({ ...x, [s]: rascunhoDe(novo)[s] }));
      toast.show({ message: `${SECOES.find((x) => x.id === s)?.titulo ?? 'Seção'}: alterações salvas.`, actionLabel: 'Ok' });
    } catch (e) {
      setErros((x) => ({ ...x, [s]: e instanceof Error ? e.message : 'Não foi possível salvar.' }));
    } finally {
      setSalvando(false);
    }
  };

  const desfazer = (s: SecaoEditavel) => {
    setR((x) => ({ ...x, [s]: rascunhoDe(salvo)[s] }));
    setErros((e) => ({ ...e, [s]: undefined }));
  };

  const aviso = <AvisoSairSemSalvar ativo={temPendente} texto={`Há alterações não salvas em ${pendentes.map((x) => SECOES.find((y) => y.id === x)?.titulo ?? x).join(', ')}.`} />;

  if (!atual)
    return (
      <Page className="xl:px-9 xl:pb-10">
        <PageHeader title="Configurações" description="Regras que valem para todo o sistema. Escolha o que quer ver ou mudar; cada parte é salva separadamente." />
        {temPendente && (
          <Banner tone="warning" title="Alterações não salvas">
            {pendentes.map((x) => SECOES.find((y) => y.id === x)?.titulo ?? x).join(', ')}: abra e salve, ou desfaça.
          </Banner>
        )}
        <Painel quem={quem} pendentes={pendentes} onEscolher={(id) => escolher(id)} />
        {aviso}
      </Page>
    );

  const pode = podeAlterar(atual, quem);
  const editavel = ehEditavel(atual.id) ? atual.id : null;
  const grupo = GRUPOS_SECOES.find((g) => g.secoes.some((x) => x.id === atual.id));

  return (
    <Page className="xl:px-9 xl:pb-10">
      <div className="flex flex-col gap-2">
        <button type="button" onClick={voltar} className="tap -ml-2 flex min-h-11 items-center gap-1 self-start border-0 bg-transparent px-2 font-semibold text-wine">
          <Icon name="chevronEsquerda" size={20} />
          Configurações
        </button>
        {grupo && grupo.secoes.length > 1 && (
          <nav ref={abas} aria-label={`Seções de ${grupo.nome}`} className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
            {grupo.secoes.map((x) => (
              <ItemNavegacao key={x.id} s={x} compacto atual={atual.id} quem={quem} pendentes={pendentes} onEscolher={(id) => escolher(id, true)} />
            ))}
          </nav>
        )}
      </div>
      <div className="flex flex-col gap-4">

        {/* Usuários e permissões tem lista e ficha próprias: ocupa a área inteira, sem o cartão da seção. */}
        {atual.id === 'usuarios' && pode ? (
          <section aria-label="Usuários e permissões" className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
            <UsuariosEPermissoes />
          </section>
        ) : (
          <Card as="section" radius={18} aria-labelledby="secao-titulo" className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-col gap-1.5 border-b border-line-2 px-5 pt-5 pb-4 md:px-7 md:pt-6">
            <h2 id="secao-titulo" className="m-0 text-20 font-semibold text-balance">
              {atual.titulo}
            </h2>
            <p className="m-0 max-w-[62ch] text-14 text-body">{atual.resumo}</p>
            <span className="mt-1 flex items-center gap-1.5 text-13 text-meta">
              <Icon name={atual.quem === 'dia_a_dia' ? 'funcionarios' : atual.quem === 'proprietarios' ? 'cadeado' : 'info'} size={15} />
              {QUEM_ALTERA[atual.quem]}
            </span>
          </header>

          <div className="flex flex-col gap-5 px-5 py-5 md:px-7 md:py-6">
            {!pode && atual.quem !== 'ninguem' && (
              <Banner tone="info" title="Você pode consultar esta seção">
                {atual.quem === 'proprietarios' ? 'Só os proprietários alteram.' : 'Para alterar, peça a um proprietário a permissão "Alterar configurações do dia a dia".'}
              </Banner>
            )}
            <fieldset disabled={!pode} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
              <Conteudo secao={atual} pode={pode} r={r} salvo={salvo} editar={editar} />
            </fieldset>
          </div>

          {editavel && pode && (
            <Rodape
              alterada={pendentes.includes(editavel)}
              erro={erros[editavel]}
              salvando={salvando}
              onDesfazer={() => desfazer(editavel)}
              onSalvar={() => void salvar(editavel)}
            />
          )}
          </Card>
        )}
      </div>
      {aviso}
    </Page>
  );
}

/** CFG-002: três colunas de altura parecida (Vendas, o maior grupo, fica sozinho no meio). */
const COLUNAS = [['Restaurante', 'Dinheiro'], ['Vendas'], ['Equipe e acesso', 'Equipamentos', 'Dados']];

/**
 * CFG-002: o painel das configurações, um cartão por grupo, cada seção com o resumo. Marca a
 * seção com alteração não salva e a que é só consulta para quem entrou.
 */
function Painel({ quem, pendentes, onEscolher }: { quem: { proprietario: boolean; diaADia: boolean }; pendentes: SecaoEditavel[]; onEscolher: (id: SecaoId) => void }) {
  return (
    <nav aria-label="Seções das configurações" className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      {COLUNAS.map((coluna, n) => (
        <div
          key={n}
          className={cx('flex flex-col gap-4', n === 2 && 'md:col-span-2 md:grid md:grid-cols-3 xl:col-span-1 xl:flex')}
        >
          {GRUPOS_SECOES.filter((g) => coluna.includes(g.nome)).map((g) => (
        <Card key={g.nome} as="section" radius={18} aria-label={g.nome} className="flex flex-col p-2">
          <h2 className="m-0 px-3 pt-2.5 pb-1 text-13 font-semibold tracking-wide text-meta uppercase">{g.nome}</h2>
          {g.secoes.map((x) => {
            const pendente = (pendentes as SecaoId[]).includes(x.id);
            const bloqueada = x.quem !== 'ninguem' && !podeAlterar(x, quem);
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => onEscolher(x.id)}
                className="flex min-h-14 w-full items-center gap-3 rounded-12 border-0 bg-transparent px-3 py-2.5 text-left text-ink hover:bg-hover"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-15 font-semibold">
                    {x.titulo}
                    {pendente && (
                      <span className="flex items-center" title="Alterações não salvas">
                        <span aria-hidden className="size-2 rounded-full bg-gold" />
                        <span className="sr-only">, com alterações não salvas</span>
                      </span>
                    )}
                    {bloqueada && !pendente && (
                      <span className="flex items-center text-meta" title="Só consulta para você">
                        <Icon name="cadeado" size={14} />
                        <span className="sr-only">, só consulta</span>
                      </span>
                    )}
                  </span>
                  <span className="text-13 text-support">{x.resumo}</span>
                </span>
                <Icon name="chevronDireita" size={18} className="flex-none text-meta" />
              </button>
            );
          })}
        </Card>
          ))}
        </div>
      ))}
    </nav>
  );
}

function ItemNavegacao({
  s,
  compacto,
  atual,
  quem,
  pendentes,
  onEscolher,
}: {
  s: Secao;
  compacto?: boolean;
  atual: SecaoId;
  quem: { proprietario: boolean; diaADia: boolean };
  pendentes: SecaoEditavel[];
  onEscolher: (id: SecaoId) => void;
}) {
  const ativo = s.id === atual;
  const pendente = (pendentes as SecaoId[]).includes(s.id);
  const bloqueada = s.quem !== 'ninguem' && !podeAlterar(s, quem);
  return (
    <button
      type="button"
      aria-current={ativo ? 'page' : undefined}
      onClick={() => onEscolher(s.id)}
      className={cx(
        'flex min-h-11 items-center gap-2 rounded-10 border-0 text-left text-15 whitespace-nowrap',
        compacto ? 'flex-none px-3.5' : 'w-full px-3',
        ativo ? 'bg-wine-50 font-semibold text-wine' : 'bg-transparent font-medium text-ink-2 hover:bg-hover',
      )}
    >
      <span className="min-w-0 flex-1 truncate">{s.titulo}</span>
      {pendente && (
        <span className="flex items-center" title="Alterações não salvas">
          <span aria-hidden className="size-2 rounded-full bg-gold" />
          <span className="sr-only">, com alterações não salvas</span>
        </span>
      )}
      {bloqueada && !pendente && (
        <span className="flex items-center text-meta" title="Só consulta para você">
          <Icon name="cadeado" size={14} />
          <span className="sr-only">, só consulta</span>
        </span>
      )}
    </button>
  );
}

function Rodape({ alterada, erro, salvando, onDesfazer, onSalvar }: { alterada: boolean; erro?: string; salvando: boolean; onDesfazer: () => void; onSalvar: () => void }) {
  return (
    <footer className="sticky bottom-[84px] z-10 flex flex-wrap md:bottom-0 items-center gap-3 rounded-b-18 border-t border-line-2 bg-surface px-5 py-3.5 md:px-7">
      <span role="status" className={cx('flex min-w-0 flex-1 items-center gap-2 text-14', erro ? 'font-semibold text-bad-ink' : alterada ? 'text-ink' : 'text-meta')}>
        {erro ? (
          <>
            <Icon name="alerta" size={17} />
            {erro}
          </>
        ) : alterada ? (
          <>
            <span aria-hidden className="size-2 flex-none rounded-full bg-gold" />
            Alterações não salvas
          </>
        ) : (
          <>
            <Icon name="ok" size={16} />
            Tudo salvo
          </>
        )}
      </span>
      <div className="flex gap-2">
        <Button variant="quiet" disabled={!alterada || salvando} onClick={onDesfazer}>
          Desfazer
        </Button>
        <Button variant="primary" className="px-5" disabled={!alterada} loading={salvando} onClick={onSalvar}>
          Salvar
        </Button>
      </div>
    </footer>
  );
}

const FORMATOS: Array<{ value: FormatoMesa['formato']; label: string }> = [
  { value: 'quadrada', label: 'Quadrada' },
  { value: 'redonda', label: 'Redonda' },
  { value: 'retangular', label: 'Retangular' },
];
const LUGARES: Array<{ value: string; label: string }> = [2, 4, 6, 8].map((n) => ({ value: String(n), label: `${n} lugares` }));

/**
 * MES-003: o desenho de cada mesa no mapa (formato e lugares). O padrão é quadrada de 4; só o que
 * foge dele é guardado. "Todas" muda as mesas de uma vez.
 */
function DesenhoDasMesas({ quantidade, formatos, onChange }: { quantidade: number; formatos: Record<string, FormatoMesa>; onChange: (f: Record<string, FormatoMesa>) => void }) {
  const [todas, setTodas] = useState<FormatoMesa>(FORMATO_PADRAO);
  const de = (n: number): FormatoMesa => formatos[String(n)] ?? FORMATO_PADRAO;
  const mudar = (n: number, f: FormatoMesa) => {
    const padrao = f.formato === FORMATO_PADRAO.formato && f.lugares === FORMATO_PADRAO.lugares;
    // Na ordem das mesas, para "Alterações não salvas" não acender só por mudar a ordem.
    const lista: Array<[string, FormatoMesa]> = [...Object.entries(formatos).filter(([k]) => k !== String(n)), ...(padrao ? [] : [[String(n), f] as [string, FormatoMesa]])];
    onChange(Object.fromEntries(lista.sort((x, y) => Number(x[0]) - Number(y[0]))));
  };
  const mesas = Array.from({ length: Math.min(200, Math.max(0, quantidade)) }, (_, i) => i + 1);
  return (
    <section aria-label="Desenho das mesas" className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-14 font-semibold">Desenho das mesas no mapa</span>
        <span className="text-13 text-support">O formato e os lugares de cada mesa, como ela aparece no mapa do salão.</span>
      </div>
      <div className="flex flex-wrap items-end gap-2 rounded-12 bg-subtle p-3">
        <SelectField label="Todas as mesas" value={todas.formato} onChange={(e) => setTodas({ ...todas, formato: e.target.value as FormatoMesa['formato'] })} options={FORMATOS} wrapperClassName="w-[160px]" />
        <SelectField label="Lugares" value={String(todas.lugares)} onChange={(e) => setTodas({ ...todas, lugares: Number(e.target.value) as FormatoMesa['lugares'] })} options={LUGARES} wrapperClassName="w-[140px]" />
        <Button onClick={() => onChange(todas.formato === FORMATO_PADRAO.formato && todas.lugares === FORMATO_PADRAO.lugares ? {} : Object.fromEntries(mesas.map((n) => [String(n), todas])))}>Aplicar a todas</Button>
      </div>
      <ul aria-label="Mesas" className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {mesas.map((n) => {
          const f = de(n);
          return (
            <li key={n} className="flex items-center gap-3 rounded-12 border border-line-2 px-3 py-2.5">
              <span className="flex w-[92px] flex-none flex-col items-center gap-0.5">
                <MesaDesenho n={n} estado="livre" formato={f} />
                <span className="text-12 font-semibold text-meta">Mesa {n}</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <SelectField label="Formato" aria-label={`Formato da mesa ${n}`} value={f.formato} onChange={(e) => mudar(n, { ...f, formato: e.target.value as FormatoMesa['formato'] })} options={FORMATOS} />
                <SelectField label="Lugares" aria-label={`Lugares da mesa ${n}`} value={String(f.lugares)} onChange={(e) => mudar(n, { ...f, lugares: Number(e.target.value) as FormatoMesa['lugares'] })} options={LUGARES} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Linha de uma opção liga-desliga: texto à esquerda, interruptor à direita. */
function Opcao({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-y border-line-3 py-3.5">
      <span className="flex flex-col gap-0.5">
        <strong className="font-semibold">{titulo}</strong>
        <span className="text-13 text-support">{texto}</span>
      </span>
      {children}
    </div>
  );
}

/** Lista de textos com remover e acrescentar (categorias, motivos de recusa). */
function ListaEditavel({ rotulo, itens, onChange, exemplo }: { rotulo: string; itens: string[]; onChange: (l: string[]) => void; exemplo: string }) {
  const [novo, setNovo] = useState('');
  const acrescentar = () => {
    const t = novo.trim();
    if (!t) return;
    if (!itens.some((i) => i.toLowerCase() === t.toLowerCase())) onChange([...itens, t]);
    setNovo('');
  };
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-14 font-semibold">{rotulo}</span>
      {itens.length === 0 && <p className="m-0 text-14 text-meta">Nenhum ainda.</p>}
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {itens.map((i) => (
          <li key={i} className="flex min-h-9 items-center gap-1 rounded-full bg-chip py-1 pr-1 pl-3 text-14">
            {i}
            <button
              type="button"
              aria-label={`Tirar ${i}`}
              onClick={() => onChange(itens.filter((x) => x !== i))}
              className="flex size-7 items-center justify-center rounded-full border-0 bg-transparent text-meta hover:bg-hover hover:text-ink disabled:hidden"
            >
              <Icon name="fechar" size={14} />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <TextField
          label={`Acrescentar a ${rotulo.toLowerCase()}`}
          value={novo}
          placeholder={exemplo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              acrescentar();
            }
          }}
          wrapperClassName="min-w-[200px] flex-1"
        />
        <Button icon="novo" disabled={!novo.trim()} onClick={acrescentar}>
          Acrescentar
        </Button>
      </div>
    </div>
  );
}

const grade = 'grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr))]';

type FaixaRascunho = Rascunho['entrega']['faixas'][number];
const textoKm = (km: number) => String(Math.round(km * 1000) / 1000).replace('.', ',');

/** EST-02: cada faixa vale de onde a anterior termina até o seu limite; a última é o limite de entrega. */
function FaixasEntrega({ faixas, mudar }: { faixas: FaixaRascunho[]; mudar: (faixas: FaixaRascunho[]) => void }) {
  const trocar = (i: number, p: Partial<FaixaRascunho>) => mudar(faixas.map((f, j) => (j === i ? { ...f, ...p } : f)));
  const acrescentar = () => {
    const ultima = faixas.at(-1);
    const km = ultima ? quilometros(ultima.ateKm) : 0;
    mudar([...faixas, { ateKm: km === null ? '' : textoKm(km + 0.5), taxa: ultima?.taxa ?? '' }]);
  };
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-14 font-semibold">Faixas de distância</span>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {faixas.map((f, i) => {
          const de = i === 0 ? 0 : quilometros(faixas[i - 1]?.ateKm ?? '');
          return (
            <li key={i} role="group" aria-label={`Faixa ${i + 1}`} className="flex flex-col gap-1.5 rounded-12 border border-line p-3">
              <span className="text-13 font-semibold text-meta">
                {i + 1}ª faixa{de !== null && ` · a partir de ${textoKm(de)} km`}
              </span>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                <TextField label="Até (km)" value={f.ateKm} inputMode="decimal" placeholder="Ex. 1,5" onChange={(e) => trocar(i, { ateKm: e.target.value })} />
                <MoneyField label="Taxa" value={f.taxa} onChange={(e) => trocar(i, { taxa: e.target.value })} />
                <IconButton icon="lixeira" label={`Tirar a ${i + 1}ª faixa`} disabled={faixas.length === 1} className="disabled:opacity-40" onClick={() => mudar(faixas.filter((_, j) => j !== i))} />
              </div>
            </li>
          );
        })}
      </ol>
      <div>
        <Button icon="novo" onClick={acrescentar}>Acrescentar faixa</Button>
      </div>
      <p className="m-0 text-13 text-meta">
        Use vírgula ou ponto para frações de km, como 1,5. A distância é a da rota de carro. Acima da última faixa fica fora da área: só a equipe libera, com motivo.
      </p>
    </div>
  );
}

function SimularEntrega({ r }: { r: Rascunho }) {
  const [texto, setTexto] = useState('2,3');
  const km = quilometros(texto);
  const regra = converter('entrega', r);
  const achada = regra.ok && km !== null ? faixaDaDistancia(km, regra.valor.faixas) : null;
  return (
    <div className="grid items-center gap-3 rounded-12 bg-subtle p-4 sm:grid-cols-[170px_1fr]">
      <TextField label="Simular distância (km)" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div aria-live="polite" className="text-14 text-body">
        {!regra.ok ? regra.erro
          : km === null ? 'Use uma distância como 2,3.'
          : !achada ? `Fora da área de entrega (vai até ${textoKm(regra.valor.faixas.at(-1)?.ateKm ?? 0)} km). Só a equipe libera, com motivo.`
          : <>
              <strong className="text-16 text-ink">{brl(achada.faixa.taxa)}</strong>
              <div>Faixa de {textoKm(achada.deKm)} a {textoKm(achada.faixa.ateKm)} km.</div>
            </>}
      </div>
    </div>
  );
}

function Conteudo({ secao, pode, r, salvo, editar }: { secao: Secao; pode: boolean; r: Rascunho; salvo: Configuracoes; editar: <S extends SecaoEditavel>(s: S, v: Rascunho[S]) => void }) {
  const toast = useToast();

  switch (secao.id) {
    case 'restaurante': {
      const v = r.restaurante;
      const set = (p: Partial<typeof v>) => editar('restaurante', { ...v, ...p });
      return (
        <div className={grade}>
          {/* UX-79: nome e endereço na largura toda, sem cortar o texto. */}
          <TextField label="Nome no cardápio e no cupom" value={v.nome} onChange={(e) => set({ nome: e.target.value })} wrapperClassName="col-span-full" />
          <TextField label="CNPJ" value={v.cnpj} onChange={(e) => set({ cnpj: e.target.value })} placeholder="00.000.000/0000-00" inputMode="numeric" />
          <TextField label="Telefone para clientes" value={v.telefone} onChange={(e) => set({ telefone: e.target.value })} type="tel" />
          <TextField label="Endereço" value={v.endereco} onChange={(e) => set({ endereco: e.target.value })} placeholder="Rua, número, bairro, cidade" wrapperClassName="col-span-full" />
        </div>
      );
    }

    case 'horarios': {
      const v = r.horarios;
      return (
        <>
          <div className="flex flex-col">
            {v.turnos.map((t, k) => (
              <div key={t.id} className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-line-3 py-4 first:pt-0">
                <span className="flex min-w-[180px] flex-1 flex-col gap-0.5 self-center">
                  <strong className="font-semibold">{t.titulo}</strong>
                  <span className="text-13 text-support">{t.destaque}</span>
                </span>
                {(['inicio', 'fim'] as const).map((campo) => (
                  <TextField
                    key={campo}
                    label={campo === 'inicio' ? 'Abre às' : 'Fecha às'}
                    value={t[campo]}
                    placeholder={campo === 'inicio' ? '18:00' : '23:30'}
                    inputMode="numeric"
                    wrapperClassName="w-[120px]"
                    onChange={(e) => editar('horarios', { ...v, turnos: v.turnos.map((x, j) => (j === k ? { ...x, [campo]: e.target.value } : x)) })}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-16 font-semibold">Dias da semana</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-14 md:min-w-[360px]">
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
                      <th scope="row" className="border-b border-line-3 px-2 py-1 text-left font-semibold">
                        {d}
                      </th>
                      {(['almoco', 'noite'] as const).map((k) => {
                        const on = v.horarios[d][k];
                        return (
                          <td key={k} className="border-b border-line-3 px-2 py-1">
                            <span className="flex min-h-11 items-center gap-2.5">
                              <Switch
                                checked={on}
                                label={`${k === 'almoco' ? 'Almoço' : 'Noite'} de ${d}`}
                                onChange={(nv) => editar('horarios', { ...v, horarios: { ...v.horarios, [d]: { ...v.horarios[d], [k]: nv } } })}
                              />
                              <span className={cx('text-14', on ? 'text-ok-ink' : 'text-meta')}>{on ? 'Aberto' : 'Fechado'}</span>
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="m-0 text-13 text-meta">O cardápio digital usa estes horários para aceitar pedidos e mostrar só os produtos do turno.</p>
          </div>
          <DatasEspeciais valor={v.especiais} onChange={(especiais) => editar('horarios', { ...v, especiais })} />
        </>
      );
    }

    case 'entrega': {
      const v = r.entrega;
      const set = (p: Partial<typeof v>) => editar('entrega', { ...v, ...p });
      return (
        <>
          <FaixasEntrega faixas={v.faixas} mudar={(faixas) => set({ faixas })} />
          <SimularEntrega r={r} />
          <TextField label="Endereço do restaurante (de onde a rota parte)" value={v.origem} placeholder="Rua, número, bairro, cidade" onChange={(e) => set({ origem: e.target.value })} />
          <TextField
            label="Cidades atendidas"
            value={v.cidades}
            placeholder="Ex.: sua cidade, cidade vizinha"
            hint="Separe por vírgula. O endereço com CEP de outra cidade não é aceito no cardápio, e a equipe só segue com a taxa e o motivo. Em branco, não há controle por cidade. A primeira já vem escrita no endereço."
            onChange={(e) => set({ cidades: e.target.value })}
          />
          <Banner tone={salvo.integracoes.rota ? 'success' : 'info'} title={salvo.integracoes.rota ? 'Cálculo pela rota ligado' : 'Cálculo pela rota desligado'}>
            {salvo.integracoes.rota
              ? 'A taxa sai do cálculo pelo Google. Se o cálculo falhar, a equipe informa a taxa e o motivo fica registrado.'
              : 'Falta a chave do Google Maps no servidor. Enquanto isso, a equipe informa a taxa em cada pedido.'}
          </Banner>
          <p className="m-0 text-13 text-meta">O entregador recebe a taxa calculada de cada entrega, mesmo com frete grátis para o cliente, e é pago à parte, no acerto.</p>
        </>
      );
    }

    case 'servico': {
      const v = r.servico;
      return (
        <>
          <TextField
            label="Percentual da taxa de serviço (%)"
            value={v.percentual}
            inputMode="decimal"
            wrapperClassName="max-w-[240px]"
            onChange={(e) => editar('servico', { ...v, percentual: e.target.value })}
          />
          <div className="flex flex-col gap-1">
            <span className="text-14 font-semibold">Cobrar nos canais</span>
            <div className="flex flex-wrap gap-x-6">
              {CANAIS.map((c) => (
                <Checkbox
                  key={c.id}
                  checked={v.canais.includes(c.id)}
                  onChange={(on) => editar('servico', { ...v, canais: on ? [...v.canais, c.id] : v.canais.filter((x) => x !== c.id) })}
                >
                  {c.label}
                </Checkbox>
              ))}
            </div>
          </div>
          <p className="m-0 text-13 text-meta">Vale para os pedidos novos. Na mesa, a taxa entra na conta e pode ser retirada no Receber pagamento, com motivo.</p>
        </>
      );
    }

    case 'cardapio': {
      const url = `${window.location.origin}/cardapio`;
      return (
        <>
          <Opcao titulo="Confirmar pedidos do cardápio antes de preparar" texto='O pedido entra como "Aguardando confirmação" para a equipe conferir.'>
            <Switch checked={r.cardapio.confirmarPedidos} onChange={(v) => editar('cardapio', { confirmarPedidos: v })} label="Confirmar pedidos do cardápio antes de preparar" />
          </Opcao>
          <div className="flex flex-col gap-2">
            <TextField label="Endereço do cardápio" value={url} readOnly hint="O definitivo depende do domínio no servidor." />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                icon="copiar"
                onClick={async () => {
                  const ok = await copyText(url);
                  toast.show({ message: ok ? 'Link do cardápio copiado.' : 'O navegador não permitiu copiar.', actionLabel: 'Ok' });
                }}
              >
                Copiar link
              </Button>
              <Button size="sm" icon="imprimir" onClick={() => imprimirCartoesQr([{ titulo: 'Cardápio', texto: 'Aponte a câmera do celular para ver o cardápio e pedir para entregar ou retirar.', endereco: url }])}>
                Imprimir QR do cardápio
              </Button>
            </div>
          </div>
          <Banner tone={salvo.integracoes.whatsapp ? 'success' : 'info'} title={salvo.integracoes.whatsapp ? 'Avisos pelo WhatsApp ligados' : 'Avisos pelo WhatsApp desligados'}>
            {salvo.integracoes.whatsapp
              ? 'Quem aceitar no cardápio recebe: confirmado, alterado, pronto para retirar, saiu para entrega, recusado ou cancelado. A conexão do número fica na seção WhatsApp.'
              : 'O WhatsApp ainda não foi instalado no servidor. Os avisos ficam registrados como não enviados.'}
          </Banner>
        </>
      );
    }

    case 'salao': {
      const v = r.salao;
      return (
        <>
          <TextField
            label="Mesas no mapa do salão"
            value={v.mesas}
            inputMode="numeric"
            wrapperClassName="max-w-[240px]"
            hint="Mesa com conta aberta não pode sair do mapa."
            onChange={(e) => editar('salao', { ...v, mesas: e.target.value })}
          />
          <DesenhoDasMesas quantidade={Number(v.mesas) || 0} formatos={v.formatos} onChange={(formatos) => editar('salao', { ...v, formatos })} />
          <ListaEditavel rotulo="Motivos de recusa" itens={v.motivosRecusa} exemplo="Sem entregador no momento" onChange={(l) => editar('salao', { ...v, motivosRecusa: l })} />
          <TextField
            label="Pedido atrasado na cozinha depois de (minutos)"
            value={v.atrasoCozinha}
            inputMode="numeric"
            wrapperClassName="max-w-[320px]"
            hint="A partir daí, o pedido em preparo fica destacado na tela da cozinha."
            onChange={(e) => editar('salao', { ...v, atrasoCozinha: e.target.value.replace(/\D/g, '').slice(0, 3) })}
          />
          <QrDasMesas />
        </>
      );
    }

    case 'caixa': {
      const v = r.caixa;
      return (
        <>
          <MoneyField
            label="Aviso para despesa paga pelo caixa"
            value={v.limiteDespesa}
            wrapperClassName="max-w-[280px]"
            hint="Acima disso o sistema só avisa e registra; não bloqueia."
            onChange={(e) => editar('caixa', { ...v, limiteDespesa: e.target.value })}
          />
          <ListaEditavel rotulo="Categorias de despesa" itens={v.categorias} exemplo="Gás de cozinha" onChange={(l) => editar('caixa', { ...v, categorias: l })} />
          <p className="m-0 text-13 text-meta">O fundo de troco não é fixo: quem abre o turno conta o dinheiro da gaveta.</p>
        </>
      );
    }

    case 'estoque': {
      const v = r.estoque;
      return (
        <>
          <Opcao titulo="Esconder do cardápio digital o que acabou" texto="Automático, pelo saldo contado: produto controlado no estoque e sem saldo aparece indisponível só no cardápio digital, e o pedido do cliente é recusado. A mesa e o balcão continuam vendendo, com aviso. Para ninguém vender, desligue o Disponível do produto em Produtos (ou toque em Acabou ao lançar).">
            <Switch checked={v.protecaoCardapio} onChange={(on) => editar('estoque', { ...v, protecaoCardapio: on })} label="Esconder do cardápio digital o que acabou" />
          </Opcao>
          <TextField label="Avisar da validade com quantos dias de antecedência" value={v.avisoValidade} inputMode="numeric" onChange={(e) => editar('estoque', { ...v, avisoValidade: e.target.value })} hint="O aviso aparece no Início e no Estoque. A venda não é bloqueada." wrapperClassName="max-w-[320px]" />
        </>
      );
    }

    case 'pagamento': {
      const v = r.pagamento;
      return (
        <>
          <ListaEditavel rotulo="Bandeiras de vale aceitas" itens={v.bandeirasVale} exemplo="Ex.: Ben" onChange={(l) => editar('pagamento', { bandeirasVale: l })} />
          <p className="m-0 text-13 text-meta">
            No caixa e no salão, quem recebe em vale escolhe a bandeira; o entregador pode deixar sem. Cada bandeira pode ter taxa e prazo próprios em Financeiro → Maquininha; sem eles, vale a taxa geral do vale.
          </p>
          <div className="flex flex-col gap-2 border-t border-line-2 pt-4">
            <h3 className="m-0 text-16 font-semibold">Para onde vai cada meio</h3>
            <dl className="m-0 grid gap-x-6 gap-y-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr))]">
              {[
                ['Dinheiro', 'Gaveta do caixa do turno, ou fica com o entregador até o acerto.'],
                ['Pix', 'Conta marcada como "cai o Pix dos clientes".'],
                ['Cartão, vale e Pix na maquininha', 'Conta da maquininha, até a conciliação do repasse.'],
              ].map(([meio, destino]) => (
                <div key={meio} className="flex flex-col gap-0.5">
                  <dt className="text-13 font-semibold text-meta">{meio}</dt>
                  <dd className="m-0 text-14 text-body">{destino}</dd>
                </div>
              ))}
            </dl>
            <Link to="/financeiro" className="tap self-start text-14 font-semibold no-underline">
              Ver as contas em Financeiro
            </Link>
          </div>
        </>
      );
    }

    case 'impressao':
      return (
        <>
          <ImpressorasWindows />
          <div className="flex flex-wrap items-center gap-3">
            <Icon name="imprimir" size={22} />
            <span className="flex min-w-[180px] flex-1 flex-col">
              <strong className="font-semibold">Fila automática</strong>
              <span className="text-13 text-support">Para imprimir comandas e cupons de delivery automaticamente, ative a fila em um único computador e deixe a tela da impressora aberta.</span>
            </span>
            <Link to="/impressao" className="tap text-14 font-semibold no-underline">
              Abrir a tela da impressora
            </Link>
          </div>
        </>
      );

    case 'aparelho':
      return <EsteAparelho />;

    case 'usuarios':
      return <p className="m-0 text-14 text-body">Cadastrar pessoas, mudar perfil e permissões e redefinir códigos de acesso ficam com os proprietários.</p>;

    case 'acesso':
      return pode ? <AcessoRede /> : <p className="m-0 text-14 text-body">Os aparelhos do restaurante e a regra da rede ficam com os proprietários.</p>;

    case 'whatsapp':
      return pode ? <WhatsappConexao /> : <p className="m-0 text-14 text-body">Conectar o WhatsApp do restaurante fica com os proprietários.</p>;

    case 'backup':
      return pode ? <BackupSecao /> : <p className="m-0 text-14 text-body">Backup e restauração ficam com os proprietários.</p>;
  }
}

type DataEspecial = Rascunho['horarios']['especiais'][number];

/**
 * C-Q16.1 (decisão de 03/12/2026): feriados e datas especiais valem no lugar da semana. Em cada
 * data, fechado o dia todo ou só alguns turnos, com os horários normais deles.
 */
function DatasEspeciais({ valor, onChange }: { valor: DataEspecial[]; onChange: (v: DataEspecial[]) => void }) {
  const mudar = (k: number, p: Partial<DataEspecial>) => onChange(valor.map((e, j) => (j === k ? { ...e, ...p } : e)));
  return (
    <div className="flex flex-col gap-2 border-t border-line-2 pt-4">
      <h3 className="m-0 text-16 font-semibold">Feriados e datas especiais</h3>
      <p className="m-0 text-13 text-meta">Na data, valem só os turnos marcados aqui; sem nenhum, o restaurante fica fechado. O cardápio digital avisa os clientes 7 dias antes.</p>
      {valor.length === 0 && <p className="m-0 text-14 text-meta">Nenhuma data cadastrada.</p>}
      {valor.map((e, k) => (
        <div key={k} className="flex flex-wrap items-end gap-x-4 gap-y-2.5 border-b border-line-3 py-3">
          <DateField label="Data" value={e.data} onChange={(ev) => mudar(k, { data: ev.target.value })} wrapperClassName="w-[170px]" />
          <TextField label="Motivo" value={e.motivo} placeholder="Ex.: Natal" onChange={(ev) => mudar(k, { motivo: ev.target.value })} wrapperClassName="min-w-[160px] flex-1" />
          <div role="group" aria-label={`Turnos abertos em ${e.data || 'esta data'}`} className="flex min-h-11 items-center gap-4">
            {(['almoco', 'noite'] as const).map((t) => (
              <Checkbox key={t} checked={e.turnos.includes(t)} onChange={(on) => mudar(k, { turnos: on ? [...e.turnos, t] : e.turnos.filter((x) => x !== t) })}>
                {t === 'almoco' ? 'Almoço' : 'Noite'}
              </Checkbox>
            ))}
            <span className={cx('text-13 font-semibold', e.turnos.length ? 'text-ok-ink' : 'text-bad-ink')}>{e.turnos.length ? 'Abre' : 'Fechado'}</span>
          </div>
          <IconButton icon="lixeira" label={`Tirar ${e.motivo || 'esta data'}`} onClick={() => onChange(valor.filter((_, j) => j !== k))} />
        </div>
      ))}
      <Button size="sm" icon="novo" className="self-start" onClick={() => onChange([...valor, { data: '', motivo: '', turnos: [] }])}>
        Adicionar data
      </Button>
    </div>
  );
}
