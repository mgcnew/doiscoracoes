import { useEffect, useRef, useState } from 'react';
import { Banner, Button, Card, Switch } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { services } from '@/services';
import { comandaHtml, type TipoComanda } from '@/domain/impressao';
import { imprimirHtml } from '@/lib/imprimir';

const CHAVE = 'dc.impressoraComandas';
const NOME: Record<TipoComanda, string> = { novo: 'Pedido', acrescimo: 'Acréscimo', cancelamento: 'Cancelamento', mudanca_mesa: 'Mudança de mesa', alteracao: 'Alteração', pre_conta: 'Pré-conta' };

function lerLigada(): boolean {
  try {
    return window.localStorage.getItem(CHAVE) === '1';
  } catch {
    return false;
  }
}

/**
 * Tela da impressora do caixa (INT-003): deixada aberta no computador ligado à Celark, imprime
 * sozinha as comandas da cozinha (pedido novo, acréscimo, cancelamento, mudança de mesa).
 */
export function ImpressaoPage() {
  const [ligada, setLigada] = useState(lerLigada);
  const [log, setLog] = useState<Array<{ id: string; texto: string }>>([]);
  const [erro, setErro] = useState('');
  const ocupado = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAVE, ligada ? '1' : '0');
    } catch {
      /* sem armazenamento: vale enquanto a página estiver aberta */
    }
    if (!ligada) return;
    const rodar = async () => {
      if (ocupado.current) return;
      ocupado.current = true;
      try {
        for (const c of await services.impressao.pendentes()) {
          // Marca antes de imprimir: se outro computador já marcou, não imprime de novo.
          if (!(await services.impressao.marcarImpressa(c.id))) continue;
          await imprimirHtml(comandaHtml(c.tipo, c.comanda), `${NOME[c.tipo]} #${c.comanda.numero}`);
          setLog((l) => [{ id: c.id, texto: `${c.comanda.hora}: ${NOME[c.tipo]} #${c.comanda.numero}, ${c.comanda.onde}` }, ...l].slice(0, 15));
        }
        setErro('');
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Sem conexão com o servidor.');
      } finally {
        ocupado.current = false;
      }
    };
    void rodar();
    // Os avisos ao vivo dos pedidos disparam a impressão na hora; a leitura a cada 15 s é só reserva
    // (por exemplo, se a conexão dos avisos cair).
    const t = setInterval(() => void rodar(), 15_000);
    const soltar = services.pedidos.subscribe(() => void rodar());
    return () => {
      clearInterval(t);
      soltar();
    };
  }, [ligada]);

  const teste = () =>
    void imprimirHtml(comandaHtml('novo', { numero: 0, onde: 'Teste', cliente: null, hora: 'agora', itens: [{ quantidade: 1, descricao: 'Comanda de teste', observacao: 'Se saiu legível, está pronto.' }], observacao: null, aviso: null }), 'Teste');

  return (
    <Page className="max-w-[760px]">
      <PageHeader title="Impressora do caixa" description="Deixe esta tela aberta no computador ligado à Celark. As comandas da cozinha saem sozinhas." />
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex flex-col">
            <strong className="font-semibold">Este computador imprime as comandas</strong>
            <span className="text-13 text-support">Ligue em um computador só. Se ligar em dois, cada comanda sai uma vez, no primeiro que pegar.</span>
          </span>
          <Switch checked={ligada} onChange={setLigada} label="Este computador imprime as comandas" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="imprimir" onClick={teste}>
            Imprimir teste
          </Button>
        </div>
        {erro && <Banner tone="warning" title="Sem conexão">{erro} As comandas esperam na fila e saem quando a conexão voltar.</Banner>}
      </Card>
      <Banner tone="info" title="Para imprimir sem a janela de confirmação">
        No computador do caixa, abra o Chrome com a opção <code>--kiosk-printing</code> e deixe a Celark como impressora padrão, no papel de 80 mm. Sem isso, o navegador pede confirmação a cada comanda.
      </Banner>
      <Card className="flex flex-col gap-1 px-5 py-4">
        <h2 className="m-0 mb-1 text-16 font-semibold">Impressas agora</h2>
        {log.length === 0 && <p className="m-0 text-14 text-meta">{ligada ? 'Esperando comandas.' : 'Impressão desligada neste computador.'}</p>}
        {log.map((l) => (
          <div key={l.id} className="border-t border-line-3 py-2 text-14">
            {l.texto}
          </div>
        ))}
      </Card>
    </Page>
  );
}
