import { useState } from 'react';
import { useToast } from '@/components/ui';
import { useUser } from '@/app/session';
import { tem } from '@/domain/user';
import { services } from '@/services';

const produtoDe = (id: string) => id.split('|')[0] ?? id;

/**
 * EST-002 (d): "Acabou" ao lançar. Desliga o Disponível do produto na hora, em todo lugar, para quem
 * tem "Ligar e desligar produtos no cardápio"; o aviso traz o Desfazer. Até recarregar o catálogo,
 * a tela marca o produto como acabado por conta própria.
 */
export function useAcabou() {
  const user = useUser();
  const toast = useToast();
  const [acabados, setAcabados] = useState<Set<string>>(new Set());
  const mudar = (id: string, acabou: boolean) =>
    setAcabados((s) => {
      const n = new Set(s);
      if (acabou) n.add(id);
      else n.delete(id);
      return n;
    });
  const marcar = async (p: { id: string; nome: string; variacaoId?: string }) => {
    const id = produtoDe(p.id);
    const chave = p.variacaoId ? p.id : id;
    try {
      await services.produtos.definirDisponivel(id, false, p.variacaoId);
      mudar(chave, true);
      toast.show({
        message: `${p.nome}: acabou. Saiu do cardápio e da mesa.`,
        undo: () =>
          void services.produtos
            .definirDisponivel(id, true, p.variacaoId)
            .then(() => mudar(chave, false))
            .catch((e: unknown) => toast.show({ message: e instanceof Error ? e.message : 'Não foi possível desfazer.' })),
      });
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Não foi possível marcar como acabou.' });
    }
  };
  return { pode: tem(user, 'pr_disp'), marcar, acabou: (id: string) => acabados.has(id) || acabados.has(produtoDe(id)) };
}
