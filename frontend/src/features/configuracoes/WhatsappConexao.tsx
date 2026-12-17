import { useCallback, useEffect, useState } from 'react';
import { Banner, Button, ErrorState, LoadingRows, useToast } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import type { SituacaoWhatsapp } from '@/domain/whatsapp';
import { MensagensWhatsapp } from './MensagensWhatsapp';
import { ResumoWhatsapp } from './ResumoWhatsapp';

/**
 * INT-002: o WhatsApp do restaurante, ligado pelo Evolution no servidor. Conectar é ler o QR Code
 * com o celular do restaurante, como no WhatsApp Web.
 */
export function WhatsappConexao() {
  const load = useCallback(() => services.whatsapp.situacao(), []);
  const res = useResource(load);
  if (res.status === 'loading') return <LoadingRows label="Carregando o WhatsApp" />;
  if (res.status === 'error') return <ErrorState title="Não foi possível carregar o WhatsApp" onRetry={res.reload} />;
  return <Conteudo s={res.data} recarregar={res.reload} />;
}

function Conteudo({ s, recarregar }: { s: SituacaoWhatsapp; recarregar: () => void }) {
  const toast = useToast();
  const [qr, setQr] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);

  const conectar = useCallback(async () => {
    setOcupado(true);
    setErro('');
    try {
      const r = await services.whatsapp.conectar();
      if (r.estado === 'conectado') {
        setQr(null);
        recarregar();
      } else {
        setQr(r.qr);
        if (!r.qr) setErro('O servidor não devolveu o QR Code. Tente de novo.');
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível conectar.');
    } finally {
      setOcupado(false);
    }
  }, [recarregar]);

  // Com o QR na tela: confere a cada 3 s se o celular já leu, e troca o código a cada 30 s (ele vence).
  useEffect(() => {
    if (!qr) return;
    const conferir = setInterval(() => {
      void services.whatsapp.situacao().then(
        (x) => {
          if (x.estado !== 'conectado') return;
          setQr(null);
          toast.show({ message: 'WhatsApp conectado.', actionLabel: 'Ok' });
          recarregar();
        },
        () => undefined,
      );
    }, 3000);
    const renovar = setInterval(() => void conectar(), 30_000);
    return () => {
      clearInterval(conferir);
      clearInterval(renovar);
    };
  }, [qr, conectar, recarregar, toast]);

  const desconectar = async () => {
    setOcupado(true);
    setErro('');
    try {
      await services.whatsapp.desconectar();
      setConfirmarSaida(false);
      toast.show({ message: 'WhatsApp desconectado.', actionLabel: 'Ok' });
      recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível desconectar.');
    } finally {
      setOcupado(false);
    }
  };

  if (!s.disponivel) {
    return (
      <Banner tone="info" title="Só com o servidor">
        Na demonstração não há servidor. O WhatsApp se conecta com a API.
      </Banner>
    );
  }
  if (!s.instalado) {
    return (
      <Banner tone="info" title="WhatsApp ainda não instalado no servidor">
        O serviço que liga o WhatsApp do restaurante ao sistema precisa ser instalado na VPS. Até lá, os avisos ficam registrados como não enviados.
      </Banner>
    );
  }

  return (
    <>
      <div className="flex max-w-[62ch] flex-col gap-2 text-14 text-body">
        <p className="m-0">Com o WhatsApp do restaurante conectado, o sistema:</p>
        <ul className="m-0 flex flex-col gap-1 pl-5">
          <li>avisa o cliente que aceitou no cardápio quando o pedido é confirmado, alterado, fica pronto para retirar, sai para entrega, é recusado ou cancelado;</li>
          <li>responde a quem escreve com bom dia, boa tarde ou boa noite e o link do cardápio, ou do pedido em andamento. Só no horário de funcionamento e uma vez a cada 12 horas por contato. Se alguém da equipe já estiver conversando, não responde.</li>
          <li>para de mandar mensagens automáticas a quem responder PARAR (e volta se a pessoa mandar VOLTAR);</li>
          <li>avisa os proprietários no celular se o WhatsApp ficar desconectado por mais de 3 minutos.</li>
        </ul>
        <p className="m-0 text-13 text-support">Se o WhatsApp Business tiver a mensagem de saudação ligada, desligue-a no celular para o cliente não receber duas.</p>
      </div>

      {s.estado === 'conectado' ? (
        <Banner tone="success" title="WhatsApp conectado">
          Os avisos e as respostas saem pelo número do restaurante.
        </Banner>
      ) : (
        !qr && (
          <Banner tone="warning" title="WhatsApp desconectado">
            Nenhum aviso sai enquanto ele estiver desconectado.
          </Banner>
        )
      )}

      {qr && (
        <div className="flex flex-wrap items-start gap-5">
          <img src={qr} alt="QR Code para conectar o WhatsApp" width={240} height={240} className="mx-auto h-auto max-w-full rounded-lg border border-line-3 bg-white p-2 sm:mx-0" />
          <ol className="m-0 flex max-w-[40ch] flex-col gap-1.5 pl-5 text-14 text-body">
            <li>No celular do restaurante, abra o WhatsApp.</li>
            <li>Toque em Mais opções (⋮) ou em Configurações e depois em Aparelhos conectados.</li>
            <li>Toque em Conectar um aparelho e aponte a câmera para este código.</li>
            <li className="text-13 text-support">O código se renova sozinho. Esta tela avisa quando conectar.</li>
          </ol>
        </div>
      )}

      {erro && (
        <Banner tone="danger" title="Não deu certo">
          {erro}
        </Banner>
      )}

      <div className="flex flex-wrap gap-2">
        {s.estado !== 'conectado' && (
          <Button variant="primary" loading={ocupado && !confirmarSaida} onClick={() => void conectar()}>
            {qr ? 'Gerar outro código' : 'Conectar o WhatsApp'}
          </Button>
        )}
        {s.estado === 'conectado' &&
          (confirmarSaida ? (
            <>
              <Button variant="danger" loading={ocupado} onClick={() => void desconectar()}>
                Desconectar agora
              </Button>
              <Button variant="quiet" disabled={ocupado} onClick={() => setConfirmarSaida(false)}>
                Manter conectado
              </Button>
            </>
          ) : (
            <Button onClick={() => setConfirmarSaida(true)}>Desconectar</Button>
          ))}
      </div>

      <ResumoWhatsapp />

      <MensagensWhatsapp />
    </>
  );
}
