import { Button, Icon, Segmented, Switch, useToast } from '@/components/ui';
import { comandaHtml } from '@/domain/impressao';
import { mudarAparelho, usePreferenciasDoAparelho, type Bobina } from '@/lib/aparelho';
import { imprimirHtml } from '@/lib/imprimir';
import { cx } from '@/lib/cx';

const BOBINAS: Array<{ value: Bobina; label: string }> = [
  { value: '80', label: '80 mm (Celark)' },
  { value: '58', label: '58 mm (PDV)' },
];

const imprimirTeste = () =>
  void imprimirHtml(
    comandaHtml('novo', {
      numero: 0,
      onde: 'Teste',
      cliente: null,
      hora: 'agora',
      itens: [{ quantidade: 1, descricao: '12. Pizza grande meio Calabresa, meio Portuguesa, borda Catupiry', observacao: 'Confira se nada foi cortado nas beiradas' }],
      observacao: null,
      aviso: null,
    }),
    'Teste da bobina',
  );

/**
 * INT-005: largura da bobina e modo PDV deste aparelho. Vale para qualquer pessoa que entrar aqui;
 * no menu da pessoa (todos abrem) e em Configurações → Este aparelho.
 */
export function EsteAparelho({ noMenu = false }: { noMenu?: boolean }) {
  const toast = useToast();
  const p = usePreferenciasDoAparelho();

  const bobina = (b: Bobina) => {
    if (b === p.bobina) return;
    mudarAparelho({ bobina: b });
    toast.show({ message: `Este aparelho passa a imprimir na bobina de ${b} mm.` });
  };
  const modo = (ligado: boolean) => {
    mudarAparelho({ modoPdv: ligado });
    toast.show({ message: ligado ? 'Modo PDV ligado neste aparelho.' : 'Modo normal neste aparelho.' });
  };

  return (
    <section aria-label="Este aparelho" className={cx('flex flex-col gap-4', noMenu && 'rounded-12 border border-line bg-surface p-3')}>
      {noMenu && (
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-2 font-semibold">
            <Icon name="imprimir" size={18} />
            Este aparelho
          </span>
          <span className="text-13 text-body">Vale para quem entrar neste aparelho, até alguém mudar.</span>
        </span>
      )}
      <div className="flex flex-col gap-2">
        <span className="flex flex-col gap-0.5">
          <strong className="font-semibold">Largura da bobina</strong>
          <span className="text-13 text-support">Comanda, pré-conta, cupom e comprovantes impressos daqui saem nesta largura.</span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Largura da bobina" options={BOBINAS} value={p.bobina} onChange={bobina} />
          <Button size="sm" variant="quiet" icon="imprimir" onClick={imprimirTeste}>
            Imprimir um teste
          </Button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <strong className="font-semibold">Modo PDV</strong>
          <span className="text-13 text-support">Para tela de toque de tablet: botões, campos e letras maiores.</span>
        </span>
        <Switch checked={p.modoPdv} onChange={modo} label="Modo PDV" />
      </div>
    </section>
  );
}
