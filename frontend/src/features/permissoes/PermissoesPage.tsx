import { useState } from 'react';
import { Avatar, Button, Card, Segmented, Switch, useToast } from '@/components/ui';
import { Page, PageHeader } from '@/components/layout/Page';
import { usePending } from '@/hooks/usePending';
import { useLive } from '@/hooks/useLive';
import { services } from '@/services';
import { alteracoes, type PermProfile } from '@/domain/permissoes';
import { cx } from '@/lib/cx';

/**
 * Usuários e permissões (artboard desktop 1440).
 * SIMULADO: salvar não muda o acesso real; o menu segue a matriz da Arquitetura.
 */
export function PermissoesPage() {
  const toast = useToast();
  const pending = usePending();
  const [prof, setProf] = useState<PermProfile>('op');
  const { usuarios, grupos, perfis, salvas } = useLive(services.permissoes);
  const [perms, setPerms] = useState(salvas);
  const cur = perms[prof];
  const changed = alteracoes(cur, salvas[prof]);
  const name = perfis.find((p) => p.id === prof)?.label ?? '';

  return (
    <Page className="xl:px-9 xl:pb-10">
      <PageHeader
        title="Usuários e permissões"
        description="Vanessa e Valdeci têm acesso total. Os outros perfis veem só o que estiver ligado aqui."
        actions={
          <Button variant="primary" onClick={() => pending('Convidar usuário')}>
            Convidar usuário
          </Button>
        }
      />
      <div className="flex flex-wrap items-start gap-5">
        <Card as="section" radius={18} aria-labelledby="us-t" className="flex w-full flex-[1_1_300px] flex-col px-[18px] py-4 lg:max-w-[380px]">
          <h2 id="us-t" className="m-0 mb-2 text-16 font-semibold">
            Pessoas com acesso
          </h2>
          {usuarios.map((u) => (
            <div key={u.nome} className="flex items-center gap-2.5 border-t border-line-3 py-[9px]">
              <Avatar initials={u.ini} tone={u.owner ? 'wine' : 'neutral'} size={36} />
              <span className="flex flex-1 flex-col">
                <span className="text-14 font-semibold">{u.nome}</span>
                <span className="text-13 text-meta">{u.acesso}</span>
              </span>
              <span className={cx('rounded-full px-2 py-0.5 text-12 font-bold whitespace-nowrap', u.owner ? 'bg-wine-50 text-wine' : 'bg-chip text-body')}>{u.perfil}</span>
            </div>
          ))}
        </Card>
        <Card as="section" radius={18} aria-labelledby="pf-t" className="flex min-w-0 flex-[3_1_560px] flex-col gap-4 p-5 md:p-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 id="pf-t" className="m-0 text-18 font-semibold">
              O que cada perfil pode fazer
            </h2>
            <Segmented label="Perfil" value={prof} onChange={setProf} className="flex-wrap [&>button]:h-[38px] [&>button]:px-3" options={perfis.map((p) => ({ value: p.id, label: p.label }))} />
          </div>
          <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
            {grupos.map((g) => (
              <div key={g.nome} className="flex flex-col rounded-14 border border-line-2 px-3.5 py-3">
                <h3 className="m-0 mb-1 text-14 font-semibold text-body">{g.nome}</h3>
                {g.perms.map((p) => {
                  const locked = p.lockedFor === prof;
                  const v = !!cur[p.id];
                  return (
                    <div key={p.id} className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line-3 py-1.5 first-of-type:border-t-0">
                      <span className="flex flex-col">
                        <span className="text-14 font-medium">{p.label}</span>
                        {p.help && (!p.lockedFor || locked) && <span className="text-12 text-meta">{p.help}</span>}
                      </span>
                      <Switch checked={v} disabled={locked} label={p.label} onChange={(nv) => setPerms({ ...perms, [prof]: { ...cur, [p.id]: nv } })} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-13 text-support">
              {changed ? `${changed} ${changed === 1 ? 'alteração não salva' : 'alterações não salvas'}` : 'Sem alterações. O menu de quem usa este perfil muda assim que salvar.'}
            </span>
            <Button
              variant="primary"
              className="h-12 px-5"
              disabled={!changed}
              onClick={async () => {
                await services.permissoes.salvar(prof, cur);
                toast.show({ message: `Permissões de ${name} salvas (simulado: o acesso real depende do backend).` });
              }}
            >
              Salvar permissões de {name}
            </Button>
          </div>
        </Card>
      </div>
    </Page>
  );
}
