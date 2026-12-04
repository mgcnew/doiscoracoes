/**
 * CLI-004: endereço pelo CEP. Consulta o ViaCEP e, se ele falhar, o BrasilAPI; as respostas ficam
 * guardadas na memória do servidor (CEP quase nunca muda). Sem resposta, a pessoa digita os campos.
 */

export interface EnderecoDoCep {
  cep: string;
  /** Vazio em cidade de CEP único: a pessoa digita a rua. */
  rua: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export type BuscaCep = (cep: string) => Promise<EnderecoDoCep | null>;

const TEMPO = 6000;

async function viaCep(cep: string, fetcher: typeof fetch): Promise<EnderecoDoCep | null> {
  const res = await fetcher(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(TEMPO) });
  if (!res.ok) throw new Error(`ViaCEP respondeu ${res.status}`);
  const j = (await res.json()) as { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
  if (j.erro) return null;
  return { cep, rua: j.logradouro ?? '', bairro: j.bairro ?? '', cidade: j.localidade ?? '', uf: j.uf ?? '' };
}

async function brasilApi(cep: string, fetcher: typeof fetch): Promise<EnderecoDoCep | null> {
  const res = await fetcher(`https://brasilapi.com.br/api/cep/v1/${cep}`, { signal: AbortSignal.timeout(TEMPO) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`BrasilAPI respondeu ${res.status}`);
  const j = (await res.json()) as { street?: string; neighborhood?: string; city?: string; state?: string };
  return { cep, rua: j.street ?? '', bairro: j.neighborhood ?? '', cidade: j.city ?? '', uf: j.state ?? '' };
}

/** Busca com reserva: CEP inexistente devolve null; os dois fora do ar, erro. */
export function buscaCep(fetcher: typeof fetch = fetch): BuscaCep {
  const guardados = new Map<string, EnderecoDoCep | null>();
  return async (entrada) => {
    const cep = entrada.replace(/\D/g, '');
    if (cep.length !== 8) return null;
    if (guardados.has(cep)) return guardados.get(cep) ?? null;
    let achado: EnderecoDoCep | null;
    try {
      achado = await viaCep(cep, fetcher);
    } catch {
      // A reserva às vezes não conhece um CEP que existe: a resposta dela não fica guardada.
      return brasilApi(cep, fetcher);
    }
    if (guardados.size > 2000) guardados.clear();
    guardados.set(cep, achado);
    return achado;
  };
}
