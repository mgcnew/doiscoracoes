import { useState } from 'react';
import { Button } from '@/components/ui';
import { EscolherImpressoraApp, PerfilTermico } from '@/components/layout/PerfilTermico';
import { appAndroid } from '@/lib/aparelho';
import { mudarAparelho, usePreferenciasDoAparelho } from '@/lib/aparelho';
import { enviarWindows, consultarAgente, mapaWindows, siteOficial, type OpcoesWindows } from '@/lib/windows';
import { idsSetores, mapaValido, perfil, perfilValido, setores, type MapaImpressao, type Setor } from '@/lib/perfisImpressao';
import { comandaHtml } from '@/domain/impressao';
import { imprimirHtml } from '@/lib/imprimir';

const campo = 'block rounded-12 border border-field bg-surface p-2.5 text-14 min-w-0 w-full';
const teste = comandaHtml('novo', {
  numero: 0, onde: 'Teste', hora: '', cliente: null, aviso: 'TESTE - NÃO PREPARAR',
  itens: [{ quantidade: 1, descricao: 'Pizza portuguesa', observacao: 'Sem cebola' },
    { quantidade: 2, descricao: 'Pizza de calabresa', observacao: 'Açaí, limão, porção, açúcar' }], observacao: null,
});
const testeCaixa = '<h1>Dois Corações</h1><hr><div class="centro">TESTE DO CAIXA</div><div class="linha"><span>Total</span><span>R$ 0,00</span></div><hr>';

function opcoes(mapa: MapaImpressao): OpcoesWindows {
  const { fila, corte, vias } = mapa.destinos.caixa;
  return { fila, corte, vias, cozinha: mapa.destinos[mapa.comandas]?.fila ?? fila, mapa };
}

