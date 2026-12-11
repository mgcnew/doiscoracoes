import { useCallback } from 'react';
import { Button, ErrorState, LoadingRows, Modal } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { ROTULO_MOVIMENTO, resumoDoCaixa, type CaixaDoRelatorio } from '@/domain/relatorios';
import { brl } from '@/lib/format';
import { escapar, imprimirHtml } from '@/lib/imprimir';
import { cx } from '@/lib/cx';

const FUSO = 'America/Sao_Paulo';
const hora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h');
const dia = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
const sinal = (v: number) => `${v < 0 ? '−' : ''}${brl(Math.abs(v))}`;
const titulo = (c: CaixaDoRelatorio) => `Caixa ${c.periodo === 'dia' ? 'do dia' : 'da noite'} de ${c.operador}, ${dia(c.abertoEm)}`;
const rotuloDiferenca = (d: number | null) => (d === null ? '—' : d === 0 ? 'Bateu' : d > 0 ? `Sobrou ${brl(d)}` : `Faltou ${brl(-d)}`);

/**
 * REL-007 (e): um caixa do período, aberto: o que entrou e o que saiu da gaveta, a conferência,
 * o recebido fora da gaveta e cada lançamento com a hora e quem fez. Imprime na bobina ou em folha.
 */
export function CaixaAberto({ id, onClose }: { id: string; onClose: () => void }) {
  const load = useCallback(() => services.relatorios.caixa(id), [id]);
  const res = useResource(load);
  const c = res.data;
  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={560}
      title={c ? titulo(c) : 'Caixa'}
      subtitle={c ? `Das ${hora(c.abertoEm)} ${c.fechadoEm ? `às ${hora(c.fechadoEm)}` : 'até agora (ainda aberto)'}${c.fechadoPor ? `, fechado por ${c.fechadoPor}` : ''}.` : undefined}
      footer={
        c && (
          <div className="flex w-full flex-wrap gap-2">
            <Button variant="primary" icon="imprimir" onClick={() => void imprimir(c, 'bobina')}>
              Imprimir na bobina
            </Button>
            <Button icon="baixar" onClick={() => void imprimir(c, 'folha')}>
              Imprimir em folha ou PDF
            </Button>
          </div>
        )
      }
    >
      {res.status === 'loading' && <LoadingRows rows={6} />}
      {res.status === 'error' && <ErrorState title="O caixa não carregou" onRetry={res.reload} />}
      {c && <Conteudo c={c} />}
    </Modal>
  );
}

function Linha({ rotulo, valor, forte, tom }: { rotulo: string; valor: string; forte?: boolean; tom?: 'bom' | 'ruim' }) {
  return (
    <div className={cx('flex justify-between gap-3 text-14', forte && 'font-bold')}>
      <span className={forte ? '' : 'text-body'}>{rotulo}</span>
      <span className={cx('tabular-nums', tom === 'bom' && 'text-ok-ink', tom === 'ruim' && 'text-bad-ink')}>{valor}</span>
    </div>
  );
}

