import { useCallback, useState } from 'react';
import { Button, Checkbox, EmptyState, LoadingRows, Modal, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';

/**
 * EST-002 (b): produtos vendidos por unidade (bebidas, itens de revenda) que ainda não estão no
 * estoque. Marcou e confirmou: cada um ganha o seu item, 1 un por venda, pronto para contar.
 */
export function TrazerDoCardapio({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const load = useCallback(() => services.estoque.produtosSemControle(), []);
  const res = useResource(load);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState(false);
  const lista = res.data ?? [];
  const todos = lista.length > 0 && marcados.size === lista.length;
  const trazer = async () => {
    setSalvando(true);
    try {
      const n = await services.estoque.controlarNoEstoque([...marcados]);
      toast.show({ message: `${n} ${n === 1 ? 'produto entrou' : 'produtos entraram'} no estoque. Agora é só contar.` });
      onClose();
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível trazer os produtos.' });
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Trazer produtos do cardápio"
      subtitle="Bebidas e itens de revenda vendidos por unidade. Pizza e comida por peso ficam de fora."
      width={520}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" loading={salvando} disabled={marcados.size === 0} onClick={() => void trazer()}>
            Trazer {marcados.size || ''} para o estoque
          </Button>
        </>
      }
    >
      {res.status === 'loading' && <LoadingRows label="Carregando produtos" />}
      {res.status === 'ready' && lista.length === 0 && (
        <EmptyState icon="estoque" title="Todos já estão no estoque">
          Os produtos vendidos por unidade já são controlados. Para um produto novo, ligue "Controlar no estoque" no cadastro dele.
        </EmptyState>
      )}
      {lista.length > 0 && (
        <div className="flex flex-col">
          <Checkbox checked={todos} onChange={(on) => setMarcados(on ? new Set(lista.map((p) => p.id)) : new Set())} className="border-b border-line-2 pb-1 font-semibold">
            Marcar todos ({lista.length})
          </Checkbox>
          {lista.map((p) => (
            <Checkbox
              key={p.id}
              checked={marcados.has(p.id)}
              onChange={(on) =>
                setMarcados((m) => {
                  const n = new Set(m);
                  if (on) n.add(p.id);
                  else n.delete(p.id);
                  return n;
                })
              }
              className="border-b border-line-3"
            >
              <span className="flex flex-col">
                <span className="font-medium">{p.nome}</span>
                <span className="text-13 text-meta">{p.categoria}</span>
              </span>
            </Checkbox>
          ))}
          <span className="pt-2 text-13 text-support">Cada um vira um item de estoque com o mesmo nome; cada venda tira 1 unidade. Para fardo ou caixa, ajuste depois no cadastro do produto.</span>
        </div>
      )}
    </Modal>
  );
}
