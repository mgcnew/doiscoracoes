import { mudarAparelho, preferenciasDoAparelho } from './aparelho';
import { setorDoDocumento, setoresPorFila } from './perfisImpressao';
import type { Destino } from './perfisImpressao';
import { imprimirNaPagina } from './imprimirNaPagina';

/**
 * Imprime um trecho de HTML na bobina de 80 mm da Celark CE-01509R (203 dpi, área de impressão de
 * 72 mm) ou, se o aparelho foi marcado assim, na de 58 mm (INT-005). Pelo navegador, usa a impressora
 * padrão; com o Chrome aberto com `--kiosk-printing`, sem a janela de impressão (INT-003). No PDV
 * marcado para o RawBT, vai como texto da térmica, sem janela (INT-006).
 *
 * Boas práticas da térmica (INT-004 g): letra sem serifa e encorpada (a fina sai clara), tudo em
 * preto puro, nada em cinza nem itálico, valores com algarismos de mesma largura e uma sobra no fim
 * para o corte não pegar a última linha. A faixa preta do destaque usa `print-color-adjust: exact`,
 * senão o Chrome não imprime o fundo.
 */
const ESTILO = `
  .dc-imp, .dc-imp * { box-sizing: border-box; }
  .dc-imp { width: 80mm; margin: 0; padding: 2mm 4mm 12mm; font: 600 13px/1.3 Arial, Helvetica, sans-serif; color: #000; background: #fff;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow-wrap: anywhere; }
  .dc-imp h1 { font-size: 19px; font-weight: 800; margin: 0 0 2px; text-align: center; text-transform: uppercase; letter-spacing: .02em; }
  .dc-imp h2 { font-size: 14px; font-weight: 800; margin: 4px 0 2px; text-transform: uppercase; }
  .dc-imp .centro { text-align: center; }
  .dc-imp .forte { font-weight: 800; }
  .dc-imp .pequeno { font-size: 11.5px; }
  .dc-imp .grande { font-size: 16px; font-weight: 800; }
  .dc-imp .linha { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
  .dc-imp .linha > span:last-child { white-space: nowrap; font-variant-numeric: tabular-nums; text-align: right; }
  .dc-imp .recuo { padding-left: 4mm; }
  .dc-imp .obs { padding-left: 10px; font-weight: 800; }
  .dc-imp .aviso { border: 2px solid #000; padding: 4px; margin: 4px 0; font-weight: 800; text-align: center; }
  .dc-imp .destaque { background: #000; color: #fff; font-weight: 800; padding: 3px 6px; margin: 3px 0 4px; text-transform: uppercase; }
  .dc-imp .item { margin: 0 0 3px; }
  .dc-imp .total { font-size: 18px; font-weight: 800; margin: 2px 0; }
  .dc-imp .qr { display: flex; justify-content: center; margin: 6px 0 2px; }
  .dc-imp .qr svg { width: 32mm; height: 32mm; display: block; }
  .dc-imp hr { border: 0; border-top: 1.5px dashed #000; margin: 5px 0; height: 0; }
  .dc-imp hr.dupla { border-top: 3px double #000; }
  .dc-imp .cozinha, .dc-imp .pre-conta { overflow-wrap: anywhere; line-height: 1.4; }
  .dc-imp .item { break-inside: avoid; }
  .dc-imp .pre-conta .item { margin: 2mm 0; }
  .dc-imp .pre-conta .linha { flex-wrap: wrap; }
  .dc-imp .pre-conta .linha > span:first-child { flex: 1 1 45%; min-width: 0; }
  .dc-imp .pre-conta .linha > span:last-child { margin-left: auto; max-width: 100%; white-space: normal; }
  .dc-imp .pre-conta .grande { margin-top: 2mm; }
  .dc-imp .cozinha .complemento { margin-top: 1mm; font-size: 1.2em; }
  .dc-imp .cozinha h1 { margin-bottom: 3mm; }
  .dc-imp .cozinha hr { margin: 3mm 0; }
  .dc-imp .cozinha .item .grande { font-size: 1.45em; line-height: 1.35; }
  .dc-imp .cozinha .destaque { font-size: 1.15em; margin-top: 2mm; padding: 1mm 2mm; }
`;

/**
 * INT-005: bobina de 58 mm (a impressora embutida do PDV Elgin), com área de impressão de 48 mm.
 * Letra um pouco menor para caber o valor na mesma linha do item; continua encorpada.
 */
const BOBINA_58 = `
  .dc-imp { width: 58mm; padding: 2mm 5mm 12mm; font-size: 12px; }
  .dc-imp h1 { font-size: 16px; }
  .dc-imp h2 { font-size: 13px; }
  .dc-imp .pequeno { font-size: 11px; }
  .dc-imp .grande { font-size: 14px; }
  .dc-imp .total { font-size: 15px; }
  .dc-imp .recuo { padding-left: 3mm; }
  .dc-imp .qr svg { width: 26mm; height: 26mm; }
`;

