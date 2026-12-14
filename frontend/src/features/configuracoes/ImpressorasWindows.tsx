import { useState } from 'react';
import { Button, Switch } from '@/components/ui';
import { mudarAparelho, usePreferenciasDoAparelho, type Bobina } from '@/lib/aparelho';
import { enviarWindows, filasWindows, siteOficial } from '@/lib/windows';
import { comandaHtml } from '@/domain/impressao';

const campo = 'rounded-12 border border-line bg-surface p-3 text-14 w-full';

export function ImpressorasWindows() {
  const p = usePreferenciasDoAparelho();
  const [op, definir] = useState(p.windows ?? { fila: '', cozinha: '', corte: true, vias: 1 });
  const [bobina, largura] = useState(p.bobina);
  const [filas, listar] = useState<string[]>([]);
  const [mensagem, informar] = useState('');
  const [ocupado, esperar] = useState(false);
  const ativo = p.impressao === 'windows';

  async function conectar() {
    esperar(true);
    informar('Procurando impressoras USB…');
    try {
      const nomes = await filasWindows();
      listar(nomes);
      const padrao = nomes.find(n => n.toLowerCase() === 'cupom') ?? nomes[0] ?? '';
      definir({ ...op, fila: nomes.includes(op.fila) ? op.fila : padrao, cozinha: nomes.includes(op.cozinha) ? op.cozinha : padrao });
      informar(nomes.length ? 'Serviço conectado. Confira as filas antes de salvar.' : 'Serviço conectado. Ligue a impressora USB e confira o driver no Windows.');
    } catch {
      listar([]);
      informar('Sem conexão. Confira o ícone do serviço perto do relógio e a permissão de rede local do navegador.');
    } finally { esperar(false); }
  }

  async function teste(cozinha: boolean) {
    esperar(true);
    try {
      const html = cozinha ? comandaHtml('novo', {
        numero: 0, onde: 'Teste', hora: '', cliente: null, aviso: 'TESTE - NÃO PREPARAR',
        itens: [{ quantidade: 1, descricao: 'Pizza portuguesa', observacao: 'Sem cebola' },
          { quantidade: 2, descricao: 'Pizza de calabresa', observacao: null }], observacao: null,
      }) : '<h1>Dois Corações</h1><hr><div class="centro">TESTE DO CAIXA</div><div class="linha"><span>Total</span><span>R$ 0,00</span></div><hr>';
      await enviarWindows(html, bobina, { ...op, vias: 1 });
      informar('Uma via enviada para ' + (cozinha ? op.cozinha : op.fila) + '. Confira o papel.');
    } catch { informar('Envio sem confirmação. Confira a fila antes de repetir.'); }
    finally { esperar(false); }
  }

  return <section className="flex flex-col gap-3">
    <strong>Impressão direta no Windows {ativo && '· Ativada'}</strong>
    {ativo && <span>Caixa: {p.windows?.fila} · Cozinha: {p.windows?.cozinha} · {p.bobina} mm</span>}
    <p className="m-0 text-14 text-body">Baixe e execute o instalador uma vez por computador. Confirme o início com o Windows. Depois, clique em Conectar e permita o acesso à rede local se o navegador solicitar.</p>
    <div className="flex flex-wrap items-center gap-3">
      <a href="/DoisCoracoes-Impressao.exe" download className="tap font-semibold underline">Baixar instalador para Windows</a>
      {siteOficial && <Button disabled={ocupado} onClick={conectar}>Conectar</Button>}
      {ativo && <Button variant="quiet" onClick={() => { mudarAparelho({ impressao: 'navegador' }); informar('Impressão pelo navegador ativada.'); }}>Usar navegador</Button>}
    </div>
    {!siteOficial && <p>Conecte o serviço pelo site oficial do restaurante. No servidor de desenvolvimento, use Celark USB em Este aparelho.</p>}
    <span role="status" className="text-14 font-semibold">{mensagem}</span>
    {filas.length > 0 && <fieldset disabled={ocupado} className="m-0 flex flex-col gap-3 border-0 p-0">
      <div className="grid gap-3 sm:grid-cols-2">
        {(['cozinha', 'fila'] as const).map(k => <label key={k}>{k === 'fila' ? 'Caixa e delivery' : 'Cozinha'}
          <select className={campo} value={op[k]} onChange={e => definir({ ...op, [k]: e.target.value })}>
            {filas.map(f => <option key={f}>{f}</option>)}
          </select>
        </label>)}
        <label>Bobina<select className={campo} value={bobina} onChange={e => largura(e.target.value as Bobina)}>
          <option value="80">80 mm</option><option value="58">58 mm</option>
        </select></label>
        <label>Vias por impressão<select className={campo} value={op.vias} onChange={e => definir({ ...op, vias: Number(e.target.value) })}>
          {[1,2,3].map(n => <option key={n}>{n}</option>)}
        </select></label>
      </div>
      <div className="flex justify-between">Corte automático<Switch label="Corte automático" checked={op.corte} onChange={corte => definir({ ...op, corte })} /></div>
      <div className="flex flex-wrap gap-2">
        <Button variant="quiet" onClick={() => teste(true)}>Testar cozinha</Button>
        <Button variant="quiet" onClick={() => teste(false)}>Testar caixa</Button>
        <Button onClick={() => {
          mudarAparelho({ impressao: 'windows', windows: op, bobina });
          informar('Impressão direta salva neste navegador.');
        }}>Salvar e ativar</Button>
      </div>
    </fieldset>}
  </section>;
}
