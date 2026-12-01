# Sprint 03 — PDV (Frente de Caixa)

**Objetivo**: o operador do balcão consegue abrir uma comanda, lançar itens, aplicar desconto e fechar o pagamento — inclusive comandas originadas de pedidos do Cardápio Digital.

Módulo de domínio: **PDV** (ver [`../../docs/domain-model.md`](../../docs/domain-model.md)).

## Tarefas

| Tarefa | Descrição | Status |
|---|---|---|
| [`task-01-abertura-comanda`](./task-01-abertura-comanda.md) | Abrir comanda manualmente ou a partir de um pedido do Cardápio Digital | Concluída |
| [`task-02-lancamento-itens-desconto`](./task-02-lancamento-itens-desconto.md) | Lançar itens extras e aplicar desconto na comanda | Concluída |
| [`task-03-fechamento-pagamento`](./task-03-fechamento-pagamento.md) | Registrar pagamento e fechar a comanda | Concluída |

## O que foi entregue (resumo)

- Módulo `src/modules/pos`. No código a entidade se chama `Tab`, mas na interface e nas mensagens ela é uma
  **venda** — o PDV é agnóstico de segmento (num restaurante, a venda da mesa é a "comanda").
- Venda aberta manualmente ou automaticamente pelo pedido da mesa (`OrderPlaced` do Cardápio Digital → venda da
  mesa, sem duplicar se o evento se repetir).
- Itens do catálogo ou avulsos; o mesmo produto lançado de novo soma na linha (como bipar duas vezes).
- Desconto em % (pontos-base) ou R$; pagamento dividido (dinheiro com troco, crédito, débito, Pix, vale, outro);
  estorno de pagamento; a venda só finaliza quando quitada; cancelar é só do dono. Mudanças que deixariam o
  total abaixo do já pago são recusadas e desfeitas.
- Resumo do dia (total, ticket médio, por forma de pagamento, troco) e atualização ao vivo (SSE `pos:{estab}`).
- **Catálogo agnóstico** (`SaleCatalog`): Estoque ativo → produtos com código de barras/saldo; Cardápio Digital
  ativo → itens do cardápio; nenhum → só itens avulsos (caixa simples).
- **Estoque v1** (`src/modules/inventory`, antecipado da Fase 2): produtos, entradas/acertos e baixa automática
  ao finalizar a venda (`TabClosed`, idempotente; vender sem saldo é permitido e o saldo fica negativo).
- Telas: área `/dashboard/pdv` (Caixa, Resumo do dia), `/dashboard/estoque` e ambos no terminal da estação.
- Cortes: sem emissão fiscal (Fase 4), sem ficha técnica/curva ABC (Fase 2), sem taxa de serviço, quantidades
  só inteiras (venda por peso fica para depois).

### Vários terminais de PDV e cancelamento autorizado (adicionado depois)

- Cada venda pertence ao terminal (estação) que a abriu (`Tab.workstationId`). Um terminal só vê e mexe nas
  próprias vendas; a venda da mesa nasce **compartilhada** e passa a ser do caixa que receber o pagamento ou
  finalizar. O painel do admin vê todas, com o nome do caixa.
- Resumo do dia: no terminal, só aquele caixa; no painel, total geral + quebra por caixa (`byWorkstation`).
- Cancelar venda: o admin no painel cancela direto; no terminal exige o **PIN de administrador** (autorização de
  supervisor), registrado em nome de quem autorizou. O admin define o PIN em Estações e operadores; ele não abre
  sessão em estação e nunca coincide com o PIN de um operador. Tentativas limitadas (rate limit).
