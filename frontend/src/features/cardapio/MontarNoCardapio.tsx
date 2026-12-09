import { useState } from 'react';
import { Button, Checkbox, Modal, Radio, SAIDA_DA_JANELA_MS, Segmented, Stepper, TextArea, TextField } from '@/components/ui';
import { complementosDe, precoDoComplemento, precoDoItem, type ComplementoCardapio, type ItemCarrinho, type MenuProduct } from '@/domain/cardapio';
import { chaveDeBusca } from '@/lib/busca';
import { enderecoDaFoto } from '@/lib/foto';
import { cx } from '@/lib/cx';
import { brl } from '@/lib/format';

/** As linhas de um produto do cardápio: uma por tamanho na pizza, uma só no item de preço único. */
export interface GrupoDoCardapio {
  id: string;
  nome: string;
  desc: string;
  foto?: string;
  linhas: MenuProduct[];
}

const bloqueada = (p: MenuProduct) => !!(p.off || p.hour);
const OBS_MAX = 200;

/**
 * CAR-003: o cliente monta o item numa tela só, na ordem de quem pede por telefone: tamanho,
 * inteira ou meio a meio (qualquer sabor do mesmo tamanho), borda, adicionais, observação e
 * quantidade, com o valor somado na hora. Item de preço único: observação e quantidade.
 * O servidor confere o preço de novo ao receber o pedido.
 */
