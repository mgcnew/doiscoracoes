import { useCallback } from 'react';
import { ErrorState, LoadingRows } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import type { ResumoWhatsapp as Resumo } from '@/domain/whatsapp';

const EVENTO: Record<string, string> = {
  confirmado: 'Confirmado',
  alterado: 'Alterado',
  pronto: 'Pronto para retirar',
  saiu: 'Saiu para entrega',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
};

const quando = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');

/** INT-002: o que o WhatsApp fez hoje, para perceber problema antes do cliente reclamar. */
export function ResumoWhatsapp() {
  const load = useCallback(() => services.whatsapp.resumo(), []);
  const res = useResource(load);
  if (res.status === 'loading') return <LoadingRows label="Carregando o resumo" />;
  if (res.status === 'error') return <ErrorState title="Não foi possível carregar o resumo" onRetry={res.reload} />;
  return <Conteudo r={res.data} />;
}

function Numero({ valor, rotulo, alerta }: { valor: number; rotulo: string; alerta?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-14 border border-line-3 px-2.5 py-3 sm:px-3.5">
      <strong className={alerta && valor > 0 ? 'text-22 font-semibold text-bad-ink tabular-nums' : 'text-22 font-semibold tabular-nums'}>{valor}</strong>
      <span className="text-13 text-support">{rotulo}</span>
    </div>
  );
}

function Conteudo({ r }: { r: Resumo }) {
  const { hoje } = r;
  return (
    <section className="flex flex-col gap-3 border-t border-line-3 pt-5">
      <h3 className="m-0 text-16 font-semibold">Hoje</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Numero valor={hoje.avisosEnviados} rotulo="avisos enviados" />
        <Numero valor={hoje.respostas} rotulo="respostas a quem escreveu" />
        <Numero valor={hoje.avisosComFalha} rotulo="avisos com falha" alerta />
        <Numero valor={hoje.avisosNaFila + hoje.avisosNaoEnviados} rotulo="avisos não enviados" alerta />
      </div>
      <p className="m-0 text-13 text-support">
        {r.bloqueados === 0
          ? 'Ninguém pediu para parar de receber mensagens.'
          : `${r.bloqueados} ${r.bloqueados === 1 ? 'contato pediu' : 'contatos pediram'} para não receber mensagens automáticas${hoje.pediramParaParar ? ` (${hoje.pediramParaParar} hoje)` : ''}. Se mandarem VOLTAR, voltam a receber.`}
      </p>

      {r.ultimasFalhas.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-13 font-semibold text-body">Avisos que não saíram (últimos 7 dias)</span>
          <ul className="m-0 flex list-none flex-col p-0">
            {r.ultimasFalhas.map((f, i) => (
              <li key={i} className="flex flex-col gap-x-3 gap-y-1 border-b border-line-3 py-2 text-14 [overflow-wrap:anywhere] last:border-b-0 md:flex-row md:items-baseline">
                <span className="w-[92px] flex-none text-13 text-meta tabular-nums">{quando(f.quando)}</span>
                <span className="font-semibold">
                  Pedido #{f.numero} · {EVENTO[f.evento] ?? f.evento}
                </span>
                <span className="min-w-0 text-13 text-support md:flex-1">{f.erro ?? (f.situacao === 'falhou' ? 'Falhou depois de 3 tentativas' : 'Não enviado')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
