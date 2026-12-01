import { useCallback, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Avatar, ErrorState, Icon, LoadingRows, buttonClasses } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { useSession } from '@/app/session';
import { useResource } from '@/hooks/useResource';
import { services } from '@/services';
import { HOME_BY_PROFILE } from '@/domain/access';
import type { StaffUser } from '@/domain/user';
import { cx } from '@/lib/cx';

type Step = 'pick' | 'pin' | 'in';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'] as const;

/**
 * "Acesso ao sistema": toque no nome, código de 4 números.
 * SIMULADO — ver services/mock/auth.ts. Não protege nada.
 */
export function LoginPage() {
  const { user: signed, signIn } = useSession();
  const load = useCallback(() => services.auth.listStaff(), []);
  const staff = useResource(load);
  const [step, setStep] = useState<Step>('pick');
  const [who, setWho] = useState<StaffUser | null>(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);
  const [entered, setEntered] = useState<StaffUser | null>(null);

  if (signed && step !== 'in') return <Navigate to={HOME_BY_PROFILE[signed.profile].path} replace />;

  const press = async (d: string) => {
    if (!who) return;
    const np = (pin + d).slice(0, 4);
    setErr(false);
    setPin(np);
    if (np.length === 4) {
      const r = await services.auth.verifyPin(who.id, np);
      if (r.ok) {
        setEntered(r.user);
        setStep('in');
      } else {
        setPin('');
        setErr(true);
      }
    }
  };

  const restart = () => {
    setStep('pick');
    setPin('');
    setWho(null);
    setEntered(null);
    setErr(false);
  };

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
            {staff.status === 'loading' && <LoadingRows label="Carregando equipe" />}
            {staff.status === 'error' && <ErrorState title="Não foi possível carregar a equipe" onRetry={staff.reload} />}
            {staff.status === 'ready' && (
              <div className="grid grid-cols-2 gap-2.5">
                {staff.data.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setWho(p);
                      setStep('pin');
                      setPin('');
                      setErr(false);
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

        {step === 'pin' && who && (
          <div className="flex flex-1 flex-col items-center gap-4 px-6 pt-4 pb-7">
            <button
              type="button"
              onClick={() => {
                setStep('pick');
                setPin('');
              }}
              className="flex min-h-11 items-center gap-1 self-start border-0 bg-transparent p-0 font-semibold text-ink"
            >
              <Icon name="chevronEsquerda" size={20} />
              Não sou {who.name}
            </button>
            <Avatar initials={who.initials} tone={who.avatar} size={72} />
            <h1 className="m-0 font-display text-24 font-semibold">Olá, {who.name}</h1>
            <p className="m-0 text-body">Digite seu código de 4 números.</p>
            <div role="img" aria-label={`${pin.length} de 4 números digitados`} className="flex gap-3.5">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cx('size-[18px] rounded-full', i < pin.length ? 'bg-ink' : 'border-2 border-dash')} />
              ))}
            </div>
            {err && (
              <span role="alert" className="text-14 font-semibold text-bad-ink">
                Código errado. Tente de novo.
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
                    onClick={() => void press(k)}
                    className="flex size-[72px] items-center justify-center rounded-full border border-line bg-surface text-26 font-semibold text-ink active:bg-hover"
                  >
                    {k}
                  </button>
                ),
              )}
            </div>
            <span className="text-center text-13 text-meta">Esqueceu o código? Peça para Vanessa ou Valdeci criar um novo.</span>
            <span className="text-center text-12 text-meta">Demonstração: qualquer código entra, exceto 0000.</span>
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
              to={HOME_BY_PROFILE[entered.profile].path}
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
