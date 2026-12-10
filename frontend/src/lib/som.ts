/**
 * Toques de aviso (MES-001, AVI-003), feitos pelo próprio navegador, sem arquivo de áudio. Cada
 * tipo tem o seu, para a equipe saber pelo ouvido o que chegou. O navegador só toca depois que a
 * pessoa mexeu na página uma vez (entrar no sistema já conta). Com o celular bloqueado, o som é o
 * do aparelho (a notificação muda só a vibração).
 */
export type SomDoAviso = 'pedido' | 'conta' | 'garcom' | 'pronto';

interface Nota {
  freq: number;
  /** Segundos depois do início. */
  em: number;
  dura: number;
  vol: number;
  onda?: OscillatorType;
}

const SONS: Record<SomDoAviso, { nome: string; descricao: string; notas: Nota[] }> = {
  // Campainha de balcão: duas notas subindo.
  pedido: {
    nome: 'Pedido novo',
    descricao: 'Campainha de balcão, ding-dong',
    notas: [
      { freq: 880, em: 0, dura: 0.5, vol: 0.35 },
      { freq: 1318.5, em: 0.18, dura: 0.5, vol: 0.35 },
    ],
  },
  // Caixa registradora: duas notas altas e rápidas, com um brilho por cima.
  conta: {
    nome: 'Mesa pediu a conta',
    descricao: 'Tchilin de caixa registradora',
    notas: [
      { freq: 1567.98, em: 0, dura: 0.14, vol: 0.28, onda: 'triangle' },
      { freq: 2093, em: 0.09, dura: 0.55, vol: 0.3, onda: 'triangle' },
      { freq: 3135.96, em: 0.12, dura: 0.4, vol: 0.1 },
      { freq: 4186, em: 0.16, dura: 0.3, vol: 0.06 },
    ],
  },
  // Chamou o garçom: dois toques iguais e secos, mais urgentes.
  garcom: {
    nome: 'Chamou o garçom',
    descricao: 'Plim-plim, dois toques iguais',
    notas: [
      { freq: 1174.66, em: 0, dura: 0.16, vol: 0.32, onda: 'triangle' },
      { freq: 1174.66, em: 0.22, dura: 0.16, vol: 0.32, onda: 'triangle' },
    ],
  },
  // Sininho de cozinha: um toque só, suave, que fica soando.
  pronto: {
    nome: 'Pizza pronta',
    descricao: 'Sininho de cozinha, um toque',
    notas: [
      { freq: 2637, em: 0, dura: 1.1, vol: 0.22 },
      { freq: 5274, em: 0, dura: 0.6, vol: 0.05 },
    ],
  },
};

/** Para a tela de Configurações: os sons, com nome e descrição, para ouvir. */
export const LISTA_DE_SONS = (Object.keys(SONS) as SomDoAviso[]).map((id) => ({ id, nome: SONS[id].nome, descricao: SONS[id].descricao }));

let ctx: AudioContext | null = null;

export function tocarAviso(tipo: SomDoAviso = 'pedido'): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const agora = ctx.currentTime;
    for (const n of SONS[tipo].notas) {
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.type = n.onda ?? 'sine';
      osc.frequency.value = n.freq;
      const inicio = agora + n.em;
      vol.gain.setValueAtTime(0.0001, inicio);
      vol.gain.exponentialRampToValueAtTime(n.vol, inicio + 0.015);
      vol.gain.exponentialRampToValueAtTime(0.0001, inicio + n.dura);
      osc.connect(vol).connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + n.dura + 0.05);
    }
  } catch {
    // Sem áudio no aparelho: o aviso na tela continua.
  }
}
