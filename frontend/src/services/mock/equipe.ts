import type { EquipeService } from '../contracts/equipe';
import { normalizar, permissoesIniciais, type PessoaEquipe } from '@/domain/equipe';
import { EQUIPE } from '@/mocks/equipe';

let equipe: PessoaEquipe[] = structuredClone(EQUIPE);
let seq = 0;

const achar = (id: string) => {
  const pessoa = equipe.find((x) => x.id === id);
  if (!pessoa) throw new Error('Pessoa não encontrada');
  return pessoa;
};
const trocar = (nova: PessoaEquipe) => {
  equipe = equipe.map((x) => (x.id === nova.id ? nova : x));
  return structuredClone(nova);
};
const pin = () => String(1000 + Math.floor(Math.random() * 9000));

/** Mesma regra do backend (EST-06), para a demonstração não mostrar algo impossível. */
function exigirOutraContaComAcessoTotal(id: string) {
  if (!equipe.some((x) => x.id !== id && x.acessoTotal && x.ativo)) {
    throw new Error('Esta é a última conta com acesso total; ela não pode ser desativada nem rebaixada');
  }
}

/** SIMULADO: guarda só na memória da aba e não muda o acesso de ninguém. */
export const mockEquipe: EquipeService = {
  async listar() {
    return structuredClone(equipe);
  },
  async cadastrar(d) {
    const pessoa: PessoaEquipe = {
      id: `nova-${++seq}`,
      nome: d.nome,
      apelido: d.apelido ?? null,
      cargo: d.cargo,
      perfil: d.perfil,
      telaInicial: d.perfil === 'atendente' ? (d.telaInicial ?? 'mesas') : null,
      celular: d.celular ?? null,
      ativo: true,
      acessoTotal: d.perfil === 'proprietario',
      permissoes: permissoesIniciais(d.perfil),
    };
    equipe = [...equipe, pessoa];
    return { pessoa: structuredClone(pessoa), pinInicial: pin() };
  },
  async alterar(id, m) {
    const antes = achar(id);
    const perfil = m.perfil ?? antes.perfil;
    if (antes.acessoTotal && perfil !== 'proprietario') exigirOutraContaComAcessoTotal(id);
    const trocouPerfil = perfil !== antes.perfil;
    return trocar({
      ...antes,
      escala: m.escala === undefined ? antes.escala : m.escala,
      cargo: m.cargo ?? antes.cargo,
      perfil,
      acessoTotal: perfil === 'proprietario',
      telaInicial: perfil === 'atendente' ? (m.telaInicial ?? antes.telaInicial ?? 'mesas') : null,
      permissoes: perfil === 'proprietario' ? permissoesIniciais(perfil) : m.permissoes ? normalizar(perfil, m.permissoes) : trocouPerfil ? permissoesIniciais(perfil) : antes.permissoes,
    });
  },
  async desativar(id) {
    const antes = achar(id);
    if (antes.acessoTotal) exigirOutraContaComAcessoTotal(id);
    return trocar({ ...antes, ativo: false });
  },
  async reativar(id) {
    return trocar({ ...achar(id), ativo: true });
  },
  async redefinirPin(id) {
    achar(id);
    return pin();
  },
};
