import type { BackupService } from '../contracts/backup';
import { api, apiBinario } from './client';

export const httpBackup: BackupService = {
  baixar: async (senha) => (await apiBinario('POST', '/backup/baixar', { json: { senha } })).blob(),
  guardados: async () => (await api<{ backups: Awaited<ReturnType<BackupService['guardados']>> }>('GET', '/backup/servidor')).backups,
  baixarGuardado: async (nome, senha) => (await apiBinario('POST', `/backup/servidor/${encodeURIComponent(nome)}/baixar`, { json: { senha } })).blob(),
  conferir: async (arquivo, senha) => (await apiBinario('POST', '/backup/conferir', { arquivo, headers: { 'x-backup-senha': encodeURIComponent(senha) } })).json(),
  async restaurar(token, confirmacao) {
    await api('POST', '/backup/restaurar', { token, confirmacao });
  },
};
