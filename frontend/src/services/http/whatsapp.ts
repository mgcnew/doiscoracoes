import type { WhatsappService } from '../contracts/whatsapp';
import type { ConexaoWhatsapp, EstadoWhatsapp, MensagensDoTipo, ResumoWhatsapp } from '@/domain/whatsapp';
import { api } from './client';

export const httpWhatsapp: WhatsappService = {
  async situacao() {
    const r = await api<{ instalado: boolean; estado: EstadoWhatsapp }>('GET', '/configuracoes/whatsapp');
    return { ...r, disponivel: true };
  },
  conectar: () => api<ConexaoWhatsapp>('POST', '/configuracoes/whatsapp/conectar'),
  async desconectar() {
    await api('POST', '/configuracoes/whatsapp/desconectar');
  },
  resumo: () => api<ResumoWhatsapp>('GET', '/configuracoes/whatsapp/resumo'),
  async mensagens() {
    return (await api<{ tipos: MensagensDoTipo[] }>('GET', '/configuracoes/whatsapp/mensagens')).tipos;
  },
  async salvarMensagens(tipo, mensagens) {
    await api('PUT', '/configuracoes/whatsapp/mensagens', { tipo, mensagens });
  },
};
