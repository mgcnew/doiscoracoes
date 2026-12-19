import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { api } from "@/services/http/client";
import { Avatar, useToast, ButtonLink, EmptyState, EscolherFoto, Icon, Modal, Tooltip } from "@/components/ui";
import { BOTTOM_TABS } from "@/domain/access";
import { MonitorConexao } from "./MonitorConexao";
import { homePathOf, moduloDoCaminho, podeVer, tem } from "@/domain/user";
import { useUser, useSession } from "@/app/session";
import { services } from "@/services";
import { cx } from "@/lib/cx";
import { Logo } from "./Logo";
import { navFor } from "./nav";
import { useFolgas } from "@/features/funcionarios/useFolgas";
import { AlertsDialog } from "./AlertsDialog";
import { Atalhos } from "./Atalhos";
import { AvisosDasMesas } from "./AvisosDasMesas";
import { NotificacoesDoAparelho } from "./NotificacoesDoAparelho";
import { EsteAparelho } from "./EsteAparelho";
import { SonsDosAvisos } from "./SonsDosAvisos";
import { useMenuRecolhido } from "./useMenuRecolhido";
import { useScrollFades } from "@/hooks/useScrollFades";
import { useTitulo } from "@/hooks/useTitulo";
import { useOrders } from "@/hooks/useOrders";
import { useTelaAcesa } from "@/hooks/useTelaAcesa";
import { useAvisos } from "@/lib/avisosStore";
import { tituloComContagem } from "@/domain/avisos";
import { reinscreverAoEntrar } from "@/lib/notificacoes";
import { guardarLembrado, lerLembrado } from "@/features/acesso/lembrado";
import { telaInicialNoAparelho, usePreferenciasDoAparelho } from "@/lib/aparelho";
import { caminhoNoPdv } from "@/domain/pdv";
import { Page } from "./Page";

/** Se esta pessoa está lembrada no aparelho, a tela de entrada passa a mostrar a foto nova. */
function lembrarFoto(nome: string, foto: string | undefined) {
  const l = lerLembrado();
  if (l?.nome === nome) guardarLembrado({ nome: l.nome, initials: l.initials, avatar: l.avatar, ...(foto && { foto }) });
}

/**
 * Parte do menu que rola quando a tela é baixa: sem barra visível, com um esmaecido
 * na borda que ainda tem itens escondidos.
 */
function ListaRolavel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { ref, acima, abaixo } = useScrollFades<HTMLDivElement>();
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={ref}
        className={cx(
          "no-scrollbar h-full overflow-y-auto overscroll-contain",
          className,
        )}
      >
        {children}
      </div>
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute inset-x-0 top-0 h-6 bg-linear-to-b from-surface to-transparent transition-opacity",
          acima ? "opacity-100" : "opacity-0",
        )}
      />
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-surface to-transparent transition-opacity",
          abaixo ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}

function isActive(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(path + "/");
}

/**
 * Layout interno responsivo.
 * - ≥ 1280 px: menu lateral completo (256 px), como no artboard desktop; pode ser recolhido ao trilho.
 * - 768–1279 px: trilho de ícones (76 px), como no artboard tablet.
 * - < 768 px: barra inferior de até 5 itens por perfil + "Mais".
 */
/** GRF-002: o menu que aparece esmaece depois que a moldura começa a abrir; o que sai some antes. */
const VISIVEL = "visible opacity-100 [transition:opacity_220ms_ease-out_90ms,visibility_0s]";
const ESCONDIDO = "invisible opacity-0 [transition:opacity_150ms_ease-in,visibility_0s_linear_150ms]";

