-- Venda oculta para os sócios (marcada pelo ADM master na lista de pedidos).
ALTER TABLE "orders" ADD COLUMN "hidden_from_partners" BOOLEAN NOT NULL DEFAULT false;
