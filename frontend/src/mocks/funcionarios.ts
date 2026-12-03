import type { FichaCompleta, FuncionarioResumo } from '@/domain/funcionarios';
import { FICHA_VAZIA } from '@/domain/funcionarios';

export const FUNCOES = ['Atendente', 'Garçom', 'Cozinheira', 'Ajudante de cozinha', 'Pizzaiolo', 'Operador de caixa', 'Entregador', 'Gerente'];

/** Equipe da demonstração. Dados pessoais fictícios; a Aparecida não usa o sistema (FUN-001). */
export const FUNCIONARIOS: FuncionarioResumo[] = [
  { id: 'paulo', nome: 'Paulo Henrique', apelido: null, funcao: 'Garçom', celular: '(35) 99201-3348', ativo: true, acesso: true, perfil: 'atendente', admissao: '01/03/2021', desligamento: '', pagamento: { valor: 1800, periodicidade: 'mensal', dias: [5] }, documentos: 0, adiantamento: 50 },
  { id: 'cida', nome: 'Aparecida Souza', apelido: 'Cida', funcao: 'Cozinheira', celular: '(35) 99877-1204', ativo: true, acesso: false, perfil: null, admissao: '10/08/2012', desligamento: '', pagamento: { valor: 1100, periodicidade: 'quinzenal', dias: [5, 20] }, documentos: 0, adiantamento: 150 },
  { id: 'rafael', nome: 'Rafael Lima', apelido: null, funcao: 'Operador de caixa', celular: null, ativo: true, acesso: true, perfil: 'caixa', admissao: '15/01/2024', desligamento: '', pagamento: null, documentos: 0, adiantamento: 0 },
  { id: 'marcos', nome: 'Marcos Vieira', apelido: null, funcao: 'Entregador', celular: '(35) 99110-8876', ativo: true, acesso: true, perfil: 'entregador', admissao: '03/02/2025', desligamento: '', pagamento: { valor: 300, periodicidade: 'semanal', dias: [5] }, documentos: 0, adiantamento: 0 },
];

export function fichaDemo(f: FuncionarioResumo): FichaCompleta {
  return {
    pessoa: { id: f.id, nome: f.nome, apelido: f.apelido, funcao: f.funcao, celular: f.celular, ativo: f.ativo, acesso: f.acesso, perfil: f.perfil },
    ficha: { ...FICHA_VAZIA, admissao: f.admissao, pagamento: f.pagamento ?? null },
    desligamento: f.desligamento ? { data: f.desligamento, motivo: '' } : null,
    contasDeSalario: [],
    adiantamentos: f.adiantamento ? [{ id: `${f.id}-a`, tipo: 'adiantamento', valor: f.adiantamento, motivo: 'Adiantamento em dinheiro', em: '05/11', autor: 'Valdeci' }] : [],
    saldoAdiantamento: f.adiantamento ?? 0,
  };
}
