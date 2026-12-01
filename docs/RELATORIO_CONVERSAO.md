# Relatório de conversão — Claude Design → React

Branch: `claude/modest-wright-q77gkr` · Data: 01/12/2026

## 1. Ponto de partida
- **Repositório vazio**, sem nenhum commit. Não havia código React para aproveitar.
- **Origem:** artefato do Claude Design "Dois Corações — Sistema de gestão", com **33 artboards** `.dc.html` (29 telas de sistema e 4 de referência: Arquitetura, Direção visual, Componentes, Formulários) e 1 imagem (logo PNG de 1,4 MB).
- Os artboards usam o runtime proprietário do Claude Design: estilos inline, `sc-for`/`sc-if` e classes `DCLogic` com estado e dados fictícios embutidos. Não rodam fora dele, então cada tela foi **reescrita** em React e TypeScript com os componentes do projeto, mantendo cores, medidas, textos e comportamentos.

## 2. O que foi feito

| Etapa | Resultado |
|-------|-----------|
| Estrutura | `frontend/` com Vite 8, React 19, TypeScript 6 estrito, Tailwind 4, React Router 8, ESLint, Vitest |
| Design system | Tokens da Direção visual em `@theme`; 14 componentes em `components/ui`; rota `/design-system` |
| Shell | Menu lateral (≥ 1280), trilho (768–1279) e barra inferior por perfil (< 768) |
| Telas | 29 telas + 4 cadastros em painel lateral + páginas "não encontrada" e "sem acesso"; 31 rotas |
| Regras | 11 módulos de domínio puro com 40 testes |
| Dados | 16 arquivos de mocks com os dados do design; 7 contratos de serviço com implementação em memória |
| Logo | WebP de 600 px (56 KB) + original preservado; favicon 64 px |
| Fontes | Figtree e Bricolage Grotesque locais (@fontsource) |
| Documentação | 5 documentos em `docs/` |

### Fluxos ligados entre telas (simulados, na mesma aba)
- Novo pedido → Quadro → Cozinha ("Pronto") → Quadro.
- Garçom adiciona itens na mesa → total do pedido → Receber pagamento → pedido concluído e mesa livre.
- Cardápio do cliente → pedido "Aguardando confirmação" no Quadro.
- Entregas: receber dinheiro do motoboy → movimento no Caixa; acerto pelo caixa → saída no Caixa.
- Compra com XML: parcelas marcadas → contas no Financeiro.
- Compra paga na hora → Caixa (dinheiro) ou Financeiro (Pix ou cartão).
- Financeiro ↔ Contas a pagar no celular (mesmo estoque).

## 3. Mudanças em relação ao design (documentadas)

Mantive o conceito visual. Estes são os acréscimos e ajustes:

| Mudança | Motivo |
|---------|--------|
| Um artboard por dispositivo virou uma rota responsiva | Pedido do proprietário |
| Toque mínimo de 44 px em telas de toque (filtros de 40 px viram 44); interruptores com área de toque invisível | O design pede 44 px; uso em Android e touch |
| Avisos honestos: "Demonstração: qualquer código entra, exceto 0000" no acesso; nota no perfil; mensagem "ainda não disponível no protótipo. Depende do backend" nas ações sem fluxo | Não simular sucesso nem segurança |
| Botão "Cozinha" no quadro; link "Receber pagamento" nos cartões de mesa; botão "Cadastrar cliente" em Clientes; link "Abrir o cardápio do cliente" no acesso; link "Ver design system" em Configurações | Chegar a telas que o design só liga por fora do menu |
| Sino de avisos abre os alertas do painel | O design o desenha sem destino |
| Diálogos de "Registrar vale" e "Registrar consumo" | Botões existem no design, diálogos não |
| Atendente entra em Mesas; caixa em Caixa; entregador em Minhas entregas | Painel por perfil só foi desenhado para os proprietários |
| "Usar outro endereço" desabilitado no cardápio | Depende de backend |
| Cadastro de funcionário não gera código de acesso | Seria segurança falsa |

## 4. Verificações executadas

