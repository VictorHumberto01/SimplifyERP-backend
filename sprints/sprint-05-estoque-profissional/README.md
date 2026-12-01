# Sprint 05 — Estoque profissional + caixa e faturamento do PDV

**Status:** Concluída
**Módulos:** Estoque, PDV

## Objetivo

Levar o Estoque ao nível de um ERP profissional e integrá-lo de ponta a ponta ao PDV: custo médio que vira CMV,
controle de caixa por terminal e faturamento do dia com fechamento.

## O que foi entregue

### Estoque (backend `src/modules/inventory`, frontend `dashboard/estoque/*`)
- **Produto:** marca, fornecedor principal, estoque ideal (`maxStock`), custo médio ponderado (`costCents`),
  custo da última compra e margem.
- **Fornecedores:** cadastro completo (`/v1/inventory/suppliers`).
- **Compras (entrada de mercadoria):** rascunho → lançamento (`/v1/inventory/purchases`). Ao lançar, o saldo
  entra e o custo médio é recalculado (`Product.weightedAverageCost`; saldo ≤ 0 ou sem custo = custo da compra).
- **Saídas:** perda/avaria e consumo interno (motivo obrigatório), além de entrada avulsa e acerto.
- **Kardex:** `/v1/inventory/movements` com saldo após cada movimento, custo e preço unitário.
- **Inventário (contagem física):** às cegas, por categoria ou estoque inteiro, salvar e continuar; ao finalizar
  (dono) a diferença vira movimento `INVENTORY_COUNT`.
- **Relatórios:** posição valorizada, curva ABC (classe pelo acumulado antes do item), sugestão de compra
  agrupada por fornecedor (gera uma compra preenchida) e produtos parados.

### PDV (backend `src/modules/pos`, frontend `dashboard/pdv/*` e terminal)
- **Caixa por terminal (`CashSession`):** abertura com fundo de troco, suprimento, sangria (PIN do admin fora
  do painel) e fechamento às cegas (o operador não vê o esperado enquanto o turno está aberto). Formas não
  informadas no fechamento contam como conferidas pelo sistema; dinheiro é obrigatório.
- **Todo pagamento exige caixa aberto** e fica ligado ao turno (`TabPayment.cashSessionId`). Não fecha o caixa
  com venda aberta que tenha pagamento dele.
- **Faturamento do dia (`/v1/pos/billing`):** bruto, descontos, líquido, CMV (custo médio gravado na baixa de
  cada venda, via `ProductCatalogGateway.costOfSales`), lucro bruto, margem, por forma de pagamento, terminal,
  hora e mais vendidos. Sem o Estoque ativo não há CMV.
- **Fechar o dia (`/v1/pos/billing/close`):** exige caixas e vendas do dia fechados; grava um snapshot
  (`DailyClosing`) e pode ser refeito. Histórico em `/v1/pos/billing/closings`.
- `TabClosed` agora leva `unitPriceCents` de cada linha (preço no kardex e na curva ABC); migração preenche o
  preço das vendas antigas.

## Cortes de escopo (próximos passos)
- Quantidades fracionadas (venda por peso/KG), lotes e validade, múltiplos depósitos.
- NF-e/NFC-e e importação de XML da nota de compra.
- Cozinha como módulo separado do Cardápio Digital (adiado a pedido).