export function MontarNoCardapio({
  grupo,
  produtos,
  complementos,
  inicial,
  podePedir = true,
  onPronto,
  onFechar,
}: {
  grupo: GrupoDoCardapio;
  /** Todas as linhas do cardápio, para a outra metade. */
  produtos: MenuProduct[];
  complementos?: ComplementoCardapio[];
  /** "Alterar" no carrinho: começa com o que já foi escolhido. */
  inicial?: ItemCarrinho;
  podePedir?: boolean;
  onPronto: (item: ItemCarrinho) => void;
  onFechar: () => void;
}) {
  const pizza = grupo.linhas.some((l) => l.tamanho);
  const vendaveis = grupo.linhas.filter((l) => !bloqueada(l));
  const [linhaId, setLinhaId] = useState(inicial?.id ?? (vendaveis.length === 1 ? (vendaveis[0]?.id ?? '') : ''));
  const linha = grupo.linhas.find((l) => l.id === linhaId);
  const [meio, setMeio] = useState(!!inicial?.segundo);
  const [segundo, setSegundo] = useState(inicial?.segundo ?? '');
  const [busca, setBusca] = useState('');
  const [escolhidos, setEscolhidos] = useState<string[]>(inicial?.complementos ?? []);
  const [obs, setObs] = useState(inicial?.obs ?? '');
  const [q, setQ] = useState(inicial?.q ?? 1);
  const [erro, setErro] = useState('');
  // "Adicionar" fecha com a mesma animação do X; a foto pequena amplia ao tocar.
  const [fechando, setFechando] = useState(false);
  const [fotoGrande, setFotoGrande] = useState(false);
  const foto = enderecoDaFoto(grupo.foto);

  // Outra metade: qualquer sabor no mesmo tamanho (decisão de 09/12/2026), menos o próprio.
  const tamanhoId = linha?.tamanhoId;
  const outros = tamanhoId ? produtos.filter((p) => p.tamanhoId === tamanhoId && p.grupo !== grupo.id && !bloqueada(p)) : [];
  const outrosVisiveis = busca.trim() ? outros.filter((p) => chaveDeBusca(p.nome).includes(chaveDeBusca(busca))) : outros;
  const opcoes = linha ? complementosDe(complementos, linha) : [];
  const bordas = opcoes.filter((c) => c.tipo === 'borda');
  const adicionais = opcoes.filter((c) => c.tipo === 'adicional');
  const borda = escolhidos.find((id) => bordas.some((b) => b.id === id)) ?? '';

  const trocarTamanho = (id: string) => {
    setLinhaId(id);
    setErro('');
    const nova = grupo.linhas.find((l) => l.id === id);
    if (!nova) return;
    // A outra metade acompanha o tamanho; borda e adicional sem preço no tamanho saem.
    const sabor = produtos.find((p) => p.id === segundo)?.grupo;
    setSegundo(produtos.find((p) => p.grupo === sabor && p.tamanhoId === nova.tamanhoId && !bloqueada(p))?.id ?? '');
    const validos = new Set(complementosDe(complementos, nova).map((c) => c.id));
    setEscolhidos((e) => e.filter((x) => validos.has(x)));
  };

  const item: Omit<ItemCarrinho, 'q'> | null = linha ? { id: linha.id, ...(meio && segundo && { segundo }), complementos: escolhidos, obs: obs.trim() } : null;
  const unitario = item ? precoDoItem(produtos, complementos, item) : 0;

  const pronto = () => {
    if (!item) return setErro('Escolha o tamanho.');
    if (meio && !segundo) return setErro('Escolha o sabor da outra metade, ou peça a pizza inteira.');
    if (fechando) return;
    setFechando(true);
    const pronto = { ...item, q };
    setTimeout(() => onPronto(pronto), SAIDA_DA_JANELA_MS);
  };

  const titulo = (texto: string, obrigatorio?: boolean) => (
    <span className="flex items-center justify-between gap-2">
      <span className="text-15 font-bold">{texto}</span>
      {obrigatorio && <span className="rounded-full bg-chip px-2 py-0.5 text-12 font-semibold text-body">Obrigatório</span>}
    </span>
  );

  return (
    <Modal
      open
      onClose={onFechar}
      fechando={fechando}
      variant="sheet"
      width={520}
      title={grupo.nome}
      footer={
        podePedir && vendaveis.length > 0 ? (
          <div className="flex w-full items-center gap-3">
            <Stepper label={`Quantidade de ${grupo.nome}`} value={q} min={1} max={20} onChange={setQ} />
            <Button variant="primary" size="lg" className="flex-1" onClick={pronto}>
              {inicial ? 'Salvar' : 'Adicionar'}
              {item ? ` · ${brl(unitario * q)}` : ''}
            </Button>
          </div>
        ) : (
          <Button size="lg" block onClick={onFechar}>
            Voltar ao cardápio
          </Button>
        )
      }
    >
      {foto && fotoGrande ? (
        <button type="button" aria-label="Diminuir a foto" onClick={() => setFotoGrande(false)} className="border-0 bg-transparent p-0">
          <img src={foto} alt={grupo.nome} className="aspect-[4/3] w-full rounded-14 bg-chip object-cover" />
        </button>
      ) : (
        (foto || grupo.desc) && (
          <div className="flex items-start gap-3">
            {foto && (
              <button type="button" aria-label="Ver a foto maior" onClick={() => setFotoGrande(true)} className="flex-none border-0 bg-transparent p-0">
                <img src={foto} alt={grupo.nome} className="aspect-[4/3] w-[128px] rounded-12 bg-chip object-cover" />
              </button>
            )}
            {grupo.desc && <p className="m-0 text-body">{grupo.desc}</p>}
          </div>
        )
      )}

      {pizza && (
        <div role="radiogroup" aria-label="Tamanho" className="flex flex-col">
          {titulo('Tamanho', true)}
          {grupo.linhas.map((l) => (
            <Radio key={l.id} name={`tamanho-${grupo.id}`} checked={linhaId === l.id} onChange={() => !bloqueada(l) && trocarTamanho(l.id)} className={cx('border-b border-line-3 last:border-b-0', bloqueada(l) && 'pointer-events-none opacity-50')}>
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="font-semibold">{l.tamanho}</span>
                <span className="flex items-center gap-2 text-14">
                  {l.old && <span className="text-13 text-meta line-through">{brl(l.old)}</span>}
                  {bloqueada(l) ? <span className="font-semibold text-bad-ink">{l.off ?? l.hour}</span> : <strong>{brl(l.preco)}</strong>}
                </span>
              </span>
            </Radio>
          ))}
        </div>
      )}

      {pizza && linha && (
        <div className="flex flex-col gap-2">
          {titulo('Sabores')}
          <Segmented<'inteira' | 'meio'>
            label="Inteira ou meio a meio"
            value={meio ? 'meio' : 'inteira'}
            onChange={(v) => {
              setMeio(v === 'meio');
              setErro('');
            }}
            options={[
              { value: 'inteira', label: 'Inteira' },
              { value: 'meio', label: 'Meio a meio' },
            ]}
          />
          {meio && (
            <div role="radiogroup" aria-label="Outra metade" className="flex flex-col">
              <span className="text-13 text-support">Metade {grupo.nome} e a outra metade à sua escolha. Cobra o preço do sabor mais caro.</span>
              {outros.length > 6 && <TextField label="Buscar sabor" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Digite o nome" wrapperClassName="mt-1.5" />}
              {outros.length === 0 && <span className="py-2 text-14 text-meta">Nenhum outro sabor neste tamanho.</span>}
              {outrosVisiveis.map((p) => (
                <Radio key={p.id} name={`metade-${grupo.id}`} checked={segundo === p.id} onChange={() => setSegundo(p.id)} className="border-b border-line-3 last:border-b-0">
                  <span className="flex flex-1 items-center justify-between gap-2">
                    <span className="font-semibold">{p.nome}</span>
                    <span className="text-14">{brl(p.preco)}</span>
                  </span>
                </Radio>
              ))}
            </div>
          )}
        </div>
      )}

      {linha && bordas.length > 0 && (
        <div role="radiogroup" aria-label="Borda" className="flex flex-col">
          {titulo('Borda')}
          <Radio name={`borda-${grupo.id}`} checked={!borda} onChange={() => setEscolhidos((e) => e.filter((x) => !bordas.some((b) => b.id === x)))} className="border-b border-line-3">
            <span className="font-semibold">Sem borda</span>
          </Radio>
          {bordas.map((b) => (
            <Radio key={b.id} name={`borda-${grupo.id}`} checked={borda === b.id} onChange={() => setEscolhidos((e) => [...e.filter((x) => !bordas.some((y) => y.id === x)), b.id])} className="border-b border-line-3 last:border-b-0">
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="font-semibold">{b.nome}</span>
                <span className="text-14">+ {brl(precoDoComplemento(b, linha.tamanhoId) ?? 0)}</span>
              </span>
            </Radio>
          ))}
        </div>
      )}

      {linha && adicionais.length > 0 && (
        <div role="group" aria-label="Adicionais" className="flex flex-col">
          {titulo('Adicionais')}
          {adicionais.map((a) => (
            <Checkbox key={a.id} checked={escolhidos.includes(a.id)} onChange={(v) => setEscolhidos((e) => (v ? [...e, a.id] : e.filter((x) => x !== a.id)))} className="border-b border-line-3 last:border-b-0">
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="font-semibold">{a.nome}</span>
                <span className="text-14">+ {brl(precoDoComplemento(a, linha.tamanhoId) ?? 0)}</span>
              </span>
            </Checkbox>
          ))}
        </div>
      )}

      {podePedir && vendaveis.length > 0 && (
        <TextArea
          label="Observação"
          hint={`${obs.length}/${OBS_MAX}`}
          value={obs}
          maxLength={OBS_MAX}
          placeholder={pizza ? 'Ex.: sem cebola, bem assada' : 'Ex.: sem gelo, sem salada'}
          onChange={(e) => setObs(e.target.value)}
        />
      )}
      {!podePedir && <p className="m-0 text-14 text-meta">Estamos fechados agora: dá para ver o cardápio, mas não pedir.</p>}
      {erro && (
        <span role="alert" className="text-14 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}
