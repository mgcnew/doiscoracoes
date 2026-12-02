import { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, Modal, MoneyField, Segmented, SelectField, Stepper, TextField } from '@/components/ui';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { comDesconto, precoDoComplemento, type Canal, type Catalogo, type ItemMontado, type Produto } from '@/domain/produtos';
import { services } from '@/services';
import { brlCentavos, parseBRL } from '@/lib/format';

export interface ItemPronto {
  item: ItemMontado;
  quantidade: number;
  observacao: string;
  descricao: string;
  /** Preço unitário em centavos, já com o desconto. */
  unitario: number;
}

/**
 * Montar uma pizza no Novo pedido (C-10, C-Q13, PRC-001): tamanho, meio a meio com outro
 * sabor do mesmo tamanho, uma borda, adicionais e desconto com motivo. O preço mostrado
 * vem do mesmo cálculo do servidor; ao enviar, o servidor calcula de novo.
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
  inicial: { produtoId: string; tamanhoId: string } | null;
  onClose: () => void;
  onPronto: (i: ItemPronto) => void;
}) {
  const user = useUser();
  const podeDesconto = tem(user, 'ped_desc');
  const pizzas = useMemo(() => catalogo.categorias.flatMap((c) => c.produtos.filter((p) => p.tipo === 'pizza').map((p) => ({ ...p, categoriaId: c.id }))), [catalogo]);
  const [tamanhoId, setTamanhoId] = useState(inicial?.tamanhoId ?? '');
  const [sabor1, setSabor1] = useState(inicial?.produtoId ?? '');
  const [meio, setMeio] = useState(false);
  const [sabor2, setSabor2] = useState('');
  const [borda, setBorda] = useState('');
  const [adicionais, setAdicionais] = useState<string[]>([]);
  const [quantidade, setQuantidade] = useState(1);
  const [obs, setObs] = useState('');
  const [descontoTipo, setDescontoTipo] = useState<'valor' | 'percentual'>('valor');
  const [descontoTexto, setDescontoTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [preco, setPreco] = useState<{ unitario: number; descricao: string } | null>(null);
  const [erro, setErro] = useState('');

  const temTamanho = (p: Produto, t: string) => p.disponivel && p.variacoes.some((v) => v.tamanho?.id === t);
  const opcoesSabor = pizzas.filter((p) => temTamanho(p, tamanhoId));
  const categoria = pizzas.find((p) => p.id === sabor1)?.categoriaId;
  const complementos = (catalogo.complementos ?? []).filter((c) => c.disponivel && categoria && c.categorias.includes(categoria) && precoDoComplemento(c, tamanhoId) !== null);
  const bordas = complementos.filter((c) => c.tipo === 'borda');
  const extras = complementos.filter((c) => c.tipo === 'adicional');

  const sabores = meio && sabor2 ? [sabor1, sabor2] : [sabor1];
  const escolhidos = [...(borda ? [borda] : []), ...adicionais];
  const valorDesconto = descontoTipo === 'valor' ? Math.round((parseBRL(descontoTexto) ?? 0) * 100) : Math.round(Number(descontoTexto.replace(',', '.') || 0) * 100);
  const desconto = valorDesconto > 0 ? { tipo: descontoTipo, valor: valorDesconto, motivo: motivo.trim() } : undefined;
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

  const unitario = preco ? comDesconto(preco.unitario, desconto) : 0;

  const pronto = () => {
    if (!preco) return;
    if (meio && !sabor2) return setErro('Escolha o segundo sabor.');
    if (desconto && !desconto.motivo) return setErro('Informe o motivo do desconto.');
    if (desconto && descontoTipo === 'percentual' && valorDesconto > 10_000) return setErro('O desconto vai até 100%.');
    onPronto({ item: { sabores, tamanhoId, complementos: escolhidos, ...(desconto && { desconto }) }, quantidade, observacao: obs.trim(), descricao: preco.descricao, unitario });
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
              if (atual && !temTamanho(atual, t)) setSabor2('');
              setBorda('');
            }}
            options={catalogo.tamanhos.filter((t) => pizzas.find((p) => p.id === sabor1 && temTamanho(p, t.id))).map((t) => ({ value: t.id, label: t.nome }))}
          />
        </div>
        <SelectField label="Sabor" value={sabor1} onChange={(e) => setSabor1(e.target.value)} options={opcoesSabor.map((p) => ({ value: p.id, label: p.nome }))} />
        <Checkbox checked={meio} onChange={setMeio}>
          Meio a meio
        </Checkbox>
        {meio && (
          <SelectField
            label="Outra metade"
            value={sabor2}
            onChange={(e) => setSabor2(e.target.value)}
            options={[{ value: '', label: 'Escolha o sabor' }, ...opcoesSabor.filter((p) => p.id !== sabor1).map((p) => ({ value: p.id, label: p.nome }))]}
          />
        )}
        {bordas.length > 0 && (
          <SelectField
            label="Borda"
            value={borda}
            onChange={(e) => setBorda(e.target.value)}
            options={[{ value: '', label: 'Sem borda' }, ...bordas.map((b) => ({ value: b.id, label: `${b.nome} · ${brlCentavos(precoDoComplemento(b, tamanhoId) ?? 0)}` }))]}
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
          <Stepper label="Quantidade" value={quantidade} min={1} max={20} onChange={setQuantidade} />
        </div>
        {podeDesconto && (
          <div className="flex flex-col gap-2 rounded-12 border border-line-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-14 font-semibold">Desconto</span>
              <Segmented
                label="Tipo de desconto"
                value={descontoTipo}
                onChange={(t) => {
                  setDescontoTipo(t);
                  setDescontoTexto('');
                }}
                options={[
                  { value: 'valor', label: 'R$' },
                  { value: 'percentual', label: '%' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {descontoTipo === 'valor' ? (
                <MoneyField label="Por pizza" value={descontoTexto} onChange={(e) => setDescontoTexto(e.target.value)} />
              ) : (
                <TextField label="Percentual" value={descontoTexto} inputMode="decimal" onChange={(e) => setDescontoTexto(e.target.value)} />
              )}
              <TextField label="Motivo" value={motivo} placeholder="Fica registrado" onChange={(e) => setMotivo(e.target.value)} />
            </div>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-2 border-t border-line-3 pt-3">
          <span className="text-14 text-body">{preco?.descricao ?? 'Calculando…'}</span>
          <strong className="whitespace-nowrap">{brlCentavos(unitario)}</strong>
        </div>
        {preco && desconto && <span className="-mt-2 text-13 text-support">Antes do desconto: {brlCentavos(preco.unitario)}</span>}
        {erro && (
          <span role="alert" className="text-13 font-medium text-bad-ink">
            {erro}
          </span>
        )}
      </div>
    </Modal>
  );
}
