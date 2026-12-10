import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink, Card, Icon, Modal, SearchField, TextField, useToast } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { services } from '@/services';
import { cx } from '@/lib/cx';
import { ClienteForm } from '../cadastros/ClienteForm';
import { useCarregando, useLive } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { tem } from '@/domain/user';
import { ClienteEditar } from './ClienteEditar';
import type { Customer } from '@/domain/clientes';
import { brlCentavos } from '@/lib/format';
import { combina } from '@/lib/busca';
import { ADESIVOS, DATAS, ehDeData, imagemDoTrofeu, TROFEUS, type Fidelidade } from '@/domain/fidelidade';

/** Clientes (artboard desktop 1440). A restrição completa só aparece para proprietários e gerentes. */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function ClientesPage() {
  const carregando = useCarregando(services.clientes);
  return carregando ? <EsqueletoPagina formato="lista" titulo="Clientes" /> : <ClientesPageConteudo />;
}

function ClientesPageConteudo() {
  const user = useUser();
  // Proprietários têm todas as permissões; "Ver restrições completas" também libera o crédito (CLI-001).
  const privileged = tem(user, 'cl_restr');
  // CLI-003: bloquear e desbloquear é só dos proprietários.
  const dono = user.profile === 'proprietario';
  const list = useLive(services.clientes);
  const [cur, setCur] = useState('luciana');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(false);
  const [maisCarregando, setMaisCarregando] = useState(false);
  const [editar, setEditar] = useState(false);
  // Desktop: a tabela abre a ficha do cliente na janela lateral.
  const [ficha, setFicha] = useState<string | null>(null);

  // A busca vai ao servidor depois de uma pausa na digitação (os clientes vêm em páginas de 50).
  const buscado = useRef('');
  useEffect(() => {
    // Ao abrir, a primeira página já veio com a tela; só busca quando o texto muda de verdade.
    if (q.trim() === buscado.current) return;
    const t = setTimeout(() => {
      buscado.current = q.trim();
      void services.clientes.buscar(q).catch(() => undefined);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const t = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const visible = list.filter((c) => !t || combina(c.nome, t) || (digits.length > 2 && c.tel.replace(/\D/g, '').includes(digits)));
  const c = list.find((x) => x.id === cur) ?? list[0];
  const aberto = ficha ? list.find((x) => x.id === ficha) : undefined;
  const carregarMais = async () => {
    setMaisCarregando(true);
    try {
      await services.clientes.carregarMais();
    } finally {
      setMaisCarregando(false);
    }
  };

  return (
    <Page className="xl:px-8 xl:pb-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="m-0 font-display text-24 font-semibold md:text-30">Clientes</h1>
        <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
          <SearchField label="Buscar cliente" placeholder="Nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} wrapperClassName="w-full sm:w-[320px]" />
          <Button icon="novo" onClick={() => setForm(true)}>
            Cadastrar cliente
          </Button>
        </div>
      </header>
      <Card as="section" aria-label="Clientes" className="hidden min-w-0 overflow-hidden md:block">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p className="m-0 text-15 text-body">{t ? `Nenhum cliente com "${q.trim()}".` : 'Nenhum cliente cadastrado ainda. Eles também entram sozinhos pelos pedidos de delivery e do cardápio digital.'}</p>
            <Button icon="novo" onClick={() => setForm(true)}>
              Cadastrar cliente
            </Button>
          </div>
        ) : (
          <table className="w-full border-collapse text-14">
            <thead>
              <tr>
                {['Cliente', 'Telefone', 'Endereço', 'Pedidos', 'Último pedido', 'Situação'].map((h, i) => (
                  <th key={h} scope="col" className={cx('border-b border-line-2 px-4 py-3 text-13 font-semibold text-meta', i === 3 ? 'text-right' : 'text-left', (i === 2 || i === 4) && 'max-lg:hidden')}>
                    {h}
                  </th>
                ))}
                <th scope="col" className="relative w-12 border-b border-line-2">
                  <span className="sr-only">Abrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((x) => {
                const ultimo = x.hist[0];
                const endereco = (x.enderecos?.find((e) => e.preferido) ?? x.enderecos?.[0])?.endereco ?? x.contatos.find((k) => k.icon === 'local')?.v;
                return (
                  // UX-72: a linha inteira abre a ficha; o nome e a seta continuam como botões para o teclado.
                  <tr key={x.id} onClick={() => setFicha(x.id)} className="group cursor-pointer transition-colors hover:bg-hover">
                    <td className="border-b border-line-3 px-4 py-2.5">
                      <button type="button" onClick={() => setFicha(x.id)} className="flex min-h-11 flex-col items-start justify-center border-0 bg-transparent p-0 text-left text-ink hover:text-wine focus-visible:text-wine">
                        <span className="font-semibold">{x.nome}</span>
                        <span className="text-13 text-meta">Desde {x.desde}</span>
                      </button>
                    </td>
                    <td className="border-b border-line-3 px-4 py-2.5 whitespace-nowrap text-body tabular-nums">{x.tel || '—'}</td>
                    <td className="max-w-[260px] truncate border-b border-line-3 px-4 py-2.5 text-body max-lg:hidden" title={endereco}>
                      {endereco ?? '—'}
                    </td>
                    <td className="border-b border-line-3 px-4 py-2.5 text-right whitespace-nowrap text-body tabular-nums">{x.pedidos}</td>
                    <td className="border-b border-line-3 px-4 py-2.5 whitespace-nowrap text-body tabular-nums max-lg:hidden">{ultimo ? `${ultimo.data}, ${ultimo.v}` : '—'}</td>
                    <td className="border-b border-line-3 px-4 py-2.5">
                      <SituacaoCliente c={x} />
                    </td>
                    <td className="border-b border-line-3 px-1 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Abrir ${x.nome}`}
                        onClick={() => setFicha(x.id)}
                        className="inline-flex size-10 items-center justify-center rounded-10 border-0 bg-transparent text-meta transition-colors group-hover:text-ink hover:bg-surface hover:text-wine"
                      >
                        <Icon name="chevronDireita" size={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {services.clientes.temMais() && (
          <div className="border-t border-line-2 p-2">
            <Button block variant="quiet" loading={maisCarregando} onClick={() => void carregarMais()}>
              Carregar mais clientes
            </Button>
          </div>
        )}
      </Card>

      {/* Celular: lista e ficha empilhadas, como antes. */}
      <div className="flex flex-wrap items-start gap-5 md:hidden">
        <Card as="section" radius={18} aria-label="Lista de clientes" className="w-full flex-[1_1_280px] p-2">
          {visible.length === 0 && <p className="m-0 p-4 text-center text-14 text-meta">Nenhum cliente encontrado.</p>}
          {visible.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === c?.id}
              onClick={() => setCur(x.id)}
              className={cx('flex min-h-[60px] w-full items-center gap-2.5 rounded-12 border-0 px-3 py-2 text-left text-ink', x.id === c?.id ? 'bg-wine-50' : 'bg-transparent hover:bg-hover')}
            >
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{x.nome}</span>
                <span className="text-13 text-meta">{x.tel}</span>
              </span>
              {x.restr && (
                <span title="Tem restrição de atendimento" className="rounded-full bg-warn-bg px-2 py-0.5 text-12 font-bold text-warn-ink">
                  Restrição
                </span>
              )}
              <span className="text-13 whitespace-nowrap text-meta">{x.pedidos}</span>
            </button>
          ))}
          {services.clientes.temMais() && (
            <Button
              block
              variant="quiet"
              className="mt-1"
              loading={maisCarregando}
              onClick={() => void carregarMais()}
            >
              Carregar mais clientes
            </Button>
          )}
        </Card>
        {c && (
          <section className="flex min-w-0 flex-[3_1_560px] flex-col gap-4">
            <Card radius={18} className="flex flex-wrap justify-between gap-4 p-5">
              <div className="flex flex-col gap-1">
                <h2 className="m-0 font-display text-24 font-semibold">{c.nome}</h2>
                <span className="text-14 text-body">
                  Cliente desde {c.desde}. {c.resumo}
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Button onClick={() => setEditar(true)}>Editar</Button>
                <ButtonLink to={`/pedidos/novo`} variant="primary">
                  Novo pedido
                </ButtonLink>
              </div>
            </Card>
            <FichaCliente c={c} privileged={privileged} dono={dono} cartoes />
          </section>
        )}
      </div>
      {aberto && (
        <Modal
          open
          onClose={() => setFicha(null)}
          variant="drawer"
          width={520}
          title={aberto.nome}
          subtitle={`Cliente desde ${aberto.desde}${aberto.tel ? ` · ${aberto.tel}` : ''}`}
          footer={
            <>
              <Button
                onClick={() => {
                  setCur(aberto.id);
                  setFicha(null);
                  setEditar(true);
                }}
              >
                Editar
              </Button>
              <ButtonLink to="/pedidos/novo" variant="primary" className="px-5">
                Novo pedido
              </ButtonLink>
            </>
          }
        >
          {aberto.resumo && <p className="m-0 text-14 text-body">{aberto.resumo}</p>}
          <FichaCliente c={aberto} privileged={privileged} dono={dono} />
        </Modal>
      )}
      {editar && c && <ClienteEditar key={c.id} cliente={c} podeRestricao={privileged} podeCredito={privileged} onClose={() => setEditar(false)} />}
      <ClienteForm
        open={form}
        canSeeRestriction={privileged}
        onClose={() => setForm(false)}
        onSave={(nc) => setCur(nc.id)}
      />
    </Page>
  );
}

/** Restrição de atendimento, sem crédito e fiado em aberto, como selos na tabela. */
function SituacaoCliente({ c }: { c: Customer }) {
  const selos = [
    c.bloqueio && { t: 'Bloqueado', cls: 'bg-bad-ink text-white' },
    (c.restr || c.restrShort) && { t: 'Restrição', cls: 'bg-warn-bg text-warn-ink' },
    c.restricaoCredito && { t: 'Sem crédito', cls: 'bg-bad-bg text-bad-ink' },
    !!c.fiadoEmAberto && { t: `Deve ${brlCentavos(c.fiadoEmAberto)}`, cls: 'bg-chip text-body' },
  ].filter((x): x is { t: string; cls: string } => !!x);
  if (!selos.length) return <span className="text-13 text-meta">Em dia</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {selos.map((x) => (
        <span key={x.t} className={cx('rounded-full px-2 py-0.5 text-12 font-bold whitespace-nowrap', x.cls)}>
          {x.t}
        </span>
      ))}
    </span>
  );
}

/**
 * Restrição, contatos, preferências e últimos pedidos. No celular, em cartões abaixo da lista;
 * no desktop, sem cartões, dentro da janela lateral.
 */
/** FID-001: o álbum do cliente, para quem atende no balcão ou na mesa. */
function FidelidadeNaFicha({ id }: { id: string }) {
  const [f, setF] = useState<Fidelidade | null>(null);
  useEffect(() => {
    let vivo = true;
    void services.clientes
      .fidelidade(id)
      .then((r) => vivo && setF(r))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [id]);
  if (!f) return null;
  const adesivos = new Set(f.adesivos.filter((a) => !ehDeData(a.id)).map((a) => a.id)).size;
  const datas = new Set(f.adesivos.filter((a) => ehDeData(a.id)).map((a) => a.id)).size;
  const trofeus = f.trofeus.filter((t) => t.conquistado);
  return (
    <section aria-label="Fidelidade" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-16 border border-gold-band bg-gold-50 px-4 py-3">
      <span className="flex items-center gap-2 font-semibold">
        <Icon name="medalha" size={20} className="text-gold-ink" />
        {f.selos} {f.selos === 1 ? 'selo' : 'selos'} <span className="font-normal text-support">nos últimos 12 meses</span>
      </span>
      <span className="text-14 text-body">
        Adesivos {adesivos}/{ADESIVOS.length}
      </span>
      {datas > 0 && (
        <span className="text-14 text-body">
          Datas especiais {datas}/{DATAS.length}
        </span>
      )}
      {trofeus.length > 0 && (
        <span className="flex items-center gap-1">
          {trofeus.map((t) => (
            <img key={t.id} src={imagemDoTrofeu(t.id)} alt={TROFEUS[t.id].nome} title={TROFEUS[t.id].nome} className="size-8 object-contain" />
          ))}
        </span>
      )}
    </section>
  );
}

function FichaCliente({ c, privileged, dono, cartoes }: { c: Customer; privileged: boolean; dono: boolean; cartoes?: boolean }) {
  const bloco = cartoes ? 'flex flex-col gap-2.5 rounded-18 border border-line bg-surface p-[18px]' : 'flex flex-col gap-2.5 border-t border-line-2 pt-4';
  const toast = useToast();
  const [bloqueando, setBloqueando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const mudarBloqueio = async (m: string | null) => {
    try {
      await services.clientes.bloquear(c.id, m);
      toast.show({ message: m ? `${c.nome} está bloqueado para pedidos novos.` : `${c.nome} foi desbloqueado.` });
      setBloqueando(false);
      setMotivo('');
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível mudar o bloqueio.' });
    }
  };
  return (
    <>
      <FidelidadeNaFicha id={c.id} />
      {c.bloqueio && (
        <div role="note" className="flex flex-wrap items-start gap-3 rounded-16 border border-[#E8B9B4] bg-bad-bg p-4">
          <Icon name="cadeado" size={20} className="text-bad-ink" />
          <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
            <strong className="font-semibold text-bad-ink">Cliente bloqueado desde {c.bloqueio.desde}</strong>
            <span className="text-14 text-body">{c.bloqueio.motivo}</span>
            <span className="text-13 text-meta">Não faz pedido pelo cardápio nem recebe fiado. Pedido pela equipe, só com a liberação de um proprietário.</span>
          </div>
          {dono && (
            <Button size="sm" onClick={() => void mudarBloqueio(null)}>
              Desbloquear
            </Button>
          )}
        </div>
      )}
      {(c.restr || c.restrShort) && (
        <div role="note" className="flex gap-3 rounded-16 border border-warn-line bg-warn-surface p-4">
          <Icon name="alerta" size={20} className="text-warn-ink" />
          <div className="flex flex-col gap-0.5">
            <strong className="font-semibold">Restrição de atendimento</strong>
            {privileged && c.restr ? (
              <>
                <span className="text-14 text-body">{c.restr}</span>
                <span className="text-13 text-meta">Visível para proprietários e gerentes. O atendente vê só a orientação: "{c.restrShort}".</span>
              </>
            ) : (
              <span className="text-14 text-body">{c.restrShort}</span>
            )}
          </div>
        </div>
      )}
      <div className={cartoes ? 'grid gap-4' : 'flex flex-col gap-4'} style={cartoes ? { gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' } : undefined}>
        <section className={bloco}>
          <h3 className="m-0 text-15 font-semibold">Telefones e endereços</h3>
          {c.contatos.length === 0 && <span className="text-14 text-meta">Nenhum contato registrado.</span>}
          {c.contatos.map((k) => (
            <div key={k.v} className="flex items-start gap-2.5">
              <Icon name={k.icon} size={18} className="mt-0.5 text-meta" />
              <span className="flex flex-col">
                <span className="font-medium">{k.v}</span>
                <span className="text-13 text-meta">{k.label}</span>
              </span>
            </div>
          ))}
        </section>
        <section className={bloco}>
          <h3 className="m-0 text-15 font-semibold">Preferências</h3>
          <div className="flex flex-wrap gap-1.5">
            {c.prefs.length === 0 && <span className="text-14 text-meta">Nenhuma preferência registrada.</span>}
            {c.prefs.map((p) => (
              <span key={p} className="rounded-full bg-chip px-2.5 py-1 text-14">
                {p}
              </span>
            ))}
          </div>
          <span className="text-13 text-support">Aparecem para quem atende, ao abrir um pedido para este cliente.</span>
        </section>
      </div>
      <section className={cartoes ? 'flex flex-col rounded-18 border border-line bg-surface px-4 py-[18px] md:px-5' : 'flex flex-col border-t border-line-2 pt-4'}>
        <h3 className="m-0 mb-2 text-15 font-semibold">Últimos pedidos</h3>
        {c.hist.length === 0 && <p className="m-0 border-t border-line-3 py-3 text-14 text-meta">Ainda sem pedidos.</p>}
        {c.hist.map((h) => (
          <div key={h.n} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-3 py-2.5">
            <span className="w-[84px] flex-none text-13 text-meta tabular-nums">{h.data}</span>
            <span className="min-w-[160px] flex-1 text-14">
              <strong className="font-semibold">{h.n}</strong> <span className="text-body">{h.itens}</span>
            </span>
            <span className="text-13 text-meta">{h.tipo}</span>
            <strong className="font-bold whitespace-nowrap tabular-nums">{h.v}</strong>
          </div>
        ))}
      </section>
      {dono && !c.bloqueio && (
        <Button variant="ghost" size="sm" icon="cadeado" className="self-start px-0 text-bad-ink hover:bg-transparent hover:text-bad-ink" onClick={() => setBloqueando(true)}>
          Bloquear cliente
        </Button>
      )}
      <Modal
        open={bloqueando}
        onClose={() => setBloqueando(false)}
        title={`Bloquear ${c.nome}?`}
        width={440}
        variant="dialog"
        footer={
          <>
            <Button onClick={() => setBloqueando(false)}>Voltar</Button>
            <Button variant="danger" disabled={!motivo.trim()} onClick={() => void mudarBloqueio(motivo.trim())}>
              Bloquear
            </Button>
          </>
        }
      >
        <p className="m-0 text-15 text-body">
          O cliente não consegue mais pedir pelo cardápio (vê só que deve ligar para o restaurante) nem ganha fiado novo. A equipe vê o aviso e só envia pedido com a liberação de um proprietário. O que já está em andamento e o fiado em aberto continuam.
        </p>
        <TextField label="Motivo" value={motivo} placeholder="Ex.: ofendeu a entregadora" onChange={(e) => setMotivo(e.target.value)} />
      </Modal>
    </>
  );
}
