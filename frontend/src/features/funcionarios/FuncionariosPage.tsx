import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Avatar, Banner, Button, ButtonLink, Card, EmptyState, ErrorState, EscolherFoto, FiltroResponsivo, Icon, LoadingRows, Segmented, TextField, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { useUser } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { PROFILES } from '@/domain/access';
import { descreverPagamento, iniciais, mascararCpf, type FichaCompleta, type FuncionarioResumo } from '@/domain/funcionarios';
import { brl } from '@/lib/format';
import { cx } from '@/lib/cx';
import { FuncionarioForm } from '../cadastros/FuncionarioForm';
import { FichaForm } from './FichaForm';
import { AcessoDialog, AdiantamentoDialog, DesligarDialog, PinDialog } from './Dialogos';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';

type Aba = 'ficha' | 'salario' | 'documentos' | 'adiantamentos';

const ABAS_FICHA = (documentos?: number): Array<{ value: Aba; label: string }> => [
  { value: 'ficha', label: 'Dados' },
  { value: 'salario', label: 'Salário' },
  { value: 'documentos', label: `Documentos${documentos ? ` (${documentos})` : ''}` },
  { value: 'adiantamentos', label: 'Adiantamentos' },
];

/**
 * Funcionários (FUN-001 a FUN-003): a equipe, com ou sem acesso ao sistema. A ficha (dados pessoais,
 * salário que vira conta a pagar) e os documentos são só dos proprietários; a gerente vê nome,
 * função e contato. Não é folha de pagamento.
 */
export function FuncionariosPage() {
  const user = useUser();
  const dono = user.profile === 'proprietario';
  const toast = useToast();
  const load = useCallback(() => services.funcionarios.listar(), []);
  const lista = useResource(load);
  const [curId, setCurId] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [pin, setPin] = useState<{ nome: string; pin: string } | null>(null);
  const [verDesligados, setVerDesligados] = useState(false);

  if (lista.status === 'loading')
    return <EsqueletoPagina formato="lista" titulo="Funcionários" />;
  if (lista.status === 'error')
    return (
      <Page>
        <ErrorState title="A equipe não carregou" onRetry={lista.reload} />
      </Page>
    );

  const todos = lista.data;
  const ativos = todos.filter((f) => f.ativo);
  const desligados = todos.filter((f) => !f.ativo);
  const atual = todos.find((f) => f.id === curId) ?? ativos[0] ?? todos[0];

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Funcionários"
        description="Cadastro da equipe, salário e documentos. Não é folha de pagamento: INSS, FGTS, 13º e férias ficam com o contador."
        actions={dono && <Button onClick={() => setForm(true)}>Cadastrar funcionário</Button>}
      />
      <Link to="/escala" className="inline-flex min-h-11 items-center gap-2 self-start rounded-12 border border-line bg-surface px-4 font-semibold text-wine no-underline">
        <Icon name="funcionarios" size={18} /> Escala de trabalho
      </Link>
      {services.funcionarios.demo && (
        <Banner tone="info" title="Demonstração">
          Os dados valem até recarregar a página; com o servidor, o salário vira conta a pagar e os documentos ficam guardados.
        </Banner>
      )}
      {todos.length === 0 ? (
        <EmptyState icon="funcionarios" title="Ninguém cadastrado ainda">
          Cadastre a equipe, inclusive quem não usa o sistema.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5 md:flex-row md:items-start">
          <Card as="aside" radius={18} aria-label="Lista de funcionários" className="flex w-full flex-col gap-0.5 p-2 md:sticky md:top-6 md:w-[300px] md:flex-none">
            {ativos.map((f) => (
              <ItemLista key={f.id} f={f} ativo={f.id === atual?.id} dono={dono} onClick={() => setCurId(f.id)} />
            ))}
            {desligados.length > 0 && (
              <>
                <button
                  type="button"
                  aria-expanded={verDesligados}
                  onClick={() => setVerDesligados((v) => !v)}
                  className="mt-1 flex min-h-10 items-center gap-2 rounded-10 border-0 border-t border-line-2 bg-transparent px-2.5 text-left text-13 font-semibold text-meta hover:bg-hover"
                >
                  <Icon name={verDesligados ? 'chevronBaixo' : 'chevronDireita'} size={16} />
                  Desligados ({desligados.length})
                </button>
                {verDesligados && desligados.map((f) => <ItemLista key={f.id} f={f} ativo={f.id === atual?.id} dono={dono} onClick={() => setCurId(f.id)} />)}
              </>
            )}
          </Card>
          {atual && (dono ? <Detalhe key={atual.id} resumo={atual} onMudou={lista.reload} onPin={setPin} /> : <Contato f={atual} />)}
        </div>
      )}

      <FuncionarioForm
        open={form}
        onClose={() => setForm(false)}
        onSave={(r) => {
          setCurId(r.id);
          lista.reload();
          if (r.pin) setPin({ nome: r.nome, pin: r.pin });
          else toast.show({ message: `${r.nome} cadastrado(a). Complete a ficha com os dados pessoais e o salário.` });
        }}
      />
      <PinDialog dados={pin} onClose={() => setPin(null)} />
    </Page>
  );
}

