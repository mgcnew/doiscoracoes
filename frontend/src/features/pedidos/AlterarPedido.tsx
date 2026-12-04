import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button, Chips, Modal, MoneyField, Segmented, Stepper, TextField, useToast } from '@/components/ui';
import { services } from '@/services';
import type { CanalPedido, Order, OrderItem } from '@/domain/pedidos';
import { brl, parseBRL } from '@/lib/format';
import { cx } from '@/lib/cx';
import { EnderecoCampos } from '@/components/endereco/EnderecoCampos';
import { ENDERECO_VAZIO, avisoDaTaxa, faltaNoEndereco, montarEndereco, type CamposEndereco, type PreviaTaxa } from '@/domain/endereco';

type Avulso = Exclude<CanalPedido, 'salao'>;
const NOME: Record<Avulso, string> = { balcao: 'Balcão', retirada: 'Retirada', delivery: 'Delivery' };
const canalDe = (o: Order): Avulso => o.canal && o.canal !== 'salao' ? o.canal : o.tipo === 'delivery' ? 'delivery' : 'balcao';

const FORMAS = [
  { value: 'manter', label: 'Manter' },
  { value: '', label: 'Nenhum' },
  { value: 'Dinheiro', label: 'Dinheiro' },
  { value: 'Pix', label: 'Pix' },
  { value: 'Cartão de crédito', label: 'Crédito' },
  { value: 'Cartão de débito', label: 'Débito' },
  { value: 'Vale-refeição', label: 'Vale' },
] as const;

const erroDe = (e: unknown, padrao: string) => (e instanceof Error ? e.message : padrao);

/**
 * PED-002: mudanças num pedido de balcão, retirada ou delivery já lançado, num painel lateral:
 * tipo, cliente e pagamento combinado, endereço, itens (acrescentar, cancelar, observação) e
 * desfazer a etapa. Cada parte salva sozinha e entra na linha do tempo do pedido.
 */