| Verificação | Resultado |
|-------------|-----------|
| `npm install` | 0 vulnerabilidades |
| `npm run typecheck` (TS estrito) | **Passou** |
| `npm run lint` (ESLint strict) | **Passou** (0 erros, 0 avisos) |
| `npm run test` (Vitest) | **40 testes em 12 arquivos, todos passando** |
| `npm run build` | **Passou.** 34 arquivos JS (uma tela por pacote); inicial 397 KB (124 KB gzip); CSS 48 KB (10 KB gzip) |
| Varredura Playwright no `vite preview` (build de produção): 30 rotas × 1440/1024/768/390 px | **120/120:** sem rolagem horizontal, sem erro ou aviso de console, `<h1>` correto |
| Varredura no servidor de desenvolvimento (mesmas 120 combinações) | Sem rolagem horizontal e sem erros |
| Alvos de toque no Pixel 7 emulado (10 telas mais densas) | **0** abaixo de 44 px |
| 19 fluxos de ponta a ponta (acesso, mesa, novo pedido, desfazer, pagamento, caixa, financeiro, duplicidade, bloqueio por perfil, cardápio, CSV) | **19/19 passaram** |
| Comparação visual com os artboards | Por inspeção de capturas em 1440, 768 e 390 px de cada tela. Não houve comparação automática pixel a pixel |

Os scripts Playwright usados ficaram fora do repositório, porque adicionar Playwright Test como dependência precisava de aprovação (PENDÊNCIAS, decisão 12). A decisão foi aprovada depois e os fluxos viraram testes no repositório (seção 8).

## 5. Limitações

- **Sem backend:** todos os dados são fictícios e tudo o que é salvo se perde ao recarregar.
- **Sem segurança:** acesso e permissões são simulados.
- **Navegadores:** só Chromium foi testado. Firefox, Safari e WebView Android não foram testados.
- **Dispositivos:** emulados por viewport. Nenhum tablet Android, celular ou monitor touch real.
- **Datas fixas** no sábado 28/11/2026, 20h40, como no design.
- **Divergências do design** (D-01 a D-13 na AUDITORIA) aguardam o Documento Mestre.
- O artboard de Formulários pede "painel lateral"; no celular ele abre em tela cheia.

## 6. Como rodar

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Em `/entrar`, toque em uma pessoa e digite qualquer código de 4 números (exceto `0000`). Perfis úteis: **Valdeci** (proprietário, vê tudo), **Rafael** (caixa), **Paulo** (garçom), **Marcos** (entregador). O cardápio do cliente fica em `/cardapio`, sem login.

## 7. Commits nesta etapa
1. Estrutura, tokens, componentes, shell responsivo, acesso e painel.
2. Pedidos, novo pedido, pagamento, histórico, cozinha, mesas, caixa, entregas e entregador.
3. Financeiro, contas, cadastros, compra com XML, fornecedores, estoque e funcionários.
4. Cardápio do cliente, produtos, promoções, clientes, permissões, relatórios, configurações e design system.
5. Verificação: toque de 44 px, carregamento por tela, ajustes de acessibilidade e documentação.

## 8. Etapas posteriores à conversão

Este relatório descreve a conversão. As etapas seguintes estão na branch `contratos-servicos`:

| Etapa | O que mudou | Onde está o detalhe |
|-------|-------------|---------------------|
| Contratos do A-04 (commit `4b97535`) | 8 contratos novos: produtos, promoções, clientes, funcionários, fornecedores, permissões, relatórios e configurações | AUDITORIA, seção 6 |
| Auditoria, revisão 2 (commit `3089268`) | Base atualizada e novo achado A-13 | AUDITORIA, seção 6 |
| Contratos do A-13 (commit `d055cc4`) | 3 contratos novos (catálogo, cardápio, compras) e 5 ampliados (auth, caixa, entregas, financeiro, pedidos). Nenhuma tela lê os mocks direto | AUDITORIA, seção 7; ARQUITETURA 3.3 e 3.4.1 |
| Testes de ponta a ponta | Playwright Test 1.64.1 e 149 testes em `frontend/e2e`: os fluxos da conversão e da revisão 3, a varredura de 30 rotas × 4 larguras e os alvos de toque no Pixel 7 | ARQUITETURA 5.1; AUDITORIA, A-11 e seção 7.3 |

Com isso, os números da seção 2 mudaram: são 18 contratos de serviço (eram 7) e 17 arquivos de mocks (eram 16, com `configuracoes.ts`). O pacote inicial passou de 397 KB para 416 KB (131 KB gzip), porque os mocks saíram do pacote de cada tela e foram para o inicial. O detalhe está na AUDITORIA, achado A-09.
