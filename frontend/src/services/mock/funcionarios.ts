import { fotosDemo } from './fotos';
import type { FuncionariosService } from '../contracts/funcionarios';
import type { Documento, FichaCompleta, FuncionarioResumo } from '@/domain/funcionarios';
import { FUNCIONARIOS, FUNCOES, fichaDemo } from '@/mocks/funcionarios';

let lista: FuncionarioResumo[] = structuredClone(FUNCIONARIOS);
const fichas = new Map<string, FichaCompleta>();
const docs = new Map<string, Array<Documento & { blob: Blob }>>();
let n = 1;

const fichaDe = (id: string) => {
  const f = lista.find((x) => x.id === id);
  if (!f) throw new Error('Funcionário não encontrado');
  if (!fichas.has(id)) fichas.set(id, fichaDemo(f));
  return fichas.get(id) as FichaCompleta;
};

/** SIMULADO: vale até recarregar a página; nenhum PIN é criado e nenhuma conta a pagar é gerada. */
export const mockFuncionarios: FuncionariosService = {
  demo: true,
  funcoes: FUNCOES,
  async listar() {
    return structuredClone(lista).map((f) => ({ ...f, documentos: docs.get(f.id)?.length ?? 0, foto: fotosDemo.get(f.id) ?? null }));
  },
  async ficha(id) {
    return structuredClone(fichaDe(id));
  },
  async salvarFicha(id, ficha) {
    const atual = fichaDe(id);
    fichas.set(id, { ...atual, ficha });
    lista = lista.map((f) => (f.id === id ? { ...f, admissao: ficha.admissao, pagamento: ficha.pagamento } : f));
    return structuredClone(fichas.get(id) as FichaCompleta);
  },
  async cadastrar(c) {
    const id = `novo-${n++}`;
    lista = [...lista, { id, nome: c.nome, apelido: c.apelido ?? null, funcao: c.funcao, celular: c.celular ?? null, ativo: true, acesso: c.acesso, perfil: c.acesso ? (c.perfil ?? 'atendente') : null, admissao: c.admissao ?? '', desligamento: '', pagamento: null, documentos: 0, adiantamento: 0 }];
    return { id, pin: null };
  },
  async desligar(id, data, motivo) {
    lista = lista.map((f) => (f.id === id ? { ...f, ativo: false, desligamento: data } : f));
    const atual = fichaDe(id);
    fichas.set(id, { ...atual, pessoa: { ...atual.pessoa, ativo: false }, desligamento: { data, motivo } });
  },
  async darAcesso(id, perfil) {
    lista = lista.map((f) => (f.id === id ? { ...f, acesso: true, perfil } : f));
    fichas.delete(id);
    return '0000';
  },
  async tirarAcesso(id) {
    lista = lista.map((f) => (f.id === id ? { ...f, acesso: false, perfil: null } : f));
    fichas.delete(id);
  },
  async documentos(id) {
    return (docs.get(id) ?? []).map((d) => ({ id: d.id, nome: d.nome, tipo: d.tipo, tamanho: d.tamanho, enviadoEm: d.enviadoEm, enviadoPor: d.enviadoPor }));
  },
  async anexar(id, nome, arquivo) {
    const d = { id: `doc-${n++}`, nome, tipo: arquivo.type, tamanho: arquivo.size, enviadoEm: new Date().toISOString(), enviadoPor: 'Você', blob: arquivo };
    docs.set(id, [d, ...(docs.get(id) ?? [])]);
  },
  async abrir(id, documentoId) {
    const d = docs.get(id)?.find((x) => x.id === documentoId);
    if (!d) throw new Error('Documento não encontrado');
    return d.blob;
  },
  async arquivar(id, documentoId) {
    docs.set(id, (docs.get(id) ?? []).filter((d) => d.id !== documentoId));
  },
};
