# AGENTS.md — SimplifyERP Backend

Contexto rápido para qualquer agente (ou humano) que for mexer neste repositório.

## O que é o SimplifyERP

Sistema de gestão para pequenos negócios de qualquer segmento (mercados, lojas, restaurantes, cafés...) que substitui caderno de estoque +
app de vendas + planilha financeira por um hub único. Módulos ligam/desligam conforme o negócio cresce —
o cliente só paga pela complexidade que usa. Visão de produto completa em [`docs/`](./docs), especialmente
[`docs/modules.md`](./docs/modules.md) e [`docs/roadmap.md`](./docs/roadmap.md).

**Modelo de distribuição atual (importante):** por enquanto o app é entregue como uma consultoria — não
existe cadastro público self-service. Só a equipe da Simplify (`super_admin` ou `consultant`) cria um novo
tenant (com seu dono), via `POST /v1/signup` autenticado. Ver `src/modules/core/services/tenant/signup-service.ts`.
Isso pode mudar no futuro (self-service real), mas hoje é a regra.

**Papéis (`AccountRole`):**
- `super_admin` (Simplify) — tudo; é o único que cria consultores (`POST /v1/admin/consultants`).
- `consultant` (Simplify) — cria clientes e **libera** módulos do plano de qualquer tenant
  (`PUT /v1/admin/tenants/:tenantId/modules/:module`). Sem tenant próprio.
- `owner` (admin do restaurante) — **liga/desliga** os módulos liberados, cria **estações de trabalho**, pareia
  os computadores e cadastra **operadores**; configura cardápio/mesas/alertas.
- `operator` — não tem e-mail/senha (o login do painel o recusa): entra com **PIN** num computador pareado,
  nas estações em que foi autorizado. O e-mail dele é um identificador interno `@terminal.invalid`.

**Módulos em dois níveis:** `EnabledModule.allowed` (liberado pelo consultor) e `enabled` (ligado pelo dono).
Um módulo só funciona se os dois forem verdadeiros (`active`). **Estação de trabalho** (`Workstation`, no Core)
= um computador do restaurante (Cozinha, Caixa 1…) que carrega um ou mais módulos — conceito reutilizável
por qualquer módulo de negócio, modelado como os PDVs de mercado (Square/Toast/Odoo):
- **Pareamento:** o dono gera um código (`POST /v1/establishment/workstations/:id/pairing-code`, 48h, uso único);
  o computador troca o código por um token de dispositivo (`POST /v1/terminal/pair`, header `x-device-token`
  depois disso). Gerar/usar um código novo desconecta o computador anterior.
- **PIN:** `POST /v1/terminal/session` com o token do dispositivo + PIN (HMAC, único por tenant) abre uma sessão
  normal cujo JWT carrega o claim `wsid` (a estação). `requireModule` exige, para operadores, estação ainda
  pareada, operador autorizado nela e módulo carregado por ela.
- **Vários terminais:** módulos podem isolar dados por estação usando `IRequester.workstationId` (vem do claim
  `wsid`; null no painel). O PDV faz isso: cada venda é do terminal que a abriu.
- **PIN de administrador:** o dono também pode ter PIN (mesmo espaço de PINs dos operadores), que não abre sessão
  em estação e serve para autorizar ações sensíveis no terminal (`CoreGateway.verifyAdminPin`), ex. cancelar venda,
  estornar pagamento e sangria (`pos/services/authorize-sensitive.ts`).

## Arquitetura

Monolito Modular com DDD como design de código — ver [`docs/architecture.md`](./docs/architecture.md) e
[`docs/domain-model.md`](./docs/domain-model.md) para o racional completo. Na prática, cada módulo de negócio
vive em `src/modules/<nome>/` e segue esta convenção interna (não é exatamente `domain/application/infrastructure/interface`
como os docs idealizam — é isto aqui, que é o padrão real do código):

```
src/modules/<modulo>/
  entities/                 # Aggregates/Entities + entities/value-objects/
  events/                   # Domain events do módulo
  repositories/             # Interfaces (ex. ITenantRepository)
  persistence/prisma/       # Implementação Prisma dos repositórios + mappers
  use-cases/                # Regra de negócio pura, uma classe por caso de uso
  services/                 # Orquestração (chama use-cases, dispara eventos, valida permissão)
  dtos/                     # Shapes de entrada/saída
  http/
    controllers/            # Lê req, chama service, formata resposta
    routes/                 # Registra rotas Fastify + preHandlers (authenticate, httpValidate)
    validations/            # Schemas yup
    presenters/             # Entidade de domínio -> JSON de resposta
  tests/                    # Factories + repositórios in-memory pra teste unitário
  container.ts              # Registro de DI (tsyringe) do módulo
```

Módulos existentes:
- `src/modules/core` — auth, Tenant, Establishment, EnabledModule, estações e operadores (bounded context "Core").
- `src/modules/digital-menu` — cardápio, mesas/QR Code, pedidos da mesa e kanban da cozinha.
- `src/modules/pos` — PDV: vendas (entidade `Tab`; "comanda" num restaurante), itens, desconto, pagamentos,
  caixa por terminal (`CashSession`: fundo de troco, suprimento, sangria, fechamento às cegas — todo pagamento
  exige caixa aberto) e faturamento do dia com CMV e "fechar o dia" (`DailyClosing`).
