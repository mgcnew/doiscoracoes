import type { FotosService } from '../contracts/fotos';
import { api } from './client';

const enviar = async (caminho: string, foto: { base64: string } | null) =>
  foto ? (await api<{ foto: string | null }>('PUT', caminho, { conteudo: foto.base64 })).foto : (await api<{ foto: null }>('DELETE', caminho)).foto;

/** Base64 do servidor vira arquivo, como se a pessoa tivesse escolhido. */
const arquivo = (base64: string, mime: string) => new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'foto-do-link', { type: mime });

export const httpFotos: FotosService = {
  async doLink(url) {
    const r = await api<{ conteudo: string; mime: string }>('POST', '/fotos/do-link', { url });
    return arquivo(r.conteudo, r.mime);
  },
  daPessoa: (id, foto) => enviar(`/pessoas/${id}/foto`, foto),
  doProduto: (id, foto) => enviar(`/produtos/${id}/foto`, foto),
  daPromocao: (id, foto) => enviar(`/promocoes/${id}/imagem`, foto),
};
