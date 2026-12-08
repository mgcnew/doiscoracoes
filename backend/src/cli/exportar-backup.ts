import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { automaticoAberto } from '../backup/backup.ts';
import { loadConfig } from '../config.ts';

/**
 * EST-07: grava o backup automático mais novo (ou o de --dia AAAA-MM-DD), sem chave, para a cópia
 * diária no Google Drive. Sem --saida, escreve na saída padrão.
 * No Docker: docker compose -f docker-compose.prod.yml exec -T api node src/cli/exportar-backup.ts > auto-AAAA-MM-DD.json.gz
 */
const { values } = parseArgs({ options: { dia: { type: 'string' }, saida: { type: 'string' } } });
const r = await automaticoAberto(loadConfig().ARQUIVOS_DIR, values.dia);
if (!r) {
  console.error(values.dia ? `Não há backup automático de ${values.dia}.` : 'Ainda não há backup automático.');
  process.exit(1);
}
if (values.saida) await writeFile(values.saida, r.conteudoGz);
else process.stdout.write(r.conteudoGz);
console.error(`${r.nome}: ${(r.conteudoGz.length / 1024).toFixed(0)} KB`);
