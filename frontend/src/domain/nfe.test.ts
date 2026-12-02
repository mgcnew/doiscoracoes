import { describe, expect, it } from 'vitest';
import { NfeInvalida, itensQueSomam, lerNfe } from './nfe';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe31261112345678000190550010000049071000004907" versao="4.00">
<ide><nNF>4907</nNF><dhEmi>2026-11-28T15:40:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000190</CNPJ><xNome>DISTRIBUIDORA SERRA BEBIDAS LTDA</xNome><xFant>Serra Bebidas</xFant></emit>
<det nItem="1"><prod><cProd>01</cProd><cEAN>7894900011517</cEAN><xProd>REFRIG COLA 2L FD6</xProd><uCom>FD</uCom><qCom>8.0000</qCom><vUnCom>43.20</vUnCom><vProd>345.60</vProd></prod></det>
<det nItem="2"><prod><cProd>02</cProd><cEAN>SEM GTIN</cEAN><xProd>CERVEJA 600ML &amp; CIA</xProd><uCom>UN</uCom><qCom>96</qCom><vProd>614.40</vProd><vDesc>14.40</vDesc></prod></det>
<total><ICMSTot><vNF>950.00</vNF></ICMSTot></total>
<cobr><dup><nDup>001</nDup><dVenc>2026-12-14</dVenc><vDup>475.00</vDup></dup><dup><nDup>002</nDup><dVenc>2026-12-28</dVenc><vDup>475.00</vDup></dup></cobr>
</infNFe></NFe></nfeProc>`;

describe('XML da NF-e', () => {
  it('lê chave, número, emitente, itens e duplicatas', () => {
    const n = lerNfe(XML);
    expect(n).toMatchObject({ chave: '31261112345678000190550010000049071000004907', numero: '4907', emitidaEm: '2026-11-28', total: 95000 });
    expect(n.fornecedor).toEqual({ nome: 'Serra Bebidas', documento: '12345678000190' });
    expect(n.itens).toEqual([
      { descricao: 'REFRIG COLA 2L FD6', unidade: 'FD', quantidade: 8000, total: 34560, ean: '7894900011517' },
      { descricao: 'CERVEJA 600ML & CIA', unidade: 'UN', quantidade: 96000, total: 60000, ean: null },
    ]);
    expect(n.parcelas).toEqual([
      { valor: 47500, vencimento: '2026-12-14' },
      { valor: 47500, vencimento: '2026-12-28' },
    ]);
  });

  it('a diferença entre itens e parcelas vai para o último item', () => {
    const itens = itensQueSomam(lerNfe(XML));
    expect(itens.reduce((t, i) => t + i.total, 0)).toBe(95000);
    expect(itens[1]!.total).toBe(60440);
  });

  it('arquivo que não é NF-e é recusado', () => {
    expect(() => lerNfe('<html></html>')).toThrow(NfeInvalida);
  });
});
