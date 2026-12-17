# Banco de dados — Diagrama ER

Diagrama entidade-relacionamento do PostgreSQL: 28 tabelas e 18 chaves estrangeiras. A fonte da verdade é o [`prisma/schema.prisma`](../prisma/schema.prisma); ao mudar o schema, atualize este arquivo.

- [Visão geral](#visão-geral) — só as tabelas e como se ligam
- [Por módulo](#por-módulo) — com todas as colunas, mais fácil de ler
- [Diagrama completo](#diagrama-completo) — todas as tabelas e colunas num desenho só
- [Regras que o desenho não mostra](#regras-que-o-desenho-não-mostra)

## Como ler

| Notação | Significado |
|---|---|
| Rótulo com verbo (`contém`, `abre`...) | Chave estrangeira real, garantida pelo banco. Linha contínua |
| Rótulo `coluna (sem FK)` | Referência lógica: a coluna guarda o ID, mas o banco não garante que ele exista. Linha tracejada, embora algumas versões do Mermaid desenhem parte delas contínua: vale o rótulo |
| `\|\|` / `\|o` | Exatamente um / zero ou um |
| `o{` | Zero ou muitos |
| `PK` / `FK` / `UK` | Chave primária / estrangeira / valor único |
| `opcional` | A coluna aceita nulo |

Não há FK entre módulos de propósito: eles só se comunicam por contratos e eventos (ver [`architecture.md`](./architecture.md)). Por isso o banco não impede, por exemplo, um `tab_items.productId` que aponte para um produto inexistente; quem cuida disso é a aplicação.

## Visão geral

Para não poluir, esta visão omite as ligações por `establishmentId`. Por isso, `order_counters`, `kitchen_settings`, `tab_counters` e `daily_closings`, que só têm essa ligação, aparecem apenas nos outros diagramas.

```mermaid
erDiagram
    direction LR
    tenants |o--o{ users : "tem usuários"
    users ||--o| tenants : "é dono de"
    tenants ||--o{ establishments : "tem"
    tenants ||--o{ enabled_modules : "contrata"
    tenants ||--o{ workstations : "tem"
    workstations ||--o{ workstation_operators : "autoriza"
    users ||--o{ workstation_operators : "opera em"
    users ||--o{ sessions : "abre"
    menus ||--o{ menu_items : "contém"
    dining_tables ||--o{ orders : "recebe"
    orders ||--o{ order_items : "contém"
    tabs ||--o{ tab_items : "contém"
    tabs ||--o{ tab_payments : "é paga por"
    products ||--o{ stock_movements : "movimenta"
    suppliers |o--o{ purchase_entries : "fornece"
    purchase_entries ||--o{ purchase_entry_items : "contém"
    inventory_counts ||--o{ inventory_count_items : "contém"
    cash_sessions ||--o{ cash_movements : "registra"
    dining_tables |o..o{ tabs : "tableId (sem FK)"
    workstations |o..o{ tabs : "workstationId (sem FK)"
    menu_items |o..o{ tab_items : "menuItemId (sem FK)"
    products |o..o{ tab_items : "productId (sem FK)"
    orders |o..o{ tab_items : "orderId (sem FK)"
    cash_sessions |o..o{ tab_payments : "cashSessionId (sem FK)"
    workstations |o..o{ cash_sessions : "workstationId (sem FK)"
    menu_items ||..o{ order_items : "menuItemId (sem FK)"
    suppliers |o..o{ products : "supplierId (sem FK)"
    products ||..o{ purchase_entry_items : "productId (sem FK)"
    products ||..o{ inventory_count_items : "productId (sem FK)"
    tabs |o..o{ stock_movements : "referenceId (sem FK)"
    purchase_entries |o..o{ stock_movements : "referenceId (sem FK)"
    inventory_counts |o..o{ stock_movements : "referenceId (sem FK)"
```

## Por módulo

Tabelas sem colunas pertencem a outro módulo.

### Core

Clientes, contas, módulos contratados e estações de trabalho.

```mermaid
erDiagram
    direction LR
    tenants |o--o{ users : "tem usuários"
    users ||--o| tenants : "é dono de"
    tenants ||--o{ establishments : "tem"
    tenants ||--o{ enabled_modules : "contrata"
    tenants ||--o{ workstations : "tem"
    workstations ||--o{ workstation_operators : "autoriza"
    users ||--o{ workstation_operators : "opera em"
    users ||--o{ sessions : "abre"
    tenants {
        text id PK
        text name
        text ownerId FK, UK
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    users {
        text id PK
        text name
        text email UK
        text password
        text role
        boolean mustChangePassword
        int passwordResetVersion
        text passwordResetToken UK "opcional"
        timestamp passwordResetExpiresAt "opcional"
        boolean mfaEnabled
        text mfaSecretCipher "opcional"
        timestamp mfaConfirmedAt "opcional"
        text tenantId FK "opcional"
        text pinHash "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    establishments {
        text id PK
        text tenantId FK
        text name
        text document "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    enabled_modules {
        text id PK
        text tenantId FK
        ModuleKey module
        boolean allowed
        boolean enabled
        timestamp createdAt
        timestamp updatedAt
    }
    workstations {
        text id PK
        text tenantId FK
        text name
        ModuleKey[] modules
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
        text pairingCodeHash UK "opcional"
        timestamp pairingCodeExpiresAt "opcional"
        text deviceTokenHash UK "opcional"
        timestamp pairedAt "opcional"
        timestamp lastSeenAt "opcional"
    }
    workstation_operators {
        text workstationId PK, FK
        text accountId PK, FK
        timestamp createdAt
    }
    sessions {
        text id PK
        text accountId FK
        text refreshTokenHash UK
        text userAgent "opcional"
        text ip "opcional"
        timestamp createdAt
        timestamp lastUsedAt
        timestamp expiresAt
        timestamp revokedAt "opcional"
    }
```

### Cardápio Digital

Cardápio, mesas com QR Code e pedidos da cozinha.

```mermaid
erDiagram
    direction LR
    menus ||--o{ menu_items : "contém"
    dining_tables ||--o{ orders : "recebe"
    orders ||--o{ order_items : "contém"
    establishments ||..o| menus : "establishmentId (sem FK)"
    establishments ||..o{ dining_tables : "establishmentId (sem FK)"
    establishments ||..o{ orders : "establishmentId (sem FK)"
    establishments ||..o{ order_counters : "establishmentId (sem FK)"
    establishments ||..o| kitchen_settings : "establishmentId (sem FK)"
    menu_items ||..o{ order_items : "menuItemId (sem FK)"
    menus {
        text id PK
        text tenantId
        text establishmentId UK
        timestamp publishedAt "opcional"
        timestamp createdAt
        timestamp updatedAt
    }
    menu_items {
        text id PK
        text menuId FK
        text name
        text description "opcional"
        text category "opcional"
        int priceCents
        boolean available
        int position
        timestamp createdAt
        timestamp updatedAt
    }
    dining_tables {
        text id PK
        text tenantId
        text establishmentId
        text label
        text qrCodeToken UK
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    orders {
        text id PK
        text tenantId
        text establishmentId
        text tableId FK
        text tableLabel
        text businessDate
        int dailyNumber
        OrderStatus status
        text customerName "opcional"
        text notes "opcional"
        int totalCents
        timestamp createdAt
        timestamp updatedAt
        timestamp preparingAt "opcional"
        timestamp readyAt "opcional"
        timestamp deliveredAt "opcional"
        timestamp canceledAt "opcional"
    }
    order_items {
        text id PK
        text orderId FK
        text menuItemId
        text name
        int unitPriceCents
        int quantity
        text notes "opcional"
    }
    order_counters {
        text establishmentId PK
        text businessDate PK
        int lastNumber
    }
    kitchen_settings {
        text establishmentId PK
        text tenantId
        int warningAfterMinutes
        int lateAfterMinutes
        timestamp updatedAt
    }
```

### PDV

Vendas (`tabs`), pagamentos, caixa por terminal e fechamento do dia.

```mermaid
erDiagram
    direction LR
    tabs ||--o{ tab_items : "contém"
    tabs ||--o{ tab_payments : "é paga por"
    cash_sessions ||--o{ cash_movements : "registra"
    establishments ||..o{ tabs : "establishmentId (sem FK)"
    establishments ||..o{ tab_counters : "establishmentId (sem FK)"
    establishments ||..o{ cash_sessions : "establishmentId (sem FK)"
    establishments ||..o{ daily_closings : "establishmentId (sem FK)"
    dining_tables |o..o{ tabs : "tableId (sem FK)"
    workstations |o..o{ tabs : "workstationId (sem FK)"
    menu_items |o..o{ tab_items : "menuItemId (sem FK)"
    products |o..o{ tab_items : "productId (sem FK)"
    orders |o..o{ tab_items : "orderId (sem FK)"
    cash_sessions |o..o{ tab_payments : "cashSessionId (sem FK)"
    workstations |o..o{ cash_sessions : "workstationId (sem FK)"
    tabs {
        text id PK
        text tenantId
        text establishmentId
        text businessDate
        int number
        text label
        text tableId "opcional"
        text workstationId "opcional"
        TabStatus status
        DiscountType discountType "opcional"
        int discountValue "opcional"
        int subtotalCents
        int totalCents
        text openedById "opcional"
        text closedById "opcional"
        text cancelReason "opcional"
        timestamp openedAt
        timestamp closedAt "opcional"
        timestamp canceledAt "opcional"
        timestamp updatedAt
    }
    tab_items {
        text id PK
        text tabId FK
        text menuItemId "opcional"
        text productId "opcional"
        text name
        int unitPriceCents
        int quantity
        text notes "opcional"
        text source
        text orderId "opcional"
        int orderNumber "opcional"
        timestamp createdAt
    }
    tab_payments {
        text id PK
        text tabId FK
        text cashSessionId "opcional"
        PaymentMethod method
        int amountCents
        int receivedCents "opcional"
        int changeCents
        text createdById "opcional"
        timestamp createdAt
    }
    tab_counters {
        text establishmentId PK
        text businessDate PK
        int lastNumber
    }
    cash_sessions {
        text id PK
        text tenantId
        text establishmentId
        text workstationId "opcional"
        text businessDate
        CashSessionStatus status
        int openingFloatCents
        text openedById "opcional"
        text closedById "opcional"
        jsonb countedJson "opcional"
        jsonb expectedJson "opcional"
        int differenceCents "opcional"
        text closingNotes "opcional"
        timestamp openedAt
        timestamp closedAt "opcional"
    }
    cash_movements {
        text id PK
        text sessionId FK
        CashMovementType type
        int amountCents
        text reason "opcional"
        text createdById "opcional"
        text authorizedById "opcional"
        timestamp createdAt
    }
    daily_closings {
        text id PK
        text tenantId
        text establishmentId
        text businessDate
        jsonb snapshot
        text closedById "opcional"
        timestamp closedAt
    }
```

### Estoque

Produtos, movimentações, fornecedores, compras e inventário.

```mermaid
erDiagram
    direction LR
    products ||--o{ stock_movements : "movimenta"
    suppliers |o--o{ purchase_entries : "fornece"
    purchase_entries ||--o{ purchase_entry_items : "contém"
    inventory_counts ||--o{ inventory_count_items : "contém"
    establishments ||..o{ products : "establishmentId (sem FK)"
    establishments ||..o{ suppliers : "establishmentId (sem FK)"
    establishments ||..o{ purchase_entries : "establishmentId (sem FK)"
    establishments ||..o{ inventory_counts : "establishmentId (sem FK)"
    suppliers |o..o{ products : "supplierId (sem FK)"
    products ||..o{ purchase_entry_items : "productId (sem FK)"
    products ||..o{ inventory_count_items : "productId (sem FK)"
    tabs |o..o{ stock_movements : "referenceId (sem FK)"
    purchase_entries |o..o{ stock_movements : "referenceId (sem FK)"
    inventory_counts |o..o{ stock_movements : "referenceId (sem FK)"
    products {
        text id PK
        text tenantId
        text establishmentId
        text name
        text sku "opcional"
        text barcode "opcional"
        text category "opcional"
        text brand "opcional"
        text supplierId "opcional"
        text unit
        int priceCents
        int costCents "opcional"
        int lastPurchaseCostCents "opcional"
        boolean trackStock
        int stockQuantity
        int minStock
        int maxStock "opcional"
        boolean active
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    stock_movements {
        text id PK
        text productId FK
        StockMovementType type
        int quantity
        int balanceAfter
        int unitCostCents "opcional"
        int unitPriceCents "opcional"
        text reason "opcional"
        text referenceId "opcional"
        text createdById "opcional"
        timestamp createdAt
    }
    suppliers {
        text id PK
        text tenantId
        text establishmentId
        text name
        text document "opcional"
        text contactName "opcional"
        text email "opcional"
        text phone "opcional"
        text notes "opcional"
        boolean active
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    purchase_entries {
        text id PK
        text tenantId
        text establishmentId
        text supplierId FK "opcional"
        text documentNumber "opcional"
        timestamp issuedAt "opcional"
        PurchaseEntryStatus status
        text notes "opcional"
        int totalCents
        text createdById "opcional"
        text postedById "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp postedAt "opcional"
    }
    purchase_entry_items {
        text id PK
        text entryId FK
        text productId
        int quantity
        int unitCostCents
    }
    inventory_counts {
        text id PK
        text tenantId
        text establishmentId
        InventoryCountStatus status
        text notes "opcional"
        text createdById "opcional"
        text finishedById "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp finishedAt "opcional"
    }
    inventory_count_items {
        text id PK
        text countId FK
        text productId
        int expectedQuantity "opcional"
        int countedQuantity "opcional"
    }
```

## Diagrama completo

```mermaid
erDiagram
    direction LR
    tenants |o--o{ users : "tem usuários"
    users ||--o| tenants : "é dono de"
    tenants ||--o{ establishments : "tem"
    tenants ||--o{ enabled_modules : "contrata"
    tenants ||--o{ workstations : "tem"
    workstations ||--o{ workstation_operators : "autoriza"
    users ||--o{ workstation_operators : "opera em"
    users ||--o{ sessions : "abre"
    menus ||--o{ menu_items : "contém"
    dining_tables ||--o{ orders : "recebe"
    orders ||--o{ order_items : "contém"
    tabs ||--o{ tab_items : "contém"
    tabs ||--o{ tab_payments : "é paga por"
    products ||--o{ stock_movements : "movimenta"
    suppliers |o--o{ purchase_entries : "fornece"
    purchase_entries ||--o{ purchase_entry_items : "contém"
    inventory_counts ||--o{ inventory_count_items : "contém"
    cash_sessions ||--o{ cash_movements : "registra"
    establishments ||..o| menus : "establishmentId (sem FK)"
    establishments ||..o{ dining_tables : "establishmentId (sem FK)"
    establishments ||..o{ orders : "establishmentId (sem FK)"
    establishments ||..o{ order_counters : "establishmentId (sem FK)"
    establishments ||..o| kitchen_settings : "establishmentId (sem FK)"
    establishments ||..o{ tabs : "establishmentId (sem FK)"
    establishments ||..o{ tab_counters : "establishmentId (sem FK)"
    establishments ||..o{ products : "establishmentId (sem FK)"
    establishments ||..o{ suppliers : "establishmentId (sem FK)"
    establishments ||..o{ purchase_entries : "establishmentId (sem FK)"
    establishments ||..o{ inventory_counts : "establishmentId (sem FK)"
    establishments ||..o{ cash_sessions : "establishmentId (sem FK)"
    establishments ||..o{ daily_closings : "establishmentId (sem FK)"
    dining_tables |o..o{ tabs : "tableId (sem FK)"
    workstations |o..o{ tabs : "workstationId (sem FK)"
    menu_items |o..o{ tab_items : "menuItemId (sem FK)"
    products |o..o{ tab_items : "productId (sem FK)"
    orders |o..o{ tab_items : "orderId (sem FK)"
    cash_sessions |o..o{ tab_payments : "cashSessionId (sem FK)"
    workstations |o..o{ cash_sessions : "workstationId (sem FK)"
    menu_items ||..o{ order_items : "menuItemId (sem FK)"
    suppliers |o..o{ products : "supplierId (sem FK)"
    products ||..o{ purchase_entry_items : "productId (sem FK)"
    products ||..o{ inventory_count_items : "productId (sem FK)"
    tabs |o..o{ stock_movements : "referenceId (sem FK)"
    purchase_entries |o..o{ stock_movements : "referenceId (sem FK)"
    inventory_counts |o..o{ stock_movements : "referenceId (sem FK)"
    tenants {
        text id PK
        text name
        text ownerId FK, UK
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    users {
        text id PK
        text name
        text email UK
        text password
        text role
        boolean mustChangePassword
        int passwordResetVersion
        text passwordResetToken UK "opcional"
        timestamp passwordResetExpiresAt "opcional"
        boolean mfaEnabled
        text mfaSecretCipher "opcional"
        timestamp mfaConfirmedAt "opcional"
        text tenantId FK "opcional"
        text pinHash "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    establishments {
        text id PK
        text tenantId FK
        text name
        text document "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    enabled_modules {
        text id PK
        text tenantId FK
        ModuleKey module
        boolean allowed
        boolean enabled
        timestamp createdAt
        timestamp updatedAt
    }
    workstations {
        text id PK
        text tenantId FK
        text name
        ModuleKey[] modules
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
        text pairingCodeHash UK "opcional"
        timestamp pairingCodeExpiresAt "opcional"
        text deviceTokenHash UK "opcional"
        timestamp pairedAt "opcional"
        timestamp lastSeenAt "opcional"
    }
    workstation_operators {
        text workstationId PK, FK
        text accountId PK, FK
        timestamp createdAt
    }
    sessions {
        text id PK
        text accountId FK
        text refreshTokenHash UK
        text userAgent "opcional"
        text ip "opcional"
        timestamp createdAt
        timestamp lastUsedAt
        timestamp expiresAt
        timestamp revokedAt "opcional"
    }
    menus {
        text id PK
        text tenantId
        text establishmentId UK
        timestamp publishedAt "opcional"
        timestamp createdAt
        timestamp updatedAt
    }
    menu_items {
        text id PK
        text menuId FK
        text name
        text description "opcional"
        text category "opcional"
        int priceCents
        boolean available
        int position
        timestamp createdAt
        timestamp updatedAt
    }
    dining_tables {
        text id PK
        text tenantId
        text establishmentId
        text label
        text qrCodeToken UK
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    orders {
        text id PK
        text tenantId
        text establishmentId
        text tableId FK
        text tableLabel
        text businessDate
        int dailyNumber
        OrderStatus status
        text customerName "opcional"
        text notes "opcional"
        int totalCents
        timestamp createdAt
        timestamp updatedAt
        timestamp preparingAt "opcional"
        timestamp readyAt "opcional"
        timestamp deliveredAt "opcional"
        timestamp canceledAt "opcional"
    }
    order_items {
        text id PK
        text orderId FK
        text menuItemId
        text name
        int unitPriceCents
        int quantity
        text notes "opcional"
    }
    order_counters {
        text establishmentId PK
        text businessDate PK
        int lastNumber
    }
    kitchen_settings {
        text establishmentId PK
        text tenantId
        int warningAfterMinutes
        int lateAfterMinutes
        timestamp updatedAt
    }
    tabs {
        text id PK
        text tenantId
        text establishmentId
        text businessDate
        int number
        text label
        text tableId "opcional"
        text workstationId "opcional"
        TabStatus status
        DiscountType discountType "opcional"
        int discountValue "opcional"
        int subtotalCents
        int totalCents
        text openedById "opcional"
        text closedById "opcional"
        text cancelReason "opcional"
        timestamp openedAt
        timestamp closedAt "opcional"
        timestamp canceledAt "opcional"
        timestamp updatedAt
    }
    tab_items {
        text id PK
        text tabId FK
        text menuItemId "opcional"
        text productId "opcional"
        text name
        int unitPriceCents
        int quantity
        text notes "opcional"
        text source
        text orderId "opcional"
        int orderNumber "opcional"
        timestamp createdAt
    }
    tab_payments {
        text id PK
        text tabId FK
        text cashSessionId "opcional"
        PaymentMethod method
        int amountCents
        int receivedCents "opcional"
        int changeCents
        text createdById "opcional"
        timestamp createdAt
    }
    tab_counters {
        text establishmentId PK
        text businessDate PK
        int lastNumber
    }
    cash_sessions {
        text id PK
        text tenantId
        text establishmentId
        text workstationId "opcional"
        text businessDate
        CashSessionStatus status
        int openingFloatCents
        text openedById "opcional"
        text closedById "opcional"
        jsonb countedJson "opcional"
        jsonb expectedJson "opcional"
        int differenceCents "opcional"
        text closingNotes "opcional"
        timestamp openedAt
        timestamp closedAt "opcional"
    }
    cash_movements {
        text id PK
        text sessionId FK
        CashMovementType type
        int amountCents
        text reason "opcional"
        text createdById "opcional"
        text authorizedById "opcional"
        timestamp createdAt
    }
    daily_closings {
        text id PK
        text tenantId
        text establishmentId
        text businessDate
        jsonb snapshot
        text closedById "opcional"
        timestamp closedAt
    }
    products {
        text id PK
        text tenantId
        text establishmentId
        text name
        text sku "opcional"
        text barcode "opcional"
        text category "opcional"
        text brand "opcional"
        text supplierId "opcional"
        text unit
        int priceCents
        int costCents "opcional"
        int lastPurchaseCostCents "opcional"
        boolean trackStock
        int stockQuantity
        int minStock
        int maxStock "opcional"
        boolean active
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    stock_movements {
        text id PK
        text productId FK
        StockMovementType type
        int quantity
        int balanceAfter
        int unitCostCents "opcional"
        int unitPriceCents "opcional"
        text reason "opcional"
        text referenceId "opcional"
        text createdById "opcional"
        timestamp createdAt
    }
    suppliers {
        text id PK
        text tenantId
        text establishmentId
        text name
        text document "opcional"
        text contactName "opcional"
        text email "opcional"
        text phone "opcional"
        text notes "opcional"
        boolean active
        timestamp createdAt
        timestamp updatedAt
        timestamp deletedAt "opcional"
    }
    purchase_entries {
        text id PK
        text tenantId
        text establishmentId
        text supplierId FK "opcional"
        text documentNumber "opcional"
        timestamp issuedAt "opcional"
        PurchaseEntryStatus status
        text notes "opcional"
        int totalCents
        text createdById "opcional"
        text postedById "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp postedAt "opcional"
    }
    purchase_entry_items {
        text id PK
        text entryId FK
        text productId
        int quantity
        int unitCostCents
    }
    inventory_counts {
        text id PK
        text tenantId
        text establishmentId
        InventoryCountStatus status
        text notes "opcional"
        text createdById "opcional"
        text finishedById "opcional"
        timestamp createdAt
        timestamp updatedAt
        timestamp finishedAt "opcional"
    }
    inventory_count_items {
        text id PK
        text countId FK
        text productId
        int expectedQuantity "opcional"
        int countedQuantity "opcional"
    }
```

## Regras que o desenho não mostra

### Referências lógicas omitidas

Desenhar estas ligações encheria o diagrama de linhas repetidas:

| Coluna | Aponta para | Onde |
|---|---|---|
| `tenantId` | `tenants` | Tabelas do Cardápio Digital, PDV e Estoque que têm a coluna |
| `*ById` (`createdById`, `openedById`, `closedById`...) | `users` | Quem fez ou autorizou a ação |

`stock_movements.referenceId` muda de destino conforme o `type`: venda (`tabs`), compra (`purchase_entries`) ou contagem (`inventory_counts`).

### Chaves únicas compostas

| Tabela | Colunas |
|---|---|
| `users` | `tenantId`, `pinHash` |
| `enabled_modules` | `tenantId`, `module` |
| `orders` | `establishmentId`, `businessDate`, `dailyNumber` |
| `tabs` | `establishmentId`, `businessDate`, `number` |
| `inventory_count_items` | `countId`, `productId` |
| `daily_closings` | `establishmentId`, `businessDate` |

### Enums

| Enum | Valores |
|---|---|
| `ModuleKey` | `CORE`, `DIGITAL_MENU`, `POS`, `INVENTORY`, `FINANCE`, `FISCAL_REPORTS` |
| `OrderStatus` | `PENDING`, `PREPARING`, `READY`, `DELIVERED`, `CANCELED` |
| `TabStatus` | `OPEN`, `CLOSED`, `CANCELED` |
| `DiscountType` | `PERCENT`, `AMOUNT` |
| `PaymentMethod` | `CASH`, `CREDIT_CARD`, `DEBIT_CARD`, `PIX`, `VOUCHER`, `OTHER` |
| `StockMovementType` | `IN`, `ADJUSTMENT`, `SALE`, `SALE_REVERSAL`, `PURCHASE`, `LOSS`, `INTERNAL_USE`, `INVENTORY_COUNT` |
| `PurchaseEntryStatus` | `DRAFT`, `POSTED`, `CANCELED` |
| `InventoryCountStatus` | `OPEN`, `FINISHED`, `CANCELED` |
| `CashSessionStatus` | `OPEN`, `CLOSED` |
| `CashMovementType` | `SUPPLY`, `WITHDRAWAL` |

### Convenções

- **Dinheiro** é sempre inteiro em centavos (`*Cents`).
- **`businessDate`** é texto e representa o dia de operação, não o instante do registro.
- **`deletedAt`** preenchido significa registro excluído logicamente: a linha continua no banco.
- **Nome e preço são copiados** para os itens de pedido e de venda, e o item de compra guarda o próprio custo. Assim, mudar o cadastro não altera o histórico.
