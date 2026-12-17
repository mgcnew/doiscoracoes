import { useEffect, useRef, useState } from 'react';
import { Banner, Button, Card, Switch } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { services } from '@/services';
import { comandaHtml, cupomHtml, type Cupom, type TipoComanda } from '@/domain/impressao';
import { imprimirHtml } from '@/lib/imprimir';
import { appAndroid, preferenciasDoAparelho, usePreferenciasDoAparelho } from '@/lib/aparelho';
import { filasWindows } from '@/lib/windows';

const CHAVE = 'dc.impressoraComandas';
const NOME: Record<TipoComanda, string> = { novo: 'Pedido', acrescimo: 'Acréscimo', cancelamento: 'Cancelamento', mudanca_mesa: 'Mudança de mesa', alteracao: 'Alteração', pre_conta: 'Pré-conta' };

const CARDAPIO = () => `${window.location.origin}/cardapio`;

/** Confere margens, faixa preta da observação, troco e QR na bobina de verdade. */
const CUPOM_TESTE = (restaurante: Cupom['restaurante']): Cupom => ({
  restaurante,
  titulo: 'Pedido #0',
  tipo: 'Delivery',
  quando: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()),
  cliente: { nome: 'Cliente de teste', telefone: '(35) 99999-0000', endereco: 'Rua de Teste, 100, Centro. Perto da praça' },
  itens: [
    { quantidade: 1, descricao: '12. Pizza grande meio Calabresa, meio Portuguesa, borda Catupiry', observacao: 'sem cebola', total: 7490 },
    { quantidade: 2, descricao: 'Coca-Cola 2 L', observacao: null, total: 2800 },
  ],
  observacao: 'Teste: confira se nada foi cortado nas beiradas',
  totais: [
    { rotulo: 'Subtotal', valor: 10290 },
    { rotulo: 'Taxa de entrega', valor: 800 },
    { rotulo: 'Total', valor: 11090 },
  ],
  pagamentos: [{ rotulo: 'Pix', valor: 5000, troco: 0 }],
  aReceber: { valor: 6090, combinado: 'Dinheiro na entrega, troco para 100,00', levarTroco: 3910 },
});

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
  const preferencias = usePreferenciasDoAparelho();
  const somenteLocal = appAndroid || /Android/i.test(navigator.userAgent) || preferencias.impressao === 'rawbt';
  const [ativa, setLigada] = useState(lerLigada);
  const ligada = ativa && !somenteLocal;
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
      let reservada = false;
      try {
        for (const c of await services.impressao.pendentes()) {
          const p = preferenciasDoAparelho();
          if (p.impressao === 'windows') {
            const fila = p.windows?.mapa?.destinos.caixa.fila ?? p.windows?.fila;
            if (!fila || !(await filasWindows()).includes(fila)) throw new Error('Verifique a impressora do caixa. O pedido continua na fila.');
          }
          // Marca antes de imprimir: se outro computador já marcou, não imprime de novo.
          if (!(await services.impressao.marcarImpressa(c.id))) continue;
          reservada = true;
          if (c.tipo === 'cupom') {
            // INT-004 (f): o cupom do delivery despachado, para ir junto com o pedido.
            await imprimirHtml(cupomHtml(c.cupom, CARDAPIO()), `Cupom ${c.cupom.titulo}`, 'bobina', true);
            reservada = false;
            setLog((l) => [{ id: c.id, texto: `${c.cupom.quando}: cupom do cliente, ${c.cupom.titulo}` }, ...l].slice(0, 15));
            continue;
          }
          await imprimirHtml(comandaHtml(c.tipo, c.comanda), `${NOME[c.tipo]} #${c.comanda.numero}`, 'bobina', true);
          reservada = false;
          setLog((l) => [{ id: c.id, texto: `${c.comanda.hora}: ${NOME[c.tipo]} #${c.comanda.numero}, ${c.comanda.onde}` }, ...l].slice(0, 15));
        }
        setErro('');
      } catch (e) {
        if (reservada) setLigada(false);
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
    void imprimirHtml(
      comandaHtml('novo', { numero: 0, onde: 'Teste', cliente: null, hora: 'agora', itens: [{ quantidade: 1, descricao: 'Comanda de teste', observacao: 'Se esta faixa saiu preta, está pronto' }], observacao: null, aviso: null }),
      'Teste',
    );
  const cupomTeste = async () => void imprimirHtml(cupomHtml(CUPOM_TESTE(await services.impressao.restaurante()), CARDAPIO()), 'Cupom de teste');

  return (
    <Page className="max-w-[760px]">
      <PageHeader title="Impressora do caixa" description="Deixe esta tela aberta no computador ligado à Celark. O caixa recebe as comandas e os cupons automáticos." />
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex flex-col">
            <strong className="font-semibold">Este computador imprime as comandas</strong>
            <span className="text-13 text-support">{somenteLocal ? 'No Android, use Neste aparelho no pedido. A fila automática fica no computador do caixa.' : 'Ative em um único computador e mantenha esta tela aberta.'}</span>
          </span>
          <Switch disabled={somenteLocal} checked={ligada} onChange={setLigada} label="Este computador imprime as comandas" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="imprimir" onClick={teste}>
            Comanda de teste
          </Button>
          <Button size="sm" icon="imprimir" onClick={() => void cupomTeste()}>
            Cupom de teste
          </Button>
        </div>
        {erro && <Banner tone="warning" title="Confira a impressão">{erro}</Banner>}
      </Card>
      <Banner tone="info" title="Para imprimir sem a janela de confirmação">
        Em Configurações → Impressão, selecione o perfil Android ou conecte as filas do Windows e salve os destinos.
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
