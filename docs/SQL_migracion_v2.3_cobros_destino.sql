-- v2.3 · Cobros de cosecha por destino
-- Un ingreso de cosecha ya no se ata a una sola entrega: se apunta lo que paga un destino
-- (molino, almazara, bodega…) por un producto (perdigón, manzanilla, uva…) de una campaña,
-- con los kilos que liquida. La app reparte el cobro entre las entregas por kilos.
-- Se puede ejecutar más de una vez. No toca los ingresos que ya tienes.

alter table public.ingresos add column if not exists destino text;
alter table public.ingresos add column if not exists producto text;
alter table public.ingresos add column if not exists campana integer;
alter table public.ingresos add column if not exists kg numeric;

comment on column public.ingresos.destino is 'Destino que paga (nombre, como en Cosechas)';
comment on column public.ingresos.producto is 'Producto liquidado: Perdigón, Manzanilla, Uva Pardina…';
comment on column public.ingresos.campana is 'Campaña a la que corresponde el cobro (p. ej. 2027)';
comment on column public.ingresos.kg is 'Kilos que liquida el destino';

-- Para que Supabase vea las columnas nuevas al momento
notify pgrst, 'reload schema';

-- Para deshacer (borra estos datos de los cobros):
-- alter table public.ingresos drop column if exists destino, drop column if exists producto,
--   drop column if exists campana, drop column if exists kg;
