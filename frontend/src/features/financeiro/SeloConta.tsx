import { Icon } from '@/components/ui';
import { seloDaConta, type TipoConta } from '@/domain/bancos';
import { cx } from '@/lib/cx';

/**
 * Selo da conta financeira: sigla e cor do banco, ícone pelo tipo (maquininha, dinheiro) ou as
 * iniciais do nome. Decorativo: o nome da conta está sempre escrito ao lado.
 */
export function SeloConta({ conta, tamanho = 36, className }: { conta: { nome: string; banco?: string | null; tipo?: TipoConta }; tamanho?: number; className?: string }) {
  const s = seloDaConta(conta);
  const fonte = Math.round(tamanho * 0.36);
  return (
    <span
      aria-hidden
      style={{
        width: tamanho,
        height: tamanho,
        fontSize: fonte,
        ...(s.tipo === 'banco' && { background: s.banco.fundo, color: s.banco.texto }),
      }}
      className={cx(
        'inline-flex flex-none items-center justify-center rounded-full font-bold tracking-[0.02em] select-none',
        s.tipo === 'icone' && 'bg-wine-50 text-wine',
        s.tipo === 'iniciais' && 'bg-chip text-ink-2',
        className,
      )}
    >
      {s.tipo === 'banco' ? s.banco.sigla : s.tipo === 'icone' ? <Icon name={s.icone} size={Math.round(tamanho * 0.5)} /> : s.sigla}
    </span>
  );
}
