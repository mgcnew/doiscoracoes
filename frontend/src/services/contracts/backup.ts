/** EST-07a: o que um backup traz, mostrado antes de restaurar. */
export interface ResumoBackup {
  criadoEm: string;
  versao: string;
  pedidos: number;
  produtos: number;
  clientes: number;
  pessoas: number;
  arquivos: number;
}

export interface BackupGuardado {
  nome: string;
  tipo: 'automatico' | 'antes_de_restaurar';
  tamanho: number;
  criadoEm: string;
}

/** Backup e restauração, só para os proprietários (EST-07a). */
export interface BackupService {
  /** O arquivo do backup de agora, criptografado com a senha. */
  baixar(senha: string): Promise<Blob>;
  guardados(): Promise<BackupGuardado[]>;
  baixarGuardado(nome: string, senha: string): Promise<Blob>;
  /** Abre o arquivo com a senha e mostra o que tem; nada muda ainda. */
  conferir(arquivo: File, senha: string): Promise<{ token: string; resumo: ResumoBackup }>;
  /** Substitui tudo pelo backup conferido; antes, o servidor guarda uma cópia do estado atual. */
  restaurar(token: string, confirmacao: string): Promise<void>;
}
