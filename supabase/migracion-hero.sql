-- Producto "más pedido" (solo uno a la vez)
alter table public.productos add column if not exists mas_pedido boolean not null default false;

create unique index if not exists productos_mas_pedido_unico
  on public.productos ((mas_pedido))
  where mas_pedido = true;

-- Sección "Sobre la Moño" editable desde el panel
alter table public.configuracion add column if not exists sobre_texto text;
alter table public.configuracion add column if not exists sobre_foto_url text;
