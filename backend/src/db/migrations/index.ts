import type { Migration } from 'kysely/migration';
import * as m0001 from './0001_fundacao.ts';
import * as m0002 from './0002_pessoas.ts';
import * as m0003 from './0003_sessao.ts';
import * as m0004 from './0004_catalogo.ts';
import * as m0005 from './0005_pedidos.ts';
import * as m0006 from './0006_alteracoes_pedido.ts';
import * as m0007 from './0007_caixa.ts';
import * as m0008 from './0008_pagamentos.ts';
import * as m0009 from './0009_entregas.ts';
import * as m0010 from './0010_financeiro.ts';
import * as m0011 from './0011_maquininha_repasses.ts';
import * as m0012 from './0012_compras_estoque.ts';
import * as m0013 from './0013_clientes_cardapio.ts';
import * as m0014 from './0014_integracoes.ts';
import * as m0015 from './0015_relatorios.ts';
import * as m0016 from './0016_acesso_rede.ts';
import * as m0017 from './0017_banco_da_conta.ts';
import * as m0018 from './0018_funcionarios.ts';
import * as m0019 from './0019_indices.ts';
import * as m0020 from './0020_bandeira_vale.ts';
import * as m0021 from './0021_fundo_entregador.ts';
import * as m0022 from './0022_estoque_venda.ts';
import * as m0023 from './0023_venda_por_peso.ts';
import * as m0024 from './0024_alteracao_pedido.ts';
import * as m0025 from './0025_fotos.ts';
import * as m0026 from './0026_cliente_bloqueado.ts';
import * as m0027 from './0027_contagem_cega.ts';
import * as m0028 from './0028_mesa_qr.ts';
import * as m0029 from './0029_desconto_conta.ts';
import * as m0030 from './0030_salario_com_desconto.ts';
import * as m0031 from './0031_nova_tentativa.ts';
import * as m0032 from './0032_vai_cozinha.ts';
import * as m0033 from './0033_conta_pedida.ts';
import * as m0034 from './0034_push.ts';
import * as m0035 from './0035_promocao_divulgacao.ts';
import * as m0036 from './0036_numero_e_borda_padrao.ts';
import * as m0037 from './0037_aviso_oculto.ts';
import * as m0038 from './0038_cupom_na_fila.ts';
import * as m0039 from './0039_tamanhos_por_categoria.ts';
import * as m0040 from './0040_telefone_normalizado.ts';
import * as m0041 from './0041_indice_auditoria.ts';
import * as m0042 from './0042_whatsapp_saudacao.ts';
import * as m0043 from './0043_whatsapp_mensagens.ts';
import * as m0045 from './0045_sabores.ts';
import * as m0046 from './0046_dias_venda_produto.ts';
import * as m0051 from './0051_escala_trabalho.ts';
import * as m0050 from './0050_diaria_noite.ts';
import * as m0049 from './0049_diaria_entregador.ts';
import * as m0048 from './0048_canais_variacao.ts';
import * as m0047 from './0047_escala_pessoa.ts';
import * as m0044 from './0044_whatsapp_parar_e_resumo.ts';

/** Lista explícita, em ordem. Uma migração nova entra aqui com o próximo número. */
export const migrations: Record<string, Migration> = {
  '0001_fundacao': m0001,
  '0002_pessoas': m0002,
  '0003_sessao': m0003,
  '0004_catalogo': m0004,
  '0005_pedidos': m0005,
  '0006_alteracoes_pedido': m0006,
  '0007_caixa': m0007,
  '0008_pagamentos': m0008,
  '0009_entregas': m0009,
  '0010_financeiro': m0010,
  '0011_maquininha_repasses': m0011,
  '0012_compras_estoque': m0012,
  '0013_clientes_cardapio': m0013,
  '0014_integracoes': m0014,
  '0015_relatorios': m0015,
  '0016_acesso_rede': m0016,
  '0017_banco_da_conta': m0017,
  '0018_funcionarios': m0018,
  '0019_indices': m0019,
  '0020_bandeira_vale': m0020,
  '0021_fundo_entregador': m0021,
  '0022_estoque_venda': m0022,
  '0023_venda_por_peso': m0023,
  '0024_alteracao_pedido': m0024,
  '0025_fotos': m0025,
  '0026_cliente_bloqueado': m0026,
  '0027_contagem_cega': m0027,
  '0028_mesa_qr': m0028,
  '0029_desconto_conta': m0029,
  '0030_salario_com_desconto': m0030,
  '0031_nova_tentativa': m0031,
  '0032_vai_cozinha': m0032,
  '0033_conta_pedida': m0033,
  '0034_push': m0034,
  '0035_promocao_divulgacao': m0035,
  '0036_numero_e_borda_padrao': m0036,
  '0037_aviso_oculto': m0037,
  '0038_cupom_na_fila': m0038,
  '0039_tamanhos_por_categoria': m0039,
  '0040_telefone_normalizado': m0040,
  '0041_indice_auditoria': m0041,
  '0042_whatsapp_saudacao': m0042,
  '0043_whatsapp_mensagens': m0043,
  '0044_whatsapp_parar_e_resumo': m0044,
  '0045_sabores': m0045,
  '0046_dias_venda_produto': m0046,
  '0047_escala_pessoa': m0047,
  '0048_canais_variacao': m0048,
  '0049_diaria_entregador': m0049,
  '0050_diaria_noite': m0050,
  '0051_escala_trabalho': m0051,
};
