import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { CENTRO, carregarImagem, enderecoDaFoto, posicionar, recortar, type Enquadramento } from '@/lib/foto';
import { cx } from '@/lib/cx';
import { services } from '@/services';
import { appAndroid } from '@/lib/aparelho';
import { Button } from './Button';
import { Icon } from './Icon';
import { Modal } from './Modal';

interface Props {
  aberto: boolean;
  titulo: string;
  /** "pessoa": quadrado, mostrado em círculo; "produto": 4:3. */
  formato: keyof typeof FORMATOS;
  /** Foto atual, para mostrar e poder tirar. */
  atual?: string | null;
  onClose: () => void;
  /** Recebe a foto pronta em base64 e a prévia (data:). */
  onEscolher: (base64: string, dataUrl: string) => Promise<void>;
  onTirar?: () => Promise<void>;
}

const FORMATOS = {
  // Prévia que cabe na janela até no celular estreito.
  pessoa: { previa: [256, 256], saida: [512, 512], dica: 'Quadrada (1:1), com o rosto no centro. Ex.: 800 × 800 pixels.' },
  // 800×600 basta para a tela do celular com folga (Retina) e carrega rápido no 4G.
  produto: { previa: [296, 222], saida: [800, 600], dica: 'Deitada, no formato 4:3, com o produto no centro. Ex.: 1200 × 900 pixels.' },
  // PRM-001: imagem da promoção no carrossel do cardápio, horizontal 2:1.
  banner: { previa: [296, 148], saida: [1600, 800], dica: 'Bem deitada, no formato 2:1, sem texto nas bordas. Ex.: 1600 × 800 pixels.' },
} as const;

/** FOT-002: dica da proporção para mostrar perto do botão da foto. */
export const dicaDaFoto = (formato: keyof typeof FORMATOS) => FORMATOS[formato].dica;

/**
 * FOT-001: escolher uma foto (arquivo ou câmera do celular), enquadrar arrastando e com o zoom,
 * e enviar já reduzida. A foto atual pode ser tirada. FOT-002: também colando (Ctrl+V ou o botão
 * Colar) ou por link; tudo cai no mesmo enquadramento, com a dica da proporção.
 */
