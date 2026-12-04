import { useCallback, useState } from 'react';
import { Button, Card, Checkbox, DateField, ErrorState, LoadingRows, Modal, MoneyField, Segmented, SelectField, Switch, TextField, useToast } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { Page, PageHeader } from '@/components/layout/Page';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { CANAIS, dataCurta, dataISO, nomeDaVariacao, vigencia, type Canal, type Catalogo, type Promocao, type SituacaoPromocao } from '@/domain/produtos';
import { brlCentavos, parseBRL } from '@/lib/format';
import { isValidDate } from '@/lib/date';
import { cx } from '@/lib/cx';

const PILL: Record<SituacaoPromocao, { label: string; cls: string }> = {
  ativa: { label: 'Ativa', cls: 'bg-ok-bg text-ok-ink' },
  pausada: { label: 'Pausada', cls: 'bg-warn-bg text-warn-ink' },
  encerrada: { label: 'Encerrada', cls: 'bg-chip text-body' },
  agendada: { label: 'Agendada', cls: 'bg-info-bg text-info-ink' },
  rascunho: { label: 'Rascunho', cls: 'bg-chip text-body' },
};

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');
const hojeBR = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/**
 * Promoções (artboard desktop 1440): campanhas + nova promoção com prévia (C-11).
 * O preço com promoção é calculado no backend, igual para todas as telas (PRC-002).
 */
export function PromocoesPage() {
  const load = useCallback(() => Promise.all([services.promocoes.listar(), services.produtos.catalogo()]), []);
  const dados = useResource(load);
  const [nova, setNova] = useState(false);
  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Promoções"
        description="A oferta vale só dentro das datas, no horário e nos canais escolhidos, e enquanto o produto estiver disponível."
        actions={
          dados.status === 'ready' && (
            <Button variant="primary" icon="novo" onClick={() => setNova(true)}>
              Nova promoção
            </Button>
          )
        }
      />
      {dados.status === 'loading' && <LoadingRows label="Carregando promoções" />}
      {dados.status === 'error' && <ErrorState title="Não foi possível carregar as promoções" onRetry={dados.reload} />}
      {dados.status === 'ready' && <Promocoes inicial={dados.data[0]} catalogo={dados.data[1]} nova={nova} onNova={setNova} />}
    </Page>
  );
}

