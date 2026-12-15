import type { ConexaoWhatsapp, MensagensDoTipo, ResumoWhatsapp, SituacaoWhatsapp, TipoMensagem } from '@/domain/whatsapp';

/** WhatsApp do restaurante (INT-002). Só os proprietários. */
export interface WhatsappService {
  situacao(): Promise<SituacaoWhatsapp>;
  conectar(): Promise<ConexaoWhatsapp>;
  desconectar(): Promise<void>;
  /** Hoje: avisos, respostas, quem pediu para parar e as últimas falhas. */
  resumo(): Promise<ResumoWhatsapp>;
  /** As versões de cada mensagem, sorteadas a cada envio. */
  mensagens(): Promise<MensagensDoTipo[]>;
  /** Lista vazia volta aos textos do sistema. */
  salvarMensagens(tipo: TipoMensagem, mensagens: string[]): Promise<void>;
}
