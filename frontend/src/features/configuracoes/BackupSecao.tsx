import { useCallback, useState } from 'react';
import { Banner, Button, Icon, Modal, TextField, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import type { ResumoBackup } from '@/services/contracts/backup';

const dataHora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const tamanho = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function salvarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const nomeAgora = () => `doiscoracoes-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.dcbackup`;

/**
 * EST-07a: baixar o backup (com senha), os automáticos guardados no servidor e restaurar a partir
 * de um arquivo. Só os proprietários chegam aqui.
 */
export function BackupSecao() {
  const toast = useToast();
  const load = useCallback(() => services.backup.guardados(), []);
  const guardados = useResource(load);
  const [baixando, setBaixando] = useState<null | { nome?: string }>(null);
  const [restaurando, setRestaurando] = useState(false);
  const lista = guardados.data ?? [];

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="m-0 text-14 text-body">
          Um arquivo com tudo: produtos, pedidos, clientes, equipe, caixa e financeiro, mais as fotos e os documentos. Ele sai <strong className="text-ink">protegido por uma senha</strong> que você escolhe: guarde o arquivo e a senha em lugares diferentes. Sem a senha, ninguém abre o backup, nem o restaurante.
        </p>
        <span className="flex flex-wrap gap-2">
          <Button variant="primary" icon="baixar" onClick={() => setBaixando({})}>
            Baixar backup agora
          </Button>
          <Button icon="config" onClick={() => setRestaurando(true)}>
            Restaurar de um arquivo
          </Button>
        </span>
      </div>

      <div className="flex flex-col gap-1.5 border-t border-line-2 pt-4">
        <strong className="text-15 font-semibold">Guardados no servidor</strong>
        <span className="text-13 text-support">Um por dia, de madrugada, guardando os 7 últimos. Antes de cada restauração, o sistema também guarda como estava.</span>
        {lista.length === 0 && <span className="py-2 text-14 text-meta">{guardados.status === 'loading' ? 'Carregando…' : 'Nenhum ainda: o primeiro sai na próxima madrugada.'}</span>}
        {lista.map((b) => (
          <div key={b.nome} className="flex flex-wrap items-center gap-2.5 border-t border-line-3 py-2">
            <Icon name={b.tipo === 'automatico' ? 'calendario' : 'devolucao'} size={18} className="text-meta" />
            <span className="flex min-w-[180px] flex-1 flex-col">
              <span className="text-14 font-semibold">{b.tipo === 'automatico' ? 'Automático' : 'Antes de restaurar'}</span>
              <span className="text-13 text-support">
                {dataHora(b.criadoEm)}, {tamanho(b.tamanho)}
              </span>
            </span>
            <Button size="sm" icon="baixar" onClick={() => setBaixando({ nome: b.nome })}>
              Baixar
            </Button>
          </div>
        ))}
      </div>

      {baixando && (
        <BaixarComSenha
          titulo={baixando.nome ? 'Baixar backup guardado' : 'Baixar backup agora'}
          onClose={() => setBaixando(null)}
          onBaixar={async (senha) => {
            const blob = baixando.nome ? await services.backup.baixarGuardado(baixando.nome, senha) : await services.backup.baixar(senha);
            salvarArquivo(blob, baixando.nome ? baixando.nome.replace(/^/, 'doiscoracoes-') : nomeAgora());
            toast.show({ message: 'Backup baixado. Guarde o arquivo e a senha em lugares diferentes.' });
          }}
        />
      )}
      {restaurando && <Restaurar onClose={() => setRestaurando(false)} />}
    </>
  );
}

function BaixarComSenha({ titulo, onClose, onBaixar }: { titulo: string; onClose: () => void; onBaixar: (senha: string) => Promise<void> }) {
  const [senha, setSenha] = useState('');
  const [repete, setRepete] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ok = senha.length >= 8 && senha === repete;
  const baixar = async () => {
    setOcupado(true);
    try {
      await onBaixar(senha);
      onClose();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível baixar.');
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={titulo}
      width={460}
      variant="dialog"
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" loading={ocupado} disabled={!ok} onClick={() => void baixar()}>
            Baixar
          </Button>
        </>
      }
    >
      <TextField label="Senha do backup" type="password" value={senha} autoComplete="new-password" onChange={(e) => setSenha(e.target.value)} hint="Pelo menos 8 caracteres. Sem ela, o backup não abre." />
      <TextField label="Repita a senha" type="password" value={repete} autoComplete="new-password" onChange={(e) => setRepete(e.target.value)} error={repete && senha !== repete ? 'As senhas não são iguais.' : undefined} />
      <Banner tone="warning" title="A senha não se recupera">
        Se esquecer a senha, este arquivo não pode ser aberto por ninguém.
      </Banner>
      {erro && (
        <span role="alert" className="text-14 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}

function Restaurar({ onClose }: { onClose: () => void }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [senha, setSenha] = useState('');
  const [conferido, setConferido] = useState<{ token: string; resumo: ResumoBackup } | null>(null);
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const agir = async (f: () => Promise<void>) => {
    setOcupado(true);
    setErro('');
    try {
      await f();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally {
      setOcupado(false);
    }
  };
  const conferir = () =>
    agir(async () => {
      if (arquivo) setConferido(await services.backup.conferir(arquivo, senha));
    });
  const restaurar = () =>
    agir(async () => {
      if (!conferido) return;
      await services.backup.restaurar(conferido.token, confirmacao.trim());
      // Todas as sessões caem com a restauração: volta para a entrada.
      window.location.assign('/entrar');
    });
  const r = conferido?.resumo;

  return (
    <Modal
      open
      onClose={onClose}
      title="Restaurar de um arquivo"
      width={520}
      variant="dialog"
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          {conferido ? (
            <Button variant="danger" loading={ocupado} disabled={confirmacao.trim() !== 'RESTAURAR'} onClick={() => void restaurar()}>
              Apagar tudo e restaurar
            </Button>
          ) : (
            <Button variant="primary" loading={ocupado} disabled={!arquivo || !senha} onClick={() => void conferir()}>
              Conferir o arquivo
            </Button>
          )}
        </>
      }
    >
      {!conferido ? (
        <>
          <label className="flex flex-col gap-1.5 text-14 font-semibold">
            Arquivo do backup (.dcbackup)
            <input type="file" accept=".dcbackup,application/octet-stream" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="text-14 font-normal" />
          </label>
          <TextField label="Senha do backup" type="password" value={senha} autoComplete="off" onChange={(e) => setSenha(e.target.value)} />
          <p className="m-0 text-13 text-support">Conferir só abre o arquivo e mostra o que ele tem. Nada muda ainda.</p>
        </>
      ) : (
        r && (
          <>
            <div className="flex flex-col gap-1 rounded-14 bg-bg p-4 text-14">
              <strong className="font-semibold">Backup de {dataHora(r.criadoEm)}</strong>
              <span className="text-body">
                {r.pedidos} pedidos, {r.produtos} produtos, {r.clientes} clientes, {r.pessoas} pessoas da equipe, {r.arquivos} fotos e documentos.
              </span>
            </div>
            <Banner tone="danger" title="Tudo o que está no sistema agora será substituído">
              Pedidos, caixa, cadastros e fotos voltam a ser os do backup. Antes, o sistema guarda uma cópia de como está agora (aparece em "Guardados no servidor"). Todos precisarão entrar de novo.
            </Banner>
            <TextField label='Para confirmar, digite RESTAURAR' value={confirmacao} autoComplete="off" onChange={(e) => setConfirmacao(e.target.value)} />
          </>
        )
      )}
      {erro && (
        <span role="alert" className="text-14 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}
