import { services } from '@/services';
import { useEffect, useState } from 'react';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { Button, Checkbox, Modal, MoneyField, Radio, SelectField } from '@/components/ui';
import type { ParteEntrega, PayMethod } from '@/domain/pagamento';
import { brlCentavos, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';

/** Como o cliente pagou na porta (FIN-048): com o entregador ou na maquininha que ele levou. */
const COMO_PAGOU: Array<{ meio: PayMethod; label: string; hint: string }> = [
  { meio: 'dinheiro', label: 'Dinheiro', hint: 'Fica com o entregador até ele devolver' },
  { meio: 'pix', label: 'Pix na maquininha', hint: 'Vai direto para o restaurante' },
  { meio: 'credito', label: 'Cartão de crédito na maquininha', hint: 'Não fica com ele' },
  { meio: 'debito', label: 'Cartão de débito na maquininha', hint: 'Não fica com ele' },
  { meio: 'vale', label: 'Voucher na maquininha', hint: 'Vale-refeição ou alimentação' },
];

type Linha = { meio: PayMethod; texto: string; pessoal?: boolean; bandeira?: string };
const nova = (meio: PayMethod): Linha => ({ meio, texto: '' });
const chave = () => globalThis.crypto?.randomUUID?.() ?? `e-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function ConcluirEntregaModal({ numero, falta, celular, onClose, onConfirm }: {
  numero: number; falta: number; celular?: boolean; onClose: () => void;
  onConfirm: (partes: ParteEntrega[] | null) => Promise<unknown>;
}) {
  const user = useUser();
  const caixa = !celular && tem(user, 'cx_proprio');
  const [linhas, setLinhas] = useState<Linha[]>([nova('dinheiro')]);
  const [enviando, setEnviando] = useState(false);
  const [bandeiras, setBandeiras] = useState<string[] | null>(null);
  const vale = linhas.some(l => l.meio === 'vale');
  useEffect(() => {
    if (vale && !bandeiras) void services.configuracoes.bandeirasVale().then(setBandeiras, () => setBandeiras([]));
  }, [vale, bandeiras]);

  const dividir = linhas.length > 1;
  const valores = linhas.slice(0, -1).map(l => /^\d+(?:[.,]\d{1,2})?$/.test(l.texto.trim()) ? Math.round((parseBRL(l.texto) ?? 0) * 100) : 0);
  const restante = falta - valores.reduce((s, v) => s + v, 0);
  const erro = valores.some(v => v <= 0) ? 'Informe o valor de cada parte.'
    : restante <= 0 ? 'Deixe um saldo para a última forma de pagamento.'
    : vale && !bandeiras ? 'Carregando bandeiras…'
    : (caixa || tem(user, 'ped_criar')) && bandeiras?.length && linhas.some(l => l.meio === 'vale' && !l.bandeira) ? 'Escolha a bandeira do voucher.' : null;
  const mudar = (i: number, dados: Partial<Linha>) => setLinhas(linhas.map((l, n) => n === i ? { ...l, ...dados } : l));
  const confirmar = async () => {
    if (enviando || (falta > 0 && erro)) return;
    setEnviando(true);
    try {
      await onConfirm(falta <= 0 ? null : linhas.map((l, i) => ({
        chave: chave(), meio: l.meio, valor: valores[i] ?? restante,
        destinoPix: l.meio === 'pix' ? (caixa && l.pessoal ? 'entregador' : 'maquininha') : undefined,
        bandeira: l.meio === 'vale' && l.bandeira ? l.bandeira : undefined,
      })));
    } finally { setEnviando(false); }
  };

  return (
    <Modal open onClose={onClose} title={`Pedido #${numero} entregue`} width={460}
      footer={<Button variant="primary" className="h-12 w-full" disabled={enviando || (falta > 0 && !!erro)} onClick={() => void confirmar()}>
        {falta <= 0 ? 'Confirmar entrega' : `${celular ? 'Confirmar' : 'Recebido'} ${brlCentavos(falta)}`}
      </Button>}>
      {falta <= 0 ? <p>O pedido já estava pago. Nada fica com o entregador.</p> : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-14 font-semibold">
            <span>A receber {brlCentavos(falta)}</span>
            <button type="button" className="min-h-10 text-wine" onClick={() => setLinhas(dividir ? [linhas[0]!] : [...linhas, nova(linhas[0]?.meio === 'credito' ? 'debito' : 'credito')])}>
              {dividir ? 'Pagamento único' : 'Dividir pagamento'}
            </button>
          </div>
          {linhas.map((l, i) => (
            <div key={i} className={cx('flex flex-col gap-2', dividir && 'rounded-12 border border-line p-3')}>
              {dividir ? (
                <>
                  <SelectField label={`Forma ${i + 1}`} value={l.meio} options={COMO_PAGOU.map(o => ({ value: o.meio, label: o.meio === 'pix' && caixa && l.pessoal ? 'Pix pessoal' : o.label }))}
                    onChange={e => mudar(i, { meio: e.target.value as PayMethod, pessoal: false, bandeira: '' })} />
                  {i < linhas.length - 1 ?
                    <MoneyField label={`Valor ${i + 1}`} placeholder="0,00" value={l.texto} onChange={e => mudar(i, { texto: e.target.value })} /> :
                    <strong aria-live="polite">Restante {brlCentavos(Math.max(0, restante))}</strong>}
                </>
              ) : (
                <div role="radiogroup" aria-label="Como o cliente pagou" className="flex flex-col gap-1.5">
                  {COMO_PAGOU.map(o => (
                    <Radio key={o.meio} name="como-pagou" checked={l.meio === o.meio} onChange={() => setLinhas([nova(o.meio)])}
                      className={cx('min-h-14 rounded-12 px-3 py-2', l.meio === o.meio ? 'border-2 border-wine' : 'border border-line')}>
                      <span className="flex flex-col">
                        <span className="font-semibold">{o.meio === 'pix' && caixa && l.pessoal ? 'Pix pessoal' : o.label}</span>
                        <span className="text-13 text-support">{o.meio === 'pix' && caixa && l.pessoal ? 'Fica pendente até o entregador repassar' : o.hint}</span>
                      </span>
                    </Radio>
                  ))}
                </div>
              )}
              {caixa && l.meio === 'pix' && <Checkbox checked={!!l.pessoal} onChange={pessoal => mudar(i, { pessoal })}>Pix na conta do entregador</Checkbox>}
              {l.meio === 'vale' && !!bandeiras?.length && (
                <SelectField label="Bandeira do voucher" value={l.bandeira ?? ''} onChange={e => mudar(i, { bandeira: e.target.value })}
                  options={[{ value: '', label: caixa || tem(user, 'ped_criar') ? 'Escolha a bandeira' : 'Não informada' }, ...bandeiras.map(b => ({ value: b, label: b }))]} />
              )}
              {linhas.length > 2 && <button type="button" className="min-h-10 self-end text-wine" onClick={() => setLinhas(linhas.filter((_, n) => n !== i))}>Remover parte {i + 1}</button>}
            </div>
          ))}
          {dividir && <button type="button" className="min-h-11 font-semibold text-wine" onClick={() => setLinhas([...linhas, nova('pix')])}>+ Adicionar forma de pagamento</button>}
          {erro && <span role="status" className="text-14 text-wine">{erro}</span>}
          <span className="text-13 text-support">Troco ou gorjeta que o cliente deixou com o entregador não entra aqui.</span>
        </div>
      )}
    </Modal>
  );
}
