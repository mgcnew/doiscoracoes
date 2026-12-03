import type { Documento, Ficha, FichaCompleta, FuncionarioResumo, NovoFuncionario } from '@/domain/funcionarios';
import type { ProfileId } from '@/domain/access';

/**
 * Funcionários (FUN-001 a FUN-003). A ficha, o salário e os documentos só respondem para os
 * proprietários (o backend confere). Adiantamentos e acertos usam `services.financeiro` (FIN-011).
 */
export interface FuncionariosService {
  /** true na demonstração: nada é guardado no servidor. */
  readonly demo: boolean;
  funcoes: string[];
  listar(): Promise<FuncionarioResumo[]>;
  ficha(id: string): Promise<FichaCompleta>;
  salvarFicha(id: string, f: Ficha): Promise<FichaCompleta>;
  /** O PIN provisório só vem aqui, quando a pessoa vai usar o sistema (D-11). */
  cadastrar(n: NovoFuncionario): Promise<{ id: string; pin: string | null }>;
  desligar(id: string, data: string, motivo: string): Promise<void>;
  darAcesso(id: string, perfil: ProfileId, telaInicial?: 'mesas' | 'pedidos'): Promise<string>;
  tirarAcesso(id: string): Promise<void>;
  documentos(id: string): Promise<Documento[]>;
  anexar(id: string, nome: string, arquivo: File): Promise<void>;
  /** O arquivo, para abrir numa aba; a abertura fica na auditoria. */
  abrir(id: string, documentoId: string): Promise<Blob>;
  arquivar(id: string, documentoId: string): Promise<void>;
}
