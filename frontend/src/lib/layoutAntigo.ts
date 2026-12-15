import { appAndroid } from './aparelho';

// Um texto direto é um item flex anônimo. Não o envolvemos em span, pois
// o React precisa continuar encontrando os mesmos nós ao editar o pedido.
function itensVisiveis(el: Element) {
  const itens: (Element | null)[] = [];
  for (const no of el.childNodes) {
    if (no instanceof Element) {
      const css = getComputedStyle(no);
      if (css.display !== 'none' && css.position !== 'absolute' && css.position !== 'fixed') itens.push(no);
    } else if (no.nodeType === Node.TEXT_NODE && no.textContent?.trim() && itens[itens.length - 1] !== null) {
      itens.push(null);
    }
  }
  return itens;
}

function espacarAplicativo(paineis: HTMLElement[], folha: CSSStyleSheet, regras: Set<string>) {
  const margens = new Map<Element, Set<string>>();
  function afastar(el: Element, lado: string, valor: number) {
    if (!(valor > 0)) return;
    const id = lado + valor;
    if (!regras.has(id)) {
      folha.insertRule(`[data-dc-margem~="${id}"] { margin-${lado}: ${valor}px !important }`);
      regras.add(id);
    }
    if (!margens.has(el)) margens.set(el, new Set());
    margens.get(el)?.add(id);
  }
  function aplicar() {
    for (const el of document.querySelectorAll('[data-dc-margem]')) {
      if (!margens.has(el)) el.removeAttribute('data-dc-margem');
    }
    for (const [el, valores] of margens) {
      const valor = [...valores].join(' ');
      if (el.getAttribute('data-dc-margem') !== valor) el.setAttribute('data-dc-margem', valor);
    }
  }
  const grupos = [];
  for (const painel of paineis) {
    const css = getComputedStyle(painel);
    if (!css.display.endsWith('flex') || !painel.getClientRects().length) continue;
    const coluna = css.flexDirection === 'column';
    const distancia = parseFloat(coluna ? css.rowGap : css.columnGap);
    const itens = itensVisiveis(painel);
    for (let i = 1; i < itens.length; i++) {
      const antes = itens[i-1], depois = itens[i];
      if (depois && !depois.classList.contains(coluna ? 'mt-auto' : 'ml-auto')) {
        afastar(depois, coluna ? 'top' : 'left', distancia);
      } else if (antes) {
        afastar(antes, coluna ? 'bottom' : 'right', distancia);
      }
    }
    if (!coluna && css.flexWrap !== 'nowrap' && parseFloat(css.rowGap) > 0) {
      grupos.push({ itens, altura: parseFloat(css.rowGap), inverso: css.flexWrap === 'wrap-reverse' });
    }
  }
  aplicar();
  // A largura útil muda quando o menu é recolhido. Só após aplicar as
  // margens horizontais sabemos quais controles passaram à próxima linha.
  for (const { itens, altura, inverso } of grupos) {
    let anterior: DOMRect | undefined;
    let novaLinha = false;
    for (const item of itens) {
      if (!item) continue;
      const caixa = item.getBoundingClientRect();
      if (anterior && (caixa.left < anterior.right - 1 ||
          caixa.top >= anterior.bottom || caixa.bottom <= anterior.top)) {
        novaLinha = true;
      }
      if (novaLinha) afastar(item, inverso ? 'bottom' : 'top', altura);
      anterior = caixa;
    }
  }
  if (grupos.length) aplicar();
}

// O WebView 80 reconhece gap no grid, mas ignora o mesmo valor no flex.
export function prepararLayoutAntigo() {
  if (!/Chrome\/(?:[6-7]\d|8[0-3])\./.test(navigator.userAgent)) return;
  const estilo = document.createElement('style');
  document.head.appendChild(estilo);
  const regras = new Set<string>();
  const seletor = '[class*="gap-"]';
  const tamanhos = new ResizeObserver(entradas => {
    for (const { target, contentRect } of entradas) {
      const faixas = [480, 620, 640, 760, 780, 940].map(n => (contentRect.width < n ? 'max' : 'min') + n);
      target.setAttribute('data-dc-faixas', faixas.join(' '));
    }
  });
  function atualizar() {
    for (const painel of document.getElementsByClassName('@container')) {
      if (!painel.hasAttribute('data-dc-faixas')) tamanhos.observe(painel);
    }
    if (appAndroid && estilo.sheet) {
      espacarAplicativo(Array.from(document.querySelectorAll<HTMLElement>(seletor)), estilo.sheet, regras);
      return;
    }
    const medidas = Array.from(document.querySelectorAll<HTMLElement>(seletor + ',[data-dc-gap]'), el => {
      const css = getComputedStyle(el);
      const coluna = css.flexDirection === 'column';
      const valor = parseFloat(coluna ? css.rowGap : css.columnGap);
      const lado = coluna ? 'top' : 'left';
      const chave = css.display.endsWith('flex') && valor > 0 ? lado + valor : '';
      return { el, chave, lado, valor };
    });
    for (const { el, chave, lado, valor } of medidas) {
      if (!chave) { delete el.dataset.dcGap; continue; }
      if (!regras.has(chave)) {
        // Não deslocar elementos posicionados sobre um campo ou painel.
        estilo.sheet?.insertRule(`[data-dc-gap="${chave}"] > * + :not(.absolute):not(.fixed):not(.ml-auto):not(.mt-auto) { margin-${lado}: ${valor}px !important }`);
        regras.add(chave);
      }
      if (el.dataset.dcGap !== chave) el.dataset.dcGap = chave;
    }
  }
  let quadro = 0;
  function agendar() {
    if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; atualizar(); });
  }
  const observador = new MutationObserver(mudancas => {
    if (appAndroid || mudancas.some(m => m.type === 'attributes' || Array.from(m.addedNodes).some(n => n.nodeType === 1))) agendar();
  });
  observador.observe(document.documentElement, { subtree: true, childList: true, attributeFilter: ['class', 'data-modo'] });
  window.addEventListener('resize', agendar);
  if (appAndroid) {
    document.fonts.ready.then(agendar);
    document.addEventListener('transitionend', e => { if (e.propertyName === 'width') agendar(); });
  }
  agendar();
}
