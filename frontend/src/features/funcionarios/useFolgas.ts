import { useEffect, useState } from 'react';
import type { StaffUser } from '@/domain/user';
import { carregarSemana, ESCALA_ALTERADA, folgasDoDia, hojeLocal } from './escala';

export type Folgas = ReturnType<typeof folgasDoDia>;
interface Resumo { usuario: string; data: string; lista: Folgas; lido: boolean }

export function useFolgas(user: StaffUser, aberto: boolean) {
  const [resumo, setResumo] = useState<Resumo>();
  const permitido = ['proprietario', 'gerente', 'caixa'].includes(user.profile);
  const chave = 'dc.folgas.' + user.id;
  useEffect(() => {
    if (!permitido) return;
    let pedido = 0;
    const atualizar = async () => {
      const versao = ++pedido;
      const data = hojeLocal();
      try {
        const semana = await carregarSemana(data, user);
        if (versao !== pedido) return;
        const lista = folgasDoDia(semana.pessoas, semana.hoje);
        const assinatura = JSON.stringify([semana.hoje, ...lista.map(f => [f.id, f.periodo])]);
        let lido = aberto;
        try {
          lido = aberto || localStorage.getItem(chave) === assinatura;
          if (aberto || !lista.length) localStorage.setItem(chave, assinatura);
        } catch { /* Sem armazenamento local. */ }
        setResumo({ usuario: user.id, data: semana.hoje, lista, lido });
      } catch {
        // Uma falha ao consultar folgas não interfere nos pedidos.
      }
    };
    const visivel = () => { if (!document.hidden) void atualizar(); };
    void atualizar();
    const timer = window.setInterval(visivel, 300000);
    window.addEventListener(ESCALA_ALTERADA, visivel);
    document.addEventListener('visibilitychange', visivel);
    return () => {
      pedido++;
      window.clearInterval(timer);
      window.removeEventListener(ESCALA_ALTERADA, visivel);
      document.removeEventListener('visibilitychange', visivel);
    };
  }, [user, permitido, chave, aberto]);
  const atual = permitido && resumo?.usuario === user.id && resumo.data === hojeLocal() ? resumo : undefined;
  return { lista: atual?.lista ?? [], novo: !!atual?.lista.length && !atual.lido };
}
