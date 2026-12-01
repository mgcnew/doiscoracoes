import { useState } from 'react';
import { Banner, Button, Card, Checkbox, Chips, EmptyState, ErrorState, LoadingRows, MoneyField, PayPicker, Radio, SearchField, StatusPill, Stepper, Switch, TextArea, TextField, useToast, type Tone } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { Page, PageHeader } from '@/components/layout/Page';
import { BOTTOM_TABS, MODULES, NAV_GROUPS, PROFILES, type AccessLevel } from '@/domain/access';
import { cx } from '@/lib/cx';

const PALETTE: Array<{ name: string; colors: Array<[string, string, string]> }> = [
  { name: 'Base', colors: [['Fundo', '#F6F5F3', 'Fundo das telas'], ['Superfície', '#FFFFFF', 'Painéis e cartões'], ['Faixa financeira', '#EFEBE8', 'Separa dinheiro da operação'], ['Texto', '#221B1B', 'Títulos e valores'], ['Texto de apoio', '#5E5554', 'Legendas e descrições']] },
  { name: 'Marca', colors: [['Vinho', '#8E1A22', 'Ação principal, item ativo, gráficos'], ['Vinho claro', '#F6E7E7', 'Fundo do item ativo'], ['Dourado', '#E2A229', 'Só o marcador de agora'], ['Dourado claro', '#FBF1DC', 'Etiqueta de agora'], ['Linha', '#E6E1DE', 'Bordas e divisões']] },
  { name: 'Situações', colors: [['Concluído', '#2B8A57', 'Pronto, pago, aberto'], ['Atenção', '#C77E0A', 'Aguardando, estoque baixo'], ['Estimativa', '#2E6BC0', 'Projeções e em preparo'], ['Crítico', '#C83A2E', 'Vencido, com ícone sempre'], ['Neutro', '#8A807E', 'Em entrega, informativo']] },
];

const STATUS: Array<{ name: string; items: Array<[string, Tone]> }> = [
  { name: 'Pedido', items: [['Aguardando confirmação', 'warning'], ['Em preparo', 'info'], ['Pronto', 'success'], ['Em entrega', 'neutral'], ['Concluído', 'success'], ['Cancelado', 'danger']] },
  { name: 'Conta', items: [['Paga', 'success'], ['A vencer', 'neutral'], ['Vence hoje', 'warning'], ['Vencida', 'danger']] },
  { name: 'Caixa', items: [['Aberto', 'success'], ['Fechado', 'neutral'], ['Fechado com diferença', 'warning']] },
  { name: 'Produto', items: [['Disponível', 'success'], ['Estoque baixo', 'warning'], ['Indisponível', 'danger'], ['Fora do horário', 'neutral']] },
];

function Dot({ v }: { v: AccessLevel }) {
  return (
    <span
      role="img"
      aria-label={v === 2 ? 'Acesso completo' : v === 1 ? 'Acesso parcial' : 'Sem acesso'}
      className={cx('inline-block size-3.5 rounded-full', v === 2 ? 'bg-wine' : v === 1 ? 'border-[1.5px] border-wine bg-[linear-gradient(90deg,#8E1A22_50%,#FFFFFF_50%)]' : 'border-[1.5px] border-[#CFC6C3]')}
    />
  );
}

