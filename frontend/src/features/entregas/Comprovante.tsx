import { Button, Modal, SummaryRow } from '@/components/ui';
import type { Periodo } from '@/domain/entregas';
import { comprovanteAcertoHtml } from '@/domain/impressao';
import { brlCentavos } from '@/lib/format';
import { imprimirHtml } from '@/lib/imprimir';
import { services } from '@/services';

const MEIO_REPASSE = { dinheiro: 'Dinheiro', maquininha: 'Pix pela maquininha', conta: 'Pix na conta' } as const;

/** FIN-046: imprime o comprovante de acerto de um período, aberto ou encerrado. */
async function imprimirComprovante(entregador: string, p: Periodo): Promise<void> {
  const restaurante = await services.impressao.restaurante();
  await imprimirHtml(
    comprovanteAcertoHtml({
      restaurante: restaurante.nome,
      entregador,
      desde: p.desde,
      ate: p.encerradoEm,
      entregas: p.entregas.filter((e) => e.etapa === 'concluido').map((e) => ({ numero: e.numero, cliente: e.cliente, remuneracao: e.remuneracao })),
      remuneracao: p.remuneracao,
      repasses: p.repasses.map((r) => ({ quando: r.quando, meio: MEIO_REPASSE[r.meio], valor: r.valor })),
      fundo: p.fundo,
      pendente: p.pendente,
      justificativa: p.justificativa,
    }),
    `Acerto de ${entregador}`,
  );
}

/** O comprovante na tela: o mesmo conteúdo do impresso, para consultar no celular ou no caixa. */
export function ComprovanteModal({ entregador, periodo: p, onClose, imprimir }: { entregador: string; periodo: Periodo; onClose: () => void; imprimir?: boolean }) {
  const concluidas = p.entregas.filter((e) => e.etapa === 'concluido');
  const r = p.remuneracao;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Acerto de ${entregador}`}
      subtitle={`${p.desde}${p.encerradoEm ? ` até ${p.encerradoEm}` : ', em aberto'}`}
      width={480}
      footer={
        imprimir ? (
          <Button variant="primary" icon="imprimir" className="h-12 w-full" onClick={() => void imprimirComprovante(entregador, p)}>
            Imprimir comprovante
          </Button>
        ) : undefined
      }
    >
      <section className="flex flex-col gap-1.5 text-14">
        <h3 className="m-0 text-14 font-semibold">Entregas ({concluidas.length})</h3>
        {concluidas.length === 0 && <span className="text-meta">Nenhuma entrega concluída.</span>}
        {concluidas.map((e) => (
          <SummaryRow key={e.id} label={`#${e.numero} ${e.cliente}`} value={<span className="font-normal">{brlCentavos(e.remuneracao)}</span>} />
        ))}
      </section>
      <section className="flex flex-col gap-1.5 border-t border-line-2 pt-3 text-14">
        <h3 className="m-0 text-14 font-semibold">Remuneração</h3>
        <SummaryRow label="Pelas entregas" value={<span className="font-normal">{brlCentavos(r.entregas)}</span>} />
        {r.ajustes.map((a, i) => (
          <SummaryRow key={i} label={a.diaria ? a.motivo : `Ajuste: ${a.motivo}`} value={<span className="font-normal">{brlCentavos(a.valor)}</span>} />
        ))}
        <SummaryRow label="Paga" value={<span className="font-normal">{brlCentavos(r.paga)} de {brlCentavos(r.devida)}</span>} />
        <SummaryRow strong label="A pagar" value={brlCentavos(r.aPagar)} />
      </section>
      {p.repasses.length > 0 && (
        <section className="flex flex-col gap-1.5 border-t border-line-2 pt-3 text-14">
          <h3 className="m-0 text-14 font-semibold">Repasses ao restaurante</h3>
          {p.repasses.map((x, i) => (
            <SummaryRow key={i} label={`${x.quando}, ${MEIO_REPASSE[x.meio].toLowerCase()}`} value={<span className="font-normal">{brlCentavos(x.valor)}</span>} />
          ))}
        </section>
      )}
      {p.fundo.length > 0 && (
        <section className="flex flex-col gap-1.5 border-t border-line-2 pt-3 text-14">
          <h3 className="m-0 text-14 font-semibold">Fundo de troco</h3>
          {p.fundo.map((f, i) => (
            <SummaryRow key={i} label={`${f.quando}, ${f.tipo === 'entrega' ? 'levou' : 'devolveu'}`} value={<span className="font-normal">{brlCentavos(f.valor)}</span>} />
          ))}
        </section>
      )}
      <section className="flex flex-col gap-1 border-t border-line-2 pt-3 text-14">
        <SummaryRow strong label="Pendente deste período" value={brlCentavos(p.pendente)} />
        {p.justificativa && <span className="text-13 text-support">{p.justificativa}</span>}
      </section>
    </Modal>
  );
}