export function AlterarPedido({ order: o, podeCancelar, onClose }: { order: Order; podeCancelar: boolean; onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [salvando, setSalvando] = useState(false);
  const executar = async (f: () => Promise<void>, ok: string, padrao: string) => {
    setSalvando(true);
    try {
      await f();
      toast.show({ message: ok });
      return true;
    } catch (e) {
      toast.show({ message: erroDe(e, padrao) });
      return false;
    } finally {
      setSalvando(false);
    }
  };
  const naRua = o.stage === 'entrega';

  return (
    <Modal open onClose={onClose} variant="drawer" width={520} title={`Alterar o pedido #${o.id}`} subtitle={`${o.onde}${o.cliente ? `, ${o.cliente}` : ''} · ${brl(o.total)}`}>
      <div className="flex flex-col gap-6">
        {/* Cada parte recomeça quando o pedido muda (o painel lê a lista ao vivo). */}
        <Tipo key={canalDe(o)} order={o} salvando={salvando} executar={executar} />
        <Secao titulo="Cliente e pagamento combinado">
          <Cliente key={`${o.cliente ?? ''}|${o.tel ?? ''}|${o.pagamentoCombinado ?? ''}`} order={o} salvando={salvando} executar={executar} />
        </Secao>
        {canalDe(o) === 'delivery' && (
          <Secao titulo="Endereço de entrega" ajuda={naRua ? 'O entregador já saiu: a mudança fica destacada para ele.' : 'A taxa é refeita pela rota.'}>
            <Endereco key={o.endereco ?? ''} order={o} salvando={salvando} executar={executar} />
          </Secao>
        )}
        <Secao titulo="Itens" ajuda="Na cozinha, observação trocada e item cancelado saem impressos.">
          <ul className="m-0 flex list-none flex-col p-0">
            {o.itens.map((i) => (
              <Item key={`${i.itemId ?? i.nome}|${i.q}|${i.obs ?? ''}`} order={o} item={i} podeCancelar={podeCancelar} salvando={salvando} executar={executar} />
            ))}
          </ul>
          <Button icon="novo" className="self-start" onClick={() => navigate(`/pedidos/novo?acrescentar=${o.id}`)}>
            Acrescentar itens
          </Button>
        </Secao>
        {(o.stage === 'pronto' || naRua) && (
          <Secao titulo="Desfazer etapa">
            <Button
              className="self-start"
              disabled={salvando}
              onClick={() =>
                void executar(
                  () => services.pedidos.update(o.id, { stage: naRua ? 'pronto' : 'preparo' }),
                  naRua ? `Pedido #${o.id} voltou da rua e está em Pronto.` : `Pedido #${o.id} voltou para preparo.`,
                  'Não foi possível mudar a etapa.',
                )
              }
            >
              {naRua ? 'Voltou da rua sem entregar' : 'Voltar para preparo'}
            </Button>
          </Secao>
        )}
      </div>
    </Modal>
  );
}

type Executar = (f: () => Promise<void>, ok: string, padrao: string) => Promise<boolean>;

function Secao({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line-2 pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-0.5">
        <h3 className="m-0 text-16 font-semibold">{titulo}</h3>
        {ajuda && <p className="m-0 text-13 text-support">{ajuda}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Taxa de entrega de um endereço em campos (CLI-004): com o endereço completo, refeita pela rota; à
 * mão, com motivo, quando não sai (FIN-040) ou é de outra cidade.
 */
function useTaxa(campos: CamposEndereco) {
  const [taxa, setTaxa] = useState('');
  const [motivo, setMotivo] = useState('');
  const endereco = faltaNoEndereco(campos) ? '' : montarEndereco(campos);
  const cidade = campos.cidade.trim();
  // A prévia vale só para o endereço consultado; mudou o endereço, ela deixa de valer.
  const chave = `${endereco}|${cidade}`;
  const [resposta, setResposta] = useState<{ chave: string; r: PreviaTaxa } | null>(null);
  const rota = endereco && resposta?.chave === chave ? resposta.r : null;
  useEffect(() => {
    if (!endereco) return;
    const t = setTimeout(
      () => services.pedidos.taxaEntrega(endereco, cidade || undefined).then((r) => setResposta({ chave, r }), () => setResposta({ chave, r: { tipo: 'manual', motivo: 'Sem resposta do cálculo da rota' } })),
      500,
    );
    return () => clearTimeout(t);
  }, [endereco, cidade, chave]);
  const aviso = rota && rota.tipo !== 'rota' ? avisoDaTaxa(rota) : null;
  const manual = aviso ? { taxa: parseBRL(taxa) ?? 0, motivo: motivo.trim() } : undefined;
  const falta = !endereco || !rota || (!!aviso && (!taxa.trim() || (aviso.exigeMotivo && !motivo.trim())));
  const campos2 = rota && (
    <>
      {rota.tipo === 'rota' ? (
        <span className="text-13 text-support">
          Taxa pela rota: <strong className="font-semibold text-ink">{brl(rota.taxa)}</strong>, {rota.km.toFixed(1).replace('.', ',')} km.
        </span>
      ) : (
        <div className="flex flex-col gap-2">
          <span role="note" className="text-13 font-medium text-warn-ink">
            {aviso?.texto}
          </span>
          <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
            <MoneyField label="Taxa de entrega" value={taxa} onChange={(e) => setTaxa(e.target.value)} />
            <TextField label={aviso?.exigeMotivo ? 'Motivo' : 'Motivo (opcional)'} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
        </div>
      )}
    </>
  );
  return { endereco, cidade, manual, falta, campos: campos2 };
}

function Tipo({ order: o, salvando, executar }: { order: Order; salvando: boolean; executar: Executar }) {
  const atual = canalDe(o);
  const [para, setPara] = useState<Avulso>(atual);
  const [nome, setNome] = useState(o.cliente ?? '');
  const [tel, setTel] = useState(o.tel ?? '');
  const [enderecoCampos, setEnderecoCampos] = useState<CamposEndereco>(ENDERECO_VAZIO);
  const taxa = useTaxa(enderecoCampos);
  const naRua = o.stage === 'entrega';
  const vaiParaDelivery = para === 'delivery' && atual !== 'delivery';

  const trocar = () =>
    void executar(
      () => services.pedidos.trocarTipo(o.id, para, vaiParaDelivery ? { nome: nome.trim(), tel: tel.trim(), endereco: taxa.endereco, ...(taxa.cidade && { cidade: taxa.cidade }), ...(taxa.manual && { taxaManual: taxa.manual }) } : undefined),
      `Pedido #${o.id} agora é ${NOME[para].toLowerCase()}.`,
      'Não foi possível trocar o tipo.',
    );

  return (
    <Secao
      titulo="Tipo do pedido"
      ajuda={naRua ? 'Com o pedido na rua, marque antes que voltou sem entregar (no fim do painel).' : 'Os itens mantêm o preço; a taxa de entrega e a de serviço seguem o tipo novo.'}
    >
      <Segmented
        label="Tipo do pedido"
        value={para}
        onChange={(v) => !naRua && setPara(v)}
        className={cx('self-start', naRua && 'pointer-events-none opacity-60')}
        options={(['balcao', 'retirada', 'delivery'] as const).map((v) => ({ value: v, label: NOME[v] }))}
      />
      {para !== atual && (
        <div className="flex flex-col gap-3 rounded-14 bg-bg p-3.5">
          {vaiParaDelivery ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <TextField label="Cliente" value={nome} onChange={(e) => setNome(e.target.value)} />
                <TextField label="Telefone" value={tel} inputMode="tel" onChange={(e) => setTel(e.target.value)} />
              </div>
              <EnderecoCampos valor={enderecoCampos} onChange={setEnderecoCampos} />
              {taxa.campos}
            </>
          ) : (
            <p className="m-0 text-14 text-body">
              {atual === 'delivery' ? 'O endereço e a taxa de entrega saem do pedido. Se o cliente já pagou a taxa, a diferença fica para devolver na conta.' : `O pedido passa a ser de ${NOME[para].toLowerCase()}.`}
            </p>
          )}
          <span className="flex gap-2">
            <Button onClick={() => setPara(atual)}>Desistir</Button>
            <Button variant="primary" disabled={salvando || (vaiParaDelivery && (!nome.trim() || taxa.falta))} onClick={trocar}>
              Trocar para {NOME[para].toLowerCase()}
            </Button>
          </span>
        </div>
      )}
    </Secao>
  );
}

function Cliente({ order: o, salvando, executar }: { order: Order; salvando: boolean; executar: Executar }) {
  const [nome, setNome] = useState(o.cliente ?? '');
  const [tel, setTel] = useState(o.tel ?? '');
  const [forma, setForma] = useState<(typeof FORMAS)[number]['value']>('manter');
  const [troco, setTroco] = useState('');
  const onde = canalDe(o) === 'delivery' ? 'na entrega' : 'na retirada';
  const trocoValor = parseBRL(troco);
  const combinado = forma === 'manter' ? undefined : forma ? `${forma} ${onde}${forma === 'Dinheiro' && trocoValor ? `, troco para ${brl(trocoValor).replace('R$', '').trim()}` : ''}` : '';
  const mudou = nome.trim() !== (o.cliente ?? '') || tel.trim() !== (o.tel ?? '') || combinado !== undefined;

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <TextField label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        <TextField label="Telefone" value={tel} inputMode="tel" onChange={(e) => setTel(e.target.value)} />
      </div>
      <span className="text-13 text-support">
        Combinado agora: <strong className="font-semibold text-ink">{o.pagamentoCombinado ?? 'nada'}</strong>
      </span>
      <Chips label="Pagamento combinado" value={forma} onChange={setForma} options={[...FORMAS]} />
      {forma === 'Dinheiro' && <MoneyField label="Troco para (opcional)" value={troco} placeholder="100,00" onChange={(e) => setTroco(e.target.value)} wrapperClassName="w-[180px]" />}
      <Button
        className="self-start"
        disabled={salvando || !mudou}
        onClick={async () => {
          const ok = await executar(
            () => services.pedidos.alterarCliente(o.id, { nome, tel, ...(combinado !== undefined && { pagamentoCombinado: combinado }) }),
            'Cliente e pagamento atualizados.',
            'Não foi possível salvar.',
          );
          if (ok) setForma('manter');
        }}
      >
        Salvar cliente e pagamento
      </Button>
    </>
  );
}

function Endereco({ order: o, salvando, executar }: { order: Order; salvando: boolean; executar: Executar }) {
  const [campos, setCampos] = useState<CamposEndereco>(ENDERECO_VAZIO);
  const taxa = useTaxa(campos);
  return (
    <>
      <span className="text-14 text-body">Hoje: {o.endereco ?? 'sem endereço'}</span>
      <EnderecoCampos valor={campos} onChange={setCampos} />
      {taxa.campos}
      <Button
        className="self-start"
        disabled={salvando || taxa.falta}
        onClick={() => void executar(() => services.pedidos.alterarEndereco(o.id, taxa.endereco, taxa.manual, taxa.cidade || undefined), `Endereço do pedido #${o.id} alterado.`, 'Não foi possível trocar o endereço.')}
      >
        Salvar endereço novo
      </Button>
    </>
  );
}

function Item({ order: o, item: i, podeCancelar, salvando, executar }: { order: Order; item: OrderItem; podeCancelar: boolean; salvando: boolean; executar: Executar }) {
  const [modo, setModo] = useState<'ver' | 'obs' | 'cancelar'>('ver');
  const [obs, setObs] = useState(i.obs ?? '');
  const [qtd, setQtd] = useState(1);
  const [motivo, setMotivo] = useState('');
  const itemId = i.itemId;
  return (
    <li className="flex flex-col gap-2 border-b border-line-3 py-2.5 last:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span>
            <strong className="font-semibold">{i.q}x</strong> {i.nome}
          </span>
          {i.obs && <span className="self-start rounded-6 bg-warn-surface px-1.5 py-px text-13 text-warn-ink">{i.obs}</span>}
        </span>
        {itemId && modo === 'ver' && (
          <span className="flex flex-none gap-1">
            {!i.pesoGramas && (
              <Button size="sm" variant="ghost" onClick={() => setModo('obs')}>
                Observação
              </Button>
            )}
            {podeCancelar && (
              <Button size="sm" variant="ghost" className="text-bad-ink" onClick={() => setModo('cancelar')}>
                Cancelar
              </Button>
            )}
          </span>
        )}
      </div>
      {itemId && modo === 'obs' && (
        <div className="flex flex-wrap items-end gap-2">
          <TextField label="Observação para a cozinha" value={obs} placeholder="Ex.: sem cebola" autoFocus onChange={(e) => setObs(e.target.value)} wrapperClassName="min-w-[200px] flex-1" />
          <Button onClick={() => setModo('ver')}>Voltar</Button>
          <Button
            variant="primary"
            disabled={salvando || obs.trim() === (i.obs ?? '')}
            onClick={async () => {
              if (await executar(() => services.pedidos.alterarObservacao(o.id, itemId, obs), 'Observação alterada.', 'Não foi possível trocar a observação.')) setModo('ver');
            }}
          >
            Salvar
          </Button>
        </div>
      )}
      {itemId && modo === 'cancelar' && (
        <div className="flex flex-col gap-2 rounded-12 bg-bad-bg/40 p-3">
          {i.q > 1 && <Stepper label="Quantas" value={qtd} min={1} max={i.q} onChange={setQtd} size="sm" />}
          <TextField label="Motivo" value={motivo} placeholder="Ex.: cliente desistiu" autoFocus onChange={(e) => setMotivo(e.target.value)} />
          {o.stage !== 'aguardando' && o.stage !== 'preparo' && <span className="text-13 font-medium text-warn-ink">O pedido já está pronto: o cancelamento fica destacado.</span>}
          <span className="flex gap-2">
            <Button onClick={() => setModo('ver')}>Voltar</Button>
            <Button
              variant="danger"
              disabled={salvando || !motivo.trim()}
              onClick={async () => {
                const ok = await executar(() => services.pedidos.cancelarItem(o.id, itemId, qtd, motivo.trim()), `${qtd}x ${i.nome} cancelado.`, 'Não foi possível cancelar.');
                if (ok) {
                  setModo('ver');
                  setMotivo('');
                  setQtd(1);
                }
              }}
            >
              Cancelar {qtd > 1 ? `${qtd} unidades` : 'item'}
            </Button>
          </span>
        </div>
      )}
    </li>
  );
}
