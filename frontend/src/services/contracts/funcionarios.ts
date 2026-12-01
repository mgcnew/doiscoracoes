import type { Employee, StaffMove } from '@/domain/funcionarios';
import type { ProfileId } from '@/domain/access';

export interface FuncionariosState {
  funcionarios: Employee[];
  funcoes: string[];
}

export interface NovoFuncionario {
  nome: string;
  apelido?: string;
  funcao: string;
  desde: string;
  celular?: string;
  perfil: ProfileId;
}

/**
 * Funcionários: vales, consumos e acertos. Futuro: API com registro de quem
 * lançou; o cadastro cria o código de acesso no backend (decisão 10).
 */
export interface FuncionariosService {
  snapshot(): FuncionariosState;
  subscribe(listener: () => void): () => void;
  registrar(id: string, mov: StaffMove): Promise<void>;
  cadastrar(f: NovoFuncionario): Promise<Employee>;
}
