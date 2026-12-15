import { modelos, perfil, perfilValido, type Modelo, type Perfil } from '@/lib/perfisImpressao';
import { appAndroid, mudarAparelho, usePreferenciasDoAparelho } from '@/lib/aparelho';

const classe = 'block w-full min-w-0 rounded-12 border border-field bg-surface p-2.5 text-14 text-ink';
export function PerfilTermico({ valor, mudar, selecionar, fixo }: {
  valor: Perfil; mudar: (p: Perfil) => void; selecionar?: (m: Modelo) => void; fixo?: boolean;
}) {
  return <div className="flex min-w-0 flex-col gap-3 text-14">
    {!fixo && <label>Modelo
      <select className={classe} value={valor.modelo} onChange={e => {
        const modelo = e.target.value as Modelo;
        if (selecionar) selecionar(modelo);
        else mudar(perfil(modelo));
      }}>
        {(Object.keys(modelos) as Modelo[]).map(k => <option value={k} key={k}>{modelos[k]}</option>)}
      </select>
    </label>}
    <div className="grid grid-cols-2 gap-2">
      <label>Bobina<select className={classe} value={valor.bobina} onChange={e => mudar({ ...valor, bobina: e.target.value === '58' ? '58' : '80' })}>
        <option value="58">58 mm</option><option value="80">80 mm</option>
      </select></label>
      <label>Vias<select className={classe} value={valor.vias} onChange={e => mudar({ ...valor, vias: Number(e.target.value) })}>
        {[1,2,3].map(n => <option key={n}>{n}</option>)}
      </select></label>
    </div>
    <label>Caracteres<select className={classe} value={valor.simples ? 'texto' : valor.compativel ? 'ascii' : 'cp850'} onChange={e => mudar({ ...valor, simples: e.target.value === 'texto', compativel: e.target.value === 'ascii' })}>
      <option value="ascii">Sem acentos, com QR e destaques</option>
      <option value="cp850">Português (CP850)</option><option value="texto">Texto simples sem acentos</option>
    </select></label>
    {valor.simples && <span className="text-13 text-support">Sem formatação ou corte. O endereço do QR sai por escrito.</span>}
    {([['compacto', 'Letra compacta'], ['espacado', 'Linha extra entre textos'], ['corte', 'Corte automático']] as const).map(([k, nome]) =>
      <label className="flex items-center gap-2" key={k}>
        <input type="checkbox" className="size-4" disabled={valor.simples && k !== 'espacado'}
          checked={valor.simples && k !== 'espacado' ? k === 'compacto' : valor[k]}
          onChange={e => mudar({ ...valor, [k]: e.target.checked })} />{nome}
      </label>)}
  </div>;
}

export function EscolherImpressoraApp() {
  if (!appAndroid) return null;
  if (/DoisCoracoesAndroid\/0\.[123]\b/.test(navigator.userAgent)) {
    return <span className="text-13 text-support">Nesta versão, escolha a impressora na barra superior.</span>;
  }
  return <button type="button" className="tap self-start font-semibold text-wine underline"
    onClick={() => { window.location.href = 'dc-impressora:configurar'; }}>Escolher impressora</button>;
}

export function PerfilAndroid() {
  const p = usePreferenciasDoAparelho();
  const atual = p.rawModelo && p.rawPerfis?.[p.rawModelo];
  const salvar = (v: Perfil) => mudarAparelho({ impressao: 'rawbt', rawModelo: v.modelo,
    bobina: v.bobina, rawPerfis: { ...p.rawPerfis, [v.modelo]: v } });
  const escolher = (modelo: Modelo) => {
    const salvo = p.rawPerfis?.[modelo];
    salvar(perfilValido(salvo) ? salvo : perfil(modelo));
  };
  return <div className="flex flex-col gap-3 rounded-12 border border-line p-3">
    <strong>Impressora deste Android</strong>
    <EscolherImpressoraApp />
    <span className="text-13 text-body">O perfil ajusta o papel e o texto. Selecione a mesma impressora {appAndroid ? 'no aplicativo' : 'no RawBT'} para definir onde o papel vai sair.</span>
    {atual ? <PerfilTermico valor={atual} mudar={salvar} selecionar={escolher} /> :
      <label>Modelo da impressora<select className={classe} value="" onChange={e => escolher(e.target.value as Modelo)}>
        <option value="" disabled>Escolher modelo</option>
        {(Object.keys(modelos) as Modelo[]).map(k => <option value={k} key={k}>{modelos[k]}</option>)}
      </select></label>}
    {atual && <span className="text-13 text-support">Ajustes salvos neste aparelho.</span>}
  </div>;
}
