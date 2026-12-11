import { useState } from 'react';
import { Button, DateField, Modal, Segmented } from '@/components/ui';
import { ATALHOS_PERIODO, hojeSP, periodoDoAtalho, periodoEscolhido, type PeriodoRel } from '@/domain/relatorios';
import { isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';

const paraBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const paraIso = (br: string) => `${br.slice(6, 10)}-${br.slice(3, 5)}-${br.slice(0, 2)}`;
const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** REL-007: atalhos (Hoje, Ontem, Esta semana, Este mês, Mês passado) e "Outras datas". */
export function EscolherPeriodo({ periodo, onPeriodo }: { periodo: PeriodoRel; onPeriodo: (p: PeriodoRel) => void }) {
  const [datas, setDatas] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Período"
        value={periodo.chave === 'outro' ? ('' as never) : periodo.chave}
        onChange={(k) => onPeriodo(periodoDoAtalho(k, hojeSP()))}
        options={ATALHOS_PERIODO.map((a) => ({ value: a.chave, label: a.rotulo }))}
        className="overflow-x-auto"
      />
      <Button
        size="sm"
        variant={periodo.chave === 'outro' ? 'secondary' : 'quiet'}
        icon="calendario"
        iconSize={17}
        aria-pressed={periodo.chave === 'outro'}
        className={cx('font-medium', periodo.chave === 'outro' && 'border-wine text-wine')}
        onClick={() => setDatas(true)}
      >
        {periodo.chave === 'outro' ? periodo.rotulo : 'Outras datas'}
      </Button>
      {datas && (
        <JanelaDatas
          inicial={periodo}
          onClose={() => setDatas(false)}
          onEscolher={(p) => {
            setDatas(false);
            onPeriodo(p);
          }}
        />
      )}
    </div>
  );
}

function JanelaDatas({ inicial, onClose, onEscolher }: { inicial: PeriodoRel; onClose: () => void; onEscolher: (p: PeriodoRel) => void }) {
  const hoje = hojeSP();
  const [deBr, setDe] = useState(paraBr(inicial.de));
  const [ateBr, setAte] = useState(paraBr(inicial.ate));
  const [erro, setErro] = useState('');
  const ver = () => {
    const de = isValidDate(deBr) ? paraIso(deBr) : '';
    const ate = isValidDate(ateBr) ? paraIso(ateBr) : '';
    if (!de || !ate) return setErro('Escolha as duas datas, como 01/12/2026.');
    if (de > ate) return setErro('A data inicial vem antes da final.');
    if (ate > hoje) return setErro('A data final não pode passar de hoje.');
    if (somarDias(de, 366) <= ate) return setErro('Escolha um período de até um ano.');
    onEscolher(periodoEscolhido(de, ate));
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Outras datas"
      subtitle="Vale para vendas, caixa, entregadores e serviço."
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" onClick={ver}>
            Ver relatório
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <DateField label="De" value={deBr} max={paraBr(hoje)} onChange={(e) => setDe(e.target.value)} />
          <DateField label="Até" value={ateBr} max={paraBr(hoje)} onChange={(e) => setAte(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {[7, 15, 30, 90].map((n) => (
            <Button
              key={n}
              size="sm"
              onClick={() => {
                setDe(paraBr(somarDias(hoje, -(n - 1))));
                setAte(paraBr(hoje));
                setErro('');
              }}
            >
              Últimos {n} dias
            </Button>
          ))}
        </div>
        {erro && (
          <span role="alert" className="text-14 font-semibold text-bad-ink">
            {erro}
          </span>
        )}
      </div>
    </Modal>
  );
}
