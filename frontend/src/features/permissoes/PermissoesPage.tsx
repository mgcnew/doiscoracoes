import { useCallback, useState } from 'react';
import { Avatar, Banner, Button, Card, ErrorState, LoadingRows, Modal, Segmented, SelectField, Switch, Tag, TextField, useToast } from '@/components/ui';
import { PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import type { ProfileId } from '@/domain/access';
import {
  FIXAS_DO_PERFIL,
  GRUPOS_PERMISSOES,
  PERFIS_EQUIPE,
  alteracoes,
  iniciaisDe,
  normalizar,
  permissoesIniciais,
  type Escala,
  type FuncaoTurno,
  type PermissaoId,
  type PessoaEquipe,
  type TelaInicial,
} from '@/domain/equipe';
import { cx } from '@/lib/cx';

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');

/**
 * Usuários e permissões (artboard desktop 1440), por pessoa (C-06): o perfil dá o
 * ponto de partida e cada permissão é ligada ou desligada para a pessoa.
 * Com a API, salvar muda o acesso de verdade e fica na auditoria.
 */
export function UsuariosEPermissoes() {
  const load = useCallback(() => services.equipe.listar(), []);
  const equipe = useResource(load);
  return (
    <>
      {equipe.status === 'loading' && <LoadingRows label="Carregando equipe" />}
      {equipe.status === 'error' && <ErrorState title="Não foi possível carregar a equipe" onRetry={equipe.reload} />}
      {equipe.status === 'ready' && <Equipe inicial={equipe.data} />}
    </>
  );
}

type Acao = { tipo: 'desativar' | 'redefinir'; pessoa: PessoaEquipe };

function Equipe({ inicial }: { inicial: PessoaEquipe[] }) {
  const toast = useToast();
  const [pessoas, setPessoas] = useState(inicial);
  const [selId, setSelId] = useState(inicial[0]?.id ?? null);
  const [novo, setNovo] = useState(false);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [pinMostrado, setPinMostrado] = useState<{ nome: string; pin: string; novo: boolean } | null>(null);
  const sel = pessoas.find((p) => p.id === selId) ?? null;

  const atualizar = (p: PessoaEquipe) => setPessoas((lista) => lista.map((x) => (x.id === p.id ? p : x)));

  const reativar = async (p: PessoaEquipe) => {
    try {
      atualizar(await services.equipe.reativar(p.id));
      toast.show({ message: `Acesso de ${p.nome} reativado.` });
    } catch (e) {
      toast.show({ message: msg(e) });
    }
  };

  return (
    <>
      <PageHeader
        title="Usuários e permissões"
        size="md"
        description="Quem tem acesso total pode tudo. Para as outras pessoas, o perfil dá o ponto de partida e cada permissão pode ser ajustada."
        actions={
          <Button variant="primary" onClick={() => setNovo(true)}>
            Cadastrar pessoa
          </Button>
        }
      />
      {services.auth.demo && (
        <Banner tone="info" title="Demonstração" className="mb-4">
          As mudanças ficam só nesta aba e não alteram o acesso de ninguém.
        </Banner>
      )}
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-labelledby="us-t" className="flex w-full flex-[1_1_300px] flex-col px-[18px] py-4 lg:max-w-[380px]">
          <h2 id="us-t" className="m-0 mb-2 text-16 font-semibold">
            Equipe
          </h2>
          {pessoas.map((u) => (
            <button
              key={u.id}
              type="button"
              aria-pressed={u.id === selId}
              onClick={() => setSelId(u.id)}
              className={cx(
                'flex items-center gap-2.5 border-0 border-t border-line-3 bg-transparent px-1.5 py-[9px] text-left text-ink hover:bg-hover',
                u.id === selId && 'bg-wine-50',
                !u.ativo && 'opacity-60',
              )}
            >
              <Avatar initials={iniciaisDe(u.nome)} tone={u.acessoTotal ? 'wine' : 'neutral'} size={36} />
              <span className="flex flex-1 flex-col">
                <span className="text-14 font-semibold">{u.nome}</span>
                <span className="text-13 text-meta">{u.ativo ? u.escala ? 'Atendimento e entrega por turno' : u.cargo : 'Acesso desativado'}</span>
              </span>
              {u.acessoTotal && <span className="rounded-full bg-wine-50 px-2 py-0.5 text-12 font-bold whitespace-nowrap text-wine">Acesso total</span>}
            </button>
          ))}
        </Card>
        {sel && (
          <Editor
            // Recomeça o rascunho ao trocar de pessoa ou depois de salvar.
            key={`${sel.id}:${sel.perfil}:${sel.permissoes.join()}:${sel.cargo}:${sel.telaInicial}:${sel.ativo}:${sel.escala?.almoco}:${sel.escala?.noite}`}
            pessoa={sel}
            onSalvo={atualizar}
            onAcao={(tipo) => setAcao({ tipo, pessoa: sel })}
            onReativar={() => void reativar(sel)}
          />
        )}
      </div>

      <NovaPessoa
        open={novo}
        onClose={() => setNovo(false)}
        onCriada={({ pessoa, pinInicial }) => {
          setPessoas((lista) => [...lista, pessoa]);
          setSelId(pessoa.id);
          setPinMostrado({ nome: pessoa.nome, pin: pinInicial, novo: true });
        }}
      />
      <MotivoModal
        acao={acao}
        onClose={() => setAcao(null)}
        onFeito={(r) => {
          if (r.pessoa) atualizar(r.pessoa);
          if (r.pin && acao) setPinMostrado({ nome: acao.pessoa.nome, pin: r.pin, novo: false });
          else if (acao) toast.show({ message: `Acesso de ${acao.pessoa.nome} desativado.` });
        }}
      />
      <Modal
        open={!!pinMostrado}
        onClose={() => setPinMostrado(null)}
        title={pinMostrado?.novo ? `Cadastro de ${pinMostrado.nome} feito` : `Novo código de ${pinMostrado?.nome ?? ''}`}
        footer={
          <Button variant="primary" className="w-full" onClick={() => setPinMostrado(null)}>
            Já anotei
          </Button>
        }
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="text-14 text-body">Entregue este código à pessoa. Ele aparece só agora.</span>
          <span aria-label="Código provisório" className="font-display text-[44px] font-semibold tracking-[0.3em]">
            {pinMostrado?.pin}
          </span>
          <span className="text-13 text-meta">No primeiro acesso, o sistema pede para a pessoa escolher um código só dela.</span>
        </div>
      </Modal>
    </>
  );
}

function Editor({
  pessoa,
  onSalvo,
  onAcao,
  onReativar,
}: {
  pessoa: PessoaEquipe;
  onSalvo: (p: PessoaEquipe) => void;
  onAcao: (tipo: Acao['tipo']) => void;
  onReativar: () => void;
}) {
  const toast = useToast();
  const [perfil, setPerfil] = useState<ProfileId>(pessoa.perfil);
  const [cargo, setCargo] = useState(pessoa.cargo);
  const [escala, setEscala] = useState<Escala | null>(pessoa.escala ?? null);
  const [tela, setTela] = useState<TelaInicial>(pessoa.telaInicial ?? 'mesas');
  const [perms, setPerms] = useState<PermissaoId[]>(pessoa.permissoes);
  const [busy, setBusy] = useState(false);

  const acessoTotal = perfil === 'proprietario';
  const mudouCampos = Number(escala?.almoco !== pessoa.escala?.almoco || escala?.noite !== pessoa.escala?.noite) + Number(perfil !== pessoa.perfil) + Number(cargo.trim() !== pessoa.cargo) + Number(perfil === 'atendente' && tela !== (pessoa.telaInicial ?? 'mesas'));
  const changed = mudouCampos + (acessoTotal ? 0 : alteracoes(perms, pessoa.permissoes));

  const trocarPerfil = (p: ProfileId) => {
    setEscala(null);
    setPerfil(p);
    // Igual ao backend: trocar o perfil recomeça pelo padrão do novo perfil.
    setPerms(p === pessoa.perfil ? pessoa.permissoes : permissoesIniciais(p));
  };

  const salvar = async () => {
    if (escala && !Object.values(escala).includes('ambos') && !(Object.values(escala).includes('atendente') && Object.values(escala).includes('entregador')))
      return toast.show({ message: 'Escolha pelo menos um turno para cada função.' });
    if (!cargo.trim()) return toast.show({ message: 'Informe o cargo que aparece na tela.' });
    setBusy(true);
    try {
      const salvo = await services.equipe.alterar(pessoa.id, {
        cargo: cargo.trim(),
        escala,
        perfil,
        ...(perfil === 'atendente' && { telaInicial: tela }),
        ...(!acessoTotal && { permissoes: perms }),
      });
      onSalvo(salvo);
      toast.show({ message: `Alterações de ${pessoa.nome} salvas.${services.auth.demo ? ' (demonstração)' : ''}` });
    } catch (e) {
      toast.show({ message: msg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="section" radius={18} aria-labelledby="pf-t" className="flex min-w-0 flex-[3_1_560px] flex-col gap-4 p-5 md:p-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 id="pf-t" className="m-0 text-18 font-semibold">
          {pessoa.nome}
        </h2>
        {!pessoa.ativo && <Tag tone="neutral">Acesso desativado</Tag>}
      </div>
      <div className="grid gap-3.5 md:grid-cols-2">
        <SelectField label="Perfil de acesso" value={perfil} onChange={(e) => trocarPerfil(e.target.value as ProfileId)} options={PERFIS_EQUIPE} />
        <TextField label="Cargo que aparece na tela" value={cargo} onChange={(e) => setCargo(e.target.value)} />
      </div>
      {(perfil === 'atendente' || perfil === 'entregador') && (
        <fieldset className="m-0 grid min-w-0 gap-3 rounded-12 border border-line p-4">
          <label className="flex items-center gap-3 font-semibold">
            <input type="checkbox" className="size-5 accent-wine" checked={!!escala} onChange={e => {
              if (e.target.checked) {
                if (perfil === 'entregador') {
                  trocarPerfil('atendente');
                  if (perms.includes('acesso_externo')) setPerms(normalizar('atendente', [...permissoesIniciais('atendente'), 'acesso_externo']));
                }
                setEscala({ almoco: 'atendente', noite: 'entregador' });
              } else trocarPerfil(pessoa.perfil === 'entregador' ? 'entregador' : 'atendente');
            }} />
            Atendimento e entrega por turno
          </label>
          {escala && <>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['almoco','noite'] as const).map(t => (
                <SelectField key={t} label={t === 'almoco' ? 'Almoço' : 'Noite'} value={escala[t]}
                  onChange={e => setEscala({ ...escala, [t]: e.target.value as FuncaoTurno })}
                  options={[
                    { value: 'atendente', label: 'Garçom / atendente' },
                    { value: 'entregador', label: 'Entregador' },
                    { value: 'ambos', label: 'As duas funções' },
                    { value: 'folga', label: 'Sem acesso' },
                  ]} />
              ))}
            </div>
            <p className="m-0 text-14 text-meta">Usa os horários do restaurante: cada função vale de 1 hora antes do turno até 2 horas depois que ele termina. Fora disso, o acesso fica bloqueado. As permissões abaixo valem no atendimento. Para usar o sistema na rua, confira o acesso externo.</p>
          </>}
        </fieldset>
      )}
      {perfil === 'atendente' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Tela inicial</span>
          <Segmented<TelaInicial>
            label="Tela inicial"
            value={tela}
            onChange={setTela}
            options={[
              { value: 'mesas', label: 'Mesas' },
              { value: 'pedidos', label: 'Pedidos' },
            ]}
          />
        </div>
      )}
      {acessoTotal ? (
        <Banner tone="info" title="Acesso total">
          Pode tudo, inclusive cadastrar a equipe, mudar permissões, parâmetros financeiros e integrações. O sistema não deixa ficar sem nenhuma conta assim.
        </Banner>
      ) : (
        <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
          {GRUPOS_PERMISSOES.map((g) => (
            <div key={g.nome} className="flex flex-col rounded-14 border border-line-2 px-3.5 py-3">
              <h3 className="m-0 mb-1 text-14 font-semibold text-body">{g.nome}</h3>
              {g.perms.map((p) => {
                const fixa = FIXAS_DO_PERFIL[perfil]?.includes(p.id) ?? false;
                return (
                  <div key={p.id} className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line-3 py-1.5 first-of-type:border-t-0">
                    <span className="flex flex-col">
                      <span className="text-14 font-medium">{p.label}</span>
                      {p.help && (p.id !== 'cx_proprio' || fixa) && <span className="text-12 text-meta">{p.help}</span>}
                    </span>
                    <Switch
                      checked={perms.includes(p.id)}
                      disabled={fixa}
                      label={p.label}
                      onChange={(on) => setPerms(normalizar(perfil, on ? [...perms, p.id] : perms.filter((x) => x !== p.id)))}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-13 text-support">
          {changed ? `${changed} ${changed === 1 ? 'alteração não salva' : 'alterações não salvas'}` : 'Sem alterações. Vale na próxima ação da pessoa, sem precisar sair.'}
        </span>
        <Button variant="primary" className="h-12 px-5" disabled={!changed || busy} onClick={() => void salvar()}>
          Salvar alterações de {pessoa.nome}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2.5 border-t border-line-3 pt-4">
        <Button variant="secondary" onClick={() => onAcao('redefinir')} disabled={!pessoa.ativo}>
          Gerar código novo
        </Button>
        {pessoa.ativo ? (
          <Button variant="danger" onClick={() => onAcao('desativar')}>
            Desativar acesso
          </Button>
        ) : (
          <Button variant="secondary" onClick={onReativar}>
            Reativar acesso
          </Button>
        )}
      </div>
    </Card>
  );
}

function MotivoModal({
  acao,
  onClose,
  onFeito,
}: {
  acao: Acao | null;
  onClose: () => void;
  onFeito: (r: { pessoa?: PessoaEquipe; pin?: string }) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const desativar = acao?.tipo === 'desativar';

  const fechar = () => {
    setMotivo('');
    setErro(null);
    onClose();
  };

  const confirmar = async () => {
    if (!acao) return;
    if (!motivo.trim()) return setErro('Informe o motivo. Ele fica registrado.');
    setBusy(true);
    try {
      if (desativar) onFeito({ pessoa: await services.equipe.desativar(acao.pessoa.id, motivo.trim()) });
      else onFeito({ pin: await services.equipe.redefinirPin(acao.pessoa.id, motivo.trim()) });
      fechar();
    } catch (e) {
      setErro(msg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!acao}
      onClose={fechar}
      title={desativar ? `Desativar o acesso de ${acao?.pessoa.nome ?? ''}?` : `Gerar código novo para ${acao?.pessoa.nome ?? ''}?`}
      subtitle={
        desativar
          ? 'A pessoa sai do sistema na hora. O cadastro e o histórico ficam; dá para reativar depois.'
          : 'O código atual deixa de valer, a pessoa sai dos aparelhos e, se estiver bloqueada, é liberada.'
      }
      footer={
        <div className="flex w-full gap-2.5">
          <Button variant="secondary" className="flex-1" onClick={fechar}>
            Cancelar
          </Button>
          <Button variant={desativar ? 'danger' : 'primary'} className="flex-1" disabled={busy} onClick={() => void confirmar()}>
            {desativar ? 'Desativar' : 'Gerar código'}
          </Button>
        </div>
      }
    >
      <TextField label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} error={erro ?? undefined} placeholder={desativar ? 'Ex.: saiu da equipe' : 'Ex.: esqueceu o código'} />
    </Modal>
  );
}

function NovaPessoa({
  open,
  onClose,
  onCriada,
}: {
  open: boolean;
  onClose: () => void;
  onCriada: (r: { pessoa: PessoaEquipe; pinInicial: string }) => void;
}) {
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('');
  const [perfil, setPerfil] = useState<ProfileId>('atendente');
  const [tela, setTela] = useState<TelaInicial>('mesas');
  const [erros, setErros] = useState<{ nome?: string; cargo?: string; geral?: string }>({});
  const [busy, setBusy] = useState(false);

  const fechar = () => {
    setNome('');
    setCargo('');
    setPerfil('atendente');
    setErros({});
    onClose();
  };

  const cadastrar = async () => {
    const e: typeof erros = {};
    if (!nome.trim()) e.nome = 'Informe o nome.';
    if (!cargo.trim()) e.cargo = 'Informe o cargo, ex.: Garçom.';
    setErros(e);
    if (e.nome || e.cargo) return;
    setBusy(true);
    try {
      onCriada(
        await services.equipe.cadastrar({ nome: nome.trim(), cargo: cargo.trim(), perfil, ...(perfil === 'atendente' && { telaInicial: tela }) }),
      );
      fechar();
    } catch (err) {
      setErros({ geral: msg(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={fechar}
      title="Cadastrar pessoa"
      subtitle="O sistema gera um código de acesso provisório."
      footer={
        <Button variant="primary" className="w-full" disabled={busy} onClick={() => void cadastrar()}>
          Cadastrar
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        {erros.geral && (
          <Banner tone="danger" title="Não foi possível cadastrar" role="alert">
            {erros.geral}
          </Banner>
        )}
        <TextField label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} error={erros.nome} />
        <TextField label="Cargo que aparece na tela" value={cargo} onChange={(e) => setCargo(e.target.value)} error={erros.cargo} placeholder="Ex.: Garçom" />
        <SelectField label="Perfil de acesso" value={perfil} onChange={(e) => setPerfil(e.target.value as ProfileId)} options={PERFIS_EQUIPE} />
        {perfil === 'atendente' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-14 font-semibold">Tela inicial</span>
            <Segmented<TelaInicial>
              label="Tela inicial"
              value={tela}
              onChange={setTela}
              options={[
                { value: 'mesas', label: 'Mesas' },
                { value: 'pedidos', label: 'Pedidos' },
              ]}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
