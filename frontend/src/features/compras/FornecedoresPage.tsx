import { useState } from "react";
import {
  Button,
  ButtonLink,
  Card,
  Modal,
  MoneyField,
  SelectField,
  TextField,
  useToast,
} from "@/components/ui";
import { useFinanceiro } from "../financeiro/useFinanceiro";
import { Page, PageHeader } from "@/components/layout/Page";
import { useUser } from "@/app/session";
import { useLive } from "@/hooks/useLive";
import { services } from "@/services";
import { brl, brlInput, parseBRL } from "@/lib/format";
import { cx } from "@/lib/cx";

/** Fornecedores e compra paga na hora (artboard desktop 1440), lista + detalhe empilham no celular. */
export function FornecedoresPage() {
  const user = useUser();
  const toast = useToast();
  const suppliers = useLive(services.fornecedores);
  const { origens: origensFin, categorias } = useFinanceiro();
  const origens = origensFin.length
    ? origensFin
    : [{ value: "caixa", label: "Dinheiro do caixa" }];
  const [selecionado, setCur] = useState("serra");
  const [cadastro, setCadastro] = useState(false);
  const [resolvendo, setResolvendo] = useState<{
    id: string;
    texto: string;
  } | null>(null);
  const cur = suppliers.some((s) => s.id === selecionado)
    ? selecionado
    : (suppliers[0]?.id ?? "");
  const [quick, setQuick] = useState(false);
  const [fornEscolhido, setForn] = useState("horti");
  const forn = suppliers.some((s) => s.id === fornEscolhido)
    ? fornEscolhido
    : (suppliers[0]?.id ?? "");
  const [categoria, setCategoria] = useState("Alimentos");
  const [valor, setValor] = useState(brlInput(186.4));
  const [oque, setOque] = useState("Tomate, cebola, pimentão");
  const [wayEscolhido, setWay] = useState("caixa");
  const way = origens.some((o) => o.value === wayEscolhido)
    ? wayEscolhido
    : (origens.at(-1)?.value ?? "caixa");
  const [error, setError] = useState("");

  const c = suppliers.find((x) => x.id === cur) ?? suppliers[0];

  const save = async () => {
    const v = parseBRL(valor);
    if (v === null || v <= 0) return setError("Informe o valor pago.");
    if (!oque.trim()) return setError("Diga o que foi comprado.");
    const nome = suppliers.find((s) => s.id === forn)?.nome ?? "";
    try {
      await services.fornecedores.registrarCompraNaHora({
        fornecedorId: forn,
        valor: v,
        descricao: oque.trim(),
        origem: way,
        categoria,
        por: user.name,
      });
    } catch (e) {
      return setError(
        e instanceof Error ? e.message : "Não foi possível registrar.",
      );
    }
    setCur(forn);
    setQuick(false);
    setError("");
    toast.show({ message: `Compra de ${brl(v)} registrada para ${nome}.` });
  };

  return (
    <Page className="xl:px-8 xl:pb-10">
      <PageHeader
        title="Compras e fornecedores"
        description="Cada fornecedor reúne as compras e as contas ligadas a ele."
        actions={
          <>
            <Button onClick={() => setCadastro(true)}>
              Cadastrar fornecedor
            </Button>
            <Button disabled={!suppliers.length} onClick={() => setQuick(true)}>
              Compra paga na hora
            </Button>
            <ButtonLink to="/compras/nota-fiscal" variant="primary" icon="nota">
              Receber nota fiscal
            </ButtonLink>
          </>
        }
      />
      {!c && (
        <Card className="p-6 text-center text-body">
          Nenhum fornecedor cadastrado. Cadastre um, ou receba uma nota fiscal:
          o fornecedor da nota entra sozinho.
        </Card>
      )}
      {c && (
        <div className="flex flex-wrap items-start gap-5">
          <Card
            as="section"
            radius={18}
            aria-label="Fornecedores"
            className="w-full flex-[1_1_280px] p-2 md:max-w-[340px]"
          >
            {suppliers.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={f.id === cur}
                onClick={() => setCur(f.id)}
                className={cx(
                  "flex min-h-[60px] w-full items-center gap-2.5 rounded-12 border-0 px-3 py-2 text-left text-ink",
                  f.id === cur ? "bg-wine-50" : "bg-transparent hover:bg-hover",
                )}
              >
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">{f.nome}</span>
                  <span className="text-13 text-meta">{f.tipo}</span>
                </span>
                {f.aberto && (
                  <span className="rounded-full bg-chip px-2 py-0.5 text-12 font-bold whitespace-nowrap text-body">
                    {f.aberto}
                  </span>
                )}
              </button>
            ))}
          </Card>
          <section className="flex min-w-0 flex-[3_1_560px] flex-col gap-4">
            <Card radius={18} className="flex flex-col gap-1.5 p-5">
              <h2 className="m-0 font-display text-24 font-semibold">
                {c.nome}
              </h2>
              <span className="text-14 text-body">{c.dados}</span>
            </Card>
            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
              }}
            >
              {c.cards.map(([l, v]) => (
                <Card key={l} radius={14} className="flex flex-col px-4 py-3.5">
                  <span className="text-13 text-support">{l}</span>
                  <strong className="text-22 font-semibold">{v}</strong>
                </Card>
              ))}
            </div>
            {c.pendencias && c.pendencias.length > 0 && (
              <Card
                radius={18}
                className="flex flex-col gap-1 border-warn-line px-4 py-4 md:px-5"
              >
                <h3 className="m-0 mb-1 text-16 font-semibold">
                  Pendências com o fornecedor
                </h3>
                {c.pendencias.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-line-3 py-2.5"
                  >
                    <span className="text-14">{p.texto}</span>
                    <span className="flex items-center gap-2.5">
                      <strong className="font-bold whitespace-nowrap">
                        {brl(p.valor)}
                      </strong>
                      <Button
                        size="sm"
                        className="rounded-10"
                        onClick={() => setResolvendo(p)}
                      >
                        Resolver
                      </Button>
                    </span>
                  </div>
                ))}
              </Card>
            )}
            <Card radius={18} className="flex flex-col px-4 py-4 md:px-5">
              <h3 className="m-0 mb-2 text-16 font-semibold">Compras</h3>
              {c.hist.length === 0 && (
                <p className="m-0 py-2 text-14 text-meta">
                  Nenhuma compra registrada.
                </p>
              )}
              {c.hist.map((h, i) => (
                <div
                  key={i}
                  className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-3 py-2.5"
                >
                  <span className="w-12 flex-none text-13 text-meta">
                    {h.data}
                  </span>
                  <span className="flex min-w-[160px] flex-1 flex-col">
                    <span className="text-14 font-semibold">{h.titulo}</span>
                    <span className="text-13 text-support">{h.sub}</span>
                  </span>
                  <span
                    className={cx(
                      "rounded-full px-2 py-0.5 text-12 font-bold whitespace-nowrap",
                      h.forma.startsWith("Boleto")
                        ? "bg-chip text-body"
                        : "bg-ok-bg text-ok-ink",
                    )}
                  >
                    {h.forma}
                  </span>
                  <strong className="font-bold whitespace-nowrap">
                    {brl(h.valor)}
                  </strong>
                </div>
              ))}
            </Card>
          </section>
        </div>
      )}

      <Modal
        open={quick}
        onClose={() => setQuick(false)}
        title="Compra paga na hora"
        subtitle="Para compras sem nota eletrônica ou pagas no ato. Não cria conta a pagar."
        width={480}
        footer={
          <>
            <Button className="h-12 px-[18px]" onClick={() => setQuick(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              className="h-12 px-5"
              onClick={() => void save()}
            >
              Registrar compra
            </Button>
          </>
        }
      >
        <SelectField
          label="Fornecedor"
          value={forn}
          onChange={(e) => setForn(e.target.value)}
          options={suppliers.map((s) => ({ value: s.id, label: s.nome }))}
        />
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <MoneyField
            label="Valor"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="font-semibold"
          />
          <TextField
            label="O que foi comprado"
            value={oque}
            onChange={(e) => setOque(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SelectField
            label="Pago com"
            value={way}
            onChange={(e) => setWay(e.target.value)}
            options={origens}
          />
          {categorias.length > 0 && (
            <SelectField
              label="Categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              options={categorias.map((x) => ({ value: x, label: x }))}
            />
          )}
        </div>
        <span className="text-13 text-support">
          {way === "caixa"
            ? "Sai da gaveta do turno aberto e aparece no fechamento."
            : "Registrada como despesa paga pela conta escolhida."}
        </span>
        {error && (
          <span className="text-13 font-medium text-bad-ink">{error}</span>
        )}
      </Modal>
      {cadastro && <CadastroFornecedor onClose={() => setCadastro(false)} />}
      {resolvendo && (
        <ResolverPendencia
          pendencia={resolvendo}
          onClose={() => setResolvendo(null)}
        />
      )}
    </Page>
  );
}

/** FIN-030: nome obrigatório; CPF ou CNPJ opcional e único; aviso de nome parecido. */
function CadastroFornecedor({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [nome, setNome] = useState("");
  const [doc, setDoc] = useState("");
  const [contato, setContato] = useState("");
  const [obs, setObs] = useState("");
  const [parecido, setParecido] = useState("");
  const [error, setError] = useState("");
  const salvar = async () => {
    if (!nome.trim()) return setError("Informe o nome ou a razão social.");
    try {
      await services.fornecedores.cadastrar({
        nome: nome.trim(),
        documento: doc,
        contato: contato.trim(),
        observacoes: obs.trim(),
        confirmarParecido: !!parecido,
      });
      toast.show({ message: `${nome.trim()} cadastrado.` });
      onClose();
    } catch (e) {
      if ((e as { codigo?: string }).codigo === "nome_parecido")
        return setParecido(
          e instanceof Error ? e.message : "Já existe um nome parecido.",
        );
      setError(e instanceof Error ? e.message : "Não foi possível cadastrar.");
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={480}
      title="Cadastrar fornecedor"
      footer={
        <Button variant="primary" size="lg" block onClick={() => void salvar()}>
          {parecido ? "É outro fornecedor, cadastrar" : "Cadastrar fornecedor"}
        </Button>
      }
    >
      <TextField
        label="Nome ou razão social"
        value={nome}
        onChange={(e) => (setNome(e.target.value), setParecido(""))}
        error={error || undefined}
      />
      <TextField
        label="CPF ou CNPJ (opcional)"
        value={doc}
        inputMode="numeric"
        onChange={(e) => setDoc(e.target.value)}
      />
      <TextField
        label="Contato (opcional)"
        value={contato}
        placeholder="Ex.: vendedor Márcio, (35) 99654-2210"
        onChange={(e) => setContato(e.target.value)}
      />
      <TextField
        label="O que fornece (opcional)"
        value={obs}
        placeholder="Ex.: bebidas, entrega às terças"
        onChange={(e) => setObs(e.target.value)}
      />
      {parecido && (
        <span role="alert" className="text-14 font-medium text-warn-ink">
          {parecido}
        </span>
      )}
    </Modal>
  );
}

/** C-Q05, FIN-019: a falta se resolve à parte, sem mexer na conta da nota. */
function ResolverPendencia({
  pendencia,
  onClose,
}: {
  pendencia: { id: string; texto: string };
  onClose: () => void;
}) {
  const toast = useToast();
  const [resolucao, setResolucao] = useState<
    "abatimento" | "credito" | "reembolso" | "entregue_depois"
  >("abatimento");
  const [obs, setObs] = useState("");
  const salvar = async () => {
    try {
      await services.fornecedores.resolverPendencia(
        pendencia.id,
        resolucao,
        obs.trim(),
      );
      toast.show({ message: "Pendência resolvida." });
      onClose();
    } catch (e) {
      toast.show({
        message: e instanceof Error ? e.message : "Não foi possível registrar.",
      });
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Resolver pendência"
      subtitle={pendencia.texto}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void salvar()}>
            Registrar
          </Button>
        </>
      }
    >
      <SelectField
        label="Como foi resolvida"
        value={resolucao}
        onChange={(e) => setResolucao(e.target.value as typeof resolucao)}
        options={[
          { value: "abatimento", label: "Abatimento no boleto" },
          { value: "credito", label: "Crédito para a próxima compra" },
          { value: "reembolso", label: "Reembolso do fornecedor" },
          { value: "entregue_depois", label: "O fornecedor entregou depois" },
        ]}
      />
      <TextField
        label="Observação"
        value={obs}
        onChange={(e) => setObs(e.target.value)}
      />
    </Modal>
  );
}