- `src/modules/inventory` — Estoque: produtos (SKU/código de barras, marca, fornecedor), fornecedores, compras
  com custo médio ponderado, perdas/consumo interno, kardex, inventário (contagem) e relatórios (posição
  valorizada, ABC, reposição, parados).

**O ERP é agnóstico de segmento:** o tipo de negócio é a combinação de módulos ativos (PDV + Estoque = mercado;
PDV + Estoque + Cardápio Digital = restaurante...). Nada no código nem nos textos deve assumir restaurante. O PDV,
por exemplo, monta o catálogo pelos módulos ativos (`SaleCatalog`): produtos do Estoque e/ou itens do cardápio,
ou só itens avulsos quando nenhum dos dois está ativo.

Módulos são isolados — comunicação só via contratos explícitos (`<modulo>/contracts/`) ou domain events, nunca
acessando o domínio um do outro. Contratos atuais: `core/contracts` (`CoreGateway`, `toRequester`),
`digital-menu/contracts/menu-catalog-gateway`, `inventory/contracts/product-catalog-gateway`. Eventos de
integração: `OrderPlaced` (pedido da mesa → venda da mesa no PDV) e `TabClosed` (venda finalizada → baixa no
Estoque com o custo médio do momento, que vira o CMV do faturamento via `ProductCatalogGateway.costOfSales`);
os handlers são registrados em `src/infra/http/main.ts`.

**Padrões que valem a pena conhecer antes de mexer:**
- Autorização por role é feita na camada de **service**, não em middleware: `requester.role.hasPermission(AccountRole.SUPER_ADMIN)` → `throw new ForbiddenError(...)`. Não existe guard de rota por role — `authenticate` (`src/infra/http/middlewares/authenticate.ts`) só verifica o JWT e popula `req.account`.
- Transações usam `IUnitOfWork.runInTransaction(work)` (`src/infra/database/prisma/unit-of-work/`). Repositórios que precisam participar de uma transação aceitam um `tx?` opcional por chamada (`save(entity, tx)`), com fallback pro client Prisma default.
- `errorResponseBuilder` de rotas com rate limit (`@fastify/rate-limit`) precisa devolver `{ statusCode, message }` — devolver só `{ error: "..." }` sem `statusCode` faz a resposta virar 500 em vez de 429 (bug real que já existiu aqui, ver `signup-routes.ts`/`auth-routes.ts`).
- Rotas de um módulo de negócio usam `requireModule(ModuleKey.X)` (`src/infra/http/middlewares/require-module.ts`)
  depois de `authenticate`: módulo inativo no tenant, ou fora da estação do operador → 403. Rotas públicas
  checam o módulo no service (`CoreGateway.isModuleEnabled`).
- Tempo real: `IRealtimeBroker` (Redis pub/sub, `src/infra/realtime/`) + SSE. O kanban da cozinha recebe só
  avisos (`kitchen:{establishmentId}`) e recarrega o board pelo GET — o GET é sempre a fonte da verdade.
- Erros de domínio (`BadRequestError`, `DuplicateResourceError`, `ForbiddenError`, `ResourceNotFoundError`, `UnauthorizedError`, em `src/core/errors/`) são mapeados pro HTTP certo em `src/infra/http/app.ts` via `fastifyErrorHandler`.

## Stack

TypeScript, Fastify, Prisma (PostgreSQL), Redis, BullMQ, tsyringe (DI), Vitest. Detalhes e variáveis de
ambiente no [`README.md`](./README.md).

## Como as sprints estão organizadas

Todo o planejamento de execução vive em [`sprints/`](./sprints), documentado mesmo estando no repo backend
(as tarefas cruzam backend + frontend). Ver [`sprints/README.md`](./sprints/README.md) pro template e convenção
completos. Resumo:

- Uma pasta por sprint (`sprints/sprint-NN-nome/`), com um `README.md` (objetivo + lista de tarefas) e um
  arquivo por tarefa (`task-NN-nome.md`).
- Cada tarefa tem checklist separado de **Backend** e **Frontend** (toda tarefa entrega algo ponta a ponta,
  não uma camada isolada) e uma seção **Definition of Done**.
- Sprints concluídas guardam nos arquivos de task o que foi de fato feito, incluindo decisões tomadas no
  caminho e cortes de escopo explícitos — leia a task antes de assumir que algo não existe.

Status atual: Sprints **00 (Fundação)**, **01 (Core)**, **02 (Cardápio Digital)**, **03 (PDV)** e **05 (Estoque
profissional + caixa e faturamento do PDV)** concluídas, e parte da **Sprint 04** (consultores, estações e operadores). Ver [`sprints/README.md`](./sprints/README.md) pra tabela
de status atualizada.

## Testes

Vitest, com repositórios in-memory por módulo (`src/modules/<modulo>/tests/in-memory-*.ts`) — não precisa de
Postgres/Redis rodando pra rodar `npm test`. Specs ficam ao lado do arquivo testado (`*.spec.ts`), não numa
pasta separada. `src/tests/setup-unit.ts` já popula todas as env vars necessárias pro ambiente de teste.
