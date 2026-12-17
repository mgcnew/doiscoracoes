import { createContext, useContext } from 'react';

export const Conexao = createContext(true);
export const useConexao = () => useContext(Conexao);
