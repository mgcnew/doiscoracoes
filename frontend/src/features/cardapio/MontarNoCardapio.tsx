import { opcoesDeSabor } from './grupos';
import { useState } from 'react';
import { Button, Modal, Radio, SAIDA_DA_JANELA_MS, Segmented, Stepper, TextArea, TextField } from '@/components/ui';
import { complementosDe, precoDoComplemento, precoDoItem, type ComplementoCardapio, type ItemCarrinho, type MenuProduct } from '@/domain/cardapio';
import { chaveDeBusca } from '@/lib/busca';
import { enderecoDaFoto } from '@/lib/foto';
import { cx } from '@/lib/cx';
import { EscolherComBusca } from './EscolherComBusca';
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
  // CAT-001: marmita e bebida têm tamanho, mas não meio a meio.
  const meioAMeio = pizza && !grupo.linhas.some((l) => l.semMeioAMeio);
  const vendaveis = grupo.linhas.filter((l) => !bloqueada(l));
  const [linhaId, setLinhaId] = useState(inicial?.id ?? (vendaveis.length === 1 ? (vendaveis[0]?.id ?? '') : ''));
  const linha = grupo.linhas.find((l) => l.id === linhaId);
  const sabores = [...new Set(grupo.linhas.flatMap((l) => l.sabor ? [l.sabor] : []))];
  const [saborAtual, setSaborAtual] = useState(linha?.sabor ?? '');
  const tamanhos = sabores.length ? opcoesDeSabor(grupo.linhas, saborAtual) : grupo.linhas;
  const [meio, setMeio] = useState(!!inicial?.segundo);
  const [segundo, setSegundo] = useState(inicial?.segundo ?? '');
  const [busca, setBusca] = useState('');
  // CAR-006: a borda padrão da categoria (Catupiry nas salgadas) já vem marcada.
  const [escolhidos, setEscolhidos] = useState<string[]>(() => {
    if (inicial) return inicial.complementos;
    const padrao = complementos?.find((c) => c.tipo === 'borda' && c.padrao && c.categorias.includes(grupo.linhas[0]?.cat ?? ''));
    return padrao ? [padrao.id] : [];
  });
  const [obs, setObs] = useState(inicial?.obs ?? '');
  const [q, setQ] = useState(inicial?.q ?? 1);
  const [erro, setErro] = useState('');
  // "Adicionar" fecha com a mesma animação do X; a foto pequena amplia ao tocar.
  const [fechando, setFechando] = useState(false);
  const [fotoGrande, setFotoGrande] = useState(false);
  const foto = enderecoDaFoto(grupo.foto);

  // Outra metade: qualquer sabor no mesmo tamanho (decisão de 09/12/2026), menos o próprio.
  const tamanhoId = linha?.tamanhoId;
  const outros = tamanhoId ? produtos.filter((p) => p.tamanhoId === tamanhoId && p.grupo !== grupo.id && !p.semMeioAMeio && !bloqueada(p)) : [];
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

  const item: Omit<ItemCarrinho, 'q'> | null = linha && !bloqueada(linha) ? { id: linha.id, ...(meio && segundo && { segundo }), complementos: escolhidos, obs: obs.trim() } : null;
  const unitario = item ? precoDoItem(produtos, complementos, item) : 0;

  const pronto = () => {
    if (!item) return setErro(sabores.length && !saborAtual ? 'Escolha o sabor.' : 'Escolha o tamanho.');
    if (meio && !segundo) return setErro('Escolha o sabor da outra metade, ou peça a pizza inteira.');
    if (fechando) return;
    setFechando(true);
    const pronto = { ...item, q };
    setTimeout(() => onPronto(pronto), SAIDA_DA_JANELA_MS);
  };

  const titulo = (texto: string, obrigatorio?: boolean, nota?: string) => (
    <span className="flex items-center justify-between gap-2">
      <span className="text-15 font-bold">{texto}</span>
      {(obrigatorio || nota) && (
        <span className={cx('rounded-full px-2 py-0.5 text-12 font-semibold', obrigatorio ? 'bg-wine-50 text-wine' : 'bg-chip text-body')}>{obrigatorio ? 'Obrigatório' : nota}</span>
      )}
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

      {sabores.length > 0 && (
        <section aria-label="Sabor">
          {titulo('Sabor', true)}
          <div className="flex flex-wrap gap-2">
            {sabores.map((sabor) => {
              const opcoes = opcoesDeSabor(grupo.linhas, sabor);
              const ativo = sabor === saborAtual;
              return (
                <button type="button" key={sabor} aria-pressed={ativo} disabled={!opcoes.length}
                  className={cx('min-h-11 rounded-12 border px-4 font-semibold disabled:opacity-50', ativo ? 'border-wine bg-wine text-white' : 'border-line bg-surface text-ink')}
                  onClick={() => {
                    if (ativo) return;
                    setSaborAtual(sabor);
                    trocarTamanho(opcoes.length === 1 ? opcoes[0]!.id : '');
                  }}>
                  {sabor}{!opcoes.length ? ' · Indisponível' : !opcoes[0]?.tamanhoId ? ' · ' + brl(opcoes[0]!.preco) : ''}
                </button>
              );
            })}
          </div>
        </section>
      )}
      {pizza && (!sabores.length || tamanhos.some((l) => l.tamanhoId)) && (
        <div role="radiogroup" aria-label="Tamanho" className="flex flex-col">
          {titulo('Tamanho', true)}
          {tamanhos.map((l) => (
            <Radio key={l.id} name={`tamanho-${grupo.id}`} checked={linhaId === l.id} onChange={() => !bloqueada(l) && trocarTamanho(l.id)} className={cx('border-b border-line-3 last:border-b-0', bloqueada(l) && 'pointer-events-none opacity-50')}>
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="font-semibold">{l.sabor ? l.tamanho?.replace(l.sabor + ' · ', '') : l.tamanho}</span>
                <span className="flex items-center gap-2 text-14">
                  {l.old && <span className="text-13 text-meta line-through">{brl(l.old)}</span>}
                  {bloqueada(l) ? <span className="font-semibold text-bad-ink">{l.off ?? l.hour}</span> : <strong>{brl(l.preco)}</strong>}
                </span>
              </span>
            </Radio>
          ))}
        </div>
      )}

      {meioAMeio && linha && (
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
        <div className="flex flex-col gap-2">
          {titulo('Borda', false, 'Opcional, só uma')}
          <EscolherComBusca
            rotulo="Borda"
            placeholder="Sem borda: toque para escolher"
            max={1}
            opcoes={bordas.map((b) => ({ id: b.id, nome: b.nome, preco: precoDoComplemento(b, linha.tamanhoId) ?? 0 }))}
            escolhidos={borda ? [borda] : []}
            onMudar={(ids) => setEscolhidos((e) => [...e.filter((x) => !bordas.some((b) => b.id === x)), ...ids])}
          />
        </div>
      )}

      {linha && adicionais.length > 0 && (
        <div className="flex flex-col gap-2">
          {titulo('Adicionais', false, 'Opcional')}
          <EscolherComBusca
            rotulo="Adicionais"
            placeholder="Buscar adicional (ex.: bacon)"
            opcoes={adicionais.map((a) => ({ id: a.id, nome: a.nome, preco: precoDoComplemento(a, linha.tamanhoId) ?? 0 }))}
            escolhidos={escolhidos.filter((x) => adicionais.some((a) => a.id === x))}
            onMudar={(ids) => setEscolhidos((e) => [...e.filter((x) => !adicionais.some((a) => a.id === x)), ...ids])}
          />
        </div>
      )}

      {podePedir && vendaveis.length > 0 && (
        <TextArea
          label="Observação"
          hint={`${obs.length}/${OBS_MAX}`}
          value={obs}
          maxLength={OBS_MAX}
          placeholder={meioAMeio ? 'Ex.: sem cebola, bem assada' : 'Ex.: sem gelo, sem salada'}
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
