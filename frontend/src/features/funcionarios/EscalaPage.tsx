import { useCallback, useState } from 'react';
import { useUser } from '@/app/session';
import { Page, PageHeader } from '@/components/layout/Page';
import { Button, Card, Checkbox, ErrorState, LoadingRows, Modal, Segmented, SelectField, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { cx } from '@/lib/cx';
import { ESCALA_ALTERADA, deFolga, folgasDoDia, carregarSemana, descanso, diaSemana, hojeLocal, salvarTurno, somar, turnos, type Horario, type Pessoa, type Mudanca } from './escala';

const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const curta = (d: string) => d.slice(5).split('-').reverse().join('/');
const legenda = (h: Horario) => h.estado === 'presente' ? '✓ ' + h.realizado : h.estado === 'falta' ? 'Falta' : h.estado === 'substituido' ? 'Substituído' : h.previsto;
const presente = (h: Horario) => h.estado === 'presente';
const previsto = (h: Horario) => !descanso(h.previsto);
const emServico = (h: Horario) => h.estado ? presente(h) : previsto(h);
const fora = (h: Horario) => presente(h) && h.realizado !== h.previsto;
type Celula = { p: Pessoa; h: Horario };

export function EscalaPage() {
  const user = useUser();
  const [data, setData] = useState(hojeLocal);
  const inicio = somar(data, -((diaSemana(data) + 6) % 7));
  const semana = useResource(useCallback(() => carregarSemana(inicio, user), [inicio, user]));
  const [celula, setCelula] = useState<Celula | null>(null);
  const gestor = user.profile === 'proprietario' || user.profile === 'gerente';
  const equipe = gestor || user.profile === 'caixa';
  const datas = Array.from({ length: 7 }, (_, i) => somar(inicio, i));
  const pessoas = semana.data?.pessoas.filter(p => p.turnos[0]?.data === inicio) ?? [];
  const hoje = semana.data?.hoje ?? hojeLocal();
  const registros = pessoas.flatMap(p => p.turnos.filter(h => h.data === data));
  const vazios = (['almoco', 'noite'] as const).filter(t => !registros.some(h => h.turno === t && emServico(h)));
  const total = registros.filter(presente).length;
  const folgas = folgasDoDia(pessoas, data);
  const nomeDia = (d: string) => dias[diaSemana(d)] + ' ' + curta(d);
  const titulo = equipe ? 'Escala de trabalho' : 'Minha escala';
  const botao = (p: Pessoa, h: Horario) => (
    <button key={h.turno} type="button" onClick={() => setCelula({ p, h })}
      aria-label={`${p.nome}, ${nomeDia(h.data)}, ${turnos[h.turno]}, ${legenda(h)}`}
      className={cx('flex min-h-11 w-full min-w-0 flex-col justify-center rounded-10 border p-1.5 text-left text-13 hover:border-wine focus-visible:outline-wine',
        deFolga(h) ? 'border-sky-300 bg-sky-50 text-sky-900' : h.estado === 'falta' ? 'border-wine bg-wine-50 text-wine' : presente(h) ? 'border-transparent bg-ok-bg text-ok-ink'
        : descanso(h.previsto) || h.estado ? 'border-line bg-surface text-meta' : 'border-transparent bg-chip text-ink')}>
      <span className="text-12 font-medium">{turnos[h.turno]}{h.semanal && !h.estado ? ' ↻' : ''}</span>
      <span className={cx('font-semibold [overflow-wrap:anywhere]', deFolga(h) ? 'rounded-full bg-sky-800 px-2 py-0.5 text-12 font-bold uppercase tracking-wide text-white' : 'w-full')}>{legenda(h)}</span>
      {fora(h) && <span className="text-12 text-warn-ink">Fora da escala</span>}
      {h.outro && <span className="text-12">{h.estado === 'substituido' ? 'Por ' : 'Cobrindo '}{h.outro}</span>}
    </button>
  );
  return (
    <Page className="min-w-0">
      <PageHeader title={titulo} description={gestor ? 'Selecione um turno para planejar a semana ou registrar presença.' : equipe ? 'Selecione um turno para registrar presença, falta ou substituição.' : 'Consulte os horários e as funções da semana.'} />
      {services.funcionarios.demo && <p className="text-14 text-support">Demonstração. As alterações duram até recarregar a página.</p>}
      <Card className="flex min-w-0 flex-col gap-3 p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Semana anterior" className="size-11 rounded-10 border border-line text-20" onClick={() => setData(somar(data, -7))}>‹</button>
            <strong>{curta(inicio)} a {curta(somar(inicio, 6))}</strong>
            <button type="button" aria-label="Próxima semana" className="size-11 rounded-10 border border-line text-20" onClick={() => setData(somar(data, 7))}>›</button>
          </div>
          <Button onClick={() => setData(hoje)}>Hoje</Button>
        </div>
        <div className="grid grid-cols-7 gap-1 xl:hidden">
          {datas.map(d => <button key={d} type="button" aria-pressed={d === data} onClick={() => setData(d)}
            className={cx('flex min-h-12 flex-col items-center justify-center rounded-10 text-13', d === data ? 'bg-wine text-white' : 'bg-chip text-body')}>
            {dias[diaSemana(d)]}<strong>{d.slice(8)}</strong>
          </button>)}
        </div>
        {semana.status === 'loading' ? <LoadingRows rows={4} label="Carregando escala" /> : semana.status === 'error' ? <ErrorState title="Não foi possível carregar a escala" onRetry={semana.reload} /> : (
          <>
            {equipe && <div className="flex flex-wrap items-center gap-2 text-14">
              <strong>{nomeDia(data)}</strong>
              <span>{total} presenças · {registros.filter(h => h.estado === 'falta').length} faltas</span>
              {!!vazios.length && <span className="rounded-10 bg-warn-bg px-2 py-1 text-warn-ink">Sem cobertura no turno de {vazios.map(t => turnos[t].toLowerCase()).join(' e ')}</span>}
            </div>}
            {gestor && <p className="m-0 text-13 text-support">↻ Repete toda semana. A partir do primeiro dia escalado, confirme cada turno para lançar a diária.</p>}
            {folgas.length > 0 && (
              <section aria-label="Folgas do dia" className="flex flex-wrap items-center gap-2 rounded-12 border border-sky-200 bg-sky-50 p-3 text-14 text-sky-950">
                <strong>{data === hoje ? 'De folga hoje' : 'Folgas de ' + curta(data)}</strong>
                {folgas.map(f => <span key={f.id} className="rounded-10 bg-white px-2 py-1">{f.nome} · {f.periodo}</span>)}
              </section>
            )}
            <div className="hidden grid-cols-[minmax(115px,1.4fr)_repeat(7,minmax(0,1fr))] gap-2 xl:grid">
              <strong className="self-center text-14">Funcionário</strong>
              {datas.map(d => <button type="button" key={d} aria-pressed={d === data} onClick={() => setData(d)}
                className={cx('min-h-11 rounded-10 text-14 font-semibold', d === data ? 'bg-wine text-white' : 'bg-chip')}>{nomeDia(d)}</button>)}
            </div>
            {pessoas.map(p => (
              <div key={p.id} className="grid min-w-0 gap-2 border-t border-line pt-3 xl:grid-cols-[minmax(115px,1.4fr)_repeat(7,minmax(0,1fr))]">
                <div className="flex flex-wrap items-center gap-x-2 self-center [overflow-wrap:anywhere] xl:flex-col xl:items-start">
                  <strong>{p.nome}</strong><span className="text-13 text-meta">{p.cargo}</span>
                </div>
                {datas.map(d => <div key={d} className={cx('min-w-0 grid-cols-2 gap-1 xl:grid xl:grid-cols-1', d === data ? 'grid' : 'hidden')}>
                  {p.turnos.filter(h => h.data === d).map(h => botao(p, h))}
                </div>)}
              </div>
            ))}
          </>
        )}
      </Card>
      {celula && <Editar key={celula.h.data + celula.p.id + celula.h.turno} {...celula} pessoas={pessoas} hoje={hoje} gestor={gestor} equipe={equipe}
        fechar={() => setCelula(null)} recarregar={semana.reload} />}
    </Page>
  );
}

function Editar({ p, h, pessoas, hoje, gestor, equipe, fechar, recarregar }: Celula & {
  pessoas: Pessoa[]; hoje: string; gestor: boolean; equipe: boolean; fechar: () => void; recarregar: () => void;
}) {
  const planejar = gestor && h.data >= hoje && !h.estado;
  const registrar = equipe && h.data <= hoje && !h.estado;
  const [modo, setModo] = useState<'plano' | 'registro'>(planejar && (!registrar || !previsto(h)) ? 'plano' : 'registro');
  const [funcao, setFuncao] = useState(h.previsto === 'Sem escala' ? (p.entrega ? 'Entregador' : p.cargo) : h.previsto);
  const [real, setReal] = useState(previsto(h) ? h.previsto : p.entrega ? 'Entregador' : p.cargo);
  const [semanal, setSemanal] = useState(false);
  const [acao, setAcao] = useState<'presente' | 'falta' | 'troca'>('presente');
  const [sub, setSub] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();
  const escala = modo === 'plano' && planejar;
  const confirmar = !escala && registrar;
  const troca = acao === 'troca';
  const quem = troca ? pessoas.find(x => x.id === sub) : p;
  const opcoes = (itens: string[]) => [...new Set(itens.filter(Boolean))].map(value => ({ value, label: value }));
  const funcoes = ['Garçom', 'Atendente', 'Caixa', 'Cozinha', p.cargo, ...(p.entrega ? ['Entregador'] : [])];
  const salvar = async (tipo: Mudanca['acao']) => {
    if (salvando) return;
    setSalvando(true);
    try {
      const d: Mudanca = { pessoa: p.id, data: h.data, turno: h.turno, acao: tipo };
      if (tipo === 'planejar') Object.assign(d, { funcao, semanal });
      if (tipo === 'presente') Object.assign(d, { funcao: real, substituto: troca ? sub : undefined });
      await salvarTurno(d, pessoas);
      window.dispatchEvent(new Event(ESCALA_ALTERADA));
      toast.show({ message: escala ? 'Escala atualizada.' : 'Registro salvo.' });
      fechar();
      recarregar();
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar.'); }
    finally { setSalvando(false); }
  };
  return (
    <Modal open title={p.nome} subtitle={curta(h.data) + ' · ' + turnos[h.turno]} onClose={fechar} width={480}
      footer={(escala || confirmar) && <Button className="w-full" variant="primary" disabled={salvando || (confirmar && troca && !sub)}
        onClick={() => void salvar(escala ? 'planejar' : acao === 'falta' ? 'falta' : 'presente')}>
        {escala ? 'Salvar escala' : troca ? 'Confirmar substituição' : acao === 'falta' ? 'Confirmar falta' : 'Confirmar presença'}
      </Button>}>
      <div className="flex flex-col gap-3">
        <strong>Previsto · {h.previsto}</strong>
        {h.estado && h.entrada && <p>{legenda(h)} {h.outro} · Registro em {new Date(h.entrada).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>}
        {planejar && registrar && <Segmented label="Ação" value={modo} onChange={setModo} options={[{ value: 'plano', label: 'Planejar' }, { value: 'registro', label: 'Presença' }]} />}
        {escala && <>
          <SelectField label="Função ou descanso" value={funcao} onChange={e => setFuncao(e.target.value)} options={opcoes([...funcoes, 'Folga', 'Férias', 'Sem escala', funcao])} />
          <Checkbox checked={semanal} onChange={setSemanal}>Repetir toda semana a partir desta data</Checkbox>
          <p className="text-14 text-support">{semanal ? 'Altera este dia da semana e turno nas semanas seguintes.' : 'Altera somente este turno nesta data.'}</p>
          {h.semanal === false && <Button disabled={salvando} onClick={() => void salvar('restaurar')}>Remover exceção</Button>}
        </>}
        {confirmar && <>
          <Segmented label="Situação" value={acao} onChange={setAcao} options={[{ value: 'presente', label: 'Presente' }, { value: 'falta', label: 'Falta' }, { value: 'troca', label: 'Substituir' }]} />
          {troca && <SelectField label="Quem trabalhou" value={sub} onChange={e => setSub(e.target.value)}
            options={[{ value: '', label: 'Selecione' }, ...pessoas.filter(x => x.id !== p.id && !x.turnos.some(y => y.data === h.data && y.turno === h.turno && y.estado)).map(x => ({ value: x.id, label: x.nome }))]} />}
          {acao !== 'falta' && <>
            <SelectField label="Função exercida" value={real} onChange={e => setReal(e.target.value)} options={opcoes([...funcoes, quem?.cargo ?? '', ...(quem?.entrega ? ['Entregador'] : []), real])} />
            {(real !== h.previsto || troca) && <strong className="text-warn-ink">Trabalho fora da escala prevista</strong>}
            <p className="text-14">Se houver diária cadastrada, ela será lançada para {quem?.nome ?? 'quem trabalhou'} {real === 'Entregador' ? 'no acerto de entregas' : 'em Contas a pagar'}.</p>
          </>}
          <p className="text-13 text-support">Confira antes de confirmar. O registro ficará fechado para edição.</p>
        </>}
        {erro && <p role="alert" className="text-wine">{erro}</p>}
      </div>
    </Modal>
  );
}
