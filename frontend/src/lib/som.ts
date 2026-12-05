/**
 * Toque curto de aviso (MES-001), feito pelo próprio navegador, sem arquivo de áudio. O navegador
 * só toca depois que a pessoa mexeu na página uma vez (entrar no sistema já conta).
 */
let ctx: AudioContext | null = null;

export function tocarAviso(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const agora = ctx.currentTime;
    // Duas notas, como uma campainha de balcão.
    [880, 1318.5].forEach((freq, i) => {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const inicio = agora + i * 0.18;
      vol.gain.setValueAtTime(0.0001, inicio);
      vol.gain.exponentialRampToValueAtTime(0.35, inicio + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.5);
      osc.connect(vol).connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + 0.55);
    });
  } catch {
    // Sem áudio no aparelho: o aviso na tela continua.
  }
}
