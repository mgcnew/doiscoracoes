import { useCallback, useState } from 'react';
import { Button, Card, Checkbox, ErrorState, LoadingRows, MoneyField, Segmented, SelectField, Switch, TextField, useToast } from '@/components/ui';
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
  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader title="Promoções" description="A oferta vale só dentro das datas, no horário e nos canais escolhidos, e enquanto o produto estiver disponível." />
      {dados.status === 'loading' && <LoadingRows label="Carregando promoções" />}
      {dados.status === 'error' && <ErrorState title="Não foi possível carregar as promoções" onRetry={dados.reload} />}
      {dados.status === 'ready' && <Promocoes inicial={dados.data[0]} catalogo={dados.data[1]} />}
    </Page>
  );
}

function Promocoes({ inicial, catalogo }: { inicial: Promocao[]; catalogo: Catalogo }) {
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

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section aria-labelledby="lst-t" className="flex min-w-0 flex-[2_1_400px] flex-col gap-2.5">
        <h2 id="lst-t" className="m-0 text-16 font-semibold">
          Campanhas
        </h2>
        {promos.map((p) => {
          // Encerrada ou agendada depende das datas, não do interruptor.
          const podeAlternar = p.situacao === 'ativa' || p.situacao === 'pausada';
          return (
            <Card as="article" key={p.id} className="flex items-center gap-3.5 p-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <strong className="font-semibold">{p.nome}</strong>
                  <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold', PILL[p.situacao].cls)}>{PILL[p.situacao].label}</span>
                </span>
                <span className="text-14 text-body">
                  {alvoDe(p)} · {p.tipo === 'preco_fixo' ? `por ${brlCentavos(p.valor)}` : `${p.valor / 100}% de desconto`}
                </span>
                <span className="text-13 text-meta">
                  {vigencia(p)} · {p.canais.map((c) => CANAIS.find((x) => x.id === c)?.label).join(', ')}
                </span>
              </div>
              {podeAlternar && <Switch checked={p.estado === 'ativa'} label={`Promoção ativa: ${p.nome}`} onChange={(v) => void alternar(p, v)} />}
            </Card>
          );
        })}
      </section>
      <NovaPromocaoForm
        catalogo={catalogo}
        onCriada={async (mensagem) => {
          await recarregar();
          toast.show({ message: mensagem });
        }}
      />
    </div>
  );
}

function NovaPromocaoForm({ catalogo, onCriada }: { catalogo: Catalogo; onCriada: (mensagem: string) => Promise<void> }) {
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
    <Card as="section" radius={18} aria-labelledby="nv-t" className="flex w-full flex-[3_1_640px] flex-wrap gap-5 p-5 md:p-[22px]">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
        <h2 id="nv-t" className="m-0 text-18 font-semibold">
          Nova promoção
        </h2>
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
          <TextField label="Começa em" value={inicio} onChange={(e) => setInicio(e.target.value)} inputMode="numeric" />
          <TextField
            label={
              <>
                Termina em <span className="font-normal text-meta">(opcional)</span>
              </>
            }
            value={fim}
            placeholder="Sem data final"
            onChange={(e) => setFim(e.target.value)}
            inputMode="numeric"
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
        <div className="flex flex-wrap gap-2.5">
          <Button className="h-12 px-[18px]" disabled={busy} onClick={() => void save('rascunho')}>
            Salvar rascunho
          </Button>
          <Button variant="primary" className="h-12 flex-1" disabled={busy} onClick={() => void save('ativa')}>
            {futura ? `Agendar para ${inicio.slice(0, 5)}` : 'Ativar promoção'}
          </Button>
        </div>
      </div>

      <div className="flex flex-[0_0_248px] flex-col gap-2 max-sm:flex-1">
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
    </Card>
  );
}