export function ImpressorasWindows() {
  const p = usePreferenciasDoAparelho();
  const android = /Android/i.test(navigator.userAgent);
  const [aba, abrir] = useState<'windows' | 'elgin' | 'tomate'>(() =>
    !android ? 'windows' : p.rawModelo === 'elgin' || (!p.rawModelo && /M10/i.test(navigator.userAgent)) ? 'elgin' : 'tomate');
  const [mapa, definir] = useState<MapaImpressao>(() => p.windows ? mapaWindows(p.windows, p.bobina) :
    { destinos: { caixa: { ...perfil('celark'), fila: '' } }, comandas: 'caixa', manual: 'escolher' });
  const [filas, listar] = useState<string[]>([]);
  const [mensagem, informar] = useState('');
  const [ocupado, esperar] = useState(false);
  const [versao, setVersao] = useState(0);
  const ativo = p.impressao === 'windows';
  const { destinos } = mapa;
  const configurados = idsSetores.filter(k => destinos[k]);
  const valido = mapaValido(mapa) && configurados.every(k => filas.includes(destinos[k]?.fila ?? ''));

  async function conectar() {
    esperar(true);
    informar('Procurando impressoras instaladas…');
    try {
      const { filas: nomes, versao } = await consultarAgente();
      setVersao(versao);
      listar(nomes);
      if (!destinos.caixa.fila) {
        const fila = nomes.find(n => n.toLowerCase() === 'cupom') ?? (nomes.length === 1 ? nomes[0] : '') ?? '';
        definir({ ...mapa, destinos: { ...destinos, caixa: { ...destinos.caixa, fila } } });
      }
      informar(nomes.length ? 'Serviço conectado. Confira as filas antes de salvar.' : 'Nenhuma fila disponível. Confira o driver no Windows.');
    } catch {
      setVersao(0);
      listar([]);
      informar('Sem conexão. Confira o ícone do serviço perto do relógio e a permissão de rede local do navegador.');
    } finally { esperar(false); }
  }

  async function testar(id: Setor) {
    const d = destinos[id];
    if (!d) return;
    esperar(true);
    try {
      await enviarWindows(id === 'caixa' ? testeCaixa : teste, d.bobina, opcoes(mapa), { ...d, vias: 1 });
      informar('Uma via enviada para ' + d.fila + '. Confira o papel.');
    } catch { informar('Envio sem confirmação. Confira a fila antes de repetir.'); }
    finally { esperar(false); }
  }

  function mudarFila(id: Setor, fila: string) {
    const novos = { ...destinos };
    if (fila || id === 'caixa') novos[id] = { ...(destinos[id] ?? perfil(id === 'pizzaria' ? 'tomate' : 'celark')), fila };
    else novos[id] = undefined;
    definir({ destinos: novos, comandas: novos[mapa.comandas] ? mapa.comandas : 'caixa',
      manual: ((!fila && mapa.manual === id) || (fila && !destinos[id])) ? 'escolher' : mapa.manual });
    informar('Confira as opções e salve para ativar.');
  }

  return <section className="flex min-w-0 flex-col gap-4">
    <div>
      <strong>Qual aparelho vai imprimir?</strong>
      <p className="m-0 text-13 text-support">Escolha para ver as instruções. Os ajustes ficam salvos apenas neste aplicativo ou navegador.</p>
    </div>
    <div role="group" aria-label="Aparelho de impressão" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {([['windows', 'Caixa Windows', 'Celark e setores'], ['elgin', 'PDV Elgin', 'M10 Pro integrada'], ['tomate', 'Celular Android', 'Tomate Bluetooth']] as const).map(([id, nome, modelo]) =>
        <button type="button" key={id} aria-pressed={aba === id} onClick={() => abrir(id)}
          className={'min-w-0 cursor-pointer rounded-12 border p-3 text-left text-14 '+(aba === id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink')}>
          <strong className="block">{nome}</strong><span className="text-13">{modelo}</span>
        </button>)}
    </div>
    {aba !== 'windows' ? <PainelAndroid modelo={aba} android={android} /> : <>
    <strong>Impressão direta no Windows {ativo && '· Ativada'}</strong>
    {ativo && <span>Caixa: {p.windows?.fila} · Comandas: {p.windows?.cozinha}</span>}
    <p className="m-0 text-14 text-body">Para atualizar, encerre o agente anterior pelo ícone perto do relógio. Execute o instalador e clique em Conectar. Para Bluetooth, pareie a Tomate e instale a fila de impressão na porta COM Bluetooth do Windows. Use apenas térmicas ESC/POS.</p>
    <div className="flex flex-wrap items-center gap-3">
      <a href="/DoisCoracoes-Impressao.exe?v=2" download className="tap font-semibold underline">Baixar instalador para Windows</a>
      {siteOficial && <Button disabled={ocupado} onClick={conectar}>Conectar</Button>}
      {ativo && <Button variant="quiet" onClick={() => { mudarAparelho({ impressao: 'navegador' }); informar('Impressão pelo navegador ativada.'); }}>Usar navegador</Button>}
    </div>
    {!siteOficial && <p>Conecte o serviço pelo site oficial do restaurante.</p>}
    {versao === 1 && <strong className="text-14 text-warn-ink">Versão 1 conectada. Atualize para a versão 2 para usar Bluetooth ou rede.</strong>}
    {filas.length > 0 && <fieldset disabled={ocupado} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
      {idsSetores.map(id => {
        const d = destinos[id];
        return <section key={id} className="flex min-w-0 flex-col gap-3 rounded-12 border border-line p-3">
          <label className="font-semibold">{setores[id]}
            <select className={campo} value={d?.fila ?? ''} onChange={e => mudarFila(id, e.target.value)}>
              <option value="">{id === 'caixa' ? 'Escolha a fila principal' : 'Não utilizar'}</option>
              {d?.fila && !filas.includes(d.fila) && <option disabled value={d.fila}>{d.fila} · indisponível</option>}
              {filas.map(f => <option key={f}>{f}</option>)}
            </select>
          </label>
          {d?.fila && <>
            <PerfilTermico valor={d} mudar={v => {
              definir({ ...mapa, destinos: { ...destinos, [id]: { ...v, fila: d.fila } } });
              informar('Salve para aplicar os ajustes.');
            }} />
            <Button variant="quiet" disabled={!filas.includes(d.fila)} onClick={() => testar(id)}>Testar {setores[id]}</Button>
          </>}
        </section>;
      })}
      <label>Comandas automáticas<select className={campo} value={mapa.comandas} onChange={e => definir({ ...mapa, comandas: e.target.value as Setor })}>
        {configurados.map(id => <option key={id} value={id}>{setores[id]}</option>)}
      </select></label>
      <span className="text-13 text-support">A comanda completa vai para um setor. Contas e cupons automáticos vão para o caixa.</span>
      <label>Impressões manuais<select className={campo} value={mapa.manual} onChange={e => definir({ ...mapa, manual: e.target.value as MapaImpressao['manual'] })}>
        <option value="escolher">Perguntar onde imprimir</option>
        <option value="automatico">Seguir o destino do documento</option>
        {configurados.map(id => <option key={id} value={id}>Sempre em {setores[id]}</option>)}
      </select></label>
      <Button disabled={!valido} onClick={() => {
        mudarAparelho({ impressao: 'windows', windows: opcoes(mapa), bobina: destinos.caixa.bobina });
        informar('Impressão direta salva neste navegador.');
      }}>Salvar e ativar</Button>
    </fieldset>}
    <span role="status" className="text-14 font-semibold">{mensagem}</span>
    </>}
  </section>;
}

function PainelAndroid({ modelo, android }: { modelo: 'elgin' | 'tomate'; android: boolean }) {
  const p = usePreferenciasDoAparelho();
  const elgin = modelo === 'elgin';
  const nome = elgin ? 'Elgin M10 Pro' : 'Tomate MTI-773';
  const salvo = p.rawPerfis?.[modelo];
  const atual = perfilValido(salvo) ? salvo : perfil(modelo);
  const ativo = p.impressao === 'rawbt' && p.rawModelo === modelo;
  const salvar = (v: typeof atual) => mudarAparelho({ impressao: 'rawbt', rawModelo: modelo,
    rawPerfis: { ...p.rawPerfis, [modelo]: v }, bobina: v.bobina });
  return <section className="flex min-w-0 flex-col gap-3 rounded-12 border border-line p-3 text-14">
    <strong>{nome} · {elgin ? 'Impressora do PDV' : 'Impressora portátil dos garçons'}</strong>
    {!appAndroid && <>
      <p className="m-0">Abra esta página {elgin ? 'no PDV Elgin' : 'no celular Android do garçom'}. O mesmo aplicativo atende os dois modelos. A impressão direta está em teste.</p>
      {android && <a className="tap font-semibold underline" href="intent://abrir#Intent;scheme=doiscoracoes;package=com.doiscoracoes.app;end;">Abrir Dois Corações Teste</a>}
    </>}
    {!appAndroid && <a className="tap font-semibold underline" href="/DoisCoracoes-Android-0.5.apk" download>Baixar aplicativo Android · APK de teste 0.5</a>}
    <EscolherImpressoraApp />
    {appAndroid && <strong>Impressão direta · {navigator.userAgent.split('DoisCoracoesAndroid/')[1]?.split(' ')[0]}</strong>}
    <ol className="m-0 flex list-decimal flex-col gap-2 pl-5">
      {!appAndroid && <li>Instale o APK no Android, abra Dois Corações Teste e entre com seu usuário.</li>}
      {!elgin && <li>Ligue a Tomate e pareie a MTI-773 nas configurações Bluetooth do celular.</li>}
      <li>No aplicativo, abra Configurações → Impressão → {elgin ? 'PDV Elgin' : 'Celular Android'}.</li>
      <li>Em “Escolher impressora”, selecione {elgin ? 'Elgin M10 Pro integrada' : 'Tomate, permita o Bluetooth e selecione a MTI-773'}. Ative o perfil e teste uma comanda.</li>
    </ol>
    {!appAndroid && android && <p className="m-0 text-support">Neste navegador, os controles abaixo usam o RawBT. Para continuar por aqui, selecione a {nome} no RawBT. Para imprimir sem ele, abra o aplicativo instalado.</p>}
    {android && <>
      <span className="text-support">O perfil ajusta o papel e o texto. Confira o destino {appAndroid ? 'no aplicativo' : 'no RawBT'} antes de imprimir.</span>
      {!ativo ? <Button onClick={() => salvar(atual)}>Ativar perfil {nome}{!appAndroid && ' no RawBT'}</Button> : <>
        <strong>Perfil ativo · {nome}</strong>
        <Button variant="quiet" onClick={() => void imprimirHtml(teste, 'Teste Android')}>Testar comanda{!appAndroid && ' pelo RawBT'}</Button>
        <details><summary className="cursor-pointer font-semibold">Papel e texto · {atual.bobina} mm</summary>
          <div className="mt-3"><PerfilTermico fixo valor={atual} mudar={salvar} /></div>
        </details>
      </>}
    </>}
  </section>;
}
