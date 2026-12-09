-- Estados nuevos de los encargos (en su propia migración: un valor nuevo de enum
-- no se puede usar en la misma transacción en la que se añade).
--   requested: lo ha pedido un cliente y Pau aún no lo ha aceptado.
--   rejected:  Pau lo ha rechazado.
alter type public.order_status add value if not exists 'requested' before 'pending';
alter type public.order_status add value if not exists 'rejected';
