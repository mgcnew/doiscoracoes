/** INT-002: o WhatsApp do restaurante, ligado pelo Evolution no servidor. */
export type EstadoWhatsapp = 'conectado' | 'conectando' | 'desconectado';

export interface SituacaoWhatsapp {
  /** false na demonstração: a conexão só existe com a API. */
  disponivel: boolean;
  /** O serviço do WhatsApp está instalado no servidor. */
  instalado: boolean;
  estado: EstadoWhatsapp;
}

export interface ConexaoWhatsapp {
  estado: EstadoWhatsapp;
  /** QR Code para ler no celular (imagem em data URL), enquanto falta conectar. */
  qr: string | null;
}

/** INT-002: as situações em que o sistema manda mensagem; cada uma tem várias versões sorteadas. */
export type TipoMensagem = 'saudacao' | 'saudacao_pedido' | 'confirmado' | 'confirmado_fiel' | 'alterado' | 'pronto' | 'saiu' | 'recusado' | 'cancelado';
export type Marcador = 'saudacao' | 'nome' | 'numero' | 'link' | 'entregador' | 'motivo' | 'situacao';

export interface MensagensDoTipo {
  id: TipoMensagem;
  titulo: string;
  quando: string;
  marcadores: Marcador[];
  mensagens: string[];
  /** Usando os textos do sistema (ninguém editou). */
  padrao: boolean;
}

export const EXPLICACAO_DO_MARCADOR: Record<Marcador, string> = {
  saudacao: 'bom dia, boa tarde ou boa noite',
  nome: 'primeiro nome do cliente',
  numero: 'número do pedido',
  link: 'link do cardápio ou do pedido',
  entregador: 'nome do entregador',
  motivo: 'motivo da recusa ou do cancelamento',
  situacao: 'em que pé está o pedido',
};

const EXEMPLO: Record<Marcador, string> = {
  saudacao: '',
  nome: 'Luciana',
  numero: '1042',
  link: 'https://restaurantepizzaria2coracoes.com/cardapio',
  entregador: 'Marquinhos',
  motivo: 'Sem entregador no momento',
  situacao: 'está em preparo',
};

/** Prévia com dados de exemplo, preenchida como o servidor preenche. */
export function previaDaMensagem(modelo: string, agora = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora));
  const saudacao = h >= 5 && h < 12 ? 'bom dia' : h >= 12 && h < 18 ? 'boa tarde' : 'boa noite';
  return modelo
    .replace(/\{(\w+)\}/g, (todo, v: string) => (v === 'saudacao' ? saudacao : (EXEMPLO[v as Marcador] ?? todo)))
    .replace(/(^|[.!?]\s+|\n)(bom dia|boa tarde|boa noite)/g, (_, antes: string, s: string) => antes + s.charAt(0).toUpperCase() + s.slice(1))
    .trim();
}

/** INT-002: resumo do dia em Configurações → WhatsApp. */
export interface ResumoWhatsapp {
  hoje: { avisosEnviados: number; avisosComFalha: number; avisosNaFila: number; avisosNaoEnviados: number; respostas: number; pediramParaParar: number };
  /** Quantos contatos pediram para não receber mensagens automáticas. */
  bloqueados: number;
  ultimasFalhas: Array<{ numero: number; evento: string; situacao: 'falhou' | 'desligada'; erro: string | null; quando: string }>;
}
