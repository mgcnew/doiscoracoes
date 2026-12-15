import { useState } from 'react';
import { Banner, Button, Icon, Modal, Segmented, Switch, TextField, useToast } from '@/components/ui';
import { services } from '@/services';
import { mudarAparelho, usbLocal, usePreferenciasDoAparelho, type Bobina, type ComoImprimir } from '@/lib/aparelho';
import { cx } from '@/lib/cx';
import { useUser } from '@/app/session';
import { PerfilAndroid } from './PerfilTermico';
import { appAndroid } from '@/lib/aparelho';

const BOBINAS: Array<{ value: Bobina; label: string }> = [
  { value: '80', label: '80 mm (Celark)' },
  { value: '58', label: '58 mm (PDV)' },
];

const COMO: Array<{ value: ComoImprimir; label: string }> = [
  { value: 'navegador', label: 'Navegador' },
  { value: 'rawbt', label: appAndroid ? 'Aplicativo' : 'RawBT' },
];
if (usbLocal) COMO.push({ value: 'usb', label: 'Celark USB' });

/** O teste da bobina, carregado só quando alguém toca (fica fora do pacote inicial do menu). */
async function imprimirTeste() {
  const [{ comandaHtml }, { imprimirHtml }] = await Promise.all([import('@/domain/impressao'), import('@/lib/imprimir')]);
  await imprimirHtml(
    comandaHtml('novo', {
      numero: 0,
      onde: 'Teste',
      cliente: null,
      hora: 'agora',
      itens: [{ quantidade: 1, descricao: '12. Pizza grande meio Calabresa, meio Portuguesa, borda Catupiry', observacao: 'Confira se nada foi cortado nas beiradas' }],
      observacao: null,
      aviso: 'TESTE — NÃO PREPARAR • Açaí, pão, limão, porção, açúcar, R$ 12,50',
    }),
    'Teste da bobina',
  );
}

/**
 * INT-005: largura da bobina e modo PDV deste aparelho. Vale para qualquer pessoa que entrar aqui;
 * no menu da pessoa (todos abrem) e em Configurações → Este aparelho. A bobina, qualquer um muda;
 * o modo PDV, qualquer um com o código de um proprietário (INT-005 d), para não mudar sem querer.
 */
