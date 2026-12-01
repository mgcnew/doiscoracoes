import { useToast } from '@/components/ui';
import type { Bill } from '@/domain/financeiro';
import { copyText } from '@/lib/clipboard';

/** Hook compartilhado com a tela de contas no celular. */
export function useBillActions() {
  const toast = useToast();
  const copy = async (b: Bill) => {
    if (!b.linhaDigitavel) {
      toast.show({ message: 'Esta conta não tem linha digitável cadastrada no protótipo.', actionLabel: 'Ok' });
      return;
    }
    const ok = await copyText(b.linhaDigitavel);
    toast.show({ message: ok ? 'Código do boleto copiado. Cole no aplicativo do banco.' : 'O navegador não permitiu copiar.', actionLabel: 'Ok' });
  };
  return { copy };
}