/** REL-007 (e): a mesma impressão em folha A4 (ou PDF), para guardar na pasta. */
const FOLHA = `
  .dc-imp { width: auto; max-width: 170mm; margin: 0 auto; padding: 0; font: 500 13px/1.45 Arial, Helvetica, sans-serif; }
  .dc-imp h1 { font-size: 20px; text-align: left; }
  .dc-imp .centro { text-align: left; }
`;

export async function escolherDestinoWindows(titulo: string, comanda: boolean, automatico = false) {
  const p = preferenciasDoAparelho();
  if (p.impressao !== 'windows' || !p.windows) return undefined;
  const { mapaWindows } = await import('./windows');
  const mapa = mapaWindows(p.windows, p.bobina);
  let setor = setorDoDocumento(mapa, comanda, automatico);
  if (setor === 'escolher') {
    const { escolherImpressora } = await import('./escolherImpressora');
    const escolha = await escolherImpressora(mapa, titulo, comanda ? mapa.comandas : 'caixa');
    if (!escolha) return null;
    setor = escolha.setor;
    if (escolha.lembrar) mudarAparelho({ windows: { ...p.windows, mapa: { ...mapa, manual: setor } } });
  }
  return mapa.destinos[setor];
}

/** Atalho do cartão. Mantém as preferências das demais impressões manuais e automáticas. */
export async function imprimirComandaDoCartao(corpo: string, titulo: string) {
  const p = preferenciasDoAparelho();
  if (p.impressao !== 'windows' || !p.windows) return imprimirHtml(corpo, titulo);
  const { mapaWindows } = await import('./windows');
  const mapa = mapaWindows(p.windows, p.bobina);
  const opcoes = setoresPorFila(mapa);
  let setor = mapa.comandas;
  if (opcoes.length > 1) {
    const { escolherImpressora } = await import('./escolherImpressora');
    const escolha = await escolherImpressora(mapa, titulo, setor, opcoes);
    if (!escolha) return 'cancelado' as const;
    setor = escolha.setor;
  }
  const destino = mapa.destinos[setor];
  if (!destino) throw new Error('Impressora não configurada.');
  return imprimirHtml(corpo, titulo, 'bobina', false, destino);
}

export async function imprimirHtml(corpo: string, titulo = 'Impressão', formato: 'bobina' | 'folha' = 'bobina', automatico = false, escolhido?: Destino): Promise<void> {
  const p = preferenciasDoAparelho();
  if (formato === 'bobina' && p.impressao === 'windows') {
    try {
      if (!p.windows) throw new Error();
      const { enviarWindows } = await import('./windows');
      const destino = escolhido ?? await escolherDestinoWindows(titulo, corpo.startsWith('<section class="cozinha">'), automatico);
      if (destino === null) return;
      if (!destino) throw new Error();
      await enviarWindows(corpo, p.bobina, p.windows, destino);
    } catch {
      const mensagem = titulo + ' sem confirmação. Confira a fila do Windows antes de reimprimir e verifique o serviço em Configurações → Impressão.';
      if (automatico) throw new Error(mensagem);
      window.alert(mensagem);
    }
    return;
  }
  if (formato === 'bobina' && p.impressao === 'usb') {
    try {
      const resposta = await fetch('/imprimir-usb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ corpo, bobina: p.bobina }),
        signal: AbortSignal.timeout(25000),
      });
      if (resposta.status === 204) return;
      if (resposta.status === 409) {
        window.alert('A Celark está ocupada. Aguarde e imprima novamente.');
        return;
      }
    } catch {
      // O trabalho pode ter chegado à fila antes da perda de conexão.
    }
    if (!window.confirm('Envio USB sem confirmação. Confira a fila “cupom” para evitar uma segunda via. Deseja imprimir pelo navegador?')) return;
  }
  // INT-006 (b): no PDV com o RawBT, vai direto para a impressora, sem a janela do Android.
  if (formato === 'bobina' && p.impressao === 'rawbt') {
    const { imprimirNoRawbt } = await import('./rawbt');
    const perfil = p.rawModelo && p.rawPerfis?.[p.rawModelo];
    return imprimirNoRawbt(corpo, (perfil?.bobina ?? p.bobina) === '58' ? 32 : 48, perfil);
  }
  const folha = formato === 'folha';
  return imprimirNaPagina({
    corpo,
    titulo,
    pagina: folha ? '@page { size: A4; margin: 15mm; }' : `@page { size: ${p.bobina === '58' ? 58 : 80}mm auto; margin: 0; }`,
    css: ESTILO + (folha ? FOLHA : p.bobina === '58' ? BOBINA_58 : ''),
  });
}

export function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
