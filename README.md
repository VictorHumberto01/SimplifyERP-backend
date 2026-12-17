# SimplifyERP — Backend

> Tecnologia escalável, integrada e sem custos abusivos para impulsionar pequenos negócios.

O SimplifyERP é um sistema de gestão que atua como **hub centralizador** da operação de pequenos negócios de qualquer segmento (mercados, lojas, restaurantes, cafés...) — eliminando a necessidade de usar múltiplas ferramentas desconexas (app de vendas, caderno de estoque, planilha financeira).

Este repositório contém a **API backend**: o Core do sistema e todos os módulos de negócio. A interface fica no [SimplifyERP-frontend](https://github.com/VictorHumberto01/SimplifyERP-frontend).

**Quer só rodar o projeto?** Vá direto para [Como rodar](#como-rodar).

## O problema que resolvemos

- **Desconexão de ferramentas** — o pequeno empreendedor hoje gerencia vendas em um app, estoque em um caderno e financeiro em planilhas.
- **Custo proibitivo e inflexibilidade** — softwares de gestão tradicionais cobram taxas de implantação caras e forçam o cliente a pagar por recursos que ele não usa.
- **Curva de aprendizado lenta** — sistemas legados exigem semanas de treinamento.

A resposta do SimplifyERP: módulos que ligam e desligam conforme o negócio cresce, sem taxa de implantação, com a meta de **começar a operar em menos de 30 minutos**.

Hoje o sistema é entregue como consultoria: não há cadastro público de clientes. A equipe da Simplify cria cada cliente e libera os módulos do plano dele.

## Módulos

| Módulo | Chave | O que faz | Status |
|---|---|---|---|
| Core | `CORE` | Login, MFA, sessões, clientes, estações de trabalho e operadores com PIN | Disponível |
| Cardápio Digital | `DIGITAL_MENU` | Cardápio, mesas com QR Code, pedidos e kanban da cozinha em tempo real | Disponível |
| PDV | `POS` | Vendas, descontos, pagamentos, caixa por terminal e faturamento do dia com CMV | Disponível |
| Estoque | `INVENTORY` | Produtos, fornecedores, compras com custo médio, inventário e relatórios | Disponível |
| Financeiro | `FINANCE` | Contas a pagar/receber, fluxo de caixa, DRE | Planejado |
| Fiscal e Relatórios | `FISCAL_REPORTS` | NFC-e/NF-e e painéis de desempenho | Planejado |

O Core está sempre ativo. Os demais precisam estar liberados pela Simplify **e** ligados pelo dono do negócio.

## Arquitetura

O backend é um **Monolito Modular** desenhado com **DDD (Domain-Driven Design)** como design de código: módulos de negócio isolados internamente (cada um seu próprio *Bounded Context*), compartilhando o mesmo banco de dados para integração nativa em tempo real, sem o custo operacional de uma malha de microsserviços.

Documentação completa em [`docs/`](./docs):

| Documento | Conteúdo |
|---|---|
| [`docs/architecture.md`](./docs/architecture.md) | Por que Monolito Modular, estrutura de alto nível, diagrama de infraestrutura |
| [`docs/system-design.md`](./docs/system-design.md) | Fluxo de dados ponta a ponta, papel de Postgres/Redis/BullMQ, requisitos não-funcionais |
| [`docs/domain-model.md`](./docs/domain-model.md) | DDD tático — Bounded Contexts, Aggregates, Entities, Value Objects, convenção de camadas |
| [`docs/database.md`](./docs/database.md) | Diagrama ER do banco: visão geral, por módulo e completo |
| [`docs/modules.md`](./docs/modules.md) | Escopo do MVP e módulos futuros (crescimento sob demanda) |
| [`docs/roadmap.md`](./docs/roadmap.md) | Fases de desenvolvimento e adoção |

Convenções de código e padrões para quem for mexer no projeto em [`AGENTS.md`](./AGENTS.md). Planejamento de execução (sprints e tarefas, cada uma cobrindo backend + frontend) em [`sprints/`](./sprints).

## Stack

- **Linguagem**: TypeScript
- **Framework HTTP**: [Fastify](https://fastify.dev)
- **Banco de dados**: PostgreSQL, via [Prisma ORM](https://www.prisma.io)
- **Cache / sessões / filas**: Redis + [BullMQ](https://docs.bullmq.io)
- **Autenticação**: JWT (access + refresh tokens), MFA via TOTP opcional
- **Design de código**: Domain-Driven Design (DDD) sobre um Monolito Modular
- **Injeção de dependência**: [tsyringe](https://github.com/microsoft/tsyringe)
- **Integrações opcionais** (não bloqueiam o boot se não configuradas): [Resend](https://resend.com) (e-mail transacional), [Sentry](https://sentry.io) (observabilidade de erros)
- **Armazenamento de arquivos**: [MinIO](https://min.io) (ex. logo do estabelecimento, fotos do cardápio)

## Como rodar

### Pré-requisitos

- [Node.js](https://nodejs.org) 20 LTS ou superior (o npm vem junto)
- [Docker](https://www.docker.com) com Docker Compose, **aberto e rodando** (Docker Desktop, OrbStack...)
- Portas livres: `3333` (API), `5432` (PostgreSQL), `6379` (Redis), `9000` e `9001` (MinIO)

### Passo a passo (desenvolvimento)

```bash
# 1. Clone o repositório
git clone https://github.com/VictorHumberto01/SimplifyERP-backend.git
cd SimplifyERP-backend

# 2. Crie o .env (os valores de exemplo já funcionam em desenvolvimento)
cp .env.example .env

# 3. Instale as dependências
npm install

# 4. Suba PostgreSQL, Redis e MinIO
docker compose up -d --wait postgres redis minio

# 5. Crie as tabelas do banco
npm run db:migrate:dev

# 6. Suba a API com hot-reload
npm run dev
```

Em outro terminal, confira se a API está no ar:

```bash
curl http://localhost:3333/v1/healthz
# {"status":"ok","timestamp":"..."}
```

Nas próximas vezes bastam os passos 4 e 6. Depois de um `git pull`, rode também `npm install` e `npm run db:migrate:dev`.

### Primeiro acesso

No primeiro boot, a API cria um superadministrador com o `SUPER_ADMIN_EMAIL` e o `SUPER_ADMIN_PASSWORD` do `.env`. Até trocar a senha, essa conta recebe `403 MUST_CHANGE_PASSWORD` em quase todas as rotas.

O jeito mais simples de usar o sistema é pelo [frontend](https://github.com/VictorHumberto01/SimplifyERP-frontend), que roda em `http://localhost:3000`. Para fazer o mesmo só pela API:

```bash
# 1. Login: copie o tokens.accessToken da resposta
curl http://localhost:3333/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"TroqueEstaSenha123"}'

# 2. Troque a senha e depois faça login de novo, com a senha nova
curl -X PUT http://localhost:3333/v1/auth/change-password \
  -H "Authorization: Bearer SEU_TOKEN" -H "Content-Type: application/json" \
  -d '{"currentPassword":"TroqueEstaSenha123","newPassword":"MinhaSenhaNova123"}'

# 3. Com o token novo, crie um cliente com seu dono e os módulos do plano
curl http://localhost:3333/v1/signup \
  -H "Authorization: Bearer SEU_TOKEN_NOVO" -H "Content-Type: application/json" \
  -d '{"ownerName":"Maria","email":"dono@example.com","password":"SenhaDoDono123","establishmentName":"Mercado Teste","modules":["POS","INVENTORY"]}'
```

O dono (`dono@example.com`) já pode entrar e usar os módulos informados.

### Rodar tudo em Docker

Para subir também a API em container, com build de produção e sem precisar de Node na máquina:

```bash
cp .env.example .env   # se ainda não tiver um .env
docker compose up -d --build --wait api
```

As migrations são aplicadas automaticamente antes de a API subir. Ela usa a mesma porta `3333`, então não rode junto com o `npm run dev`.

### Parar e limpar

```bash
docker compose down      # para os containers e mantém os dados
docker compose down -v   # ATENÇÃO: apaga também o banco, o Redis e os arquivos
```

### Variáveis de ambiente

A lista completa, com valores de exemplo, está em [`.env.example`](./.env.example). Troque todas as senhas e segredos fora do ambiente de desenvolvimento.

| Variável | Obrigatória para | Descrição |
|---|---|---|
| `DATABASE_URL` | API | Conexão com o PostgreSQL a partir da sua máquina |
| `JWT_SECRET` | API | Assina os tokens de autenticação (mín. 32 caracteres) |
| `FRONTEND_URL` | API | URL do frontend, usada no CORS e em links de e-mail |
| `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | API | Conta criada no primeiro boot (senha com 8+ caracteres, uma maiúscula e um número) |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | API e compose | Credenciais do MinIO |
| `POSTGRES_PASSWORD` | Compose | Senha do banco no container; precisa bater com as URLs de conexão |
| `REDIS_PASSWORD` | Compose | Senha do Redis |
| `DATABASE_URL_DOCKER` | Compose | Igual à `DATABASE_URL`, mas com o host `postgres` |
| `MFA_ENCRYPTION_KEY` | Opcional | Habilita o MFA. Gere com `openssl rand -hex 32`; sem uso, deixe comentada |
| `RESEND_API_KEY` | Opcional | Habilita o envio de e-mails |
| `SENTRY_DSN` | Opcional | Habilita o monitoramento de erros |

O compose exige todas as variáveis dele, mesmo quando você sobe um serviço só.

### Problemas comuns

| Sintoma | O que fazer |
|---|---|
| `required variable ... is missing a value` | Falta essa variável no `.env`. Compare com o `.env.example` |
| `MFA_ENCRYPTION_KEY deve ter 64 caracteres hexadecimais` | A chave está vazia ou inválida. Comente a linha ou gere uma nova |
| `port is already allocated` | Outro programa usa a porta. Mude `POSTGRES_PORT`, `REDIS_PORT` ou `MINIO_PORT` no `.env` (no caso do Postgres, ajuste também a `DATABASE_URL`) |
| `Cannot connect to the Docker daemon` / `failed to connect to the docker API` | O Docker não está aberto |
| Mudei `POSTGRES_PASSWORD` e o banco recusa a conexão | A senha só vale na criação do volume. Volte à antiga ou recrie com `docker compose down -v` (apaga os dados) |
| Mudei `SUPER_ADMIN_PASSWORD` e nada aconteceu | Ela só é usada quando a conta ainda não existe no banco |

## Desenvolvimento

### Scripts npm

| Script | Descrição |
|---|---|
| `npm run dev` | Sobe a API em modo desenvolvimento com hot-reload |
| `npm run build` | Compila o TypeScript para produção (`dist/`) |
| `npm start` | Roda a API a partir do build de produção |
| `npm test` | Executa a suíte de testes (Vitest) |
| `npm run test:watch` | Executa os testes em modo watch |
| `npm run db:migrate:dev` | Aplica as migrations e, se o schema mudou, cria uma nova |
| `npm run db:migrate:deploy` | Aplica migrations do Prisma em produção/staging |
| `npm run lint` | Executa o linter |
| `npm run format` | Formata o código com Prettier |

### Testes

Os testes usam repositórios em memória, então `npm test` roda sem Docker e sem `.env`. O CI executa lint, build e testes em todo pull request e a cada push na `main`; para conferir antes de abrir o seu:

```bash
npm run lint && npm run build && npm test
```

### Estrutura do projeto

```
src/
  core/        # Código compartilhado: erros, eventos, logger, contratos de infra
  infra/       # Fastify, Prisma, Redis, MinIO, filas, validação do .env
  modules/     # Um diretório por módulo de negócio
    core/  digital-menu/  pos/  inventory/
prisma/        # Schema e migrations
scripts/db/    # Backup e restauração do banco
docs/          # Arquitetura e produto
sprints/       # Planejamento e histórico das entregas
```

### Rotas da API

Todas começam com `/v1`:

| Prefixo | Área |
|---|---|
| `/auth`, `/accounts` | Login, sessões, MFA e contas |
| `/signup`, `/admin` | Equipe Simplify: clientes, consultores e liberação de módulos |
| `/establishment` | Módulos, equipe e estações de trabalho do cliente |
| `/terminal` | Pareamento do computador e entrada do operador por PIN |
| `/menu`, `/tables`, `/kitchen` | Cardápio, mesas e kanban da cozinha |
| `/public` | Cardápio e pedidos do cliente final, sem login |
| `/pos` | Vendas, pagamentos, caixa e faturamento |
| `/inventory` | Produtos, fornecedores, compras, inventário e relatórios |

### Backup do banco

Com o container do PostgreSQL no ar:

```bash
./scripts/db/backup.sh                          # salva em ./backups e apaga os com mais de 14 dias
./scripts/db/restore.sh backups/arquivo.dump    # substitui os dados atuais (pede confirmação)
```

Os dumps contêm dados reais: não faça commit da pasta `backups/`.
