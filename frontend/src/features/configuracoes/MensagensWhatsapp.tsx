import { useCallback, useState } from 'react';
import { Banner, Button, ErrorState, Icon, IconButton, LoadingRows, TextArea, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { EXPLICACAO_DO_MARCADOR, previaDaMensagem, type MensagensDoTipo } from '@/domain/whatsapp';
import { cx } from '@/lib/cx';

/**
 * INT-002: as versões de cada mensagem do WhatsApp. O sistema sorteia uma a cada envio, sem repetir
 * a última que o cliente recebeu; versão que usa um dado que falta (ex.: o nome) fica de fora.
 */
export function MensagensWhatsapp() {
  const load = useCallback(() => services.whatsapp.mensagens(), []);
  const res = useResource(load);
  const [aberto, setAberto] = useState<string | null>(null);
  if (res.status === 'loading') return <LoadingRows label="Carregando as mensagens" />;
  if (res.status === 'error') return <ErrorState title="Não foi possível carregar as mensagens" onRetry={res.reload} />;
  if (!res.data.length) return null;

  return (
    <section className="flex flex-col gap-3 border-t border-line-3 pt-5 [overflow-wrap:anywhere]">
      <div className="flex max-w-[62ch] flex-col gap-1">
        <h3 className="m-0 text-16 font-semibold">Mensagens</h3>
        <p className="m-0 text-14 text-body">
          Cada situação tem várias versões. A cada envio o sistema sorteia uma, sem repetir a última que o cliente recebeu, para a conversa não parecer de robô.
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {res.data.map((t) => (
          <li key={t.id} className="border-b border-line-3 last:border-b-0">
            <button
              type="button"
              aria-expanded={aberto === t.id}
              onClick={() => setAberto(aberto === t.id ? null : t.id)}
              className="tap flex w-full items-center gap-3 border-0 bg-transparent px-0 py-3 text-left"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <strong className="text-15 font-semibold text-ink">{t.titulo}</strong>
                <span className="text-13 text-support">
                  {t.mensagens.length} {t.mensagens.length === 1 ? 'versão' : 'versões'} · {t.padrao ? 'textos do sistema' : 'personalizadas'}
                </span>
              </span>
              <Icon name="chevronBaixo" size={18} className={cx('flex-none transition-transform', aberto === t.id && 'rotate-180')} />
            </button>
            {aberto === t.id && <Editor tipo={t} aoSalvar={res.reload} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Editor({ tipo, aoSalvar }: { tipo: MensagensDoTipo; aoSalvar: () => void }) {
  const toast = useToast();
  const [lista, setLista] = useState<string[]>(tipo.mensagens);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [sorteada, setSorteada] = useState(0);
  const alterada = JSON.stringify(lista) !== JSON.stringify(tipo.mensagens);
  const preenchidas = lista.filter((m) => m.trim());
  const previa = preenchidas.length ? previaDaMensagem(preenchidas[sorteada % preenchidas.length] ?? '') : '';

  const salvar = async (mensagens: string[], aviso: string) => {
    setSalvando(true);
    setErro('');
    try {
      await services.whatsapp.salvarMensagens(tipo.id, mensagens);
      toast.show({ message: aviso, actionLabel: 'Ok' });
      aoSalvar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-5">
      <p className="m-0 text-14 text-body">{tipo.quando}</p>

      <div className="flex flex-col gap-1.5">
        <span className="text-13 font-semibold text-body">Pode usar nas mensagens</span>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-13 text-support">
          {tipo.marcadores.map((m) => (
            <li key={m}>
              <code className="rounded-md bg-chip px-1.5 py-0.5 text-ink">{`{${m}}`}</code> {EXPLICACAO_DO_MARCADOR[m]}
            </li>
          ))}
        </ul>
      </div>

      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {lista.map((m, i) => (
          <li key={i} className="flex items-start gap-2">
            <TextArea
              label={`Versão ${i + 1}`}
              value={m}
              rows={Math.min(6, Math.max(2, m.split('\n').length + 1))}
              maxLength={1000}
              wrapperClassName="min-w-0 flex-1"
              onChange={(e) => setLista(lista.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <IconButton icon="lixeira" label={`Apagar a versão ${i + 1}`} className="mt-7" disabled={lista.length === 1} onClick={() => setLista(lista.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ol>
      <div>
        <Button size="sm" icon="novo" onClick={() => setLista([...lista, ''])}>
          Adicionar versão
        </Button>
      </div>

      {previa && (
        <div className="flex flex-col gap-2">
          <span className="text-13 font-semibold text-body">Como chega para o cliente (exemplo)</span>
          <div className="max-w-[44ch] whitespace-pre-wrap rounded-14 rounded-tl-sm bg-[#DCF8C6] px-3.5 py-2.5 text-15 text-[#111B21] shadow-sm">{previa}</div>
          {preenchidas.length > 1 && (
            <div>
              <Button size="sm" variant="quiet" onClick={() => setSorteada((n) => n + 1)}>
                Ver outra versão
              </Button>
            </div>
          )}
        </div>
      )}

      {erro && (
        <Banner tone="danger" title="Não foi possível salvar">
          {erro}
        </Banner>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={!alterada || !preenchidas.length} loading={salvando} onClick={() => void salvar(preenchidas, 'Mensagens salvas.')}>
          Salvar
        </Button>
        {alterada && (
          <Button variant="quiet" disabled={salvando} onClick={() => setLista(tipo.mensagens)}>
            Desfazer
          </Button>
        )}
        {!tipo.padrao && (
          <Button variant="quiet" disabled={salvando} onClick={() => void salvar([], 'Voltaram os textos do sistema.')}>
            Voltar aos textos do sistema
          </Button>
        )}
      </div>
    </div>
  );
}
