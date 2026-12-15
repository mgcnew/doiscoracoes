import type { WhatsappService } from '../contracts/whatsapp';

/** Na demonstração não há servidor: o WhatsApp só se conecta com a API. */
export const mockWhatsapp: WhatsappService = {
  async situacao() {
    return { disponivel: false, instalado: false, estado: 'desconectado' };
  },
  async conectar() {
    return { estado: 'desconectado', qr: null };
  },
  async desconectar() {},
  async resumo() {
    return { hoje: { avisosEnviados: 0, avisosComFalha: 0, avisosNaFila: 0, avisosNaoEnviados: 0, respostas: 0, pediramParaParar: 0 }, bloqueados: 0, ultimasFalhas: [] };
  },
  async mensagens() {
    return [];
  },
  async salvarMensagens() {},
};
