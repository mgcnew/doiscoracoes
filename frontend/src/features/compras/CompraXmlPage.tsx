import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import {
  Banner,
  Button,
  Card,
  ErrorState,
  Icon,
  LoadingRows,
  SelectField,
  Stepper,
  useToast,
} from "@/components/ui";
import { Page } from "@/components/layout/Page";
import { services } from "@/services";
import { useResource } from "@/hooks/useResource";
import {
  conferir,
  totalNota,
  type NotaFiscal,
  type NoteItem,
} from "@/domain/compras";
import { useFinanceiro } from "../financeiro/useFinanceiro";
import { brl } from "@/lib/format";
import { cx } from "@/lib/cx";

const STEPS = ["Importar XML", "Conferir itens", "Contas a pagar", "Concluído"];
const initialRec = (nota: NotaFiscal) =>
  Object.fromEntries(
    nota.itens.map((i) => [i.id, i.recebidoInicial ?? i.qNota]),
  );

/**
 * Receber mercadoria com nota fiscal (artboard desktop 1440). Com a API, o XML da NF-e é lido no
 * navegador; na demonstração, a conferência usa a NF-e 4907 do design.
 */
export function CompraXmlPage() {
  const load = useCallback(() => services.compras.notaEmConferencia(), []);
  const res = useResource(load);
  if (res.status === "loading")
    return (
      <Page>
        <Card className="p-5">
          <LoadingRows label="Carregando a nota fiscal" />
        </Card>
      </Page>
    );
  if (res.status === "error")
    return (
      <Page>
        <ErrorState title="A nota fiscal não carregou" onRetry={res.reload} />
      </Page>
    );
  return <CompraXml inicial={res.data} />;
}

