import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { Avatar, Banner, Button, Checkbox, EmptyState, Icon, TextField, useToast } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { useSession } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { telaInicialNoAparelho } from '@/lib/aparelho';
import { homePathOf, type StaffUser } from '@/domain/user';
import { iniciaisDe } from '@/domain/equipe';
import { cx } from '@/lib/cx';
import { preCarregar } from '@/app/preCarga';
import { guardarLembrado, lerLembrado, type Lembrado } from './lembrado';
import { useTitulo } from '@/hooks/useTitulo';
import { ApresentacaoDoSistema } from './ApresentacaoDoSistema';

/** nome → pin → (novo → confirma, se o PIN for provisório) → in */
type Step = 'nome' | 'pin' | 'novo' | 'confirma';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'] as const;

/**
 * "Acesso ao sistema" (EST-11): a pessoa digita o nome ou o apelido e o código de 4 números;
 * a tela não mostra quem tem acesso. Com "lembrar", o aparelho guarda só o nome e a próxima
 * entrada já abre no código. Com a API, o código é conferido no backend; no primeiro acesso ou
 * depois de uma redefinição, a pessoa escolhe um código novo antes de continuar (D-11).
 */
export function LoginPage() {
  useTitulo('Entrar');
  const { user: signed, signIn, aviso } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const load = useCallback(() => services.auth.telaDeEntrada(), []);
  const tela = useResource(load);
  const [lembrado, setLembrado] = useState(lerLembrado);
  const [step, setStep] = useState<Step>(lembrado ? 'pin' : 'nome');
  const [who, setWho] = useState<Lembrado | null>(lembrado);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [entered, setEntered] = useState<StaffUser | null>(null);
  // Na troca do PIN provisório: o código com que entrou e o novo escolhido.
  const [atual, setAtual] = useState('');
  const [novo, setNovo] = useState('');
  const [busy, setBusy] = useState(false);
  const [nomeDigitado, setNomeDigitado] = useState('');
  const [lembrar, setLembrar] = useState(true);

  // No computador, o código também vai pelo teclado: números, Backspace para apagar e Esc para voltar.
  const teclado = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => teclado.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // EST-12: com o código certo, entra direto na tela inicial, com um aviso rápido.
  const entrar = (u: StaffUser) => {
    signIn(u);
    toast.show({ message: `Bom trabalho, ${u.name}.` });
    void navigate(telaInicialNoAparelho(homePathOf(u)), { replace: true });
  };

  const complete = async (code: string) => {
    if (!who) return;
    setBusy(true);
    try {
      if (step === 'pin') {
        const r = await services.auth.verifyPin(who.nome, code);
        if (!r.ok) return setErr(r.message);
        setEntered(r.user);
        preCarregar(r.user.profile);
        // Quem já estava lembrado continua; quem digitou escolhe pela caixa.
        if (lembrado || lembrar) guardarLembrado({ nome: r.user.name, initials: r.user.initials, avatar: r.user.avatar, ...(r.user.foto && { foto: r.user.foto }) });
        else guardarLembrado(null);
        if (r.mustChangePin) {
          setAtual(code);
          setStep('novo');
        } else entrar(r.user);
      } else if (step === 'novo') {
        setNovo(code);
        setStep('confirma');
      } else if (step === 'confirma') {
        if (code !== novo) {
          setStep('novo');
          return setErr('Os dois códigos não são iguais. Escolha de novo.');
        }
        const r = await services.auth.changePin(atual, code);
        if (!r.ok) {
          setStep('novo');
          return setErr(r.message);
        }
        if (entered) entrar(entered);
      }
    } finally {
      setPin('');
      setBusy(false);
    }
  };

  const press = (d: string) => {
    if (!who || busy) return;
    const np = (pin + d).slice(0, 4);
    setErr(null);
    setPin(np);
    if (np.length === 4) void complete(np);
  };

  /** Recomeça: no código de quem está lembrado ou no nome. `esquecer` tira o nome lembrado do aparelho. */
  const restart = (esquecer = false) => {
    if (entered) void services.auth.endSession();
    const fica = esquecer ? null : lembrado;
    if (esquecer) {
      guardarLembrado(null);
      setLembrado(null);
      setNomeDigitado('');
    }
    setStep(fica ? 'pin' : 'nome');
    setPin('');
    setWho(fica);
    setEntered(null);
    setErr(null);
    setAtual('');
    setNovo('');
  };

  const continuar = () => {
    const nome = nomeDigitado.trim();
    if (!nome) return setErr('Digite seu nome ou apelido.');
    // Só para mostrar na tela do código; quem confere o nome é o servidor.
    // UX-15: com a inicial maiúscula ("valdeci" vira "Valdeci"), sem revelar se o nome existe.
    const exibido = nome.replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('pt-BR'));
    setWho({ nome: exibido, initials: iniciaisDe(nome), avatar: 'neutral' });
    setStep('pin');
    setPin('');
    setErr(null);
  };

  const pinTitle = step === 'novo' ? 'Escolha seu código' : step === 'confirma' ? 'Confirme o código' : `Olá, ${who?.nome ?? ''}`;
  const pinHelp =
    step === 'novo'
      ? 'Este é seu primeiro acesso. Escolha 4 números só seus, sem repetir nem seguir em sequência.'
      : step === 'confirma'
        ? 'Digite o mesmo código mais uma vez.'
        : 'Digite seu código de 4 números.';

  // Layout effect: atualiza antes da próxima tecla, mesmo digitando rápido.
  useLayoutEffect(() => {
    teclado.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !who || (step !== 'pin' && step !== 'novo' && step !== 'confirma')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
      else if (e.key === 'Escape') restart();
      else return;
      e.preventDefault();
    };
  });

  if (signed) return <Navigate to={telaInicialNoAparelho(homePathOf(signed))} replace />;

  return (
    <div className="flex min-h-dvh flex-col bg-login lg:h-dvh lg:flex-row">
      {/* No celular, a faixa só aparece no nome: no código, o teclado precisa da tela toda. */}
      <ApresentacaoDoSistema naFaixa={step === 'nome'} />
      <main className="flex flex-1 justify-center md:items-center md:py-10 baixa:md:py-3 lg:min-h-0 lg:overflow-y-auto lg:px-8">
      <div
        className={cx(
          'flex w-full max-w-[440px] flex-col md:rounded-22 md:border md:border-line md:bg-login md:shadow-pop lg:border-0 lg:bg-transparent lg:shadow-none',
          // No nome, a faixa de cima já ocupa a tela do tablet: o cartão fica do tamanho do conteúdo.
          step !== 'nome' && 'md:min-h-[min(760px,calc(100dvh-80px))] baixa:md:min-h-0 lg:min-h-0',
        )}
      >
        {step === 'nome' && (
          <div className="flex flex-1 flex-col gap-[18px] px-5 pt-9 pb-6 baixa:gap-3 baixa:pt-5 baixa:pb-4">
            <Logo width={220} className="self-center baixa:w-[160px]!" />
            <div className="flex flex-col gap-0.5 text-center">
              <h1 className="m-0 font-display text-26 font-semibold">Acesso ao sistema</h1>
              <p className="m-0 text-body">Entre com seu nome e seu código.</p>
            </div>
            {aviso && (
              <Banner tone="warning" title="Sua sessão foi encerrada">
                {aviso}
              </Banner>
            )}
            {tela.status === 'ready' && tela.data.semCadastro ? (
              <EmptyState icon="funcionarios" title="Ninguém cadastrado ainda">
                Na instalação, crie a conta do proprietário pelo comando <code>instalar</code> (veja o README).
              </EmptyState>
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  continuar();
                }}
              >
                {tela.status === 'ready' && tela.data.foraDaRede && (
                  <Banner tone="info" title="Você está fora do restaurante">
                    Só entra daqui quem tem a permissão de entrar fora do restaurante.
                  </Banner>
                )}
                <TextField
                  label="Nome ou apelido"
                  hint="Como está no seu cadastro."
                  value={nomeDigitado}
                  onChange={(e) => {
                    setNomeDigitado(e.target.value);
                    setErr(null);
                  }}
                  autoComplete="username"
                  autoCapitalize="words"
                  autoFocus
                />
                <Checkbox checked={lembrar} onChange={setLembrar}>
                  Lembrar meu nome neste aparelho
                </Checkbox>
                {err && (
                  <span role="alert" className="text-14 font-semibold text-bad-ink">
                    {err}
                  </span>
                )}
                <Button type="submit" variant="primary" size="lg">
                  Continuar
                </Button>
              </form>
            )}
            <Link to="/cardapio" className="tap mt-auto self-center text-14 font-semibold no-underline">
              Abrir o cardápio do cliente
            </Link>
          </div>
        )}

        {(step === 'pin' || step === 'novo' || step === 'confirma') && who && (
          <div className="flex flex-1 flex-col items-center gap-4 px-6 pt-4 pb-7 baixa:gap-2 baixa:pt-1 baixa:pb-3">
            <button
              type="button"
              onClick={() => restart(!!lembrado && step === 'pin')}
              className="flex min-h-11 items-center gap-1 self-start border-0 bg-transparent p-0 font-semibold text-ink"
            >
              <Icon name="chevronEsquerda" size={20} />
              {lembrado && step === 'pin' ? `Não é ${lembrado.nome}?` : 'Voltar'}
            </button>
            <Avatar initials={who.initials} tone={who.avatar} foto={who.foto} size={72} className="baixa:size-14! baixa:text-20!" />
            <h1 className="m-0 font-display text-24 font-semibold">{pinTitle}</h1>
            <p className="m-0 max-w-[320px] text-center text-body">{pinHelp}</p>
            <div role="img" aria-label={`${pin.length} de 4 números digitados`} className="flex gap-3.5">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cx('size-[18px] rounded-full', i < pin.length ? 'bg-ink' : 'border-2 border-dash')} />
              ))}
            </div>
            {err && (
              <span role="alert" className="text-14 font-semibold text-bad-ink">
                {err}
              </span>
            )}
            <div className="mt-auto grid grid-cols-[repeat(3,72px)] gap-3 baixa:grid-cols-[repeat(3,60px)] baixa:gap-2.5">
              {KEYS.map((k, i) =>
                k === '' ? (
                  <span key={i} aria-hidden className="size-[72px] baixa:size-[60px]" />
                ) : k === '<' ? (
                  <button
                    key={i}
                    type="button"
                    aria-label="Apagar"
                    onClick={() => setPin(pin.slice(0, -1))}
                    className="flex size-[72px] items-center justify-center rounded-full border-0 bg-transparent text-22 font-semibold text-ink baixa:size-[60px]"
                  >
                    ⌫
                  </button>
                ) : (
                  <button
                    key={i}
                    type="button"
                    aria-label={k}
                    onClick={() => press(k)}
                    className="flex size-[72px] items-center justify-center rounded-full border border-line bg-surface text-26 font-semibold text-ink active:bg-hover baixa:size-[60px] baixa:text-24"
                  >
                    {k}
                  </button>
                ),
              )}
            </div>
            <span className="text-center text-13 text-meta">Esqueceu o código? Peça a um proprietário para criar um novo.</span>
            {services.auth.demo && <span className="text-center text-12 text-meta">Demonstração: qualquer código entra, exceto 0000.</span>}
          </div>
        )}

      </div>
      </main>
    </div>
  );
}