function ItemLista({ f, ativo, dono, onClick }: { f: FuncionarioResumo; ativo: boolean; dono: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={ativo ? 'true' : undefined}
      onClick={onClick}
      className={cx('flex min-h-[58px] w-full items-center gap-3 rounded-12 border-0 px-2.5 py-2 text-left text-ink', ativo ? 'bg-wine-50' : 'bg-transparent hover:bg-hover', !f.ativo && 'opacity-70')}
    >
      <Avatar initials={iniciais(f.nome)} tone="neutral" foto={f.foto} size={36} className="bg-chip" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{f.apelido ?? f.nome}</span>
        <span className="truncate text-13 text-meta">
          {f.funcao}
          {!f.ativo && f.desligamento ? `, desligado em ${f.desligamento}` : ''}
          {/* UX-66: o selo vai junto da função, sem cortar o texto. */}
          {f.ativo && !f.acesso && ' · sem acesso'}
        </span>
      </span>
      {/* UX-65: o valor diz o que é. */}
      {dono && f.ativo && (f.adiantamento ?? 0) > 0 && (
        <span className="flex flex-none flex-col items-end leading-tight">
          <span className="text-12 text-meta">deve</span>
          <span className="text-13 font-bold whitespace-nowrap text-warn-ink">{brl(f.adiantamento ?? 0)}</span>
        </span>
      )}
    </button>
  );
}

/** O que a gerente vê (FUN-003): nome, função e contato. */
function Contato({ f }: { f: FuncionarioResumo }) {
  return (
    <Card as="section" radius={18} className="flex min-w-0 flex-1 flex-col gap-3 p-5 md:p-6">
      <h2 className="m-0 font-display text-24 font-semibold">{f.nome}</h2>
      <Dados
        itens={[
          ['Função', f.funcao],
          ['Celular', f.celular],
          ['Admissão', f.admissao],
          ['Acesso ao sistema', f.acesso ? 'Usa o sistema' : 'Não usa o sistema'],
        ]}
      />
      <p className="m-0 text-13 text-meta">Dados pessoais, salário e documentos ficam só com os proprietários.</p>
    </Card>
  );
}

