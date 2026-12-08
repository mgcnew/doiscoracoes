import { useBlocker } from 'react-router';
import { Button } from './Button';
import { Modal } from './Modal';

/**
 * UX-05: com alteração não salva, trocar de tela pelo menu pergunta antes de descartar.
 * Mudar só a busca do endereço (ex.: outra seção das Configurações) não conta como sair.
 */
export function AvisoSairSemSalvar({ ativo, texto = 'As alterações que você fez nesta tela ainda não foram salvas.' }: { ativo: boolean; texto?: string }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => ativo && currentLocation.pathname !== nextLocation.pathname);
  if (blocker.state !== 'blocked') return null;
  return (
    <Modal
      open
      onClose={() => blocker.reset()}
      variant="dialog"
      width={440}
      title="Sair sem salvar?"
      footer={
        <>
          <Button onClick={() => blocker.reset()}>Continuar aqui</Button>
          <Button variant="danger" onClick={() => blocker.proceed()}>
            Sair sem salvar
          </Button>
        </>
      }
    >
      <p className="m-0 text-15 text-body">{texto} Se sair, elas se perdem.</p>
    </Modal>
  );
}
