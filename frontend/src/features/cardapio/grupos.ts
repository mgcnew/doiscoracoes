import { marcaESabor } from '@/domain/marcas';
import type { MenuProduct } from '@/domain/cardapio';
import type { GrupoDoCardapio } from './MontarNoCardapio';

export function grupos(lista: MenuProduct[]): GrupoDoCardapio[] {
  const saida = new Map<string, GrupoDoCardapio>();
  for (const p of lista) {
    const a = p.semMeioAMeio && !p.sabor ? marcaESabor(p.nome) : undefined;
    const chave = a ? p.cat + ':' + a.nome : p.grupo ?? p.id;
    const linha = a ? { ...p, sabor: a.sabor } : p;
    const g = saida.get(chave);
    if (g) {
      g.linhas.push(linha);
      if (!g.foto && p.foto) g.foto = p.foto;
    } else {
      saida.set(chave, { id: p.grupo ?? p.id, nome: a?.nome ?? p.nome, desc: p.desc, foto: p.foto, linhas: [linha] });
    }
  }
  return [...saida.values()];
}

export const pertence = (g: GrupoDoCardapio, id?: string) =>
  !!id && g.linhas.some((p) => p.id === id || p.grupo === id);

export const opcoesDeSabor = (linhas: MenuProduct[], sabor: string) =>
  linhas.filter((l) => l.sabor === sabor && !l.off && !l.hour);