function Dados({ itens }: { itens: Array<[string, ReactNode]> }) {
  return (
    <dl className="m-0 grid gap-x-6 gap-y-3.5 [grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr))]">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-13 font-semibold text-meta">{rotulo}</dt>
          <dd className={cx('m-0 text-15 break-words', valor ? 'text-ink' : 'text-meta')}>{valor || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function Detalhe({ resumo, onMudou, onPin }: { resumo: FuncionarioResumo; onMudou: () => void; onPin: (p: { nome: string; pin: string }) => void }) {
  const toast = useToast();
  const load = useCallback(() => services.funcionarios.ficha(resumo.id), [resumo.id]);
  const res = useResource(load);
  const [aba, setAba] = useState<Aba>('ficha');
  const [editando, setEditando] = useState<false | 'ficha' | 'salario'>(false);
  const [dialogo, setDialogo] = useState<null | 'acesso' | 'desligar' | 'adiantamento' | 'acerto'>(null);
  const [foto, setFoto] = useState(false);

  if (res.status === 'loading')
    return (
      <Card className="esqueleto-atrasado min-w-0 flex-1 p-5">
        <LoadingRows label="Carregando a ficha" />
      </Card>
    );
  if (res.status === 'error')
    return (
      <div className="min-w-0 flex-1">
        <ErrorState title="A ficha não carregou" onRetry={res.reload} />
      </div>
    );

  const d = res.data;
  const p = d.pessoa;
  const nome = p.apelido ?? p.nome.split(/\s+/)[0] ?? p.nome;
  const recarregar = () => {
    res.reload();
    onMudou();
  };

  return (
    <section aria-label={`Ficha de ${p.nome}`} className="flex min-w-0 flex-1 flex-col gap-4">
      <Card radius={18} className="flex flex-col gap-4 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            {/* FOT-001: os proprietários põem, trocam ou tiram a foto de qualquer pessoa. */}
            <button type="button" aria-label={resumo.foto ? `Trocar a foto de ${p.nome}` : `Pôr foto de ${p.nome}`} onClick={() => setFoto(true)} className="group relative flex-none rounded-full border-0 bg-transparent p-0">
              <Avatar initials={iniciais(p.nome)} tone="neutral" foto={resumo.foto} size={56} className="bg-chip" />
              <span aria-hidden className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-surface bg-ink text-white group-hover:bg-wine">
                <Icon name="camera" size={13} />
              </span>
            </button>
            <EscolherFoto
              aberto={foto}
              titulo={`Foto de ${nome}`}
              formato="pessoa"
              atual={resumo.foto}
              onClose={() => setFoto(false)}
              onEscolher={async (base64, dataUrl) => {
                await services.fotos.daPessoa(resumo.id, { base64, dataUrl });
                onMudou();
              }}
              onTirar={async () => {
                await services.fotos.daPessoa(resumo.id, null);
                onMudou();
              }}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="m-0 font-display text-24 font-semibold">{p.nome}</h2>
              <span className="text-14 text-support">
                {p.funcao}
                {d.ficha.admissao && `, desde ${d.ficha.admissao}`}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-13">
                {!p.ativo ? (
                  <span className="rounded-full bg-warn-bg px-2 py-0.5 font-semibold text-warn-ink">Desligado em {d.desligamento?.data}</span>
                ) : p.acesso ? (
                  <span className="rounded-full bg-ok-bg px-2 py-0.5 font-semibold text-ok-ink">Usa o sistema: {PROFILES.find((x) => x.id === p.perfil)?.label}</span>
                ) : (
                  <span className="rounded-full bg-chip px-2 py-0.5 font-semibold text-body">Não usa o sistema</span>
                )}
              </span>
            </div>
          </div>
          {p.ativo && (
            <div className="flex flex-wrap gap-2">
              <Button icon="nota" onClick={() => setEditando('ficha')}>
                Editar ficha
              </Button>
              {p.acesso ? (
                <Button
                  variant="quiet"
                  onClick={async () => {
                    try {
                      await services.funcionarios.tirarAcesso(p.id);
                      toast.show({ message: `${nome} não usa mais o sistema. A ficha continua.` });
                      recarregar();
                    } catch (e) {
                      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível tirar o acesso.' });
                    }
                  }}
                >
                  Tirar acesso
                </Button>
              ) : (
                <Button variant="quiet" onClick={() => setDialogo('acesso')}>
                  Dar acesso
                </Button>
              )}
              <Button variant="quiet" onClick={() => setDialogo('desligar')}>
                Desligar
              </Button>
            </div>
          )}
        </div>
        {/* Celular: as quatro partes da ficha numa lista suspensa; no desktop, as abas. */}
        <FiltroResponsivo label="Parte da ficha" value={aba} onChange={setAba} options={ABAS_FICHA(resumo.documentos)}>
          <Segmented label="Seções da ficha" value={aba} onChange={setAba} options={ABAS_FICHA(resumo.documentos)} className="no-scrollbar max-w-full self-start overflow-x-auto" />
        </FiltroResponsivo>
      </Card>

      {aba === 'ficha' && (
        <Card radius={18} className="flex flex-col gap-4 p-5 md:p-6">
          <Dados
            itens={[
              ['CPF', d.ficha.cpf && mascararCpf(d.ficha.cpf)],
              ['RG', d.ficha.rg],
              ['Nascimento', d.ficha.nascimento],
              ['Celular', p.celular],
              ['Endereço', d.ficha.endereco],
              ['Contato de emergência', d.ficha.contatoEmergencia],
              ['Pix ou conta para pagamento', d.ficha.dadosPagamento],
              ['Admissão', d.ficha.admissao],
            ]}
          />
          {d.ficha.observacoes && (
            <div className="flex flex-col gap-0.5 border-t border-line-3 pt-3">
              <span className="text-13 font-semibold text-meta">Observações</span>
              <p className="m-0 text-15 whitespace-pre-line">{d.ficha.observacoes}</p>
            </div>
          )}
          {d.desligamento && (
            <Banner tone="warning" title={`Desligado em ${d.desligamento.data}`}>
              {d.desligamento.motivo}
            </Banner>
          )}
        </Card>
      )}

      {aba === 'salario' && <Salario d={d} onDefinir={() => setEditando('salario')} />}
      {aba === 'documentos' && <Documentos pessoaId={p.id} onMudou={onMudou} />}
      {aba === 'adiantamentos' && <Adiantamentos d={d} onNovo={(t) => setDialogo(t)} />}

      {editando && (
        <FichaForm
          nome={nome}
          inicial={d.ficha}
          fazEntregas={p.fazEntregas || p.perfil === 'entregador'}
          foco={editando === 'salario' ? 'salario' : undefined}
          onClose={() => setEditando(false)}
          onSalvar={async (f) => {
            await services.funcionarios.salvarFicha(p.id, f);
            setEditando(false);
            toast.show({ message: `Ficha de ${nome} salva.` });
            recarregar();
          }}
        />
      )}
      {dialogo === 'acesso' && (
        <AcessoDialog
          nome={nome}
          onClose={() => setDialogo(null)}
          onFeito={async (perfil, tela) => {
            const novo = await services.funcionarios.darAcesso(p.id, perfil, tela);
            setDialogo(null);
            onPin({ nome, pin: novo });
            recarregar();
          }}
        />
      )}
      {dialogo === 'desligar' && (
        <DesligarDialog
          nome={nome}
          temSalario={!!d.ficha.pagamento}
          onClose={() => setDialogo(null)}
          onFeito={async (data, motivo) => {
            await services.funcionarios.desligar(p.id, data, motivo);
            setDialogo(null);
            toast.show({ message: `${nome} foi desligado(a).` });
            recarregar();
          }}
        />
      )}
      {(dialogo === 'adiantamento' || dialogo === 'acerto') && (
        <AdiantamentoDialog
          tipo={dialogo}
          pessoa={{ id: p.id, nome }}
          saldo={d.saldoAdiantamento}
          onClose={() => setDialogo(null)}
          onFeito={() => {
            setDialogo(null);
            toast.show({ message: dialogo === 'adiantamento' ? 'Adiantamento registrado.' : 'Acerto registrado.' });
            recarregar();
          }}
        />
      )}
    </section>
  );
}

function Salario({ d, onDefinir }: { d: FichaCompleta; onDefinir: () => void }) {
  const pg = d.ficha.pagamento;
  return (
    <Card radius={18} className="flex flex-col gap-4 p-5 md:p-6">
      {pg ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-13 font-semibold text-meta">Salário</span>
            <strong className="text-20 font-semibold">{descreverPagamento(pg)}</strong>
            <span className="text-13 text-support">{pg.periodicidade === 'diario' ? 'A diária de entrega entra no acerto com as taxas. As demais funções vão para Contas a pagar.' : 'Cada pagamento vira uma conta a pagar na categoria Funcionários.'}</span>
          </div>
          {d.pessoa.ativo && <Button onClick={onDefinir}>Alterar</Button>}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-15 text-body">Sem salário lançado em Contas a pagar.</span>
          {d.pessoa.ativo && (
            <Button variant="primary" onClick={onDefinir}>
              Definir salário
            </Button>
          )}
        </div>
      )}
      {d.contasDeSalario.length > 0 && (
        <div className="flex flex-col">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h3 className="m-0 text-16 font-semibold">Contas de salário</h3>
            <Link to="/financeiro" className="tap text-14 font-semibold no-underline">
              Abrir Contas a pagar
            </Link>
          </div>
          {d.contasDeSalario.map((c) => {
            const quitada = c.pago >= c.valor;
            return (
              <div key={c.id} className="flex items-center gap-3 border-t border-line-3 py-2.5">
                <span className="w-24 flex-none text-14 tabular-nums">{c.vencimento}</span>
                <span className="min-w-0 flex-1 text-14 text-body">{c.descricao}</span>
                <span className={cx('rounded-full px-2 py-0.5 text-12 font-semibold', quitada ? 'bg-ok-bg text-ok-ink' : c.pago > 0 ? 'bg-warn-bg text-warn-ink' : 'bg-chip text-body')}>
                  {quitada ? 'Paga' : c.pago > 0 ? `Falta ${brl(c.valor - c.pago)}` : 'A pagar'}
                </span>
                <strong className="w-24 text-right font-semibold tabular-nums">{brl(c.valor)}</strong>
              </div>
            );
          })}
        </div>
      )}
      <p className="m-0 text-13 text-meta">Ao pagar o salário, em Financeiro → Contas a pagar → Pagar salário, você vê o que ele deve e decide quanto descontar.</p>
    </Card>
  );
}

function Documentos({ pessoaId, onMudou }: { pessoaId: string; onMudou: () => void }) {
  const toast = useToast();
  const load = useCallback(() => services.funcionarios.documentos(pessoaId), [pessoaId]);
  const res = useResource(load);
  const input = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    if (!arquivo) return setErro('Escolha o arquivo.');
    if (!nome.trim()) return setErro('Dê um nome ao documento, ex.: RG.');
    if (arquivo.size > 10 * 1024 * 1024) return setErro('O arquivo passa de 10 MB.');
    setEnviando(true);
    setErro('');
    try {
      await services.funcionarios.anexar(pessoaId, nome.trim(), arquivo);
      setNome('');
      setArquivo(null);
      if (input.current) input.current.value = '';
      toast.show({ message: 'Documento anexado.' });
      res.reload();
      onMudou();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível anexar.');
    } finally {
      setEnviando(false);
    }
  };

  const abrir = async (id: string) => {
    // Abre a aba antes da espera: o navegador bloqueia janela aberta depois de um await.
    const janela = window.open('', '_blank');
    try {
      const blob = await services.funcionarios.abrir(pessoaId, id);
      const url = URL.createObjectURL(blob);
      if (janela) janela.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      janela?.close();
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível abrir.' });
    }
  };

  return (
    <Card radius={18} className="flex flex-col gap-4 p-5 md:p-6">
      <div className="flex flex-col gap-2.5">
        <h3 className="m-0 text-16 font-semibold">Anexar documento</h3>
        <div className="flex flex-wrap items-end gap-2">
          <TextField label="Nome do documento" value={nome} placeholder="Ex.: RG, carteira de trabalho, atestado" onChange={(e) => setNome(e.target.value)} wrapperClassName="min-w-[220px] flex-1" />
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="sr-only"
            id={`doc-${pessoaId}`}
            onChange={(e) => {
              setArquivo(e.target.files?.[0] ?? null);
              setErro('');
            }}
          />
          <label htmlFor={`doc-${pessoaId}`} className="flex h-12 cursor-pointer items-center gap-2 rounded-12 border-[1.5px] border-field bg-surface px-4 text-15 font-semibold text-ink hover:bg-hover">
            <Icon name="notaUpload" size={18} />
            {arquivo ? 'Trocar arquivo' : 'Escolher arquivo'}
          </label>
          <Button variant="primary" className="h-12" loading={enviando} disabled={!arquivo} onClick={() => void enviar()}>
            Anexar
          </Button>
        </div>
        <span className={cx('text-13', erro ? 'font-semibold text-bad-ink' : 'text-meta')} role={erro ? 'alert' : undefined}>
          {erro || (arquivo ? `${arquivo.name}, ${tamanho(arquivo.size)}` : 'PDF ou foto (JPG, PNG, WebP), até 10 MB. Só os proprietários veem.')}
        </span>
      </div>
      <div className="flex flex-col">
        {res.status === 'loading' && <LoadingRows label="Carregando documentos" />}
        {res.status === 'error' && <ErrorState title="Os documentos não carregaram" onRetry={res.reload} />}
        {res.status === 'ready' && res.data.length === 0 && <p className="m-0 border-t border-line-3 py-3 text-14 text-meta">Nenhum documento anexado.</p>}
        {res.status === 'ready' &&
          res.data.map((doc) => (
            <div key={doc.id} className="flex flex-wrap items-center gap-3 border-t border-line-3 py-2.5">
              <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-10 bg-subtle text-body">
                <Icon name={doc.tipo === 'application/pdf' ? 'nota' : 'camera'} size={18} />
              </span>
              <span className="flex min-w-[160px] flex-1 flex-col">
                <span className="font-semibold">{doc.nome}</span>
                <span className="text-13 text-meta">
                  {doc.tipo === 'application/pdf' ? 'PDF' : 'Foto'}, {tamanho(doc.tamanho)}, enviado por {doc.enviadoPor} em {new Date(doc.enviadoEm).toLocaleDateString('pt-BR')}
                </span>
              </span>
              <Button size="sm" onClick={() => void abrir(doc.id)}>
                Abrir
              </Button>
              <Button
                size="sm"
                variant="quiet"
                onClick={async () => {
                  await services.funcionarios.arquivar(pessoaId, doc.id);
                  toast.show({ message: `${doc.nome} saiu da lista. O arquivo continua guardado.` });
                  res.reload();
                  onMudou();
                }}
              >
                Tirar da lista
              </Button>
            </div>
          ))}
      </div>
    </Card>
  );
}

const tamanho = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

function Adiantamentos({ d, onNovo }: { d: FichaCompleta; onNovo: (t: 'adiantamento' | 'acerto') => void }) {
  return (
    <Card radius={18} className="flex flex-col gap-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-13 font-semibold text-meta">Em aberto</span>
          <strong className={cx('text-22 font-semibold', d.saldoAdiantamento > 0 && 'text-warn-ink')}>{brl(d.saldoAdiantamento)}</strong>
        </div>
        {d.pessoa.ativo && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onNovo('adiantamento')}>Registrar adiantamento</Button>
            {/* C-Q14: consumo é um pedido de balcão pelo preço do cardápio, que baixa o estoque. */}
            <ButtonLink to={`/pedidos/novo?consumo=${d.pessoa.id}`}>Registrar consumo</ButtonLink>
            <Button variant="primary" disabled={d.saldoAdiantamento <= 0} onClick={() => onNovo('acerto')}>
              Fazer acerto
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-col">
        {d.adiantamentos.length === 0 && <p className="m-0 border-t border-line-3 py-3 text-14 text-meta">Nenhum adiantamento.</p>}
        {d.adiantamentos.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line-3 py-2.5">
            <span className="w-12 flex-none text-13 text-meta tabular-nums">{a.em}</span>
            {/* FUN-004: o acerto com valor negativo é um desconto no salário que foi desfeito. */}
            <span className={cx('w-[96px] flex-none rounded-full px-2 py-0.5 text-center text-12 font-bold', a.tipo === 'acerto' && a.valor > 0 ? 'bg-ok-bg text-ok-ink' : 'bg-warn-bg text-warn-ink')}>
              {a.tipo === 'adiantamento' ? 'Adiantamento' : a.tipo === 'consumo' ? 'Consumo' : a.valor < 0 ? 'Desfeito' : 'Acerto'}
            </span>
            <span className="min-w-[160px] flex-1 text-14 text-body">
              {a.motivo} <span className="text-meta">({a.autor})</span>
            </span>
            <strong className={cx('font-bold whitespace-nowrap tabular-nums', a.tipo === 'acerto' && a.valor > 0 && 'text-ok-ink')}>
              {a.tipo === 'acerto' && a.valor > 0 ? '− ' : a.tipo === 'acerto' ? '+ ' : ''}
              {brl(Math.abs(a.valor))}
            </strong>
          </div>
        ))}
      </div>
      <p className="m-0 text-13 text-meta">
        Consumo (pizza para levar) é um pedido pelo preço do cardápio: "Registrar consumo" abre o Novo pedido de balcão já com o funcionário. O desconto é feito ao pagar o salário, em Financeiro.
      </p>
    </Card>
  );
}
