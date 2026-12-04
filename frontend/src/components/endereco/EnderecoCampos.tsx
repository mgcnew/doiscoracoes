import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TextField } from '@/components/ui';
import { services } from '@/services';
import { cepFormatado, soDigitosCep, type CamposEndereco } from '@/domain/endereco';
import { cx } from '@/lib/cx';

// As cidades atendidas mudam pouco: uma busca por visita basta.
let cidadesGuardadas: Promise<string[]> | null = null;
const cidadesAtendidas = () => (cidadesGuardadas ??= services.cep.cidades().catch(() => []));

interface Props {
  valor: CamposEndereco;
  onChange: (v: CamposEndereco) => void;
  /** Cardápio: avisa na hora que a cidade não é atendida. */
  avisarCidade?: boolean;
  className?: string;
}

/**
 * CLI-004: endereço em campos. Ao completar o CEP, rua, bairro e cidade vêm sozinhos e o cursor
 * vai para o número; em cidade de CEP único, vem só a cidade e a pessoa digita a rua.
 */
export function EnderecoCampos({ valor: v, onChange, avisarCidade, className }: Props) {
  const [busca, setBusca] = useState<{ estado: 'ocioso' | 'buscando' | 'ok' | 'erro'; msg?: string }>({ estado: 'ocioso' });
  const [cidades, setCidades] = useState<string[]>([]);
  const numero = useRef<HTMLInputElement>(null);
  const rua = useRef<HTMLInputElement>(null);
  // O valor de agora, para a resposta do CEP (que chega depois) não apagar o que já foi digitado.
  const atual = useRef(v);
  useLayoutEffect(() => {
    atual.current = v;
  });

  // Sem cidade escrita, já vem a cidade onde o restaurante entrega.
  useEffect(() => {
    void cidadesAtendidas().then((c) => {
      setCidades(c);
      if (c[0] && !atual.current.cidade) onChange({ ...atual.current, cidade: c[0] });
    });
    // Só ao abrir o formulário.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (m: Partial<CamposEndereco>) => onChange({ ...v, ...m });

  const mudarCep = async (texto: string) => {
    const cep = soDigitosCep(texto);
    set({ cep: cepFormatado(cep) });
    if (cep.length !== 8) return setBusca({ estado: 'ocioso' });
    setBusca({ estado: 'buscando' });
    try {
      const r = await services.cep.buscar(cep);
      if (!r) return setBusca({ estado: 'erro', msg: 'CEP não encontrado. Confira ou preencha à mão.' });
      onChange({ ...atual.current, cep: cepFormatado(cep), rua: r.rua || atual.current.rua, bairro: r.bairro || atual.current.bairro, cidade: r.cidade, uf: r.uf });
      setBusca({
        estado: r.atendida || !avisarCidade ? 'ok' : 'erro',
        msg: !r.atendida && avisarCidade ? `Não entregamos em ${r.cidade}. Dá para retirar no balcão.` : r.rua ? `${r.cidade}/${r.uf}` : `${r.cidade}/${r.uf}: CEP da cidade toda, digite a rua.`,
      });
      (r.rua ? numero : rua).current?.focus();
    } catch (e) {
      setBusca({ estado: 'erro', msg: e instanceof Error ? e.message : 'A busca de CEP não respondeu. Preencha à mão.' });
    }
  };

  const foraDaCidade = avisarCidade && cidades.length > 0 && v.cidade.trim() && !cidades.some((c) => c.localeCompare(v.cidade.trim(), 'pt-BR', { sensitivity: 'base' }) === 0);

  return (
    // Grade fixa de 6 colunas: fica igual no painel estreito e na tela larga (até 640 px).
    <div className={cx('grid max-w-[640px] grid-cols-6 gap-2', className)}>
      <TextField
        label="CEP"
        value={v.cep}
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="00000-000"
        onChange={(e) => void mudarCep(e.target.value)}
        hint={busca.estado === 'buscando' ? 'Buscando…' : busca.estado === 'ok' ? busca.msg : 'Opcional: preenche a rua'}
        wrapperClassName="col-span-3"
      />
      <span className="col-span-3 self-center pt-5 text-13">
        {busca.estado === 'erro' && (
          <span role="alert" className="font-medium text-warn-ink">
            {busca.msg}
          </span>
        )}
      </span>
      <TextField ref={rua} label="Rua" value={v.rua} autoComplete="address-line1" onChange={(e) => set({ rua: e.target.value })} wrapperClassName="col-span-6" />
      <TextField ref={numero} label="Número" value={v.numero} placeholder="Nº ou S/N" onChange={(e) => set({ numero: e.target.value })} wrapperClassName="col-span-2" />
      <TextField label="Complemento" value={v.complemento} placeholder="Apto, bloco, fundos" onChange={(e) => set({ complemento: e.target.value })} wrapperClassName="col-span-4" />
      <TextField label="Bairro" value={v.bairro} onChange={(e) => set({ bairro: e.target.value })} wrapperClassName="col-span-3" />
      <TextField label="Cidade" value={v.cidade} autoComplete="address-level2" onChange={(e) => set({ cidade: e.target.value, uf: '' })} wrapperClassName="col-span-3" />
      <TextField label="Ponto de referência" value={v.referencia} placeholder="Ex.: casa azul, ao lado da padaria" onChange={(e) => set({ referencia: e.target.value })} wrapperClassName="col-span-6" />
      {foraDaCidade && busca.estado !== 'erro' && (
        <span role="alert" className="col-span-6 text-13 font-medium text-warn-ink">
          Não entregamos em {v.cidade.trim()}.
        </span>
      )}
    </div>
  );
}
