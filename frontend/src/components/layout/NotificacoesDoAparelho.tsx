import { useEffect, useState } from 'react';
import { Button, Icon, useToast } from '@/components/ui';
import { ativar, desativar, ehIos, enviarTeste, situacao, type SituacaoNotificacoes } from '@/lib/notificacoes';

/**
 * AVI-001 (g): no menu da pessoa, ligar as notificações deste aparelho (chegam com o celular
 * bloqueado). No iPhone, só com o sistema adicionado à Tela de Início.
 */
export function NotificacoesDoAparelho() {
  const toast = useToast();
  const [s, setS] = useState<SituacaoNotificacoes | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void situacao().then(setS, () => setS('sem_suporte'));
  }, []);

  if (!s || s === 'sem_servidor') return null;

  const agir = async (f: () => Promise<void>) => {
    setOcupado(true);
    try {
      await f();
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível. Tente de novo.' });
    } finally {
      setOcupado(false);
    }
  };

  const texto: Record<SituacaoNotificacoes, string> = {
    sem_servidor: '',
    sem_suporte: 'Este navegador não recebe notificações. No celular, use o Chrome (Android) ou o Safari com o sistema na Tela de Início (iPhone).',
    instalar_no_iphone: 'No iPhone, as notificações só chegam com o sistema na Tela de Início: toque em Compartilhar e depois em "Adicionar à Tela de Início". Abra pelo ícone e volte aqui.',
    desligado_no_servidor: 'As notificações ainda não foram ligadas no servidor.',
    bloqueado: ehIos()
      ? 'As notificações foram bloqueadas. Libere em Ajustes → Notificações → 2 Corações.'
      : 'As notificações foram bloqueadas neste navegador. Libere no cadeado ao lado do endereço → Notificações → Permitir, e toque em Ativar de novo.',
    ativo: 'Ligadas neste aparelho: os avisos chegam mesmo com o celular bloqueado.',
    inativo: 'Receba os avisos (pedido novo, pronto, mesa pedindo a conta) mesmo com o celular bloqueado ou o sistema fechado.',
  };

  return (
    <section aria-label="Notificações deste aparelho" className="flex flex-col gap-2 rounded-12 border border-line bg-surface p-3">
      <span className="flex items-center gap-2 font-semibold">
        <Icon name="sino" size={18} />
        Notificações neste aparelho
      </span>
      <span className="text-13 text-body">{texto[s]}</span>
      {(s === 'inativo' || s === 'bloqueado') && (
        <Button
          variant="primary"
          loading={ocupado}
          onClick={() =>
            void agir(async () => {
              const r = await ativar();
              setS(r);
              if (r === 'ativo') toast.show({ message: 'Notificações ligadas neste aparelho.' });
            })
          }
        >
          Ativar notificações
        </Button>
      )}
      {s === 'ativo' && (
        <span className="flex flex-wrap gap-2">
          <Button
            size="sm"
            loading={ocupado}
            onClick={() =>
              void agir(async () => {
                const n = await enviarTeste();
                toast.show({ message: n ? 'Notificação de teste enviada: deve chegar em alguns segundos.' : 'Nenhum aparelho recebeu. Toque em Desativar e ative de novo.' });
              })
            }
          >
            Enviar um teste
          </Button>
          <Button
            size="sm"
            variant="quiet"
            disabled={ocupado}
            onClick={() =>
              void agir(async () => {
                await desativar();
                setS('inativo');
              })
            }
          >
            Desativar
          </Button>
        </span>
      )}
    </section>
  );
}
