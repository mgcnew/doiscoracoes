import { Button, ButtonLink, Modal } from '@/components/ui';

interface Props {
  titulo?: string;
  pendente?: boolean;
  ocupado?: boolean;
  bloqueado?: boolean;
  erro?: string;
  retomar: () => void;
  descartar: () => void;
  incerto: boolean;
  conferir: () => void;
  falha: boolean;
}

export function AvisoRascunho(p: Props) {
  return <>
    {p.falha && <p role="alert" className="m-0 bg-warn-surface p-3 text-14 text-warn-ink">Não foi possível salvar o rascunho. Mantenha a tela aberta.</p>}
    <Modal open={!!p.titulo} onClose={() => {}} title="Retomar rascunho?" width={420} variant="dialog" hideClose>
      <div className="flex flex-col gap-3">
        <strong>{p.titulo}</strong>
        <span>{p.pendente ? 'O envio ficou sem confirmação. Confira o quadro de pedidos antes de enviar novamente.' : 'Salvo nesta aba. Revise os itens e os valores antes de enviar.'}</span>
        {p.erro && <span role="alert" className="text-bad-ink">{p.erro}</span>}
        <Button variant="primary" disabled={p.bloqueado} loading={p.ocupado} onClick={p.retomar}>Retomar pedido</Button>
        <Button disabled={p.ocupado} onClick={p.descartar}>Descartar rascunho</Button>
        <ButtonLink to="/pedidos">Voltar aos pedidos</ButtonLink>
      </div>
    </Modal>
    <Modal open={p.incerto} onClose={() => {}} title="Envio sem confirmação" width={420} variant="dialog" hideClose>
      <div className="flex flex-col gap-3">
        <span>O pedido pode ter chegado à produção. Confira o quadro antes de repetir o envio. Nenhum reenvio será feito automaticamente.</span>
        <ButtonLink variant="primary" to="/pedidos">Conferir pedidos</ButtonLink>
        <Button onClick={p.conferir}>Já conferi, o pedido não chegou</Button>
      </div>
    </Modal>
  </>;
}
