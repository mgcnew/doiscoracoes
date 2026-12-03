import { useCallback, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Avatar, Banner, Button, EmptyState, ErrorState, Icon, LoadingRows, TextField, buttonClasses } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { useSession } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { homePathOf, type StaffUser } from '@/domain/user';
import { iniciaisDe } from '@/domain/equipe';
import { cx } from '@/lib/cx';
import { preCarregar } from '@/app/preCarga';

/** pin → (novo → confirma, se o PIN for provisório) → in */
type Step = 'pick' | 'pin' | 'novo' | 'confirma' | 'in';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'] as const;

/**
 * "Acesso ao sistema": toque no nome, código de 4 números.
 * Com a API, o código é conferido no backend; no primeiro acesso ou depois de uma
 * redefinição, a pessoa escolhe um código novo antes de continuar (D-11).
 * Fora da rede do restaurante (EST-10) a lista não aparece: quem tem a permissão digita o nome.
 */
export function LoginPage() {
  const { user: signed, signIn, aviso } = useSession();
  const load = useCallback(() => services.auth.listStaff(), []);
  const staff = useResource(load);
  const [step, setStep] = useState<Step>('pick');
  const [who, setWho] = useState<StaffUser | null>(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [entered, setEntered] = useState<StaffUser | null>(null);
  // Na troca do PIN provisório: o código com que entrou e o novo escolhido.
  const [atual, setAtual] = useState('');
  const [novo, setNovo] = useState('');
  const [busy, setBusy] = useState(false);
  // Fora da rede: o nome digitado no lugar do toque na lista.
  const [nomeDigitado, setNomeDigitado] = useState('');
  const [porNome, setPorNome] = useState(false);

  if (signed && step !== 'in') return <Navigate to={homePathOf(signed)} replace />;

  const complete = async (code: string) => {
    if (!who) return;
    setBusy(true);
    try {
      if (step === 'pin') {
        const r = await services.auth.verifyPin(porNome ? { nome: who.name } : { id: who.id }, code);
        if (!r.ok) return setErr(r.message);
        setEntered(r.user);
        preCarregar(r.user.profile);
        if (r.mustChangePin) {
          setAtual(code);
          setStep('novo');
        } else setStep('in');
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
        setStep('in');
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

  const restart = () => {
    if (entered) void services.auth.endSession();
    setStep('pick');
    setPin('');
    setWho(null);
    setEntered(null);
    setErr(null);
    setAtual('');
    setNovo('');
    setPorNome(false);
  };

  const entrarPeloNome = () => {
    const nome = nomeDigitado.trim();
    if (!nome) return setErr('Digite seu nome.');
    // Só para mostrar na tela do código; quem confere o nome é o servidor.
    setWho({ id: '', initials: iniciaisDe(nome), name: nome, roleLabel: '', profile: 'atendente', avatar: 'neutral', homeLabel: '', homePath: '/' });
    setPorNome(true);
    setStep('pin');
    setPin('');
    setErr(null);
  };

  const pinTitle = step === 'novo' ? 'Escolha seu código' : step === 'confirma' ? 'Confirme o código' : `Olá, ${who?.name ?? ''}`;
  const pinHelp =
    step === 'novo'
      ? 'Este é seu primeiro acesso. Escolha 4 números só seus, sem repetir nem seguir em sequência.'
      : step === 'confirma'
        ? 'Digite o mesmo código mais uma vez.'
        : 'Digite seu código de 4 números.';

  return (
    <div className="flex min-h-dvh justify-center bg-login md:items-center md:py-10">
      <div className="flex w-full max-w-[440px] flex-col md:min-h-[760px] md:rounded-22 md:border md:border-line md:bg-login md:shadow-pop">
        {step === 'pick' && (
          <div className="flex flex-1 flex-col gap-[18px] px-5 pt-9 pb-6">
            <Logo width={220} className="self-center" />
            <div className="flex flex-col gap-0.5 text-center">
              <h1 className="m-0 font-display text-26 font-semibold">Quem está entrando?</h1>
              <p className="m-0 text-body">Toque no seu nome.</p>
            </div>
            {aviso && (
              <Banner tone="warning" title="Sua sessão foi encerrada">
                {aviso}
              </Banner>
            )}
            {staff.status === 'loading' && <LoadingRows label="Carregando equipe" />}
            {staff.status === 'error' && <ErrorState title="Não foi possível carregar a equipe" onRetry={staff.reload} />}
            {staff.status === 'ready' && staff.data.foraDaRede && (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  entrarPeloNome();
                }}
              >
                <Banner tone="info" title="Você está fora do restaurante">
                  Só entra daqui quem tem a permissão de entrar fora do restaurante. Digite seu nome como está no cadastro.
                </Banner>
                <TextField label="Seu nome" value={nomeDigitado} onChange={(e) => setNomeDigitado(e.target.value)} autoComplete="username" autoFocus />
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
            {staff.status === 'ready' && !staff.data.foraDaRede && staff.data.staff.length === 0 && (
              <EmptyState icon="funcionarios" title="Ninguém cadastrado ainda">
                Na instalação, crie a conta do proprietário pelo comando <code>instalar</code> (veja o README).
              </EmptyState>
            )}
            {staff.status === 'ready' && staff.data.staff.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {staff.data.staff.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setWho(p);
                      setStep('pin');
                      setPin('');
                      setErr(null);
                    }}
                    className="flex min-h-16 items-center gap-2.5 rounded-14 border border-line bg-surface px-3 py-2 text-left text-ink hover:bg-hover"
                  >
                    <Avatar initials={p.initials} tone={p.avatar} size={40} />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">{p.name}</span>
                      <span className="text-12 text-meta">{p.roleLabel}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <Link to="/cardapio" className="tap mt-auto self-center text-14 font-semibold no-underline">
              Abrir o cardápio do cliente
            </Link>
          </div>
        )}

        {(step === 'pin' || step === 'novo' || step === 'confirma') && who && (
          <div className="flex flex-1 flex-col items-center gap-4 px-6 pt-4 pb-7">
            <button
              type="button"
              onClick={restart}
              className="flex min-h-11 items-center gap-1 self-start border-0 bg-transparent p-0 font-semibold text-ink"
            >
              <Icon name="chevronEsquerda" size={20} />
              {porNome ? 'Voltar' : `Não sou ${who.name}`}
            </button>
            <Avatar initials={who.initials} tone={who.avatar} size={72} />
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
            <div className="mt-auto grid grid-cols-[repeat(3,72px)] gap-3">
              {KEYS.map((k, i) =>
                k === '' ? (
                  <span key={i} aria-hidden className="size-[72px]" />
                ) : k === '<' ? (
                  <button
                    key={i}
                    type="button"
                    aria-label="Apagar"
                    onClick={() => setPin(pin.slice(0, -1))}
                    className="flex size-[72px] items-center justify-center rounded-full border-0 bg-transparent text-22 font-semibold text-ink"
                  >
                    ⌫
                  </button>
                ) : (
                  <button
                    key={i}
                    type="button"
                    aria-label={k}
                    onClick={() => press(k)}
                    className="flex size-[72px] items-center justify-center rounded-full border border-line bg-surface text-26 font-semibold text-ink active:bg-hover"
                  >
                    {k}
                  </button>
                ),
              )}
            </div>
            <span className="text-center text-13 text-meta">Esqueceu o código? Peça para Vanessa ou Valdeci criar um novo.</span>
            {services.auth.demo && <span className="text-center text-12 text-meta">Demonstração: qualquer código entra, exceto 0000.</span>}
          </div>
        )}

        {step === 'in' && entered && (
          <div className="flex flex-1 flex-col justify-center gap-3.5 px-6 py-7">
            <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-ok-bg text-ok-ink">
              <Icon name="ok" size={28} />
            </span>
            <h1 className="m-0 font-display text-26 font-semibold">Bom trabalho, {entered.name}</h1>
            <p className="m-0 text-body">
              Você entrou como {entered.roleLabel.toLowerCase()}. A tela inicial abre em {entered.homeLabel}.
            </p>
            <Link
              to={homePathOf(entered)}
              onClick={() => signIn(entered)}
              className={buttonClasses('primary', 'lg', true)}
            >
              Continuar
            </Link>
            <button type="button" onClick={restart} className="h-12 rounded-12 border border-field bg-surface font-semibold text-ink hover:bg-hover">
              Trocar de pessoa
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