export function EsteAparelho({ noMenu = false }: { noMenu?: boolean }) {
  const toast = useToast();
  const p = usePreferenciasDoAparelho();
  const user = useUser();
  // INT-005 (d): o modo PDV muda com a autorização de um proprietário (nome e código).
  const [autorizando, setAutorizando] = useState<boolean | null>(null);

  const bobina = (b: Bobina) => {
    if (b === p.bobina) return;
    mudarAparelho({ bobina: b });
    toast.show({ message: `Este aparelho passa a imprimir na bobina de ${b} mm.` });
  };
  const como = (c: ComoImprimir) => {
    if (c === p.impressao) return;
    mudarAparelho({ impressao: c });
    toast.show({ message: c === 'windows' || c === 'usb' || (appAndroid && c === 'rawbt') ? 'Impressão direta ativada.' : c === 'rawbt' ? 'Este aparelho passa a imprimir direto pelo RawBT.' : 'Este aparelho passa a imprimir pelo navegador.' });
  };
  const autorizado = (ligado: boolean, por: string) => {
    mudarAparelho({ modoPdv: ligado });
    setAutorizando(null);
    toast.show({ message: `${ligado ? 'Modo PDV ligado' : 'Modo normal'} neste aparelho, autorizado por ${por}.` });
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
      {p.impressao !== 'windows' && !(p.impressao === 'rawbt' && p.rawModelo) && <div className="flex flex-col gap-2">
        <span className="flex flex-col gap-0.5">
          <strong className="font-semibold">Largura da bobina</strong>
          <span className="text-13 text-support">Comanda, pré-conta, cupom e comprovantes impressos daqui saem nesta largura.</span>
        </span>
        <Segmented label="Largura da bobina" options={BOBINAS} value={p.bobina} onChange={bobina} className="self-start" />
      </div>}
      {/* INT-006: no Android, o navegador sempre abre a janela de escolher impressora; o RawBT não. */}
      <div className="flex flex-col gap-2">
        <span className="flex flex-col gap-0.5">
          <strong className="font-semibold">Como imprimir</strong>
          <span className="text-13 text-support">
            {p.impressao === 'windows' ? 'Filas por setor definidas em Configurações → Impressão.' : p.impressao === 'usb' ? 'Envia direto para a fila “cupom” deste computador, sem abrir a janela de impressão.' : p.impressao === 'rawbt'
              ? appAndroid ? 'Impressão direta na impressora selecionada neste aparelho.' : 'Vai direto para a impressora do aparelho, sem a janela de escolher impressora. O aplicativo RawBT precisa estar instalado e ligado à impressora.'
              : 'Pelo navegador, na impressora padrão. No computador do caixa, sem janela com o Chrome em modo quiosque; no Android, a janela sempre aparece.'}
          </span>
        </span>
        <Segmented label="Como imprimir" options={p.windows ? [...COMO, { value: 'windows' as const, label: 'Windows' }] : COMO} value={p.impressao} onChange={como} className="self-start" />
        {p.impressao === 'rawbt' && <PerfilAndroid />}
        <Button size="sm" variant="quiet" icon="imprimir" className="self-start" onClick={() => void imprimirTeste()}>
          Imprimir um teste
        </Button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <strong className="font-semibold">Modo PDV</strong>
          <span className="text-13 text-support">
            PDV da loja, com tela de toque: só pedidos, mesas e o despacho das entregas, com botões e letras maiores. Receber e o caixa ficam no computador do caixa.
          </span>
          <span className="text-13 text-meta">Para ligar ou desligar, um proprietário digita o código.</span>
        </span>
        <Switch checked={p.modoPdv} onChange={(ligar) => setAutorizando(ligar)} label="Modo PDV" />
      </div>
      {autorizando !== null && (
        <AutorizarModoPdv
          ligar={autorizando}
          nomeInicial={user.profile === 'proprietario' ? user.name : ''}
          onClose={() => setAutorizando(null)}
          onAutorizado={(por) => autorizado(autorizando, por)}
        />
      )}
    </section>
  );
}

/** INT-005 (d): o proprietário digita o nome e o código aqui mesmo; quem está no aparelho continua. */
function AutorizarModoPdv({ ligar, nomeInicial, onClose, onAutorizado }: { ligar: boolean; nomeInicial: string; onClose: () => void; onAutorizado: (por: string) => void }) {
  const [nome, setNome] = useState(nomeInicial);
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const pronto = nome.trim().length > 0 && /^\d{4}$/.test(pin);

  const confirmar = async () => {
    if (!pronto || ocupado) return;
    setOcupado(true);
    setErro('');
    try {
      const r = await services.auth.autorizarModoPdv(nome.trim(), pin, ligar);
      onAutorizado(r.autorizadoPor);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível autorizar. Tente de novo.');
      setPin('');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={ligar ? 'Ligar o modo PDV' : 'Desligar o modo PDV'}
      subtitle="Autorização de um proprietário"
      width={400}
      footer={
        <>
          <Button onClick={onClose}>Voltar</Button>
          <Button variant="primary" disabled={!pronto} loading={ocupado} onClick={() => void confirmar()}>
            Autorizar
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void confirmar();
        }}
      >
        <p className="m-0 text-14 text-body">
          {ligar
            ? 'Neste aparelho ficam só os pedidos, as mesas e o despacho das entregas, para quem entrar nele.'
            : 'Este aparelho volta a mostrar tudo o que cada pessoa pode ver.'}{' '}
          Quem está usando o aparelho continua o mesmo.
        </p>
        <TextField label="Nome do proprietário" value={nome} autoComplete="off" autoFocus={!nomeInicial} onChange={(e) => setNome(e.target.value)} />
        <TextField
          label="Código do proprietário"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          autoFocus={!!nomeInicial}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        />
        {erro && <Banner tone="danger" title="Não autorizado">{erro}</Banner>}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
