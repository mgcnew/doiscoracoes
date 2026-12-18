import { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, ComboField, Modal, Segmented, SelectField, Stepper, TextField } from '@/components/ui';
import { bordaPadrao, precoDoComplemento, type Canal, type Catalogo, type ItemMontado, type Produto } from '@/domain/produtos';
import { services } from '@/services';
import { brlCentavos } from '@/lib/format';
import { chaveDeBusca } from '@/lib/busca';

export interface ItemPronto {
  item: ItemMontado;
  quantidade: number;
  observacao: string;
  descricao: string;
  /** Preço unitário em centavos. */
  unitario: number;
}

/**
 * Montar uma pizza no Novo pedido (C-10, C-Q13): tamanho, meio a meio com outro sabor do
 * mesmo tamanho, uma borda e adicionais. O sabor se acha digitando (PRC-005); o desconto é
 * dado na conta, no Receber pagamento. O preço mostrado vem do mesmo cálculo do servidor; ao
 * enviar, o servidor calcula de novo.
 */
export function MontarItem({
  catalogo,
  canal,
  inicial,
  onClose,
  onPronto,
}: {
  catalogo: Catalogo;
  canal: Canal;
  /** Sabor e tamanho tocados na lista. */
  inicial: { produtoId: string; tamanhoId: string; quantidade?: number } | null;
  onClose: () => void;
  onPronto: (i: ItemPronto) => void;
}) {
  const pizzas = useMemo(() => catalogo.categorias.flatMap((c) => c.produtos.filter((p) => p.tipo === 'pizza').map((p) => ({ ...p, categoriaId: c.id }))), [catalogo]);
  const [tamanhoId, setTamanhoId] = useState(inicial?.tamanhoId ?? '');
  const [sabor1, setSabor1] = useState(inicial?.produtoId ?? '');
  const [meio, setMeio] = useState(false);
  const [sabor2, setSabor2] = useState('');
  // O que está escrito nos campos de sabor; o id só muda quando o texto é o nome de um sabor.
  const [texto1, setTexto1] = useState(() => pizzas.find((p) => p.id === inicial?.produtoId)?.nome ?? '');
  const [texto2, setTexto2] = useState('');
  const [borda, setBorda] = useState('');
  const [adicionais, setAdicionais] = useState<string[]>([]);
  const [quantidade, setQuantidade] = useState(inicial?.quantidade ?? 1);
  const [obs, setObs] = useState('');
  const [preco, setPreco] = useState<{ unitario: number; descricao: string } | null>(null);
  const [erro, setErro] = useState('');

  const temTamanho = (p: Produto, t: string) => !p.foraDoDia && p.disponivel && p.variacoes.some((v) => v.disponivel !== false && (!v.canaisVenda || v.canaisVenda.includes(canal)) && v.tamanho?.id === t);
  const opcoesSabor = pizzas.filter((p) => temTamanho(p, tamanhoId));
  const saborDe = (t: string) => opcoesSabor.find((p) => chaveDeBusca(p.nome) === chaveDeBusca(t))?.id ?? '';
  const categoria = pizzas.find((p) => p.id === sabor1)?.categoriaId;
  const complementos = (catalogo.complementos ?? []).filter((c) => c.disponivel && categoria && c.categorias.includes(categoria) && precoDoComplemento(c, tamanhoId) !== null);
  const bordas = complementos.filter((c) => c.tipo === 'borda');
  // CAR-006: ao escolher o sabor de outra categoria, a borda padrão dela (Catupiry nas salgadas) já vem marcada.
  const [categoriaVista, setCategoriaVista] = useState<string | null | undefined>(null);
  if (categoria !== categoriaVista) {
    setCategoriaVista(categoria);
    setBorda(bordaPadrao(catalogo.complementos, categoria)?.id ?? '');
  }
  const extras = complementos.filter((c) => c.tipo === 'adicional');

  const sabores = meio && sabor2 ? [sabor1, sabor2] : [sabor1];
  const escolhidos = [...(borda ? [borda] : []), ...adicionais];
  const chave = JSON.stringify([tamanhoId, sabores, escolhidos]);

  useEffect(() => {
    if (!inicial || !sabor1 || !tamanhoId) return;
    let vivo = true;
    services.catalogo
      .preco(canal, { sabores, tamanhoId, complementos: escolhidos })
      .then((r) => vivo && (setPreco(r), setErro('')))
      .catch((e: unknown) => vivo && (setPreco(null), setErro(e instanceof Error ? e.message : 'Não foi possível calcular o preço.')));
    return () => {
      vivo = false;
    };
    // `chave` resume sabores, tamanho e complementos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, canal, inicial]);

  const unitario = preco?.unitario ?? 0;

  const pronto = () => {
    if (!preco) return;
    if (saborDe(texto1) !== sabor1) return setErro('Escolha o sabor na lista.');
    if (meio && (!sabor2 || sabor2 === sabor1 || saborDe(texto2) !== sabor2)) return setErro('Escolha o segundo sabor na lista.');
    onPronto({ item: { sabores, tamanhoId, complementos: escolhidos }, quantidade, observacao: obs.trim(), descricao: preco.descricao, unitario });
  };

  return (
    <Modal
      open={!!inicial}
      onClose={onClose}
      title="Montar pizza"
      width={520}
      footer={
        <Button variant="primary" className="h-12 w-full" disabled={!preco} onClick={pronto}>
          Adicionar {quantidade > 1 ? `${quantidade} pizzas` : 'à comanda'} · {brlCentavos(unitario * quantidade)}
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <span className="text-14 font-semibold">Tamanho</span>
          <Segmented
            label="Tamanho"
            value={tamanhoId}
            onChange={(t) => {
              setTamanhoId(t);
              const atual = pizzas.find((p) => p.id === sabor2);
              if (atual && !temTamanho(atual, t)) {
                setSabor2('');
                setTexto2('');
              }
              setBorda('');
            }}
            options={catalogo.tamanhos.filter((t) => pizzas.find((p) => p.id === sabor1 && temTamanho(p, t.id))).map((t) => ({ value: t.id, label: t.nome }))}
          />
        </div>
        <ComboField
          label="Sabor"
          value={texto1}
          sugestoes={opcoesSabor.map((p) => p.nome)}
          placeholder="Digite para achar"
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setTexto1(e.target.value);
            const id = saborDe(e.target.value);
            if (id) setSabor1(id);
          }}
        />
        {/* Ingredientes do sabor, como no cardápio do cliente. */}
        {[sabor1, ...(meio ? [sabor2] : [])].map((id) => pizzas.find((p) => p.id === id)).filter((p) => p?.descricao).map((p) => (
          <p key={p?.id} className="m-0 -mt-2 text-13 text-meta">
            <span className="font-semibold text-body">{p?.nome}:</span> {p?.descricao}
          </p>
        ))}
        <Checkbox checked={meio} onChange={setMeio}>
          Meio a meio
        </Checkbox>
        {meio && (
          <ComboField
            label="Outra metade"
            value={texto2}
            sugestoes={opcoesSabor.filter((p) => p.id !== sabor1).map((p) => p.nome)}
            placeholder="Digite para achar"
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setTexto2(e.target.value);
              setSabor2(saborDe(e.target.value));
            }}
          />
        )}
        {bordas.length > 0 && (
          <SelectField
            label="Borda"
            value={borda}
            onChange={(e) => setBorda(e.target.value)}
            options={[{ value: '', label: 'Sem borda' }, ...bordas.map((b) => ({ value: b.id, label: `${b.nome} · ${precoDoComplemento(b, tamanhoId) ? brlCentavos(precoDoComplemento(b, tamanhoId) ?? 0) : 'inclusa'}` }))]}
          />
        )}
        {extras.length > 0 && (
          <div role="group" aria-label="Adicionais" className="flex flex-col">
            <span className="text-14 font-semibold">Adicionais</span>
            {extras.map((a) => (
              <Checkbox key={a.id} checked={adicionais.includes(a.id)} onChange={(on) => setAdicionais(on ? [...adicionais, a.id] : adicionais.filter((x) => x !== a.id))}>
                {a.nome} · {brlCentavos(precoDoComplemento(a, tamanhoId) ?? 0)}
              </Checkbox>
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <TextField label="Observação para a cozinha" value={obs} placeholder="Ex.: sem cebola" onChange={(e) => setObs(e.target.value)} wrapperClassName="flex-1" />
          <Stepper label="Quantidade" value={quantidade} min={1} max={99} onChange={setQuantidade} />
        </div>
        <div className="flex items-baseline justify-between gap-2 border-t border-line-3 pt-3">
          <span className="text-14 text-body">{preco?.descricao ?? 'Calculando…'}</span>
          <strong className="whitespace-nowrap">{brlCentavos(unitario)}</strong>
        </div>
        {erro && (
          <span role="alert" className="text-13 font-medium text-bad-ink">
            {erro}
          </span>
        )}
      </div>
    </Modal>
  );
}
