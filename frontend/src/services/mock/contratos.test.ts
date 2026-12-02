import { describe, expect, it } from 'vitest';
import { mockCaixa } from './caixa';
import { minhasDe } from './entregas';
import { mockFinanceiro } from './financeiro';
import { mockFornecedores } from './fornecedores';
import { mockPedidos } from './pedidos';
import { mockCatalogo } from './catalogo';
import { mockCompras } from './compras';
import { mockAuth } from './auth';

/** Comportamento das implementações simuladas que as telas esperam dos contratos. */
describe('contratos simulados', () => {
  it('caixa: novo turno zera os movimentos e mantém os dados do turno', () => {
    const info = mockCaixa.snapshot().info;
    mockCaixa.novoTurno();
    expect(mockCaixa.snapshot().moves).toEqual([]);
    expect(mockCaixa.snapshot().info).toBe(info);
  });

  it('entregas: entregador sem entregas próprias vê as de Marcos', () => {
    expect(minhasDe('diego').id).toBe('diego');
    expect(minhasDe('valdeci').id).toBe('marcos');
  });

  it('fornecedores: compra paga na hora em dinheiro sai do caixa; no Pix vira despesa paga', async () => {
    const movesAntes = mockCaixa.snapshot().moves.length;
    await mockFornecedores.registrarCompraNaHora({ fornecedorId: 'horti', valor: 50, descricao: 'Tomate', origem: 'caixa', categoria: 'Alimentos', por: 'Rafael' });
    expect(mockCaixa.snapshot().moves.at(-1)).toMatchObject({ kind: 'despesa', valor: -50 });
    expect(mockCaixa.snapshot().moves.length).toBe(movesAntes + 1);

    await mockFornecedores.registrarCompraNaHora({ fornecedorId: 'horti', valor: 30, descricao: 'Alface', origem: 'principal', categoria: 'Alimentos', por: 'Rafael' });
    expect(mockFinanceiro.snapshot().despesasRegistradas[0]).toMatchObject({ valor: 30, paga: true });
    expect(mockFornecedores.snapshot().find((s) => s.id === 'horti')?.hist.slice(0, 2).map((h) => h.forma)).toEqual(['Conta principal', 'Dinheiro do caixa']);
  });

  it('pedidos: dados de apoio do salão', async () => {
    expect((await mockPedidos.mesas()).length).toBe(12);
    expect((await mockPedidos.motivosRecusa())[0]).toBe('Endereço fora da área de entrega');
    // Divergência do design mantida (D-14): o Novo pedido só bloqueia 2, 3 e 7.
    expect((await mockPedidos.contextoNovoPedido()).mesasOcupadas).toEqual([2, 3, 7]);
  });

  it('catálogo e nota fiscal devolvem os dados do design', async () => {
    const c = await mockCatalogo.getCatalogo();
    expect(c.categorias.map((x) => x.id)).toEqual(['G', 'M', 'B', 'R']);
    const nota = await mockCompras.notaEmConferencia();
    expect(nota?.numero).toBe('4907');
    expect(nota?.itens).toHaveLength(7);
  });

  it('compras: confirmar cria uma conta a pagar por parcela da nota (C-Q05: pelo valor da nota)', async () => {
    const nota = await mockCompras.notaEmConferencia();
    if (!nota) throw new Error('sem nota');
    const antes = mockFinanceiro.snapshot().bills.length;
    const r = await mockCompras.confirmarCompra(nota, { recebido: { d: 90 }, vinculos: {}, fatores: {} });
    const novas = mockFinanceiro.snapshot().bills.filter((b) => b.fornecedor === nota.fornecedor && b.valor === 1106.4);
    expect(mockFinanceiro.snapshot().bills.length).toBe(antes + 2);
    expect(novas.map((b) => b.data)).toEqual(['14/12', '28/12']);
    expect(r.pendencias).toBe(1);
  });

  it('auth: sem armazenamento disponível, não há sessão para restaurar', async () => {
    expect(await mockAuth.restoreSession()).toBeNull();
  });
});
