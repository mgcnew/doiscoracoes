import { useCallback, useState } from 'react';
import { Banner, Button, ErrorState, Icon, LoadingRows, Switch, TextField, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import type { SituacaoRede } from '@/domain/rede';

const FUSO = 'America/Sao_Paulo';
const quando = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');

/**
 * EST-10: acesso só pela rede do restaurante. O computador do caixa é marcado como aparelho do
 * restaurante e mantém o endereço da rede em dia; depois, a regra é ligada daqui de dentro.
 */
export function AcessoRede() {
  const load = useCallback(() => services.rede.situacao(), []);
  const res = useResource(load);
  if (res.status === 'loading') return <LoadingRows label="Carregando o acesso pela rede" />;
  if (res.status === 'error') return <ErrorState title="Não foi possível carregar o acesso pela rede" onRetry={res.reload} />;
  return <Conteudo s={res.data} recarregar={res.reload} />;
}

function Conteudo({ s, recarregar }: { s: SituacaoRede; recarregar: () => void }) {
  const toast = useToast();
  const [nome, setNome] = useState('Computador do caixa');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const fazer = async (acao: () => Promise<void>, ok: string) => {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      toast.show({ message: ok, actionLabel: 'Ok' });
      recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally {
      setOcupado(false);
    }
  };

  if (!s.disponivel) {
    return (
      <>
        <h2 className="m-0 text-20 font-semibold">Acesso pela rede do restaurante</h2>
        <Banner tone="info" title="Só com o servidor">
          Na demonstração não há servidor para conferir de onde a pessoa entra. A regra funciona com a API.
        </Banner>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-20 font-semibold">Acesso pela rede do restaurante</h2>
        <p className="m-0 text-14 text-support">
          Com a regra ligada, só entra conectado ao Wi-Fi do restaurante quem não tem a permissão "Entrar fora do restaurante" (em Usuários e permissões).
          No 4G, de casa ou de outro lugar, essas pessoas não entram.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-14 border border-line-2 px-4 py-3.5">
        <span className="flex flex-col">
          <strong className="font-semibold">Exigir a rede do restaurante</strong>
          <span className="text-13 text-support">
            {s.aparelhos.length === 0
              ? 'Marque antes o computador do caixa como aparelho do restaurante.'
              : s.exigir
                ? 'Ligada: garçons, caixa e cozinha só entram pelo Wi-Fi do restaurante.'
                : 'Desligada: todos entram de qualquer lugar.'}
          </span>
        </span>
        <Switch
          checked={s.exigir}
          disabled={ocupado || (!s.exigir && s.aparelhos.length === 0)}
          onChange={(v) => void fazer(() => services.rede.definirExigencia(v), v ? 'Regra ligada.' : 'Regra desligada.')}
          label="Exigir a rede do restaurante"
        />
      </div>

      {s.aparelhos.length > 0 && (
        <Banner tone={s.esteNaRede ? 'success' : 'warning'} title={s.esteNaRede ? 'Este aparelho está na rede do restaurante' : 'Este aparelho não está na rede do restaurante'}>
          Endereço de agora: {s.esteEndereco || 'desconhecido'}.
          {!s.esteNaRede && ' Para ligar a regra, use um aparelho conectado ao Wi-Fi do restaurante.'}
        </Banner>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-16 font-semibold">Aparelhos do restaurante</h3>
        <p className="m-0 text-13 text-meta">
          O computador do caixa fica ligado o dia todo e avisa o servidor quando a operadora troca o endereço da internet. Marque-o daqui, conectado ao Wi-Fi do restaurante.
        </p>
        {s.aparelhos.length === 0 && <p className="m-0 text-14 text-meta">Nenhum aparelho marcado.</p>}
        {s.aparelhos.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-14 border border-line-2 px-4 py-3">
            <Icon name="imprimir" size={20} />
            <span className="flex min-w-[180px] flex-1 flex-col">
              <strong className="font-semibold">{a.nome}</strong>
              <span className="text-13 text-support">
                {[a.ipv4, a.ipv6].filter(Boolean).join(' · ') || 'sem endereço'}
                {a.vistoEm && `, visto em ${quando(a.vistoEm)}`}. Marcado por {a.criadoPor}.
              </span>
            </span>
            <Button size="sm" disabled={ocupado} onClick={() => void fazer(() => services.rede.remover(a.id), 'Aparelho removido.')}>
              Remover
            </Button>
          </div>
        ))}
        {!s.esteMarcado && (
          <div className="flex flex-wrap items-end gap-2">
            <TextField label="Nome deste aparelho" value={nome} onChange={(e) => setNome(e.target.value)} wrapperClassName="min-w-[220px] flex-1" />
            <Button
              variant="primary"
              disabled={ocupado || !nome.trim()}
              onClick={() => void fazer(() => services.rede.marcarEsteAparelho(nome.trim()), 'Este aparelho agora é do restaurante.')}
            >
              Marcar este aparelho
            </Button>
          </div>
        )}
        {s.esteMarcado && <p className="m-0 text-13 font-semibold text-ok-ink">Este aparelho já é um dos aparelhos do restaurante.</p>}
      </div>
      {erro && <span className="text-13 font-medium text-bad-ink">{erro}</span>}
    </>
  );
}