function Conteudo({ c }: { c: CaixaDoRelatorio }) {
  const r = resumoDoCaixa(c);
  const fora = c.foraDaGaveta.filter((f) => f.valor !== 0);
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Entrou" className="flex flex-col gap-1.5">
        <h3 className="m-0 text-15 font-semibold">Entrou na gaveta</h3>
        <Linha rotulo="Abertura com o fundo contado" valor={brl(c.fundo)} />
        {r.entrou.map((x) => (
          <Linha key={x.rotulo} rotulo={x.rotulo} valor={brl(x.valor)} />
        ))}
        <Linha rotulo="Total que entrou" valor={brl(c.fundo + r.totalEntrou)} forte />
      </section>
      <section aria-label="Saiu" className="flex flex-col gap-1.5">
        <h3 className="m-0 text-15 font-semibold">Saiu da gaveta</h3>
        {r.saiu.length === 0 && <p className="m-0 text-14 text-meta">Nada saiu.</p>}
        {r.saiu.map((x) => (
          <Linha key={x.rotulo} rotulo={x.rotulo} valor={sinal(x.valor)} />
        ))}
        {r.saiu.length > 0 && <Linha rotulo="Total que saiu" valor={sinal(r.totalSaiu)} forte />}
      </section>
      <section aria-label="Conferência" className="flex flex-col gap-1.5 rounded-12 bg-subtle px-3 py-2.5">
        <h3 className="m-0 text-15 font-semibold">Conferência</h3>
        <Linha rotulo="Esperado na gaveta" valor={c.esperado === null ? '—' : brl(c.esperado)} />
        {c.primeiraContagem !== null && c.primeiraContagem !== c.contado && <Linha rotulo="Primeira contagem" valor={brl(c.primeiraContagem)} />}
        <Linha rotulo="Contado" valor={c.contado === null ? 'Ainda aberto' : brl(c.contado)} />
        <Linha rotulo="Diferença" valor={rotuloDiferenca(c.diferenca)} forte tom={c.diferenca === null ? undefined : c.diferenca === 0 ? 'bom' : 'ruim'} />
        {c.justificativa && <p className="m-0 text-13 text-body">Justificativa: {c.justificativa}</p>}
        {c.diferenca !== null && c.diferenca !== 0 && <p className="m-0 text-13 text-support">{c.reconhecido ? 'O proprietário já deu ciência.' : 'Ainda sem a ciência do proprietário.'}</p>}
      </section>
      {fora.length > 0 && (
        <section aria-label="Fora da gaveta" className="flex flex-col gap-1.5">
          <h3 className="m-0 text-15 font-semibold">Recebido fora da gaveta</h3>
          {fora.map((f) => (
            <Linha key={f.nome} rotulo={f.nome} valor={brl(f.valor)} />
          ))}
          <p className="m-0 text-13 text-support">Não entra no esperado da gaveta: confira na maquininha e no extrato.</p>
        </section>
      )}
      <section aria-label="Lançamentos" className="flex flex-col">
        <h3 className="m-0 mb-1 text-15 font-semibold">Cada lançamento</h3>
        {c.movimentos.length === 0 && <p className="m-0 text-14 text-meta">Nenhum lançamento além da abertura.</p>}
        {c.movimentos.map((m) => (
          <div key={m.id} className={cx('grid grid-cols-[52px_1fr_auto] items-baseline gap-x-3 border-t border-line-3 py-2 text-14', m.revertido && 'text-meta line-through')}>
            <span className="text-13 text-meta tabular-nums">{hora(m.em)}</span>
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">{ROTULO_MOVIMENTO[m.tipo] ?? m.tipo}</span>
              <span className="text-13 text-support">
                {m.descricao} · {m.autor}
                {m.lancadoDepois && ' · lançado depois'}
              </span>
            </span>
            <span className={cx('tabular-nums', m.valor < 0 ? 'text-bad-ink' : 'text-ok-ink', m.revertido && 'text-meta')}>{sinal(m.valor)}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

/** A mesma conta do relatório, para a bobina da Celark ou para a folha. */
function imprimir(c: CaixaDoRelatorio, formato: 'bobina' | 'folha') {
  const r = resumoDoCaixa(c);
  const linha = (a: string, b: string, forte = false) => `<div class="linha${forte ? ' forte' : ''}"><span>${escapar(a)}</span><span>${escapar(b)}</span></div>`;
  const fora = c.foraDaGaveta.filter((f) => f.valor !== 0);
  const html = [
    '<h1>Fechamento do caixa</h1>',
    `<div class="centro">${escapar(titulo(c))}</div>`,
    `<div class="centro">Das ${hora(c.abertoEm)} ${c.fechadoEm ? `às ${hora(c.fechadoEm)}` : 'até agora (aberto)'}</div>`,
    '<hr>',
    '<h2>Entrou</h2>',
    linha('Fundo da abertura', brl(c.fundo)),
    ...r.entrou.map((x) => linha(x.rotulo, brl(x.valor))),
    linha('Total que entrou', brl(c.fundo + r.totalEntrou), true),
    '<h2>Saiu</h2>',
    ...(r.saiu.length ? r.saiu.map((x) => linha(x.rotulo, sinal(x.valor))) : ['<div>Nada saiu.</div>']),
    ...(r.saiu.length ? [linha('Total que saiu', sinal(r.totalSaiu), true)] : []),
    '<hr>',
    linha('Esperado', c.esperado === null ? '-' : brl(c.esperado)),
    linha('Contado', c.contado === null ? 'Aberto' : brl(c.contado), true),
    `<div class="linha grande"><span>Diferença</span><span>${escapar(rotuloDiferenca(c.diferenca))}</span></div>`,
    ...(c.justificativa ? [`<div>Justificativa: ${escapar(c.justificativa)}</div>`] : []),
    ...(fora.length ? ['<hr>', '<h2>Fora da gaveta</h2>', ...fora.map((f) => linha(f.nome, brl(f.valor)))] : []),
    '<hr>',
    '<h2>Lançamentos</h2>',
    ...c.movimentos.map(
      (m) =>
        `<div class="item">${linha(`${hora(m.em)} ${ROTULO_MOVIMENTO[m.tipo] ?? m.tipo}${m.revertido ? ' (desfeito)' : ''}`, sinal(m.valor))}<div class="pequeno recuo">${escapar(m.descricao)} · ${escapar(m.autor)}</div></div>`,
    ),
    '<br><br><hr>',
    `<div class="centro">${escapar(c.operador)}</div>`,
    '<br><br><hr>',
    '<div class="centro">Quem conferiu</div>',
  ].join('');
  return imprimirHtml(html, titulo(c), formato);
}
