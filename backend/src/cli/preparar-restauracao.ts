import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { cifrar, resumoDoBackup } from '../backup/backup.ts';

/**
 * EST-07: transforma uma cópia do Google Drive (.json.gz, sem chave) no arquivo que a tela
 * Configurações → Backup e restauração aceita, trancado com a senha em BACKUP_SENHA.
 * Uso: BACKUP_SENHA=... node src/cli/preparar-restauracao.ts --entrada auto-2026-12-08.json.gz --saida restaurar.dcbackup
 */
const { values } = parseArgs({ options: { entrada: { type: 'string' }, saida: { type: 'string' } } });
const senha = process.env.BACKUP_SENHA;
if (!values.entrada || !values.saida || !senha) {
  console.error('Uso: BACKUP_SENHA=... node src/cli/preparar-restauracao.ts --entrada arquivo.json.gz --saida restaurar.dcbackup');
  process.exit(1);
}
const conteudoGz = await readFile(values.entrada);
const resumo = resumoDoBackup(conteudoGz);
await writeFile(values.saida, cifrar(conteudoGz, senha));
console.error(`Pronto: ${values.saida}. Backup de ${JSON.stringify(resumo)}. Na tela, use a mesma senha.`);
