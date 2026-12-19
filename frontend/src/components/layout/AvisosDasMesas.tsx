import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appAndroid } from '@/lib/aparelho';
import { Link } from 'react-router';
import { Button, Icon, Modal, TextField, useToast } from '@/components/ui';
import { useUser } from '@/app/session';
import { tem, type StaffUser } from '@/domain/user';
import type { AvisosDasMesas as Avisos } from '@/domain/mesaQr';
import type { Mesa, Order } from '@/domain/pedidos';
import { contasPedidas, lancadosNovos, pedidosNovos, prontosNovos, recebeConta, recebePedidoNovo, type AvisoEquipe } from '@/domain/avisos';
import { useOrders } from '@/hooks/useOrders';
import { useCarregando } from '@/hooks/useLive';
import { avisosStore, lerVistos, marcarVisto } from '@/lib/avisosStore';
import { services } from '@/services';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { tocarAviso, type SomDoAviso } from '@/lib/som';

const SOM = 'dc.avisos.som';
const somLigado = () => {
  try {
    return localStorage.getItem(SOM) !== '0';
  } catch {
    return true;
  }
};
const ha = (iso: string) => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  return m === 0 ? 'agora' : `há ${m} min`;
};
const VAZIO: Avisos = { chamados: [], pedidos: [] };

/** AVI-001: o som dos avisos fixos repete até alguém tocar em "Vi"; o "pronto" some sozinho. */
const REPETIR_MS = 30_000;
const PRONTO_MS = 15_000;

/**
 * Central de avisos, em qualquer tela. MES-001: chamados e pedidos feitos pelo QR da mesa, para
 * garçons e caixa; o primeiro que toca em "Vou lá" (ou confirma o pedido) assume e o aviso some para
 * os outros. AVI-001: pedido novo do cardápio digital, pedido pronto e mesa pedindo a conta.
 */
type Controle = { folgas?: number; aberto: boolean; setAberto: (valor: boolean) => void; historico: () => void };
const abrirAutomaticamente = () => !appAndroid && window.matchMedia('(min-width: 768px)').matches;

export function AvisosDasMesas(controle: Controle) {
  const user = useUser();
  const atende = tem(user, 'ped_criar') || tem(user, 'cx_proprio');
  return atende ? <Painel {...controle} user={user} podeConfirmar={tem(user, 'ped_criar')} podeRecusar={tem(user, 'ped_cancel')} /> : null;
}

