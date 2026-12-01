-- Vendas baixadas antes do preço ir junto no evento TabClosed: recupera o preço
-- médio da linha da venda para a curva ABC e o kardex não mostrarem R$ 0,00.
UPDATE "stock_movements" AS m
SET "unitPriceCents" = sub.price
FROM (
  SELECT ti."tabId", ti."productId",
         ROUND(SUM(ti."unitPriceCents" * ti."quantity")::numeric / NULLIF(SUM(ti."quantity"), 0))::int AS price
  FROM "tab_items" ti
  WHERE ti."productId" IS NOT NULL
  GROUP BY ti."tabId", ti."productId"
) AS sub
WHERE m."type" = 'SALE'
  AND m."unitPriceCents" IS NULL
  AND m."referenceId" = sub."tabId"
  AND m."productId" = sub."productId";
