import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Button, ErrorState, Icon, LoadingRows, Segmented, Stepper, TextArea } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { services } from '@/services';
import { useResource } from '@/hooks/useResource';
import { chaveDoItem, descricaoDoItem, precoDoItem, type Acompanhamento, type ItemCarrinho } from '@/domain/cardapio';
import type { ContaDaMesa, MesaDoCliente } from '@/domain/mesaQr';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { AvisoDatas, CartaoProduto, grupos } from '@/features/cardapio/CardapioClientePage';
import { MontarNoCardapio, type GrupoDoCardapio } from '@/features/cardapio/MontarNoCardapio';
import { useTitulo } from '@/hooks/useTitulo';

type Aba = 'cardapio' | 'carrinho' | 'conta';

const novaChave = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `m-${Date.now()}-${Math.random().toString(36).slice(2)}-mesa`);

/** Os pedidos que este celular mandou nesta mesa, para acompanhar (só no aparelho). */
const chaveDosEnviados = (codigo: string) => `dc.mesa.${codigo}.enviados`;
function lerEnviados(codigo: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(chaveDosEnviados(codigo)) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-10) : [];
  } catch {
    return [];
  }
}
function guardarEnviados(codigo: string, chaves: string[]) {
  try {
    localStorage.setItem(chaveDosEnviados(codigo), JSON.stringify(chaves.slice(-10)));
  } catch {
    // Sem armazenamento (aba anônima): o acompanhamento vale só enquanto a página estiver aberta.
  }
}

/**
 * MES-001: o que abre ao escanear o QR da mesa. O cliente pede (a equipe confirma), chama o
 * garçom, pede a conta, vê a conta e simula a divisão. Coluna de celular, como o cardápio.
 */
export function MesaClientePage() {
  useTitulo('Cardápio da mesa');
  const { codigo = '' } = useParams();
  const load = useCallback(() => services.mesaQr.abrir(codigo), [codigo]);
  const res = useResource(load);
  if (res.status === 'ready') return <MesaCliente codigo={codigo} inicial={res.data} />;
  return (
    <div className="flex min-h-dvh justify-center bg-bg px-4 py-8">
      <div className="w-full max-w-[480px]">
        {res.status === 'loading' ? (
          <LoadingRows label="Abrindo a mesa" />
        ) : (
          <ErrorState title="Não encontramos esta mesa" onRetry={res.reload}>
            Escaneie de novo o QR que está na mesa, ou chame o garçom.
          </ErrorState>
        )}
      </div>
    </div>
  );
}

