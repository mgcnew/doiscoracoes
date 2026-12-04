import { useState } from 'react';
import { Button, Checkbox, Chips, Modal, TextField } from '@/components/ui';
import { ENDERECO_VAZIO, faltaNoEndereco, type CamposEndereco } from '@/domain/endereco';
import { EnderecoCampos } from './EnderecoCampos';

const NOMES = ['Casa', 'Trabalho'] as const;

export interface EnderecoComNome {
  rotulo: string;
  campos: CamposEndereco;
  preferido: boolean;
}

interface Props {
  titulo: string;
  inicial?: Partial<EnderecoComNome>;
  /** Mostra "Usar este primeiro" (equipe). */
  comPreferido?: boolean;
  /** Cardápio: avisa na hora que a cidade não é atendida. */
  avisarCidade?: boolean;
  onClose: () => void;
  onSalvar: (e: EnderecoComNome) => Promise<void>;
  onApagar?: () => Promise<void>;
}

/** CLI-005: um endereço com nome (Casa, Trabalho ou outro), em campos com o CEP. */
export function JanelaEndereco({ titulo, inicial, comPreferido, avisarCidade, onClose, onSalvar, onApagar }: Props) {
  const rotuloInicial = inicial?.rotulo ?? 'Casa';
  const ehPadrao = (NOMES as readonly string[]).includes(rotuloInicial);
  const [tipo, setTipo] = useState<'Casa' | 'Trabalho' | 'Outro'>(ehPadrao ? (rotuloInicial as 'Casa' | 'Trabalho') : 'Outro');
  const [outro, setOutro] = useState(ehPadrao ? '' : rotuloInicial);
  const [campos, setCampos] = useState<CamposEndereco>(inicial?.campos ?? ENDERECO_VAZIO);
  const [preferido, setPreferido] = useState(inicial?.preferido ?? false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const agir = async (f: () => Promise<void>) => {
    setSalvando(true);
    try {
      await f();
      onClose();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar o endereço.');
    } finally {
      setSalvando(false);
    }
  };
  const salvar = () => {
    const falta = faltaNoEndereco(campos);
    if (falta) return setErro(falta);
    const rotulo = tipo === 'Outro' ? outro.trim() : tipo;
    if (!rotulo) return setErro('Dê um nome ao endereço, ex.: Casa da mãe.');
    setErro('');
    void agir(() => onSalvar({ rotulo, campos, preferido }));
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={titulo}
      width={560}
      footer={
        <>
          {onApagar && (
            <Button variant="danger" className="mr-auto" disabled={salvando} onClick={() => void agir(onApagar)}>
              Apagar
            </Button>
          )}
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" loading={salvando} onClick={salvar}>
            Salvar endereço
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <span className="text-14 font-semibold">Nome do endereço</span>
        <div className="flex flex-wrap items-center gap-2">
          <Chips label="Nome do endereço" value={tipo} onChange={setTipo} options={[{ value: 'Casa', label: 'Casa' }, { value: 'Trabalho', label: 'Trabalho' }, { value: 'Outro', label: 'Outro nome' }]} />
          {tipo === 'Outro' && <TextField label="Qual nome" value={outro} placeholder="Ex.: Casa da mãe" onChange={(e) => setOutro(e.target.value)} wrapperClassName="min-w-[180px] flex-1" />}
        </div>
      </div>
      <EnderecoCampos valor={campos} onChange={setCampos} avisarCidade={avisarCidade} />
      {comPreferido && (
        <Checkbox checked={preferido} onChange={setPreferido}>
          Usar este primeiro nos próximos pedidos
        </Checkbox>
      )}
      {erro && (
        <span role="alert" className="text-14 font-semibold text-bad-ink">
          {erro}
        </span>
      )}
    </Modal>
  );
}
