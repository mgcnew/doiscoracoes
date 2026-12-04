import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink, Card, Icon, SearchField } from '@/components/ui';
import { Page } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { services } from '@/services';
import { cx } from '@/lib/cx';
import { ClienteForm } from '../cadastros/ClienteForm';
import { useCarregando, useLive } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { tem } from '@/domain/user';
import { ClienteEditar } from './ClienteEditar';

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
  const list = useLive(services.clientes);
  const [cur, setCur] = useState('luciana');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(false);
  const [maisCarregando, setMaisCarregando] = useState(false);
  const [editar, setEditar] = useState(false);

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
  const visible = list.filter((c) => !t || c.nome.toLowerCase().includes(t) || (digits.length > 2 && c.tel.replace(/\D/g, '').includes(digits)));
  const c = list.find((x) => x.id === cur) ?? list[0];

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
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-label="Lista de clientes" className="w-full flex-[1_1_280px] p-2 md:max-w-[340px]">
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
              onClick={async () => {
                setMaisCarregando(true);
                try {
                  await services.clientes.carregarMais();
                } finally {
                  setMaisCarregando(false);
                }
              }}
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
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
              <Card radius={18} className="flex flex-col gap-2.5 p-[18px]">
                <h3 className="m-0 text-15 font-semibold">Telefones e endereços</h3>
                {c.contatos.map((k) => (
                  <div key={k.v} className="flex items-start gap-2.5">
                    <Icon name={k.icon} size={18} className="mt-0.5 text-meta" />
                    <span className="flex flex-col">
                      <span className="font-medium">{k.v}</span>
                      <span className="text-13 text-meta">{k.label}</span>
                    </span>
                  </div>
                ))}
              </Card>
              <Card radius={18} className="flex flex-col gap-2.5 p-[18px]">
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
              </Card>
            </div>
            <Card radius={18} className="flex flex-col px-4 py-[18px] md:px-5">
              <h3 className="m-0 mb-2 text-15 font-semibold">Últimos pedidos</h3>
              {c.hist.length === 0 && <p className="m-0 border-t border-line-3 py-3 text-14 text-meta">Ainda sem pedidos.</p>}
              {c.hist.map((h) => (
                <div key={h.n} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-3 py-2.5">
                  <span className="w-[84px] flex-none text-13 text-meta">{h.data}</span>
                  <span className="min-w-[160px] flex-1 text-14">
                    <strong className="font-semibold">{h.n}</strong> <span className="text-body">{h.itens}</span>
                  </span>
                  <span className="text-13 text-meta">{h.tipo}</span>
                  <strong className="font-bold whitespace-nowrap">{h.v}</strong>
                </div>
              ))}
            </Card>
          </section>
        )}
      </div>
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
