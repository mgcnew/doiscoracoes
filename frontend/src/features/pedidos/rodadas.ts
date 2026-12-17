import type { CatalogProduct } from '@/domain/catalogo';
import type { Order } from '@/domain/pedidos';

type Item = { id: string; q: number };
type Registro = { pedido: number; mesa?: number; itens: Item[]; linhas: (string | undefined)[]; repetivel: boolean };

// Só identificadores e quantidades desta sessão. Preços e disponibilidade vêm do catálogo atual.
export function registrarRodada(historico: Registro[], pedido: Order, itens: Item[]): Registro[] {
  const repetivel = pedido.tipo === 'mesa' && itens.length > 0 && itens.length === pedido.itens.length;
  const linhas = pedido.itens.map(i => i.itemId);
  return [{ pedido: pedido.id, mesa: pedido.mesa, itens, linhas, repetivel }, ...historico].slice(0, 30);
}

export function atalhos(historico: Registro[], disponiveis: CatalogProduct[], ultimo?: Order) {
  const porId = new Map(disponiveis.map(p => [p.id, p]));
  const totais = new Map<string, number>();
  for (const registro of historico) {
    for (const { id, q } of registro.itens) {
      if (porId.has(id)) totais.set(id, (totais.get(id) ?? 0) + q);
    }
  }
  const recentes = [...totais.keys()];
  const frequentes = [...recentes].sort((a, b) => (totais.get(b) ?? 0) - (totais.get(a) ?? 0));
  const registro = historico.find(r => r.pedido === ultimo?.id && r.mesa === ultimo?.mesa);
  const repetir = ultimo && registro?.repetivel && ultimo.itens.length === registro.itens.length &&
    registro.itens.every(({ id, q }, i) => {
      const item = ultimo.itens[i];
      const p = porId.get(id);
      return p && !p.montar && !p.porPeso && item?.q === q && item.itemId === registro.linhas[i] &&
        !item.cancelados && !item.obs && !item.pesoGramas;
    }) ? registro.itens : [];
  return { recentes, frequentes, repetir };
}