export function AppShell() {
  const user = useUser();
  const { show: avisar } = useToast();
  useEffect(() => {
    if (services.auth.demo) return;
    let ativo = true;
    void api<{ fora: boolean }>("GET", "/escala/aviso").then(({ fora }) => {
      if (ativo && fora) avisar({ message: "Você está fora da escala deste turno. Se for trabalhar, confirme a presença com o caixa." });
    }, () => undefined);
    return () => { ativo = false; };
  }, [user.id, avisar]);
  const { signOut, atualizar } = useSession();
  const [trocandoFoto, setTrocandoFoto] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // AVI-001 (f): no menu, Pedidos mostra quantos esperam a equipe confirmar (com o servidor; o protótipo tem número fixo).
  const orders = useOrders();
  const esperando = services.auth.demo ? 0 : orders.filter((o) => o.stage === "aguardando").length;
  // INT-005 (c): no PDV da loja, o menu fica só com o operacional (pedidos, mesas, entregas).
  const { modoPdv } = usePreferenciasDoAparelho();
  const noAparelho = (caminho: string) => !modoPdv || caminhoNoPdv(caminho);
  const groups = navFor(user)
    .map((g) => ({
      ...g,
      items: g.items
        .filter((it) => noAparelho(it.path))
        .map((it) => (it.id === "pedidos" && !services.auth.demo ? { ...it, badge: esperando ? String(esperando) : undefined } : it)),
    }))
    .filter((g) => g.items.length > 0);
  const tabs = BOTTOM_TABS[user.profile].map(t => user.entregaSimultanea && t.path === "/produtos"
    ? { ...t, label: "Entregas", icon: "entregas" as const, path: "/entregador" } : t).filter((t) => {
    if (t.path === "/pedidos/novo" && !tem(user, "ped_criar")) return false;
    const mod = t.path === "/mesas" ? "pedidos" : moduloDoCaminho(t.path);
    return (!mod || podeVer(user, mod)) && noAparelho(t.path);
  });
  const verConfiguracoes = podeVer(user, "configuracoes") && !modoPdv;
  const showMore = user.profile !== "entregador";
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [atalhosOpen, setAtalhosOpen] = useState(false);
  const { recolhido, alternar: alternarMenu } = useMenuRecolhido();

  // Um item ativo por vez: o de caminho mais longo que casa com a URL.
  const allPaths = [
    ...groups.flatMap((g) => g.items.map((i) => i.path)),
    "/configuracoes",
  ];
  const activePath = allPaths
    .filter((p) => isActive(pathname, p))
    .sort((a, b) => b.length - a.length)[0];
  const tituloDaTela =
    activePath === "/configuracoes"
      ? "Configurações"
      : groups.flatMap((g) => g.items).find((i) => i.path === activePath)?.label;
  useTitulo(tituloDaTela);
  // AVI-001 (f): quantos avisos esperam alguém, no título da aba e no sino.
  const avisos = useAvisos();
  useEffect(() => {
    document.title = tituloComContagem(document.title, avisos.pendentes);
  }, [avisos.pendentes, tituloDaTela]);
  // AVI-001 (g): este aparelho, se já aceitou as notificações, passa a receber as de quem entrou.
  useEffect(() => {
    void reinscreverAoEntrar();
  }, [user.id]);
  // AVI-001 (h): no computador do caixa, a tela não apaga com o sistema aberto.
  useTelaAcesa(user.profile === "caixa");
  const activeTab = tabs
    .map((t) => t.path)
    .filter((p) => isActive(pathname, p))
    .sort((a, b) => b.length - a.length)[0];
  const [operacaoAberta, setOperacaoAberta] = useState(false);
  const folgas = useFolgas(user, alertsOpen);
  const total = avisos.pendentes + Number(folgas.novo);
  const sino = (
    <button
      type="button"
      aria-label={total ? `Abrir avisos (${total})` : "Avisos"}
      aria-expanded={alertsOpen || operacaoAberta}
      onClick={() => avisos.pendentes ? setOperacaoAberta(!operacaoAberta) : setAlertsOpen(true)}
      className={cx(
        "relative flex size-11 shrink-0 items-center justify-center rounded-full border-0",
        total ? "bg-wine text-white" : "bg-surface text-ink hover:bg-hover",
      )}
    >
      <Icon name="sino" size={22} />
      {total > 0 && (
        <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-12 font-bold text-white ring-2 ring-surface">
          {total > 99 ? "99+" : total}
        </span>
      )}
    </button>
  );

  const switchPerson = () => {
    setProfileOpen(false);
    setMoreOpen(false);
    signOut();
    navigate("/entrar");
  };

  return (
    <div className="flex min-h-dvh bg-bg">
      {/* GRF-002: uma moldura só, que estica (256 px) e encolhe (76 px) suave; dentro, o menu
          completo e o trilho de ícones se trocam esmaecendo. Sem animação para quem pediu menos movimento. */}
      <div
        className={cx(
          "sticky top-0 hidden h-dvh flex-none overflow-hidden border-r border-line bg-surface transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:block",
          recolhido ? "w-[76px]" : "w-[76px] xl:w-64",
        )}
      >
      {/* Menu lateral completo (telas grandes, se não estiver recolhido) */}
      <nav
        aria-label="Menu principal"
        className={cx(
          "absolute inset-y-0 left-0 hidden w-64 flex-col motion-reduce:transition-none xl:flex",
          recolhido ? ESCONDIDO : VISIVEL,
        )}
      >
        {/* Telas baixas (até ~960 px de altura): espaços menores para o menu inteiro caber sem rolar. */}
        <div className="flex flex-col gap-3.5 px-3.5 pt-5 pb-3 [@media(max-height:960px)]:gap-2.5 [@media(max-height:960px)]:pt-3.5 [@media(max-height:960px)]:pb-2 [@media(max-height:800px)]:gap-2! [@media(max-height:800px)]:pt-2.5! [@media(max-height:800px)]:pb-1.5!">
          <div className="flex items-center justify-between gap-2">
            <Link to="/" aria-label="Início"><Logo width={166} /></Link>
            {sino}
          </div>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex items-center gap-2.5 rounded-12 border border-line bg-surface p-2 text-left text-ink hover:bg-hover [@media(max-height:800px)]:py-1!"
          >
            <Avatar initials={user.initials} tone={user.avatar} foto={user.foto} size={34} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-14 font-semibold">
                {user.name}
              </span>
              <span className="truncate text-13 text-meta">
                {user.roleLabel}
              </span>
            </span>
            <Icon name="chevronBaixo" size={18} />
          </button>
        </div>
        <ListaRolavel className="px-3.5">
          <div className="flex flex-col gap-2.5 py-1 [@media(max-height:960px)]:gap-1.5 [@media(max-height:800px)]:gap-1!">
            {groups.map((g) => (
              <div key={g.label || "inicio"} className="flex flex-col gap-px">
                {g.label && (
                  <span className="px-2.5 pt-1 pb-0.5 text-12 font-semibold text-label [@media(max-height:800px)]:pt-0.5! [@media(max-height:800px)]:pb-0!">
                    {g.label}
                  </span>
                )}
                {g.items.map((it) => {
                  const on = it.path === activePath;
                  return (
                    <NavLink
                      key={it.id}
                      to={it.path}
                      aria-current={on ? "page" : undefined}
                      className={cx(
                        "flex min-h-10 items-center gap-3 rounded-10 px-2.5 py-1.5 text-15 leading-tight no-underline [@media(max-height:960px)]:min-h-9 [@media(max-height:960px)]:py-1 [@media(max-height:800px)]:min-h-8! [@media(max-height:800px)]:py-0.5! [@media(max-height:800px)]:text-14!",
                        on
                          ? "bg-wine-50 font-semibold text-wine hover:text-wine"
                          : "font-medium text-ink-2 hover:bg-hover hover:text-ink-2",
                      )}
                    >
                      <Icon name={it.icon} size={20} />
                      <span className="flex-1">{it.label}</span>
                      {it.badge && (
                        <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-[11px] bg-wine px-[7px] text-12 font-bold text-white">
                          {it.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </div>
        </ListaRolavel>
        <div className="flex flex-col gap-px border-t border-line-2 px-3.5 pt-2 pb-4 [@media(max-height:960px)]:pt-1.5 [@media(max-height:960px)]:pb-2.5 [@media(max-height:800px)]:pb-1.5!">
          {verConfiguracoes && (
            <NavLink
              to="/configuracoes"
              aria-current={
                activePath === "/configuracoes" ? "page" : undefined
              }
              className={cx(
                "flex min-h-10 items-center gap-3 rounded-10 px-2.5 py-1.5 text-15 no-underline [@media(max-height:800px)]:min-h-8! [@media(max-height:800px)]:py-0.5! [@media(max-height:800px)]:text-14!",
                activePath === "/configuracoes"
                  ? "bg-wine-50 font-semibold text-wine hover:text-wine"
                  : "font-medium text-ink-2 hover:bg-hover hover:text-ink-2",
              )}
            >
              <Icon name="config" size={20} />
              <span>Configurações</span>
            </NavLink>
          )}
          <button
            type="button"
            onClick={alternarMenu}
            className="flex min-h-10 items-center gap-3 rounded-10 border-0 bg-transparent px-2.5 py-1.5 text-left text-15 font-medium text-meta hover:bg-hover hover:text-ink-2 [@media(max-height:800px)]:min-h-8! [@media(max-height:800px)]:py-0.5! [@media(max-height:800px)]:text-14!"
          >
            <Icon name="chevronEsquerda" size={20} />
            <span>Recolher menu</span>
          </button>
        </div>
      </nav>

      {/* Trilho de ícones: tablet, ou telas grandes com o menu recolhido */}
      <nav
        aria-label="Menu principal"
        className={cx(
          "absolute inset-y-0 left-0 flex w-[76px] flex-col items-center motion-reduce:transition-none",
          recolhido ? VISIVEL : "visible opacity-100 [transition:opacity_150ms_ease-in,visibility_0s_linear_150ms] xl:invisible xl:opacity-0",
        )}
      >
        <div className="flex flex-col items-center pt-4 pb-2.5">
          <Tooltip texto={`${user.name}, ${user.roleLabel.toLowerCase()}`}>
            <button
              type="button"
              aria-label={`Perfil de ${user.name}, ${user.roleLabel.toLowerCase()}`}
              onClick={() => setProfileOpen(true)}
              className="rounded-full border-0 bg-transparent p-0"
            >
              <Avatar initials={user.initials} tone={user.avatar} foto={user.foto} size={42} />
            </button>
          </Tooltip>
          <div className="mt-2">{sino}</div>
        </div>
        <ListaRolavel className="w-full">
          <div className="flex flex-col items-center gap-1.5 pb-1">
            {groups.map((g) => (
              <div
                key={g.label || "inicio"}
                className="flex flex-col items-center gap-0.5 border-t border-bar-bg pt-1.5"
              >
                {g.items.map((it) => {
                  const on = it.path === activePath;
                  return (
                    <Tooltip key={it.id} texto={it.label}>
                      <NavLink
                        to={it.path}
                        aria-label={it.label}
                        aria-current={on ? "page" : undefined}
                        className={cx(
                          "relative flex h-11 w-[52px] items-center justify-center rounded-12 no-underline",
                          on
                            ? "bg-wine-50 text-wine hover:text-wine"
                            : "text-body hover:bg-hover hover:text-body",
                        )}
                      >
                        <Icon name={it.icon} size={22} />
                        {it.badge && (
                          <span
                            aria-hidden
                            className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-[9px] bg-wine px-1 text-11 font-bold text-white"
                          >
                            {it.badge}
                          </span>
                        )}
                      </NavLink>
                    </Tooltip>
                  );
                })}
              </div>
            ))}
          </div>
        </ListaRolavel>
        <div className="flex flex-col items-center gap-0.5 border-t border-line-2 pt-2 pb-4">
          {verConfiguracoes && (
            <Tooltip texto="Configurações">
              <NavLink
                to="/configuracoes"
                aria-label="Configurações"
                aria-current={
                  activePath === "/configuracoes" ? "page" : undefined
                }
                className={cx(
                  "flex h-11 w-[52px] items-center justify-center rounded-12 no-underline",
                  activePath === "/configuracoes"
                    ? "bg-wine-50 text-wine hover:text-wine"
                    : "text-body hover:bg-hover hover:text-body",
                )}
              >
                <Icon name="config" size={22} />
              </NavLink>
            </Tooltip>
          )}
          {/* Expandir só faz sentido onde o menu completo cabe. */}
          <Tooltip texto="Expandir o menu" className="hidden xl:flex">
            <button
              type="button"
              onClick={alternarMenu}
              aria-label="Expandir o menu"
              className="flex h-11 w-[52px] items-center justify-center rounded-12 border-0 bg-transparent text-meta hover:bg-hover hover:text-ink-2"
            >
              <Icon name="chevronDireita" size={22} />
            </button>
          </Tooltip>
        </div>
      </nav>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 bg-bg px-4 md:hidden">
            <Link to="/" aria-label="Início">
              <Logo width={136} />
            </Link>
            <div className="flex items-center gap-2">
              {sino}
              <button
                type="button"
                aria-label={`Perfil de ${user.name}`}
                onClick={() => setProfileOpen(true)}
                className="rounded-full border-0 bg-transparent p-0"
              >
                <Avatar initials={user.initials} tone={user.avatar} foto={user.foto} size={44} />
              </button>
            </div>
        </header>

        {/* Sem caixa própria (display: contents): só anima a tela que entra, sem mexer no layout. */}
        <div className="dc-tela contents">
          {pathname === "/" || noAparelho(pathname) ? (
            <MonitorConexao>
              <Outlet />
            </MonitorConexao>
          ) : (
            <Page>
              <EmptyState
                asPageTitle
                icon="caixa"
                title="Esta parte fica no computador do caixa"
                action={
                  <ButtonLink to={telaInicialNoAparelho(homePathOf(user))} variant="primary">
                    Voltar aos pedidos
                  </ButtonLink>
                }
              >
                Este aparelho é o PDV da loja: aqui ficam os pedidos, as mesas e o despacho das entregas. Receber pagamento, caixa e o resto ficam no caixa.
              </EmptyState>
            </Page>
          )}
        </div>

        {/* Barra inferior (celular) */}
        <nav
          aria-label="Navegação principal"
          className="sticky bottom-0 z-30 mt-auto grid border-t border-line bg-surface px-1.5 pt-1.5 pb-[max(22px,env(safe-area-inset-bottom))] md:hidden"
          style={{
            gridTemplateColumns: `repeat(${tabs.length + (showMore ? 1 : 0)}, minmax(0, 1fr))`,
          }}
        >
          {tabs.map((t) => {
            const on = t.path === activeTab;
            const novo = t.path === "/pedidos/novo";
            return (
              <Link
                key={t.path}
                to={t.path}
                onClick={novo && on ? (event) => event.preventDefault() : undefined}
                aria-label={novo ? "Novo pedido" : undefined}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 text-center text-12 leading-tight no-underline",
                  on || novo
                    ? "font-bold text-wine hover:text-wine"
                    : "font-medium text-support hover:text-support",
                )}
              >
                <span
                  className={cx(
                    "flex items-center justify-center",
                    novo
                      ? "-mt-3.5 size-11 rounded-full bg-wine text-white shadow-md ring-4 ring-surface"
                      : "h-[30px] w-[52px] rounded-[15px]",
                    on && (novo ? "outline-2 outline-offset-2 outline-wine" : "bg-wine-50"),
                  )}
                >
                  <Icon name={t.icon} size={novo ? 28 : 22} />
                </span>
                <span>{t.label}</span>
              </Link>
            );
          })}
          {showMore && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 border-0 bg-transparent text-12 font-medium text-support"
            >
              <span className="flex h-[30px] w-[52px] items-center justify-center">
                <Icon name="mais" size={22} />
              </span>
              <span>Mais</span>
            </button>
          )}
        </nav>
      </div>

      {/* Menu completo no celular */}
      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Menu"
        variant="sheet"
      >
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <div key={g.label || "inicio"} className="flex flex-col gap-0.5">
              {g.label && (
                <span className="px-2.5 pb-1 text-12 font-semibold text-label">
                  {g.label}
                </span>
              )}
              {g.items.map((it) => (
                <Link
                  key={it.id}
                  to={it.path}
                  onClick={() => setMoreOpen(false)}
                  className={cx(
                    "flex min-h-11 items-center gap-3 rounded-10 px-2.5 text-15 no-underline",
                    it.path === activePath
                      ? "bg-wine-50 font-semibold text-wine"
                      : "font-medium text-ink-2",
                  )}
                >
                  <Icon name={it.icon} size={20} />
                  <span className="flex-1">{it.label}</span>
                  {it.badge && (
                    <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-[11px] bg-wine px-[7px] text-12 font-bold text-white">
                      {it.badge}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ))}
          {verConfiguracoes && (
            <Link
              to="/configuracoes"
              onClick={() => setMoreOpen(false)}
              className="flex min-h-11 items-center gap-3 rounded-10 px-2.5 text-15 text-body no-underline"
            >
              <Icon name="config" size={20} />
              Configurações
            </Link>
          )}
          <button
            type="button"
            onClick={switchPerson}
            className="flex min-h-11 items-center gap-3 rounded-10 border-0 bg-transparent px-2.5 text-left text-15 font-semibold text-wine"
          >
            <Icon name="pessoa" size={20} />
            Trocar de pessoa
          </button>
        </div>
      </Modal>

      {/* Perfil */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={user.name}
        subtitle={user.roleLabel}
        width={380}
      >
        {noAparelho('/escala') && <Link to="/escala" onClick={() => setProfileOpen(false)} className="flex min-h-12 items-center gap-2 rounded-12 border border-line p-3 font-semibold text-ink no-underline">
          <Icon name="funcionarios" size={20} />
          {["proprietario", "gerente", "caixa"].includes(user.profile) ? "Escala de trabalho" : "Minha escala"}
        </Link>}
        {/* FOT-001: cada pessoa troca a própria foto. */}
        <button
          type="button"
          onClick={() => {
            setProfileOpen(false);
            setTrocandoFoto(true);
          }}
          className="flex items-center gap-3 rounded-12 border border-line bg-surface p-2.5 text-left text-ink hover:bg-hover"
        >
          <Avatar initials={user.initials} tone={user.avatar} foto={user.foto} size={48} />
          <span className="flex flex-col">
            <span className="font-semibold">{user.foto ? "Trocar minha foto" : "Pôr minha foto"}</span>
            <span className="text-13 text-meta">Aparece no menu e para quem trabalha com você.</span>
          </span>
        </button>
        {services.auth.demo && (
          <p className="m-0 text-14 text-body">
            Protótipo com dados de demonstração. O acesso é simulado: o perfil escolhido só muda o menu e a tela inicial.
          </p>
        )}
        <NotificacoesDoAparelho />
        <EsteAparelho noMenu />
        {(tem(user, 'ped_criar') || tem(user, 'cx_proprio')) && <SonsDosAvisos />}
        <button
          type="button"
          onClick={() => {
            setProfileOpen(false);
            setAtalhosOpen(true);
          }}
          className="hidden h-12 items-center justify-center gap-2 rounded-12 border border-field bg-surface font-semibold text-ink pointer-fine:flex hover:bg-hover"
        >
          Atalhos do teclado
          <kbd className="rounded-6 border border-line-2 px-1.5 font-sans text-12">?</kbd>
        </button>
        <button
          type="button"
          onClick={switchPerson}
          className="h-12 rounded-12 border border-field bg-surface font-semibold text-ink hover:bg-hover"
        >
          Trocar de pessoa
        </button>
      </Modal>

      <AlertsDialog folgas={folgas.lista} open={alertsOpen} onClose={() => setAlertsOpen(false)} />
      <EscolherFoto
        aberto={trocandoFoto}
        titulo="Minha foto"
        formato="pessoa"
        atual={user.foto}
        onClose={() => setTrocandoFoto(false)}
        onEscolher={async (base64, dataUrl) => {
          const foto = (await services.fotos.daPessoa(user.id, { base64, dataUrl })) ?? undefined;
          atualizar({ foto });
          lembrarFoto(user.name, foto);
        }}
        onTirar={async () => {
          await services.fotos.daPessoa(user.id, null);
          atualizar({ foto: undefined });
          lembrarFoto(user.name, undefined);
        }}
      />
      <Atalhos ajuda={atalhosOpen} setAjuda={setAtalhosOpen} />
      <AvisosDasMesas folgas={folgas.lista.length} aberto={operacaoAberta && !alertsOpen} setAberto={setOperacaoAberta} historico={() => { setOperacaoAberta(false); setAlertsOpen(true); }} />
    </div>
  );
}