/** Referência viva: Direção visual, Componentes e Arquitetura de navegação do Claude Design. */
export function DesignSystemPage() {
  const toast = useToast();
  const [chip, setChip] = useState('todos');
  const [sw, setSw] = useState(true);
  const [q, setQ] = useState(2);
  const [chk, setChk] = useState(true);
  const [rad, setRad] = useState('sei');
  const [pay, setPay] = useState<'dinheiro' | 'pix' | 'credito'>('dinheiro');

  return (
    <Page>
      <PageHeader title="Design system" description="Direção visual, componentes e arquitetura de navegação, montados com os componentes reais do sistema." actions={<Logo width={180} className="hidden md:block" />} />

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-18 font-semibold">Cores</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {PALETTE.map((p) => (
            <Card key={p.name} className="flex flex-col gap-2 p-4">
              <span className="text-13 font-semibold text-meta">{p.name}</span>
              {p.colors.map(([n, hex, use]) => (
                <div key={hex} className="flex items-center gap-3">
                  <span aria-hidden className="size-10 flex-none rounded-10 border border-line" style={{ background: hex }} />
                  <span className="flex flex-1 flex-col">
                    <span className="text-14 font-semibold">
                      {n} <span className="font-mono text-12 font-normal text-meta">{hex}</span>
                    </span>
                    <span className="text-13 text-support">{use}</span>
                  </span>
                </div>
              ))}
            </Card>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-13 font-semibold text-meta">Bricolage Grotesque, títulos e grandes números</span>
          <span className="font-display text-46 leading-none font-semibold">R$ 4.862,50</span>
          <span className="font-display text-28 font-semibold">Boa noite, Valdeci</span>
          <span className="text-13 text-support">Calorosa sem ser informal. Usada com moderação: título da página, seções e o valor principal.</span>
        </Card>
        <Card className="flex flex-col gap-2 p-5">
          <span className="text-13 font-semibold text-meta">Figtree, todo o resto</span>
          <span className="text-18 font-semibold">Contas a pagar nos próximos 7 dias</span>
          <span className="text-15">Laticínios Bom Pasto, parcela 2 de 3</span>
          <span className="text-13 text-support">Corpo mínimo de 15 px, nada abaixo de 12 px. Números alinhados em colunas.</span>
        </Card>
      </section>

      <section className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-3.5 p-5">
          <h2 className="m-0 text-18 font-semibold">Botões</h2>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary">Confirmar pedido</Button>
            <Button>Imprimir</Button>
            <Button variant="ghost">Ver histórico</Button>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="danger">Recusar pedido</Button>
            <Button disabled>Fechar caixa</Button>
            <Button variant="primary" loading>
              Salvando
            </Button>
          </div>
          <Button variant="primary" size="lg" icon="ok">
            Enviar para preparo, R$ 146,50
          </Button>
          <p className="m-0 text-13 text-support">Um único botão vinho por tela. O botão grande (56 px) é para balcão e caixa. "Recusar" e "Excluir" usam contorno.</p>
        </Card>
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="m-0 text-18 font-semibold">Campos</h2>
          <TextField label="Nome do cliente" defaultValue="Luciana Moraes" />
          <MoneyField label="Dinheiro contado na gaveta" size="lg" defaultValue="1.067,50" hint="Conte cédulas e moedas, incluindo o fundo fixo." />
          <MoneyField label="Valor da despesa" placeholder="0,00" error="Informe quanto saiu do caixa." />
          <TextArea label="Observação do item" defaultValue="Sem cebola, borda de catupiry" />
          <SearchField label="Buscar produto" placeholder="Buscar produto ou código de barras" />
        </Card>
        <Card className="flex flex-col gap-4 p-5">
          <h2 className="m-0 text-18 font-semibold">Seletores</h2>
          <PayPicker
            label="Forma de pagamento"
            value={pay}
            onChange={setPay}
            options={[
              { value: 'dinheiro', label: 'Dinheiro', icon: 'dinheiro' },
              { value: 'pix', label: 'Pix', icon: 'pix' },
              { value: 'credito', label: 'Crédito', icon: 'cartao' },
            ]}
          />
          <Chips label="Filtro" value={chip} onChange={setChip} options={[{ value: 'todos', label: 'Todos' }, { value: 'mesa', label: 'Mesa' }, { value: 'balcao', label: 'Balcão' }, { value: 'delivery', label: 'Delivery' }]} />
          <div className="flex items-center justify-between gap-3 rounded-12 border border-line-2 px-3.5 py-3">
            <span className="flex flex-col">
              <span className="font-semibold">Pizza G calabresa</span>
              <span className={cx('text-13', sw ? 'text-ok-ink' : 'text-bad-ink')}>{sw ? 'Disponível no cardápio digital' : 'Indisponível'}</span>
            </span>
            <Switch checked={sw} onChange={setSw} label="Disponível" />
          </div>
          <div className="flex items-center justify-between">
            <span className="font-semibold">Quantidade</span>
            <Stepper value={q} onChange={setQ} label="quantidade" min={1} />
          </div>
          <Checkbox checked={chk} onChange={setChk}>
            Imprimir comanda para a cozinha
          </Checkbox>
          <Radio name="ds-r" checked={rad === 'sei'} onChange={() => setRad('sei')}>
            Sei o motivo da diferença
          </Radio>
          <Radio name="ds-r" checked={rad === 'nao'} onChange={() => setRad('nao')}>
            Não sei o motivo
          </Radio>
        </Card>
      </section>

      <section className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-3.5 p-5">
          <h2 className="m-0 text-18 font-semibold">Indicadores de situação</h2>
          {STATUS.map((g) => (
            <div key={g.name} className="flex flex-col gap-2">
              <span className="text-13 font-semibold text-meta">{g.name}</span>
              <div className="flex flex-wrap gap-1.5">
                {g.items.map(([l, t]) => (
                  <StatusPill key={l} tone={t} size="md">
                    {l}
                  </StatusPill>
                ))}
              </div>
            </div>
          ))}
        </Card>
        <div className="flex flex-col gap-2.5">
          <h2 className="m-0 text-18 font-semibold">Avisos e mensagens</h2>
          <Banner tone="success" title="Caixa aberto">
            Turno da noite de Rafael, com fundo fixo de R$ 200,00.
          </Banner>
          <Banner tone="warning" title="Pizza G portuguesa está indisponível" action={<button type="button" className="border-0 bg-transparent p-0 text-14 font-semibold whitespace-nowrap text-ink underline">Trocar item</button>}>
            O pedido tem um item que acabou. Troque ou remova antes de enviar.
          </Banner>
          <Banner tone="info" title="Estimativa">
            Saldo calculado a partir do valor informado em 27/11.
          </Banner>
          <Banner tone="danger" title="Conta vencida">
            Gás Fácil Distribuidora, R$ 640,00, desde 26/11.
          </Banner>
          <Button onClick={() => toast.show({ message: 'Despesa registrada. R$ 80,00 saiu do caixa.', undo: () => undefined })}>Mostrar mensagem rápida</Button>
        </div>
        <div className="flex flex-col gap-2.5">
          <h2 className="m-0 text-18 font-semibold">Vazio, carregando e erro</h2>
          <Card>
            <EmptyState title="Nenhum pedido em andamento" action={<Button variant="primary">Novo pedido</Button>}>
              Os pedidos do salão, do balcão e do cardápio digital aparecem aqui.
            </EmptyState>
          </Card>
          <Card className="px-5 py-2">
            <LoadingRows label="Carregando contas" />
          </Card>
          <ErrorState title="O pedido não foi salvo" onRetry={() => undefined}>
            Sem conexão com o sistema. Os itens continuam na tela; verifique a internet e tente de novo.
          </ErrorState>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-18 font-semibold">Arquitetura de navegação: quem vê o quê</h2>
        <p className="m-0 text-14 text-body">Sete grupos no menu, nomeados pela tarefa. O menu se adapta a quem entra. No protótipo isto só organiza a interface; a autorização real é do backend.</p>
        <Card className="overflow-x-auto px-4 py-2">
          <table className="w-full min-w-[640px] border-collapse text-14">
            <thead>
              <tr>
                <th scope="col" className="border-b border-line-2 px-1.5 py-2.5 text-left text-13 font-semibold text-meta">
                  Módulo
                </th>
                {PROFILES.map((p) => (
                  <th key={p.id} scope="col" className="border-b border-line-2 px-1 py-2.5 text-center text-12 leading-tight font-semibold text-body">
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {NAV_GROUPS.flatMap((g) => g.items).map((id) => (
                <tr key={id}>
                  <th scope="row" className="border-b border-line-3 px-1.5 py-2 text-left font-medium">
                    {MODULES[id].id === 'painel' ? 'Painel' : MODULES[id].label}
                  </th>
                  {MODULES[id].access.map((v, i) => (
                    <td key={i} className="border-b border-line-3 px-1 py-2 text-center">
                      <Dot v={v} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-[18px] px-1.5 pt-3 pb-1 text-13 text-body">
            <span className="flex items-center gap-1.5">
              <Dot v={2} />
              Acesso completo
            </span>
            <span className="flex items-center gap-1.5">
              <Dot v={1} />
              Parcial, ajustável pelos proprietários
            </span>
            <span className="flex items-center gap-1.5">
              <Dot v={0} />
              Sem acesso
            </span>
          </div>
        </Card>
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-5">
          {PROFILES.map((p) => (
            <Card key={p.id} radius={14} className="flex flex-col gap-2.5 p-3.5">
              <span className="text-14 font-semibold">{p.label}</span>
              <div className="flex gap-1">
                {[...BOTTOM_TABS[p.id].map((t) => t.label), ...(p.id === 'entregador' ? [] : ['Mais'])].map((t, i) => (
                  <span key={t} className={cx('flex-1 rounded-10 px-0.5 py-2 text-center text-12', i === 0 ? 'bg-wine-50 font-bold text-wine' : 'bg-bg font-medium text-body')}>
                    {t}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </section>
    </Page>
  );
}
