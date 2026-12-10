import type { FotosService } from '../contracts/fotos';
import type { Catalogo } from '@/domain/produtos';

/** Demonstração: as fotos ficam em memória (data:), por id da pessoa ou do produto, até recarregar a página. */
export const fotosDemo = new Map<string, string>();

export const mockFotos: FotosService = {
  /** Demonstração: sem servidor, só baixa de site que permite (muitos bloqueiam). */
  async doLink(url) {
    const r = await fetch(url).catch(() => null);
    if (!r?.ok) throw new Error('Na demonstração, esse site não deixa baixar. No sistema de verdade, o servidor baixa.');
    const blob = await r.blob();
    return new File([blob], 'foto-do-link', { type: blob.type });
  },
  async daPromocao(id, foto) {
    if (foto) fotosDemo.set(`promo-${id}`, foto.dataUrl);
    else fotosDemo.delete(`promo-${id}`);
    return foto?.dataUrl ?? null;
  },
  async daPessoa(id, foto) {
    if (foto) fotosDemo.set(id, foto.dataUrl);
    else fotosDemo.delete(id);
    return foto?.dataUrl ?? null;
  },
  async doProduto(id, foto) {
    if (foto) fotosDemo.set(id, foto.dataUrl);
    else fotosDemo.delete(id);
    return foto?.dataUrl ?? null;
  },
};

/** O catálogo da demonstração com as fotos postas nesta visita. */
export const comFotos = (c: Catalogo): Catalogo => ({
  ...c,
  categorias: c.categorias.map((cat) => ({ ...cat, produtos: cat.produtos.map((p) => (fotosDemo.has(p.id) ? { ...p, foto: fotosDemo.get(p.id) } : p)) })),
});