function Painel({ user, podeConfirmar, podeRecusar, aberto, setAberto, historico, folgas }: Controle & { user: StaffUser; podeConfirmar: boolean; podeRecusar: boolean }) {
  const toast = useToast();
  const orders = useOrders();
  const [avisos, setAvisos] = useState<Avisos>(VAZIO);
  const [mesas, setMesas] = useState<Mesa[]>([]);
  // Só depois da primeira leitura completa (pedidos e, para o caixa, as mesas) o que mudar conta como novo.
  const [mesasLidas, setMesasLidas] = useState(!recebeConta(user));
  const pedidosCarregando = useCarregando(services.pedidos);
  const pronto = mesasLidas && !pedidosCarregando;
  const [viNeste, setViNeste] = useState(lerVistos);
  const [prontos, setProntos] = useState<AvisoEquipe[]>([]);
  const etapas = useRef<Map<number, Order['stage']> | null>(null);
  const fixosConhecidos = useRef<Set<string> | null>(null);
  const [som, setSom] = useState(somLigado);
  const temporarios = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = temporarios.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [recusando, setRecusando] = useState<Avisos['pedidos'][number] | null>(null);
  const vistos = useRef<Set<string> | null>(null);

  const carregar = useCallback(async () => {
    // AVI-001 (c): o caixa acompanha as mesas que pediram a conta.
    if (recebeConta(user))
      void services.pedidos.mesas().then(
        (m) => {
          setMesas(m);
          setMesasLidas(true);
        },
        () => setMesasLidas(true),
      );
    try {
      const a = await services.mesaQr.avisos();
      const ids = [...a.chamados.map((c) => c.id), ...a.pedidos.map((p) => p.id)];
      // Na primeira leitura não toca: só o que chegar depois.
      const novos = vistos.current ? ids.filter((id) => !vistos.current?.has(id)) : [];
      vistos.current = new Set(ids);
      if (novos.length) {
        if (abrirAutomaticamente()) setAberto(true);
        // O som lido na hora: quem desligou em outra aba também fica em silêncio aqui.
        // AVI-003: o som do tipo mais urgente que chegou (garçom, conta, pedido).
        const chegaram = a.chamados.filter((c) => novos.includes(c.id));
        if (somLigado()) tocarAviso(chegaram.some((c) => c.tipo === 'garcom') ? 'garcom' : chegaram.some((c) => c.tipo === 'conta') ? 'conta' : 'pedido');
      }
      setAvisos(a);
    } catch {
      // Sem conexão: fica o que está na tela.
    }
  }, [user, setAberto]);

  // AVI-001 (b): pedido que ficou pronto com a tela aberta; toca uma vez e some em 15 segundos.
  useEffect(() => {
    if (!pronto) return;
    const prontosAgora = prontosNovos(etapas.current, orders, user);
    // AVI-004: pedido de mesa lançado pelo garçom avisa o caixa do mesmo jeito: um toque e some.
    const lancados = lancadosNovos(etapas.current, orders, user);
    etapas.current = new Map(orders.map((o) => [o.id, o.stage]));
    const novos = [...prontosAgora, ...lancados];
    if (!novos.length) return;
    novos.forEach((a) => avisosStore.registrar(a));
    setProntos((p) => [...novos, ...p]);
    if (abrirAutomaticamente()) setAberto(true);
    if (somLigado()) tocarAviso(prontosAgora.length ? 'pronto' : 'pedido');
    const t = setTimeout(() => {
      temporarios.current.delete(t);
      setProntos(p => p.filter(x => !novos.includes(x)));
    }, PRONTO_MS);
    temporarios.current.add(t);
  }, [orders, user, pronto, setAberto]);

  // AVI-001 (a) e (c): fixos até "Vi" neste aparelho; somem para todos quando o pedido sai da espera ou a conta é recebida.
  const chamados = avisos.chamados;
  const fixos = useMemo(() => {
    const doQr = chamados.filter((c) => c.tipo === 'conta').map((c) => c.mesa);
    return [...(recebePedidoNovo(user) ? pedidosNovos(orders) : []), ...(recebeConta(user) ? contasPedidas(mesas, doQr) : [])].filter((a) => !viNeste[a.id]);
  }, [orders, mesas, viNeste, user, chamados]);

  // Som quando aparece um fixo novo (não na primeira leitura) e, enquanto houver algum, a cada 30 segundos.
  useEffect(() => {
    if (!pronto) return;
    const ids = new Set(fixos.map((a) => a.id));
    const chegaram = fixosConhecidos.current ? fixos.filter((a) => !fixosConhecidos.current?.has(a.id)) : [];
    fixosConhecidos.current = ids;
    fixos.forEach((a) => avisosStore.registrar(a));
    if (chegaram.length) {
      if (abrirAutomaticamente()) queueMicrotask(() => setAberto(true));
      if (somLigado()) tocarAviso(chegaram.some((a) => a.tipo === 'conta') ? 'conta' : 'pedido');
    }
  }, [fixos, pronto, setAberto]);
  // AVI-003: enquanto houver aviso esperando, repete a cada 30 s o som do mais urgente.
  const garcons = chamados.filter((c) => c.tipo === 'garcom').length;
  const somQueRepete: SomDoAviso | null = garcons ? 'garcom' : fixos.some((a) => a.tipo === 'conta') ? 'conta' : fixos.length ? 'pedido' : null;
  useEffect(() => {
    if (!somQueRepete) return;
    const t = setInterval(() => somLigado() && tocarAviso(somQueRepete), REPETIR_MS);
    return () => clearInterval(t);
  }, [somQueRepete]);

  const vi = (id: string) => {
    marcarVisto(id);
    setViNeste(lerVistos());
  };

  // Os avisos chegam pelo mesmo fluxo ao vivo dos pedidos (D-08); a cada 20 s, por garantia.
  useEffect(() => {
    let agendado: ReturnType<typeof setTimeout> | null = null;
    const pedir = () => {
      if (agendado) return;
      agendado = setTimeout(() => {
        agendado = null;
        void carregar();
      }, 300);
    };
    const parar = services.pedidos.subscribe(pedir);
    pedir();
    const t = setInterval(pedir, 20_000);
    return () => {
      parar();
      clearInterval(t);
      if (agendado) clearTimeout(agendado);
    };
  }, [carregar]);

  const agir = async (id: string, f: () => Promise<void>, ok: string) => {
    setOcupado(id);
    try {
      await f();
      toast.show({ message: ok });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível. Tente de novo.' });
    } finally {
      setOcupado(null);
      await carregar();
    }
  };

  const alternarSom = () => {
    const v = !som;
    setSom(v);
    try {
      localStorage.setItem(SOM, v ? '1' : '0');
    } catch {
      // Sem armazenamento: vale até recarregar.
    }
    if (v) tocarAviso();
  };

  const pendentes = avisos.chamados.length + avisos.pedidos.length + fixos.length;
  const total = pendentes + prontos.length;
  useEffect(() => {
    avisosStore.definirPendentes(total);
    if (!total) setAberto(false);
  }, [total, setAberto]);
  useEffect(() => () => avisosStore.definirPendentes(0), []);
  useEffect(() => {
    if (!aberto || recusando) return;
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aberto, recusando, setAberto]);
  if (!total || !aberto) return null;

  return (
    <>
      <section
        aria-label="Avisos"
        aria-live="polite"
        className="fixed inset-x-2 top-14 z-40 flex max-h-[min(70dvh,calc(100dvh-160px))] flex-col overflow-hidden rounded-18 border border-line bg-surface shadow-pop md:inset-x-auto md:top-4 md:right-5 md:w-[380px]"
      >
        <header className="flex shrink-0 items-center gap-2 bg-wine px-3 py-2 text-white">

          <strong className="flex-1 text-15 font-semibold">
            {total} {total === 1 ? 'aviso' : 'avisos'}
          </strong>
          <button type="button" onClick={alternarSom} aria-pressed={som} title={som ? 'Som ligado: tocar para silenciar' : 'Som desligado: tocar para ligar'} className="h-11 rounded-10 border-0 bg-white/15 px-2.5 text-13 font-semibold text-white hover:bg-white/25">
            {som ? 'Som ligado' : 'Sem som'}
          </button>
          <button type="button" onClick={() => setAberto(false)} aria-label="Recolher avisos" className="flex size-11 items-center justify-center rounded-10 border-0 bg-white/15 text-white hover:bg-white/25">
            <Icon name="fechar" size={18} />
          </button>
        </header>
        {aberto && (
          <ul className="m-0 flex list-none flex-col overflow-y-auto p-0">
            {[...fixos, ...prontos].map((a) => (
              <li key={a.id} className="flex items-center gap-3 border-b border-line-3 px-3.5 py-3 last:border-b-0">
                <span className={cx('flex size-11 flex-none items-center justify-center rounded-12', a.tipo === 'conta' ? 'bg-gold-50 text-gold-ink' : a.tipo === 'pronto' ? 'bg-ok-bg text-ok-ink' : 'bg-info-bg text-info-ink')}>
                  <Icon name={a.tipo === 'conta' ? 'dinheiro' : a.tipo === 'pronto' ? 'ok' : 'pedidos'} size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="text-15 font-semibold">{a.titulo}</strong>
                  <span className="text-13 text-meta">{a.detalhe}</span>
                </span>
                <span className="flex flex-none flex-col gap-1.5">
                  <Link to={a.para} onClick={() => { setAberto(false); if (!a.fixo) setProntos(p => p.filter(x => x.id !== a.id)); }} className="text-14 font-semibold no-underline">
                    Abrir
                  </Link>
                  {a.fixo ? (
                    <Button size="sm" onClick={() => vi(a.id)}>
                      Vi
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
            {avisos.chamados.map((c) => (
              <li key={c.id} className="flex items-center gap-3 border-b border-line-3 px-3.5 py-3 last:border-b-0">
                <span className={cx('flex size-11 flex-none items-center justify-center rounded-12 text-17 font-bold', c.tipo === 'conta' ? 'bg-gold-50 text-gold-ink' : 'bg-wine-50 text-wine')}>{c.mesa}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="text-15 font-semibold">{c.tipo === 'conta' ? `Mesa ${c.mesa} pediu a conta` : `Mesa ${c.mesa} chamou o garçom`}</strong>
                  <span className="text-13 text-meta">{ha(c.criadoEm)}</span>
                </span>
                <Button size="sm" variant="primary" loading={ocupado === c.id} onClick={() => void agir(c.id, () => services.mesaQr.atender(c.id), `Mesa ${c.mesa}: você assumiu.`)}>
                  Vou lá
                </Button>
              </li>
            ))}
            {avisos.pedidos.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-b border-line-3 px-3.5 py-3 last:border-b-0">
                <span className="flex items-center gap-3">
                  <span className="flex size-11 flex-none items-center justify-center rounded-12 bg-info-bg text-17 font-bold text-info-ink">{p.mesa}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <strong className="text-15 font-semibold">Mesa {p.mesa} pediu pelo QR</strong>
                    <span className="text-13 text-meta">
                      #{p.numero}, {brl(p.total)}, {ha(p.criadoEm)}
                    </span>
                  </span>
                </span>
                <ul className="m-0 flex list-none flex-col gap-0.5 rounded-12 bg-bg px-3 py-2 text-14">
                  {p.itens.map((i, idx) => (
                    <li key={idx}>
                      <strong>{i.quantidade}×</strong> {i.descricao}
                      {i.observacao && <span className="block text-13 text-support">{i.observacao}</span>}
                    </li>
                  ))}
                  {p.observacao && <li className="text-13 text-support">Obs.: {p.observacao}</li>}
                </ul>
                {podeConfirmar && (
                  <span className="flex gap-2">
                    <Button size="sm" variant="primary" className="flex-1" loading={ocupado === p.id} onClick={() => void agir(p.id, () => services.pedidos.update(p.numero, { stage: 'preparo' }), `Pedido #${p.numero} confirmado e enviado para a cozinha.`)}>
                      Confirmar
                    </Button>
                    {podeRecusar && (
                      <Button size="sm" disabled={ocupado === p.id} onClick={() => setRecusando(p)}>
                        Recusar
                      </Button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={historico} className="min-h-11 shrink-0 border-0 border-t border-line bg-surface text-14 font-semibold text-wine hover:bg-hover">
          {folgas ? `De folga hoje (${folgas}) · ` : ''}Histórico e outros avisos
        </button>
      </section>
      {recusando && (
        <Recusar
          pedido={recusando}
          onClose={() => setRecusando(null)}
          onRecusar={(motivo) => {
            const p = recusando;
            setRecusando(null);
            void agir(p.id, () => services.pedidos.refuse(p.numero, motivo), `Pedido #${p.numero} recusado. O cliente vê o aviso no celular.`);
          }}
        />
      )}
    </>
  );
}

function Recusar({ pedido, onClose, onRecusar }: { pedido: Avisos['pedidos'][number]; onClose: () => void; onRecusar: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState('');
  const RAPIDOS = ['Ninguém na mesa pediu', 'Já foi pedido ao garçom', 'Produto acabou'];
  return (
    <Modal
      open
      onClose={onClose}
      variant="dialog"
      width={440}
      title={`Recusar o pedido da mesa ${pedido.mesa}?`}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="danger" disabled={!motivo.trim()} onClick={() => onRecusar(motivo.trim())}>
            Recusar
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        {RAPIDOS.map((r) => (
          <button key={r} type="button" aria-pressed={motivo === r} onClick={() => setMotivo(r)} className={cx('h-9 rounded-full border px-3.5 text-14', motivo === r ? 'border-ink bg-ink font-semibold text-white' : 'border-line bg-surface text-ink hover:bg-hover')}>
            {r}
          </button>
        ))}
      </div>
      <TextField label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} hint="O cliente vê que o pedido não foi aceito." />
    </Modal>
  );
}