function CompraXml({ inicial }: { inicial: NotaFiscal | null }) {
  const toast = useToast();
  const estoque = useSyncExternalStore(
    services.estoque.subscribe,
    services.estoque.snapshot,
  );
  const { categorias } = useFinanceiro();
  const [nota, setNota] = useState<NotaFiscal | null>(inicial);
  const [step, setStep] = useState(inicial ? 2 : 1);
  const [rec, setRec] = useState<Record<string, number>>(() =>
    inicial ? initialRec(inicial) : {},
  );
  const [criados, setCriados] = useState<Record<string, boolean>>({});
  const [vinculos, setVinculos] = useState<Record<string, string>>({});
  const [fatores, setFatores] = useState<Record<string, number>>({});
  const [fileName, setFileName] = useState("");
  const [erroXml, setErroXml] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ pendencias: number } | null>(
    null,
  );
  const fileRef = useRef<HTMLInputElement>(null);

  const abrirArquivo = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    try {
      const n = await services.compras.lerXml(await file.text());
      const f = Object.fromEntries(
        n.itens.map((i) => [
          i.id,
          i.quantidadeNota ? i.qNota / i.quantidadeNota : 1,
        ]),
      );
      setNota(n);
      setFatores(f);
      setRec(initialRec(n));
      setVinculos({});
      setCriados({});
      setErroXml("");
      setStep(2);
    } catch (e) {
      setErroXml(
        e instanceof Error ? e.message : "Não foi possível ler o arquivo.",
      );
    }
  };

  if (!nota) {
    return (
      <Page className="xl:px-9 xl:pb-10">
        <Cabecalho step={1} />
        <Card
          as="section"
          radius={18}
          className="flex max-w-[720px] flex-col gap-4 p-6"
        >
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-col items-center gap-2 rounded-16 border-2 border-dashed border-field bg-subtle px-6 py-9 text-center text-ink hover:bg-hover"
          >
            <span
              aria-hidden
              className="flex size-[52px] items-center justify-center rounded-16 bg-wine-50 text-wine"
            >
              <Icon name="notaUpload" size={26} />
            </span>
            <strong className="text-16 font-semibold">
              Escolha o arquivo XML da nota
            </strong>
            <span className="text-14 text-support">
              O arquivo vem no e-mail do fornecedor ou no portal da
              distribuidora.
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            className="sr-only"
            aria-label="Arquivo XML da nota fiscal"
            onChange={(e) => void abrirArquivo(e.target.files?.[0])}
          />
          {fileName && (
            <p className="m-0 text-13 text-meta">Arquivo: {fileName}</p>
          )}
          {erroXml && (
            <span role="alert" className="text-14 font-medium text-bad-ink">
              {erroXml}
            </span>
          )}
        </Card>
      </Page>
    );
  }

  // Unidades por embalagem mudam a quantidade na unidade do estoque (FIN-026).
  const itens = nota.itens.map((i) => {
    const fator = fatores[i.id] ?? 1;
    if (!i.quantidadeNota || !i.totalNota) return i;
    const qNota = Math.round(i.quantidadeNota * fator * 1000) / 1000;
    return { ...i, qNota, preco: i.totalNota / (qNota || 1) };
  });
  const itensVinculados = itens.map((i) => {
    const id = vinculos[i.id];
    const est = id ? estoque.find((x) => x.id === id) : undefined;
    return est
      ? { ...i, vinculo: est.nome, vinculoId: est.id, estoqueAtual: est.q }
      : i;
  });
  const c = conferir(itensVinculados, rec, criados);
  const total = totalNota(itensVinculados);
  const somaParcelas = nota.parcelas.reduce((t, p) => t + p.valor, 0);

  const criarNoEstoque = async (i: NoteItem) => {
    try {
      const novo = await services.estoque.criarItem({
        nome: i.nome,
        cat: nota.categoria === "Bebidas" ? "Bebida" : "Ingrediente",
        u: "un",
        min: 0,
      });
      setVinculos({ ...vinculos, [i.id]: novo.id });
      setCriados({ ...criados, [i.id]: true });
    } catch (e) {
      toast.show({
        message:
          e instanceof Error ? e.message : "Não foi possível criar o item.",
      });
    }
  };

  const confirm = async () => {
    setEnviando(true);
    try {
      setResultado(
        await services.compras.confirmarCompra(
          { ...nota, itens: itensVinculados },
          { recebido: rec, vinculos, fatores },
        ),
      );
      setStep(4);
    } catch (e) {
      toast.show({
        message:
          e instanceof Error
            ? e.message
            : "Não foi possível registrar a compra.",
      });
    } finally {
      setEnviando(false);
    }
  };

  const restart = () => {
    setNota(null);
    setStep(1);
    setRec({});
    setCriados({});
    setVinculos({});
    setFileName("");
    setResultado(null);
  };

  return (
    <Page className="xl:px-9 xl:pb-10">
      <Cabecalho step={step} />

      {step === 1 && (
        <Card
          as="section"
          radius={18}
          className="flex max-w-[720px] flex-col gap-4 p-6"
        >
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-col items-center gap-2 rounded-16 border-2 border-dashed border-field bg-subtle px-6 py-9 text-center text-ink hover:bg-hover"
          >
            <span
              aria-hidden
              className="flex size-[52px] items-center justify-center rounded-16 bg-wine-50 text-wine"
            >
              <Icon name="notaUpload" size={26} />
            </span>
            <strong className="text-16 font-semibold">
              Arraste o arquivo XML da nota ou escolha no computador
            </strong>
            <span className="text-14 text-support">
              O arquivo vem no e-mail do fornecedor ou no portal da
              distribuidora.
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            className="sr-only"
            aria-label="Arquivo XML da nota fiscal"
            onChange={(e) => void abrirArquivo(e.target.files?.[0])}
          />
          <div className="flex items-center gap-3 rounded-12 border border-line px-3.5 py-3">
            <Icon name="ok" size={20} className="text-ok-ink" />
            <span className="flex flex-1 flex-col">
              <strong className="font-semibold">
                NF-e {nota.numero}, {nota.fornecedor}
              </strong>
              <span className="text-13 text-support">
                Emitida em {nota.emitida}, {nota.itens.length} itens, total{" "}
                {brl(total)}
              </span>
            </span>
          </div>
          {fileName && (
            <p className="m-0 text-13 text-meta">Arquivo: {fileName}</p>
          )}
          {erroXml && (
            <span role="alert" className="text-14 font-medium text-bad-ink">
              {erroXml}
            </span>
          )}
          <Button variant="primary" size="lg" onClick={() => setStep(2)}>
            Conferir itens
          </Button>
        </Card>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-3.5">
          <Card
            radius={14}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
          >
            <span className="flex flex-col">
              <strong className="font-semibold">
                NF-e {nota.numero}, {nota.fornecedor}
              </strong>
              <span className="text-13 text-support">
                Chegou às {nota.chegou}. Conte o que veio e ajuste a quantidade
                recebida.
              </span>
            </span>
            <span className="text-14 text-body">
              Total da nota{" "}
              <strong className="text-18 text-ink">{brl(total)}</strong>
            </span>
          </Card>
          <Card className="overflow-x-auto px-4 py-1.5">
            <table className="w-full min-w-[1000px] border-collapse text-14">
              <thead>
                <tr>
                  {[
                    "Item da nota",
                    "Produto no estoque",
                    "Un. por embalagem",
                    "Na nota",
                    "Recebido",
                    "Valor",
                    "Conferência",
                  ].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={cx(
                        "border-b border-line-2 px-2 py-3 text-13 font-semibold text-meta",
                        i === 3 || i === 5
                          ? "text-right"
                          : i === 4 || i === 2
                            ? "text-center"
                            : "text-left",
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {itensVinculados.map((i) => {
                  const r = rec[i.id] ?? i.qNota;
                  const diff = Math.round((r - i.qNota) * 1000) / 1000;
                  const linked = !!i.vinculo || !!criados[i.id];
                  return (
                    <tr key={i.id}>
                      <td className="border-b border-line-3 px-2 py-2.5">
                        <span className="flex flex-col">
                          <span className="font-semibold">{i.nome}</span>
                          <span className="text-13 text-meta">{i.unidade}</span>
                        </span>
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5">
                        {linked ? (
                          <span className="flex flex-col">
                            <span>
                              {i.vinculo || `${i.nome} (criado agora)`}
                            </span>
                            <span className="text-13 text-meta">
                              {i.vinculo
                                ? `Hoje: ${i.estoqueAtual} un, ficará ${i.estoqueAtual + r} un`
                                : "Novo item, unidade"}
                            </span>
                          </span>
                        ) : (
                          <span className="flex flex-col gap-1.5">
                            {estoque.length > 0 &&
                              i.quantidadeNota !== undefined && (
                                <select
                                  aria-label={`Produto do estoque para ${i.nome}`}
                                  value=""
                                  onChange={(e) =>
                                    setVinculos({
                                      ...vinculos,
                                      [i.id]: e.target.value,
                                    })
                                  }
                                  className="h-10 rounded-10 border border-field bg-surface px-2 text-14"
                                >
                                  <option value="">
                                    Ligar a um item do estoque
                                  </option>
                                  {estoque.map((x) => (
                                    <option key={x.id} value={x.id}>
                                      {x.nome}
                                    </option>
                                  ))}
                                </select>
                              )}
                            <button
                              type="button"
                              onClick={() =>
                                i.quantidadeNota !== undefined
                                  ? void criarNoEstoque(i)
                                  : setCriados({ ...criados, [i.id]: true })
                              }
                              className="h-10 rounded-10 border-[1.5px] border-dashed border-warn bg-warn-surface px-3 text-14 font-semibold text-warn-ink"
                            >
                              Novo: criar no estoque
                            </button>
                          </span>
                        )}
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-center">
                        {i.quantidadeNota !== undefined &&
                        i.unidadeNota !== "UN" ? (
                          <input
                            aria-label={`Unidades por embalagem de ${i.nome}`}
                            inputMode="numeric"
                            value={String(fatores[i.id] ?? 1)}
                            onChange={(e) => {
                              const f = Math.max(
                                1,
                                Number(e.target.value.replace(",", ".")) || 1,
                              );
                              setFatores({ ...fatores, [i.id]: f });
                              setRec({
                                ...rec,
                                [i.id]:
                                  Math.round(
                                    (i.quantidadeNota ?? 0) * f * 1000,
                                  ) / 1000,
                              });
                            }}
                            className="h-10 w-16 rounded-10 border border-field text-center text-14"
                          />
                        ) : (
                          <span className="text-meta">1</span>
                        )}
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right">
                        {i.qNota} un
                      </td>
                      <td className="border-b border-line-3 px-2 py-1.5 text-center">
                        <Stepper
                          value={r}
                          onChange={(q) => setRec({ ...rec, [i.id]: q })}
                          label={`recebido de ${i.nome}`}
                          size="sm"
                        />
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5 text-right font-semibold">
                        {brl(i.totalNota ?? i.qNota * i.preco)}
                      </td>
                      <td className="border-b border-line-3 px-2 py-2.5">
                        <span
                          className={cx(
                            "inline-flex rounded-full px-2.5 py-[3px] text-13 font-semibold whitespace-nowrap",
                            diff === 0
                              ? "bg-ok-bg text-ok-ink"
                              : "bg-warn-bg text-warn-ink",
                          )}
                        >
                          {diff === 0
                            ? "Confere"
                            : diff < 0
                              ? `Faltam ${-diff}`
                              : `Sobram ${diff}`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-14 text-body">
              {!c.podeSeguir
                ? `${c.pendentes} item novo precisa ser criado no estoque antes de continuar.`
                : c.faltas.length + c.sobras
                  ? `${c.faltas.length + c.sobras} item com quantidade diferente da nota. Você pode continuar; a diferença fica registrada.`
                  : "Tudo confere com a nota."}
            </span>
            <div className="flex gap-2.5">
              <Button className="h-12 px-[18px]" onClick={restart}>
                Outra nota
              </Button>
              <Button
                variant="primary"
                className="h-12 px-5"
                disabled={!c.podeSeguir}
                onClick={() => setStep(3)}
              >
                Registrar entrada no estoque
              </Button>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-wrap items-start gap-5">
          <Card
            as="section"
            radius={18}
            className="flex w-full flex-[2_1_520px] flex-col gap-3.5 p-[22px]"
          >
            <div className="flex flex-col gap-1">
              <h2 className="m-0 text-18 font-semibold">
                A nota traz {nota.parcelas.length}{" "}
                {nota.parcelas.length === 1 ? "parcela" : "parcelas em boleto"}
              </h2>
              <p className="m-0 text-body">
                Viram contas a pagar com as datas do fornecedor, pelo valor da
                nota. Nada é criado até você confirmar.
              </p>
            </div>
            {nota.parcelas.map((p) => (
              <div
                key={p.id}
                className="flex min-h-16 items-center gap-3 rounded-14 border border-line bg-surface px-3.5 py-2.5"
              >
                <span className="flex flex-1 flex-col">
                  <strong className="font-semibold">{p.label}</strong>
                  <span className="text-13 text-support">
                    Vence {p.venc}, categoria {nota.categoria}
                  </span>
                </span>
                <strong className="text-17 font-bold">{brl(p.valor)}</strong>
              </div>
            ))}
            {categorias.length > 0 && (
              <SelectField
                label="Categoria no financeiro"
                value={nota.categoria}
                onChange={(e) =>
                  setNota({ ...nota, categoria: e.target.value })
                }
                options={categorias.map((x) => ({ value: x, label: x }))}
              />
            )}
            {Math.abs(somaParcelas - total) > 0.005 && (
              <Banner
                tone="warning"
                title="Parcelas diferentes do total dos itens"
              >
                As parcelas somam {brl(somaParcelas)} e os itens {brl(total)}.
                Confira o XML com o fornecedor.
              </Banner>
            )}
            {c.faltas.length > 0 && (
              <Banner tone="warning" title="Faltou mercadoria">
                {c.faltas
                  .map(
                    (x) =>
                      `Faltaram ${x.falta} un. de ${x.nome} (${brl(x.valor)})`,
                  )
                  .join("; ")}
                . O boleto segue o valor da nota; a falta fica como pendência
                com o fornecedor.
              </Banner>
            )}
          </Card>
          <Card
            as="section"
            radius={18}
            className="flex w-full flex-[1_1_300px] flex-col gap-3 p-[22px]"
          >
            <h2 className="m-0 text-16 font-semibold">Ao confirmar</h2>
            <div className="flex justify-between text-14">
              <span className="text-body">Entrada no estoque</span>
              <strong className="font-semibold">{c.unidades} unidades</strong>
            </div>
            <div className="flex justify-between text-14">
              <span className="text-body">Contas a pagar criadas</span>
              <strong className="font-semibold">{nota.parcelas.length}</strong>
            </div>
            <div className="flex justify-between border-b border-line-2 pb-2.5 text-14">
              <span className="text-body">Valor em contas</span>
              <strong className="font-semibold">{brl(somaParcelas)}</strong>
            </div>
            <Button
              variant="primary"
              size="lg"
              disabled={enviando}
              onClick={() => void confirm()}
            >
              Confirmar compra
            </Button>
            <Button onClick={() => setStep(2)}>Voltar à conferência</Button>
          </Card>
        </div>
      )}

      {step === 4 && (
        <Card
          as="section"
          radius={18}
          className="flex max-w-[620px] flex-col gap-3 p-7"
        >
          <span
            aria-hidden
            className="flex size-[52px] items-center justify-center rounded-full bg-ok-bg text-ok-ink"
          >
            <Icon name="ok" size={26} />
          </span>
          <h2 className="m-0 font-display text-26 font-semibold">
            Compra confirmada
          </h2>
          <p className="m-0 text-body">
            Entraram {c.unidades} unidades no estoque. {nota.parcelas.length}{" "}
            {nota.parcelas.length === 1
              ? "conta a pagar foi criada"
              : "contas a pagar foram criadas"}
            , {brl(somaParcelas)}, ligadas à NF-e {nota.numero}.
          </p>
          {resultado && resultado.pendencias > 0 && (
            <p className="m-0 text-body">
              {resultado.pendencias}{" "}
              {resultado.pendencias === 1 ? "item ficou" : "itens ficaram"} como
              pendência com o fornecedor. Resolva em Compras e fornecedores.
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/compras"
              className="flex h-12 items-center rounded-12 border border-field bg-surface px-[18px] font-semibold text-ink no-underline hover:bg-hover hover:text-ink"
            >
              Ver histórico do fornecedor
            </Link>
            <Button
              variant="primary"
              className="h-12 px-[18px]"
              onClick={restart}
            >
              Receber outra nota
            </Button>
          </div>
        </Card>
      )}
    </Page>
  );
}

function Cabecalho({ step }: { step: number }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <Link to="/compras" className="tap text-14 font-semibold no-underline">
          Compras e fornecedores
        </Link>
        <h1 className="m-0 font-display text-24 font-semibold md:text-30">
          Receber mercadoria com nota fiscal
        </h1>
      </header>
      <ol
        aria-label="Etapas"
        className="m-0 flex list-none flex-wrap gap-2 p-0"
      >
        {STEPS.map((l, i) => {
          const n = i + 1;
          return (
            <li
              key={l}
              aria-current={n === step ? "step" : undefined}
              className={cx(
                "flex h-9 items-center gap-2 rounded-full pr-3.5 pl-1.5 text-14",
                n === step
                  ? "bg-ink font-semibold text-white"
                  : n < step
                    ? "border border-line bg-surface font-semibold text-ok-ink"
                    : "border border-line bg-surface text-meta",
              )}
            >
              <span
                aria-hidden
                className={cx(
                  "flex size-6 items-center justify-center rounded-full text-12 font-bold",
                  n === step
                    ? "bg-surface text-ink"
                    : n < step
                      ? "bg-ok-bg text-ok-ink"
                      : "bg-chip text-body",
                )}
              >
                {n}
              </span>
              {l}
            </li>
          );
        })}
      </ol>
    </>
  );
}
