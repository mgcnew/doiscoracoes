import { EventEmitter } from 'node:events';

/**
 * Aviso de que os pedidos mudaram, para as telas abertas relerem na hora (D-08).
 * Em memória: há uma instância da API por ambiente (EST-04). Com mais de uma,
 * trocar por LISTEN/NOTIFY do PostgreSQL.
 */
const emissor = new EventEmitter();
emissor.setMaxListeners(0);

export function avisarPedidos(): void {
  emissor.emit('pedidos');
}

export function ouvirPedidos(fn: () => void): () => void {
  emissor.on('pedidos', fn);
  return () => emissor.off('pedidos', fn);
}