function Promocoes({ inicial, catalogo, nova, onNova }: { inicial: Promocao[]; catalogo: Catalogo; nova: boolean; onNova: (aberta: boolean) => void }) {
  const toast = useToast();
  const [promos, setPromos] = useState(inicial);
  const recarregar = async () => setPromos(await services.promocoes.listar());

  const alternar = async (p: Promocao, ativa: boolean) => {
    try {
      await services.promocoes.definirEstado(p.id, ativa ? 'ativa' : 'pausada');
      await recarregar();
    } catch (e) {
      toast.show({ message: msg(e) });
    }
  };

  const alvoDe = (p: Promocao) =>
    p.alvos
      .map((a) => {
        const prod = catalogo.categorias.flatMap((c) => c.produtos).find((x) => x.id === a.produtoId);
        const v = prod?.variacoes.find((x) => x.id === a.variacaoId);
        return prod ? (v ? nomeDaVariacao(prod, v) : prod.nome) : 'Produto removido';
      })
      .join(', ');

  // Ativas e agendadas primeiro: são as que mexem no preço de hoje e dos próximos dias.
  const ORDEM: Record<SituacaoPromocao, number> = { ativa: 0, agendada: 1, pausada: 2, rascunho: 3, encerrada: 4 };
  const lista = [...promos].sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao]);

  return (
    <>
      <Card as="section" aria-label="Campanhas" className="min-w-0 overflow-hidden">
        {lista.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <p className="m-0 max-w-[46ch] text-15 text-body">Nenhuma promoção ainda. Crie uma oferta com preço fixo ou desconto, por datas, horário e canal.</p>
            <Button icon="novo" onClick={() => onNova(true)}>
              Nova promoção
            </Button>
          </div>
        ) : (
          <>
            <div aria-hidden className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_96px] gap-4 border-b border-line-2 px-5 py-3 text-13 font-semibold text-meta md:grid">
              <span>Campanha</span>
              <span>Produto e preço</span>
              <span>Quando e onde</span>
              <span className="text-right">Ativa</span>
            </div>
            <ul className="m-0 list-none p-0">
              {lista.map((p) => {
                // Encerrada ou agendada depende das datas, não do interruptor.
                const podeAlternar = p.situacao === 'ativa' || p.situacao === 'pausada';
                const encerrada = p.situacao === 'encerrada';
                return (
                  <li
                    key={p.id}
                    className={cx(
                      'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b border-line-3 px-4 py-3.5 last:border-b-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_96px] md:items-center md:px-5',
                      encerrada && 'text-meta',
                    )}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <strong className="font-semibold text-ink">{p.nome}</strong>
                      <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', PILL[p.situacao].cls)}>{PILL[p.situacao].label}</span>
                    </span>
                    <span className="col-start-1 text-14 text-body md:col-start-auto">
                      {alvoDe(p)}
                      <span className="block font-semibold text-ink tabular-nums">{p.tipo === 'preco_fixo' ? `por ${brlCentavos(p.valor)}` : `${p.valor / 100}% de desconto`}</span>
                    </span>
                    <span className="col-start-1 text-13 text-meta md:col-start-auto">
                      {vigencia(p)}
                      <span className="block">{p.canais.map((c) => CANAIS.find((x) => x.id === c)?.label).join(', ')}</span>
                    </span>
                    <span className="col-start-2 row-span-3 row-start-1 flex items-center justify-end md:col-start-auto md:row-span-1 md:row-start-auto">
                      {podeAlternar ? <Switch checked={p.estado === 'ativa'} label={`Promoção ativa: ${p.nome}`} onChange={(v) => void alternar(p, v)} /> : <span className="text-13 text-meta">—</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
      {nova && (
        <NovaPromocaoForm
          catalogo={catalogo}
          onClose={() => onNova(false)}
          onCriada={async (mensagem) => {
            await recarregar();
            onNova(false);
            toast.show({ message: mensagem });
          }}
        />
      )}
    </>
  );
}

function NovaPromocaoForm({ catalogo, onClose, onCriada }: { catalogo: Catalogo; onClose: () => void; onCriada: (mensagem: string) => Promise<void> }) {
  const opcoes = catalogo.categorias.flatMap((c) => c.produtos.flatMap((p) => p.variacoes.map((v) => ({ value: `${p.id}|${v.id}`, label: nomeDaVariacao(p, v), base: v.base }))));
  const [alvo, setAlvo] = useState(opcoes[0]?.value ?? '');
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<'preco_fixo' | 'percentual'>('preco_fixo');
  const [valor, setValor] = useState('');
  const [inicio, setInicio] = useState(hojeBR());
  const [fim, setFim] = useState('');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFim, setHoraFim] = useState('');
  const [canais, setCanais] = useState<Canal[]>(CANAIS.map((c) => c.id));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const escolhido = opcoes.find((o) => o.value === alvo);
  const base = escolhido?.base ?? 0;
  const numero = tipo === 'preco_fixo' ? parseBRL(valor) : Number(valor.replace(',', '.'));
  const precoPromo = !numero || numero <= 0 ? null : tipo === 'preco_fixo' ? Math.round(numero * 100) : Math.max(0, base - Math.round((base * numero) / 100));
  const futura = isValidDate(inicio) && dataISO(inicio) > dataISO(hojeBR());

  const save = async (estado: 'ativa' | 'rascunho') => {
    const hora = /^\d{2}:\d{2}$/;
    if (!escolhido) return setError('Escolha o produto.');
    if (!titulo.trim()) return setError('Escreva o texto do destaque.');
    if (precoPromo === null) return setError(tipo === 'preco_fixo' ? 'Informe o preço da promoção.' : 'Informe o percentual de desconto.');
    if (tipo === 'percentual' && (numero ?? 0) > 100) return setError('O desconto vai até 100%.');
    if (precoPromo >= base) return setError('O preço da promoção precisa ser menor que o preço normal.');
    if (!isValidDate(inicio)) return setError('Data de início no formato dd/mm/aaaa.');
    if (fim && !isValidDate(fim)) return setError('Data final no formato dd/mm/aaaa, ou deixe em branco.');
    if (fim && dataISO(fim) < dataISO(inicio)) return setError('A data final vem depois do início.');
    if ((horaInicio || horaFim) && !(hora.test(horaInicio) && hora.test(horaFim))) return setError('Horário no formato hh:mm, com início e fim, ou deixe os dois em branco.');
    if (canais.length === 0) return setError('Escolha pelo menos um canal.');
    setError('');
    setBusy(true);
    const [produtoId = '', variacaoId = ''] = alvo.split('|');
    try {
      await services.promocoes.criar({
        nome: titulo.trim(),
        tipo,
        valor: tipo === 'preco_fixo' ? precoPromo : Math.round((numero ?? 0) * 100),
        inicio: dataISO(inicio),
        fim: fim ? dataISO(fim) : null,
        horaInicio: horaInicio || null,
        horaFim: horaFim || null,
        canais,
        estado,
        alvos: [{ produtoId, variacaoId }],
      });
      setTitulo('');
      setValor('');
      await onCriada(estado === 'rascunho' ? 'Rascunho salvo.' : futura ? `Promoção agendada para ${inicio.slice(0, 5)}.` : 'Promoção ativa.');
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      width={760}
      title="Nova promoção"
      subtitle="O preço com promoção aparece igual no salão, no balcão e no cardápio digital."
      footer={
        <>
          <Button disabled={busy} onClick={() => void save('rascunho')}>
            Salvar rascunho
          </Button>
          <Button variant="primary" className="px-5" loading={busy} onClick={() => void save('ativa')}>
            {futura ? `Agendar para ${inicio.slice(0, 5)}` : 'Ativar promoção'}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-6">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
        <TextField label="Texto do destaque" value={titulo} placeholder="Ex.: Marguerita média por R$ 44,90" onChange={(e) => setTitulo(e.target.value)} />
        <SelectField label="Produto" value={alvo} onChange={(e) => setAlvo(e.target.value)} options={opcoes} />
        <div className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Tipo</span>
          <Segmented<'preco_fixo' | 'percentual'>
            label="Tipo"
            value={tipo}
            onChange={(t) => {
              setTipo(t);
              setValor('');
            }}
            options={[
              { value: 'preco_fixo', label: 'Preço fixo' },
              { value: 'percentual', label: 'Desconto em %' },
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <MoneyField label="Preço normal" value={brlCentavos(base).replace('R$', '').trim()} disabled readOnly className="text-meta" />
          {tipo === 'preco_fixo' ? (
            <MoneyField label="Preço na promoção" value={valor} onChange={(e) => setValor(e.target.value)} />
          ) : (
            <TextField label="Desconto (%)" value={valor} inputMode="decimal" onChange={(e) => setValor(e.target.value)} />
          )}
          <DateField label="Começa em" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          <DateField
            label={
              <>
                Termina em <span className="font-normal text-meta">(opcional)</span>
              </>
            }
            value={fim}
            hint="Em branco, sem data final."
            onChange={(e) => setFim(e.target.value)}
          />
          <TextField label={<>Das <span className="font-normal text-meta">(opcional)</span></>} value={horaInicio} placeholder="18:00" onChange={(e) => setHoraInicio(e.target.value)} inputMode="numeric" />
          <TextField label="Até" value={horaFim} placeholder="23:30" onChange={(e) => setHoraFim(e.target.value)} inputMode="numeric" />
        </div>
        <div role="group" aria-label="Canais" className="flex flex-col gap-1">
          <span className="text-14 font-semibold">Vale em</span>
          <div className="flex flex-wrap gap-x-4">
            {CANAIS.map((c) => (
              <Checkbox key={c.id} checked={canais.includes(c.id)} onChange={(on) => setCanais(on ? [...canais, c.id] : canais.filter((x) => x !== c.id))}>
                {c.label}
              </Checkbox>
            ))}
          </div>
        </div>
        {error && (
          <span role="alert" className="text-13 font-medium text-bad-ink">
            {error}
          </span>
        )}
      </div>

      <div className="flex flex-[0_0_248px] flex-col gap-2 max-sm:flex-1 sm:sticky sm:top-0 sm:self-start">
        <span className="text-13 font-semibold text-meta">Prévia no celular do cliente</span>
        <div aria-hidden className="flex flex-col gap-2 rounded-[28px] border-[6px] border-ink bg-bg p-3">
          <Logo width={96} />
          <div className="flex flex-col gap-[3px] rounded-14 bg-wine p-3 text-white">
            <span className="text-11 font-semibold text-gold-light">{isValidDate(inicio) ? `A partir de ${dataCurta(dataISO(inicio))}` : 'Promoção'}</span>
            <strong className="font-display text-16 leading-[1.2] font-semibold">{titulo || 'Texto do destaque'}</strong>
            <span className="text-11 text-[#F3D9DB]">Antes {brlCentavos(base)}</span>
          </div>
          <div className="flex items-center gap-2 border-b border-line-2 py-2">
            <span className="size-10 flex-none rounded-10 bg-gold-50" />
            <span className="flex flex-1 flex-col text-12">
              <strong className="font-semibold">{escolhido?.label ?? 'Produto'}</strong>
              <span>
                <strong>{brlCentavos(precoPromo ?? base)}</strong> <span className="text-meta line-through">{brlCentavos(base)}</span>
              </span>
            </span>
            <span className="rounded-full bg-gold-50 px-1.5 py-0.5 text-[10px] font-bold text-gold-ink">Promoção</span>
          </div>
        </div>
      </div>
      </div>
    </Modal>
  );
}