function MesaCliente({ codigo, inicial }: { codigo: string; inicial: MesaDoCliente }) {
  const [mesa, setMesa] = useState(inicial);
  const [aba, setAba] = useState<Aba>('cardapio');
  const [cat, setCat] = useState(inicial.categorias[0]?.id ?? '');
  const [cart, setCart] = useState<ItemCarrinho[]>([]);
  const [montando, setMontando] = useState<{ grupo: GrupoDoCardapio; inicial?: ItemCarrinho; chave?: string } | null>(null);
  const [obs, setObs] = useState('');
  const [chave, setChave] = useState(novaChave);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviados, setEnviados] = useState<Acompanhamento[]>([]);
  const [chamando, setChamando] = useState<null | 'garcom' | 'conta'>(null);

  const { produtos, categorias, aberto, chamados } = mesa;
  const byId = (id: string) => produtos.find((p) => p.id === id);
  const count = cart.reduce((s, c) => s + c.q, 0);
  const complementos = mesa.complementos;
  const precoDe = (c: ItemCarrinho) => precoDoItem(produtos, complementos, c);
  const sub = cart.reduce((s, c) => s + precoDe(c) * c.q, 0);
  // CAR-003: o mesmo carrinho do cardápio do cliente (itens iguais somam; Alterar troca a linha).
  const juntar = (item: ItemCarrinho, trocar?: string) =>
    setCart((c) => {
      const resto = trocar ? c.filter((x) => chaveDoItem(x) !== trocar) : c;
      const igual = resto.find((x) => chaveDoItem(x) === chaveDoItem(item));
      return igual ? resto.map((x) => (x === igual ? { ...x, q: Math.min(20, x.q + item.q) } : x)) : [...resto, item];
    });
  const add = (id: string) => juntar({ id, complementos: [], obs: '', q: 1 });
  const menos = (id: string) =>
    setCart((c) => {
      const alvo = c.find((x) => x.id === id && !x.obs && !x.complementos.length && !x.segundo) ?? [...c].reverse().find((x) => x.id === id);
      return c.flatMap((x) => (x !== alvo ? [x] : x.q > 1 ? [{ ...x, q: x.q - 1 }] : []));
    });
  const qtdDe = (id: string) => cart.reduce((t, x) => t + (x.id === id ? x.q : 0), 0);
  const grupoDe = (id: string) => {
    const p = byId(id);
    return p ? grupos(produtos.filter((x) => x.cat === p.cat)).find((g) => g.id === (p.grupo ?? p.id)) : undefined;
  };

  // Conta, chamados e os pedidos deste celular se atualizam sozinhos enquanto a página está aberta.
  const atualizar = useCallback(async () => {
    try {
      const [m, ...acomp] = await Promise.all([services.mesaQr.abrir(codigo), ...lerEnviados(codigo).map((k) => services.mesaQr.acompanhar(k).catch(() => null))]);
      setMesa(m);
      setEnviados(acomp.filter((a): a is Acompanhamento => !!a));
    } catch {
      // Sem conexão: fica o que está na tela até a próxima.
    }
  }, [codigo]);
  useEffect(() => {
    // A primeira leitura traz os pedidos deste celular; depois, a cada 15 s.
    const primeira = setTimeout(() => void atualizar(), 0);
    const t = setInterval(() => void atualizar(), 15_000);
    return () => {
      clearTimeout(primeira);
      clearInterval(t);
    };
  }, [atualizar]);

  const enviar = async () => {
    if (!cart.length || enviando) return;
    setEnviando(true);
    setErro('');
    try {
      await services.mesaQr.pedir(codigo, { chave, observacao: obs, itens: cart.map((c) => ({ ...c, nome: descricaoDoItem(produtos, complementos, c), preco: precoDe(c) })) });
      guardarEnviados(codigo, [...lerEnviados(codigo).filter((k) => k !== chave), chave]);
      setCart([]);
      setObs('');
      setChave(novaChave());
      setAba('cardapio');
      setAviso('Pedido enviado. O garçom vai confirmar em instantes.');
      await atualizar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar. Tente de novo ou chame o garçom.');
    } finally {
      setEnviando(false);
    }
  };

  const chamar = async (tipo: 'garcom' | 'conta') => {
    setChamando(tipo);
    try {
      const c = await services.mesaQr.chamar(codigo, tipo);
      setMesa((m) => ({ ...m, chamados: c }));
      setAviso(tipo === 'garcom' ? 'Pronto, o garçom foi avisado.' : 'Pronto, já avisamos que você quer a conta.');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Não foi possível avisar. Tente de novo.');
    } finally {
      setChamando(null);
    }
  };

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(''), 5_000);
    return () => clearTimeout(t);
  }, [aviso]);

  const recentes = enviados.filter((e) => e.etapa === 'aguardando' || e.etapa === 'recusado');

  return (
    <div className="flex min-h-dvh justify-center bg-bg md:py-8">
      <div className="relative flex w-full max-w-[480px] flex-col bg-bg md:min-h-[844px] md:overflow-hidden md:rounded-22 md:border md:border-line md:shadow-pop">
        <header className="flex items-center justify-between gap-2.5 px-4 pt-3.5 pb-1.5">
          <Logo width={120} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-14 font-bold text-white">Mesa {mesa.mesa}</span>
        </header>
        <div className="flex flex-col gap-2 px-4 pt-1.5 empty:hidden">
          <AvisoDatas avisos={mesa.avisos} />
          {!aberto && <p className="m-0 rounded-12 bg-chip px-3 py-2.5 text-14 text-body">O restaurante está fechado agora. Dá para ver o cardápio; para pedir, chame o garçom.</p>}
          {recentes.map((e) => (
            <p key={e.numero} role="status" className={cx('m-0 flex items-start gap-2 rounded-12 px-3 py-2.5 text-14', e.etapa === 'recusado' ? 'bg-bad-bg text-bad-ink' : 'bg-info-bg text-info-ink')}>
              <Icon name={e.etapa === 'recusado' ? 'alerta' : 'relogio'} size={18} className="mt-0.5 flex-none" />
              <span>
                <strong>Pedido #{e.numero}:</strong> {e.etapa === 'recusado' ? 'não foi aceito. Chame o garçom se precisar.' : 'esperando o garçom confirmar.'}
              </span>
            </p>
          ))}
        </div>

        <div className="px-4 pt-3">
          <Segmented<Aba>
            label="Mesa"
            value={aba === 'carrinho' ? 'cardapio' : aba}
            onChange={setAba}
            className="grid grid-cols-2 [&>button]:h-11 [&>button]:text-15"
            options={[
              { value: 'cardapio', label: 'Cardápio' },
              { value: 'conta', label: mesa.conta ? `Conta · ${brl(mesa.conta.total)}` : 'Conta' },
            ]}
          />
        </div>

        {aba === 'cardapio' && (
          <>
            <div role="group" aria-label="Categorias" className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-3 pb-1.5">
              {categorias.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === cat}
                  onClick={() => setCat(c.id)}
                  className={cx('h-10 flex-none rounded-full border px-4 text-14', c.id === cat ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface font-medium text-ink')}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col px-4 pt-1 pb-48">
              {grupos(produtos.filter((p) => p.cat === cat)).map((g) => (
                <CartaoProduto key={g.id} grupo={g} qtd={qtdDe} onMais={add} onMenos={menos} onAbrir={() => setMontando({ grupo: g })} podePedir={aberto} />
              ))}
            </div>
          </>
        )}

        {aba === 'carrinho' && (
          <div className="flex flex-col gap-4 px-4 pt-4 pb-48">
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Voltar ao cardápio" onClick={() => setAba('cardapio')} className="-ml-2 flex size-11 items-center justify-center border-0 bg-transparent text-ink">
                <Icon name="chevronEsquerda" size={22} />
              </button>
              <h1 className="m-0 font-display text-22 font-semibold">Seu pedido</h1>
            </div>
            <section className="rounded-16 border border-line bg-surface px-3.5 py-1">
              {cart.length === 0 && <p className="m-0 py-4 text-center text-14 text-meta">Nada escolhido ainda.</p>}
              {cart.map((c) => {
                const k = chaveDoItem(c);
                const nomeItem = descricaoDoItem(produtos, complementos, c);
                const g = grupoDe(c.id);
                return (
                  <div key={k} className="flex items-center gap-2.5 border-b border-line-3 py-2.5 last:border-b-0">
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
                    <Stepper label={nomeItem} size="sm" min={0} max={20} value={c.q} onChange={(q) => setCart(q === 0 ? cart.filter((x) => chaveDoItem(x) !== k) : cart.map((x) => (chaveDoItem(x) === k ? { ...x, q } : x)))} />
                  </div>
                );
              })}
            </section>
            <TextArea label="Observação para o pedido todo" value={obs} maxLength={300} rows={2} placeholder="Ex.: refrigerante bem gelado, sem cebola" onChange={(e) => setObs(e.target.value)} />
            <p className="m-0 text-14 text-body">O pedido vai para a conta da mesa {mesa.mesa}. O garçom confirma antes de ir para a cozinha.</p>
            {erro && (
              <span role="alert" className="text-14 font-semibold text-bad-ink">
                {erro}
              </span>
            )}
            <Button variant="primary" size="lg" loading={enviando} disabled={!cart.length} onClick={() => void enviar()}>
              Enviar pedido · {brl(sub)}
            </Button>
          </div>
        )}

        {aba === 'conta' && <Conta conta={mesa.conta} mesa={mesa.mesa} />}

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

        {aviso && (
          <div role="status" className="fixed inset-x-3 top-4 z-30 mx-auto flex max-w-[456px] items-center gap-2 rounded-14 bg-ink px-4 py-3 text-15 font-semibold text-white shadow-pop md:absolute">
            <Icon name="ok" size={18} className="flex-none text-gold-light" />
            {aviso}
          </div>
        )}

        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-[480px] flex-col gap-2 bg-gradient-to-t from-bg via-bg to-bg/0 px-3 pt-6 pb-4 md:absolute">
          {count > 0 && aba === 'cardapio' && (
            <button type="button" onClick={() => setAba('carrinho')} className="flex h-14 w-full items-center justify-between rounded-16 border-0 bg-wine px-4 text-white shadow-pop">
              <span className="flex items-center gap-2.5">
                <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-surface px-2 text-14 font-bold text-wine">{count}</span>
                <span className="font-semibold">Ver pedido</span>
              </span>
              <strong className="font-bold">{brl(sub)}</strong>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <BotaoChamado ativo={chamados.garcom} ocupado={chamando === 'garcom'} icone="sino" texto="Chamar garçom" feito="Garçom chamado" onClick={() => void chamar('garcom')} />
            <BotaoChamado ativo={chamados.conta} ocupado={chamando === 'conta'} icone="nota" texto="Pedir a conta" feito="Conta pedida" onClick={() => void chamar('conta')} />
          </div>
        </div>
      </div>
    </div>
  );
}

function BotaoChamado({ ativo, ocupado, icone, texto, feito, onClick }: { ativo: boolean; ocupado: boolean; icone: 'sino' | 'nota'; texto: string; feito: string; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={ativo || ocupado}
      onClick={onClick}
      className={cx(
        'flex h-12 items-center justify-center gap-2 rounded-14 border text-15 font-semibold',
        ativo ? 'border-ok-bg bg-ok-bg text-ok-ink' : 'border-line bg-surface text-ink shadow-pop',
      )}
    >
      <Icon name={ativo ? 'ok' : icone} size={18} />
      {ativo ? feito : texto}
    </button>
  );
}

/** MES-001 d, e: a conta da mesa e a divisão simulada (não muda nada no caixa). */
function Conta({ conta, mesa }: { conta: ContaDaMesa | null; mesa: number }) {
  const [modo, setModo] = useState<'igual' | 'consumo'>('igual');
  const [pessoas, setPessoas] = useState(2);
  const [meus, setMeus] = useState<Record<number, number>>({});
  if (!conta || (conta.itens.length === 0 && conta.aguardando.length === 0)) {
    return <p className="m-0 px-4 pt-8 pb-48 text-center text-15 text-body">A mesa {mesa} ainda não tem nada na conta.</p>;
  }
  const meuConsumo = conta.itens.reduce((t, i, idx) => t + (i.total / i.quantidade) * (meus[idx] ?? 0), 0);
  const minhaParte = meuConsumo * (1 + conta.servicoPercentual / 100);
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-48">
      <section aria-label="Conta" className="rounded-16 border border-line bg-surface px-3.5 py-2">
        {conta.itens.map((i, idx) => (
          <div key={idx} className="flex items-baseline gap-2 border-b border-line-3 py-2 text-15">
            <span className="w-7 flex-none text-meta tabular-nums">{i.quantidade}×</span>
            <span className="min-w-0 flex-1">{i.descricao}</span>
            <span className="tabular-nums">{brl(i.total)}</span>
          </div>
        ))}
        {conta.aguardando.length > 0 && (
          <div className="border-b border-line-3 py-2">
            <span className="text-13 font-semibold text-info-ink">Esperando o garçom confirmar (ainda fora da conta)</span>
            {conta.aguardando.map((i, idx) => (
              <div key={idx} className="flex items-baseline gap-2 py-1 text-14 text-meta">
                <span className="w-7 flex-none tabular-nums">{i.quantidade}×</span>
                <span className="min-w-0 flex-1">{i.descricao}</span>
                <span className="tabular-nums">{brl(i.total)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-1 py-2 text-15">
          <span className="flex justify-between text-body">
            <span>Consumo</span>
            <span className="tabular-nums">{brl(conta.produtos)}</span>
          </span>
          {conta.servico > 0 && (
            <span className="flex justify-between text-body">
              <span>Serviço ({String(conta.servicoPercentual).replace('.', ',')}%)</span>
              <span className="tabular-nums">{brl(conta.servico)}</span>
            </span>
          )}
          {conta.pago > 0 && (
            <span className="flex justify-between text-body">
              <span>Já pago</span>
              <span className="tabular-nums">− {brl(conta.pago)}</span>
            </span>
          )}
          <strong className="flex justify-between pt-1 text-18 font-bold">
            <span>{conta.pago > 0 ? 'Falta pagar' : 'Total'}</span>
            <span className="tabular-nums">{brl(conta.pago > 0 ? conta.falta : conta.total)}</span>
          </strong>
        </div>
      </section>

      <section aria-label="Simular a divisão" className="flex flex-col gap-3 rounded-16 border border-line bg-surface p-3.5">
        <div className="flex flex-col gap-0.5">
          <strong className="text-16 font-semibold">Simular a divisão</strong>
          <span className="text-13 text-support">Só uma conta para vocês. Na hora de pagar, é só dizer ao garçom.</span>
        </div>
        <Segmented<'igual' | 'consumo'>
          label="Como dividir"
          value={modo}
          onChange={setModo}
          className="grid grid-cols-2"
          options={[
            { value: 'igual', label: 'Partes iguais' },
            { value: 'consumo', label: 'O que eu consumi' },
          ]}
        />
        {modo === 'igual' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2.5 text-15">
              <Stepper label="pessoas" min={2} max={30} value={pessoas} onChange={setPessoas} /> pessoas
            </span>
            <strong className="text-20 font-bold tabular-nums">{brl(Math.ceil((conta.falta * 100) / pessoas) / 100)} cada</strong>
          </div>
        ) : (
          <>
            {conta.itens.map((i, idx) => (
              <div key={idx} className="flex items-center gap-2.5 text-15">
                <span className="min-w-0 flex-1">
                  {i.descricao}
                  <span className="block text-13 text-meta">{brl(i.total / i.quantidade)} cada</span>
                </span>
                <Stepper label={`seus de ${i.descricao}`} size="sm" min={0} max={i.quantidade} value={meus[idx] ?? 0} onChange={(v) => setMeus({ ...meus, [idx]: v })} />
              </div>
            ))}
            <strong className="flex justify-between border-t border-line-2 pt-2.5 text-18 font-bold">
              <span>Sua parte{conta.servicoPercentual > 0 ? ', com serviço' : ''}</span>
              <span className="tabular-nums">{brl(Math.round(minhaParte * 100) / 100)}</span>
            </strong>
          </>
        )}
      </section>
    </div>
  );
}
