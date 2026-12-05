import type { BackupService } from '../contracts/backup';

const naDemonstracao = () => Promise.reject(new Error('Na demonstração não há dados de verdade para guardar. O backup funciona com o sistema real.'));

/** Demonstração: sem servidor, não há o que guardar nem restaurar. */
export const mockBackup: BackupService = {
  baixar: naDemonstracao,
  guardados: async () => [],
  baixarGuardado: naDemonstracao,
  conferir: naDemonstracao,
  restaurar: naDemonstracao,
};
