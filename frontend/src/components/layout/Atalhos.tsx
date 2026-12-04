import { useNavigate } from 'react-router';
import { Modal } from '@/components/ui';
import { useUser } from '@/app/session';
import { podeVer } from '@/domain/user';
import { useAtalho } from '@/lib/atalhos';

/** Atalhos que valem em qualquer tela, com a permissão de cada destino. */
function useDestinos() {
  const user = useUser();
  return [
    { tecla: 'F2', rotulo: 'Novo pedido', path: '/pedidos/novo', pode: podeVer(user, 'pedidos') && user.profile !== 'entregador' },
    { tecla: 'F4', rotulo: 'Pedidos', path: '/pedidos', pode: podeVer(user, 'pedidos') },
    { tecla: 'F6', rotulo: 'Caixa do turno', path: '/caixa', pode: podeVer(user, 'caixa') },
  ].filter((d) => d.pode);
}

const NAS_TELAS: Array<{ titulo: string; itens: Array<[string, string]> }> = [
  {
    titulo: 'Em qualquer tela',
    itens: [
      ['/', 'Ir para a busca da tela'],
      ['?', 'Abrir esta lista'],
      ['Esc', 'Fechar a janela aberta ou limpar a busca'],
      ['Ctrl+Enter', 'Confirmar a janela aberta'],
      ['← →', 'Trocar a opção escolhida num grupo (tipo do pedido, forma de pagamento, filtros)'],
    ],
  },
  {
    titulo: 'Novo pedido',
    itens: [
      ['↑ ↓', 'Escolher o produto na busca'],
      ['Enter', 'Adicionar o produto escolhido (o primeiro, se nenhum)'],
      ['3*coca', 'Adicionar 3 de uma vez: número, asterisco e a busca'],
      ['Ctrl+Enter', 'Enviar para preparo'],
    ],
  },
  { titulo: 'Receber pagamento', itens: [['Ctrl+Enter', 'Registrar o valor na forma escolhida']] },
  {
    titulo: 'Entrada no sistema',
    itens: [
      ['0 a 9', 'Digitar o código'],
      ['Backspace', 'Apagar o último número'],
    ],
  },
];

function Tecla({ children }: { children: string }) {
  return <kbd className="inline-flex min-w-8 justify-center rounded-8 border border-line-2 bg-bg px-2 py-0.5 font-sans text-13 font-semibold text-ink">{children}</kbd>;
}

/** Atalhos gerais (F2, F4, F6, "/", "?") e a lista de atalhos. Montado uma vez, no layout interno. */
export function Atalhos({ ajuda, setAjuda }: { ajuda: boolean; setAjuda: (aberta: boolean) => void }) {
  const navigate = useNavigate();
  const destinos = useDestinos();

  useAtalho(
    destinos.map((d) => d.tecla),
    (e) => {
      const d = destinos.find((x) => x.tecla === e.key);
      if (d) navigate(d.path);
    },
  );
  useAtalho('/', () => {
    const busca = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-busca]')).find((el) => el.offsetParent !== null);
    busca?.focus();
    busca?.select();
  });
  useAtalho('?', () => setAjuda(true));

  return (
    <Modal open={ajuda} onClose={() => setAjuda(false)} title="Atalhos do teclado" subtitle="Para quem usa o computador do caixa." width={560} variant="dialog">
      <div className="flex flex-col gap-4">
        {[{ titulo: 'Ir para', itens: destinos.map((d): [string, string] => [d.tecla, d.rotulo]) }, ...NAS_TELAS]
          .filter((g) => g.itens.length > 0)
          .map((g) => (
            <section key={g.titulo} className="flex flex-col gap-1.5">
              <h3 className="m-0 text-14 font-semibold text-meta">{g.titulo}</h3>
              <dl className="m-0 flex flex-col">
                {g.itens.map(([tecla, oque]) => (
                  <div key={tecla + oque} className="flex items-center gap-3 border-t border-line-3 py-2 first:border-t-0">
                    <dt className="w-28 flex-none">
                      <Tecla>{tecla}</Tecla>
                    </dt>
                    <dd className="m-0 text-14 text-body">{oque}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
      </div>
    </Modal>
  );
}
