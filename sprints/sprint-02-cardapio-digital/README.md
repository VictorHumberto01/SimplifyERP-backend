# Sprint 02 — Cardápio Digital

**Objetivo**: um cliente escaneia o QR Code da mesa, monta um pedido, e esse pedido aparece em tempo real no painel da loja — cumprindo a meta de time-to-value de cadastrar cardápio e tirar pedidos em menos de 30 minutos.

Módulo de domínio: **Cardápio Digital** (ver [`../../docs/domain-model.md`](../../docs/domain-model.md)).

## Tarefas

| Tarefa | Descrição | Status |
|---|---|---|
| [`task-01-cadastro-cardapio`](./task-01-cadastro-cardapio.md) | Dono cadastra e publica o cardápio (itens, preços) | Concluída |
| [`task-02-acesso-via-qrcode`](./task-02-acesso-via-qrcode.md) | Página pública de cardápio acessada via QR Code por mesa | Concluída |
| [`task-03-envio-pedido`](./task-03-envio-pedido.md) | Cliente monta e envia o pedido pelo celular | Concluída |
| [`task-04-painel-pedidos-tempo-real`](./task-04-painel-pedidos-tempo-real.md) | Painel interno mostra pedidos assim que chegam | Concluída |

## O que foi entregue (resumo)

- Módulo `src/modules/digital-menu` (Menu/MenuItem, Table + QrCodeToken, Order/OrderItem, KitchenSettings),
  isolado do Core: só conversa com ele pelo contrato `src/modules/core/contracts` (`CoreGateway`, `IRequester`).
- Painel da cozinha em **kanban** (Novos → Em preparo → Prontos), com tempo real via SSE + Redis pub/sub,
  som de pedido novo, alertas de atenção/atraso com tempos configuráveis pelo dono e botão de mute por aparelho.
- Página pública `/m/[token]` (sem login): cardápio, carrinho, envio e acompanhamento do pedido.
- Fora do escopo original, mas necessário para operar: estações de trabalho e usuários por estação
  (`/v1/establishment/workstations`), papel `consultant` com liberação de módulos por cliente, guard `requireModule` e renovação automática da sessão no front
  (refresh token em cookie httpOnly — antes a sessão caía a cada 15 min).
- Cortes: sem foto de item, sem multi-estabelecimento, sem reordenação de itens por arrastar no cardápio.
