import type { FotosService } from '../contracts/fotos';
import { api } from './client';

const enviar = async (caminho: string, foto: { base64: string } | null) =>
  foto ? (await api<{ foto: string | null }>('PUT', caminho, { conteudo: foto.base64 })).foto : (await api<{ foto: null }>('DELETE', caminho)).foto;

export const httpFotos: FotosService = {
  daPessoa: (id, foto) => enviar(`/pessoas/${id}/foto`, foto),
  doProduto: (id, foto) => enviar(`/produtos/${id}/foto`, foto),
  daPromocao: (id, foto) => enviar(`/promocoes/${id}/imagem`, foto),
};
