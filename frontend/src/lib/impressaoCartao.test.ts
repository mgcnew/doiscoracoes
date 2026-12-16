import { expect, it, vi } from 'vitest';
import { imprimirComandaDoCartao } from './imprimir';
import { perfil, setoresPorFila, type MapaImpressao } from './perfisImpressao';

const caixa = { ...perfil('celark'), fila: 'Cupom' };
const mapa: MapaImpressao = { destinos: { caixa }, comandas: 'caixa', manual: 'escolher' };

const simulado = vi.hoisted(() => ({ enviar: vi.fn(), escolher: vi.fn(), mapa: vi.fn() }));
vi.mock('./aparelho', () => ({ preferenciasDoAparelho: () => ({ impressao: 'windows', windows: {}, bobina: '80' }) }));
vi.mock('./windows', () => ({ mapaWindows: simulado.mapa, enviarWindows: simulado.enviar }));
vi.mock('./escolherImpressora', () => ({ escolherImpressora: simulado.escolher }));

it('envia direto com uma fila, respeita o cancelamento e envia só para a fila escolhida', async () => {
  simulado.mapa.mockReturnValue(mapa);
  await imprimirComandaDoCartao('comanda', 'Pedido');
  expect(simulado.escolher).not.toHaveBeenCalled();
  expect(simulado.enviar).toHaveBeenCalledWith('comanda', '80', {}, caixa);
  simulado.enviar.mockClear();
  const cozinha = { ...caixa, fila: 'Preparo' };
  simulado.mapa.mockReturnValue({ ...mapa, manual: 'caixa', destinos: { caixa, cozinha } });
  simulado.escolher.mockResolvedValueOnce(null).mockResolvedValueOnce({ setor: 'cozinha' });
  await imprimirComandaDoCartao('comanda', 'Pedido');
  expect(simulado.enviar).not.toHaveBeenCalled();
  await imprimirComandaDoCartao('comanda', 'Pedido');
  expect(simulado.enviar).toHaveBeenCalledTimes(1);
  expect(simulado.enviar).toHaveBeenCalledWith('comanda', '80', {}, cozinha);
});

it('imprime sem perguntar se os setores usam a mesma fila', () => {
  expect(setoresPorFila(mapa)).toEqual(['caixa']);
  expect(setoresPorFila({ ...mapa, comandas: 'cozinha', destinos: { caixa, cozinha: { ...caixa, fila: ' CUPOM ' } } })).toEqual(['cozinha']);
});

it('oferece todas as filas distintas mesmo com destino manual fixo', () => {
  expect(setoresPorFila({ manual: 'caixa', comandas: 'cozinha', destinos: {
    caixa, cozinha: { ...caixa, fila: 'Preparo' }, pizzaria: { ...caixa, fila: 'Forno' },
  } })).toEqual(['cozinha', 'caixa', 'pizzaria']);
});
