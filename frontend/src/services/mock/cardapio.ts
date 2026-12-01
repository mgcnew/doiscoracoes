import type { CardapioService } from '../contracts/cardapio';
import { MENU, MENU_CATS, MENU_CLIENTE, RESTAURANTE_TEL } from '@/mocks/cardapio';

export const mockCardapio: CardapioService = {
  async getCardapio() {
    return { produtos: MENU, categorias: MENU_CATS, cliente: MENU_CLIENTE, telefoneRestaurante: RESTAURANTE_TEL };
  },
};
