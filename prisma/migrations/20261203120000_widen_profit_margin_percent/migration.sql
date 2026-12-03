-- Margem de lucro >= 1000% (ex: serviços de engajamento com custo baixo) estourava
-- DECIMAL(5,2) (máx. 999.99) e o insert falhava com "numeric field overflow".
ALTER TABLE "products" ALTER COLUMN "profit_margin_percent" SET DATA TYPE DECIMAL(10,2);
