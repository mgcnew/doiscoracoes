import { describe, expect, it } from 'vitest';
import { previaDaMensagem } from './whatsapp';

describe('prévia das mensagens do WhatsApp (INT-002)', () => {
  it('preenche com o exemplo e põe a saudação com maiúscula só ao abrir a frase', () => {
    const noite = new Date('2026-12-02T23:00:00Z'); // 20h em Brasília
    expect(previaDaMensagem('{saudacao}, {nome}! Pedido nº {numero}', noite)).toBe('Boa noite, Luciana! Pedido nº 1042');
    expect(previaDaMensagem('Oi, {nome}, {saudacao}!', new Date('2026-12-02T12:00:00Z'))).toBe('Oi, Luciana, bom dia!');
    expect(previaDaMensagem('O {entregador} saiu.\n{link}', noite)).toBe('O Marquinhos saiu.\nhttps://restaurantepizzaria2coracoes.com/cardapio');
  });
});