export function EscolherFoto({ aberto, titulo, formato, atual, onClose, onEscolher, onTirar }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [enq, setEnq] = useState<Enquadramento>(CENTRO);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [link, setLink] = useState('');
  const [buscando, setBuscando] = useState(false);
  const arrasto = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [lw, lh] = FORMATOS[formato].previa;
  const [sw, sh] = FORMATOS[formato].saida;

  // A imagem carregada vira um endereço temporário; solta ao trocar ou fechar.
  useEffect(() => () => {
    if (img) URL.revokeObjectURL(img.src);
  }, [img]);

  const fechar = () => {
    setImg(null);
    setEnq(CENTRO);
    setErro('');
    setLink('');
    onClose();
  };

  const abrirArquivo = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setErro('');
    try {
      setImg(await carregarImagem(arquivo));
      setEnq(CENTRO);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para abrir essa imagem.');
    }
  };

  // FOT-002: Ctrl+V com uma imagem copiada (print, foto do WhatsApp Web, imagem de um site).
  useEffect(() => {
    if (!aberto || img) return;
    const colar = (e: ClipboardEvent) => {
      const arquivo = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!arquivo) return;
      e.preventDefault();
      void abrirArquivo(arquivo);
    };
    window.addEventListener('paste', colar);
    return () => window.removeEventListener('paste', colar);
  });

  const colarDaAreaDeTransferencia = async () => {
    setErro('');
    try {
      const itens = await navigator.clipboard.read();
      for (const item of itens) {
        const tipo = item.types.find((t) => t.startsWith('image/'));
        if (tipo) return void (await abrirArquivo(new File([await item.getType(tipo)], 'foto-colada', { type: tipo })));
      }
      setErro('Não há imagem copiada. Copie a imagem (botão direito, "Copiar imagem") e tente de novo.');
    } catch {
      setErro('O navegador não deixou colar por aqui. Use Ctrl+V (ou toque e segure no campo do link e escolha Colar).');
    }
  };

  const buscarLink = async () => {
    if (!link.trim()) return setErro('Cole o link da imagem.');
    setBuscando(true);
    setErro('');
    try {
      await abrirArquivo(await services.fotos.doLink(link.trim()));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui trazer a imagem desse link.');
    } finally {
      setBuscando(false);
    }
  };

  const acao = async (f: () => Promise<void>) => {
    setEnviando(true);
    setErro('');
    try {
      await f();
      fechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar a foto.');
    } finally {
      setEnviando(false);
    }
  };

  const p = img ? posicionar(img, lw, lh, enq) : null;
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const a = arrasto.current;
    if (!a) return;
    setEnq((v) => ({ ...v, dx: a.dx + (e.clientX - a.x) / lw, dy: a.dy + (e.clientY - a.y) / lh }));
  };

  return (
    <Modal
      open={aberto}
      onClose={fechar}
      title={titulo}
      width={420}
      variant="dialog"
      footer={
        img ? (
          <>
            <Button onClick={() => setImg(null)}>Escolher outra</Button>
            <Button variant="primary" loading={enviando} onClick={() => void acao(() => { const r = recortar(img, sw, sh, enq); return onEscolher(r.base64, r.dataUrl); })}>
              Usar esta foto
            </Button>
          </>
        ) : undefined
      }
    >
      {img && p ? (
        <div className="flex flex-col items-center gap-3">
          <div
            role="img"
            aria-label="Enquadramento da foto: arraste para ajustar"
            style={{ width: lw, height: lh }}
            className={cx('relative max-w-full cursor-grab touch-none overflow-hidden bg-chip select-none active:cursor-grabbing', formato === 'pessoa' ? 'rounded-full' : 'rounded-14')}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              arrasto.current = { x: e.clientX, y: e.clientY, dx: p.dx, dy: p.dy };
            }}
            onPointerMove={mover}
            onPointerUp={() => (arrasto.current = null)}
            onPointerCancel={() => (arrasto.current = null)}
          >
            <img src={img.src} alt="" draggable={false} style={{ position: 'absolute', left: p.x, top: p.y, width: p.w, height: p.h, maxWidth: 'none' }} />
          </div>
          <label className="flex w-full max-w-[320px] items-center gap-3 text-13 font-semibold text-support">
            Zoom
            <input type="range" min={1} max={3} step={0.01} value={enq.zoom} onChange={(e) => setEnq((v) => ({ ...v, zoom: Number(e.target.value) }))} className="flex-1 accent-wine" />
          </label>
          <span className="text-13 text-meta">Arraste a foto para enquadrar.</span>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4">
          {atual ? (
            <img src={enderecoDaFoto(atual)} alt="Foto atual" style={{ width: formato === 'pessoa' ? 160 : 240, aspectRatio: formato === 'pessoa' ? '1' : '4 / 3' }} className={cx('object-cover', formato === 'pessoa' ? 'rounded-full' : 'rounded-14')} />
          ) : (
            <span className={cx('flex items-center justify-center bg-chip text-meta', formato === 'pessoa' ? 'size-40 rounded-full' : 'h-[180px] w-[240px] rounded-14')}>
              <Icon name="camera" size={36} />
            </span>
          )}
          <p className="m-0 w-full rounded-12 bg-gold-50 px-3 py-2 text-13 text-body">
            <strong className="font-semibold">Proporção ideal:</strong> {FORMATOS[formato].dica} Outro formato também serve: você enquadra antes de salvar.
          </p>
          <div className="flex w-full flex-col gap-2">
            <label className="tap flex h-12 cursor-pointer items-center justify-center gap-2 rounded-12 bg-wine font-semibold text-white hover:bg-wine-700">
              <Icon name="camera" size={18} />
              {atual ? 'Trocar a foto' : 'Escolher uma foto'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only" onChange={(e) => void abrirArquivo(e.target.files?.[0])} />
            </label>
            <Button onClick={() => void colarDaAreaDeTransferencia()}>Colar imagem copiada</Button>
            <span className="text-center text-12 text-meta">No computador, também dá para apertar Ctrl+V aqui.</span>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void buscarLink();
              }}
            >
              <input
                type="url"
                inputMode="url"
                aria-label="Link da imagem"
                placeholder="Ou cole o link da imagem (https://...)"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-12 border border-field bg-surface px-3 text-14 outline-none focus:border-ink"
              />
              <Button type="submit" loading={buscando}>
                Trazer
              </Button>
            </form>
            {atual && onTirar && (
              <Button variant="danger" loading={enviando} onClick={() => void acao(onTirar)}>
                Tirar a foto
              </Button>
            )}
          </div>
          <span className="text-center text-13 text-meta">{appAndroid
            ? 'Escolha uma imagem salva no aparelho. Para usar uma foto nova, tire pela câmera antes de escolher.'
            : 'No celular, dá para tirar a foto na hora pela câmera. Ela é reduzida antes de enviar.'}</span>
        </div>
      )}
      {erro && (
        <span role="alert" className="text-14 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}
