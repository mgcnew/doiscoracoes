import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon, useToast } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { useOrders } from '@/hooks/useOrders';
import { horaCurta, useAgora } from '@/hooks/useAgora';
import { services } from '@/services';
import { COZINHA_ATRASO_MIN, isLate, vaiParaCozinha } from '@/domain/pedidos';
import { cx } from '@/lib/cx';
import { useCarregando } from '@/hooks/useLive';
import { EsqueletoPagina } from '@/components/ui/Esqueleto';
import { useTitulo } from '@/hooks/useTitulo';
import { tocarAviso } from '@/lib/som';
import { useTelaAcesa } from '@/hooks/useTelaAcesa';

const SOM_COZINHA = 'dc.cozinha.som';

/**
 * Tela da cozinha (artboard tablet deitado 1024). Tela cheia, sem menu,
 * letras grandes. Mostra os pedidos "Em preparo" do quadro.
 */
/** Até a primeira carga chegar, o esqueleto da tela (e não "nada cadastrado"). */
export function CozinhaPage() {
  useTitulo('Cozinha');
  const carregando = useCarregando(services.pedidos);
  return carregando ? <EsqueletoPagina formato="quadro" titulo="Cozinha" /> : <CozinhaPageConteudo />;
}

function CozinhaPageConteudo() {
  const orders = useOrders();
  const toast = useToast();
  const agora = useAgora();
  // Minutos para destacar o pedido atrasado, das Configurações; até chegar, o padrão.
  const [atraso, setAtraso] = useState(COZINHA_ATRASO_MIN);
  useEffect(() => {
    void services.configuracoes.atrasoCozinha().then(setAtraso, () => undefined);
  }, []);
  // PED-005: pedido só com o que não vai para a cozinha (bebidas) não aparece aqui.
  const list = orders.filter((o) => o.stage === 'preparo' && o.itens.some(vaiParaCozinha)).sort((a, b) => (b.minutos ?? 0) - (a.minutos ?? 0));

  // AVI-001 (h): a tela da cozinha não apaga.
  useTelaAcesa(true);
  // UX-40: campainha quando entra pedido novo para preparar (não na primeira carga). Dá para silenciar.
  const [som, setSom] = useState(() => {
    try {
      return localStorage.getItem(SOM_COZINHA) !== '0';
    } catch {
      return true;
    }
  });
  const vistos = useRef<Set<number> | null>(null);
  useEffect(() => {
    const ids = new Set(list.map((o) => o.id));
    const novos = vistos.current ? [...ids].some((id) => !vistos.current?.has(id)) : false;
    vistos.current = ids;
    if (novos && som) tocarAviso();
  }, [list, som]);
  const alternarSom = () => {
    const v = !som;
    setSom(v);
    try {
      localStorage.setItem(SOM_COZINHA, v ? '1' : '0');
    } catch {
      // Sem armazenamento: vale só nesta tela.
    }
    if (v) tocarAviso();
  };

  const done = async (id: number, onde: string) => {
    try {
      await services.pedidos.update(id, { stage: 'pronto', tempo: 'pronto agora' });
    } catch (e) {
      return toast.show({ message: e instanceof Error ? e.message : 'Não foi possível marcar como pronto.' });
    }
    toast.show({
      message: `${onde} (#${id}) pronto. O atendimento vê na hora.`,
      undo: () => void services.pedidos.update(id, { stage: 'preparo', tempo: 'agora' }),
    });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-band text-16 leading-[1.4]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface px-5 py-3">
        <div className="flex items-center gap-4">
          <Link to="/" aria-label="Sair da tela da cozinha">
            <Logo width={120} />
          </Link>
          <h1 className="m-0 font-display text-24 font-semibold">Cozinha</h1>
          <span className="text-16 text-body">
            <strong className="text-ink">{list.length}</strong> em preparo
          </span>
        </div>
        <span className="flex items-center gap-3">
          <button
            type="button"
            onClick={alternarSom}
            aria-pressed={som}
            className="h-11 rounded-12 border border-line bg-surface px-3.5 text-15 font-semibold text-ink hover:bg-hover"
          >
            {som ? 'Som ligado' : 'Som desligado'}
          </button>
          <span className="font-display text-26 font-semibold">{services.auth.demo ? '20h40' : horaCurta(agora)}</span>
        </span>
      </header>
      <div className="grid flex-1 content-start gap-3.5 p-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {list.length === 0 && (
          <div className="col-span-full rounded-18 bg-surface p-[60px] text-center text-20 text-body">Nenhum pedido para preparar agora.</div>
        )}
        {list.map((t) => {
          const late = isLate(t, atraso);
          return (
            <article
              key={t.id}
              className={cx('flex min-h-[300px] flex-col gap-3 rounded-18 bg-surface p-4', late ? 'border-2 border-warn' : 'border border-line')}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <strong className="font-display text-24 font-semibold">{t.onde}</strong>
                  <span className="text-14 text-support">
                    #{t.id}, {t.tipo === 'mesa' ? 'salão' : t.cliente ?? t.quem}
                  </span>
                </div>
                <span className={cx('rounded-10 px-2.5 py-1 text-18 font-bold whitespace-nowrap', late ? 'bg-warn-bg text-warn-ink' : 'bg-chip text-body')}>
                  {late && <span className="sr-only">Atrasado, </span>}
                  {t.minutos ?? 0} min
                </span>
              </div>
              <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 border-t border-dashed border-field p-0 pt-3">
                {/* Prato pesado já está servido e bebida não é da cozinha (PED-005): não aparecem aqui. */}
                {t.itens.filter(vaiParaCozinha).map((i, k) => (
                  <li key={k} className="flex flex-col gap-1">
                    <span className="text-[19px] leading-[1.25] font-semibold">
                      <span className="inline-block min-w-[34px] font-bold">{i.q}x</span>
                      {i.nome}
                    </span>
                    {i.obs && <span className="ml-[34px] self-start rounded-[8px] bg-warn-bg px-2.5 py-[3px] text-16 font-bold text-warn-ink">{i.obs}</span>}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void done(t.id, t.onde)}
                className="flex h-[60px] items-center justify-center gap-2.5 rounded-14 border-0 bg-ok text-[19px] font-bold text-white hover:bg-ok-ink"
              >
                <Icon name="ok" size={24} strokeWidth={2.4} />
                Pronto
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
