import type { Employee, StaffMove } from '@/domain/funcionarios';

const M = (data: string, kind: StaffMove['kind'], desc: string, valor: number): StaffMove => ({ data, mes: 'nov', kind, desc, valor });

export const EMPLOYEES: Employee[] = [
  { id: 'paulo', nome: 'Paulo Henrique', ini: 'PH', funcao: 'Garçom', desde: 'março de 2021', movs: [M('05/11', 'vale', 'Vale em dinheiro, retirado do caixa da noite', 50), M('14/11', 'consumo', 'Pizza M calabresa para levar', 49.9), M('21/11', 'consumo', '2 refrigerantes lata', 12.0), M('25/11', 'desconto', 'Desconto autorizado no pagamento quinzenal', -25.9)] },
  { id: 'cida', nome: 'Aparecida Souza', ini: 'AS', funcao: 'Cozinheira', desde: 'agosto de 2012', movs: [M('10/11', 'vale', 'Vale em dinheiro', 150)] },
  { id: 'rafael', nome: 'Rafael Lima', ini: 'RL', funcao: 'Operador de caixa', desde: 'janeiro de 2024', movs: [M('18/11', 'consumo', 'Pizza G mussarela para levar', 59.9), M('25/11', 'desconto', 'Desconto autorizado', -35.9)] },
  { id: 'camila', nome: 'Camila Ferreira', ini: 'CF', funcao: 'Atendente', desde: 'junho de 2025', movs: [M('22/11', 'consumo', 'Sobremesa e suco para levar', 12.0)] },
  { id: 'juliana', nome: 'Juliana Martins', ini: 'JM', funcao: 'Operadora de caixa', desde: 'maio de 2023', movs: [] },
  { id: 'marcos', nome: 'Marcos Vieira', ini: 'MV', funcao: 'Entregador', desde: 'fevereiro de 2025', movs: [] },
];

export const FUNCOES = ['Atendente', 'Garçom', 'Cozinheira', 'Pizzaiolo', 'Operador de caixa', 'Entregador', 'Gerente'];
