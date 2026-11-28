-- ============================================================
-- El Rincón de la Moño — esquema base
-- Correr en Supabase → SQL Editor → New query → Run
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- productos ----------
create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  categoria text not null default 'Combos',
  precio text not null,
  descripcion text not null default '',
  imagen_url text,
  destacado boolean not null default false,
  orden int not null default 0,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- pedidos ----------
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  cliente text not null,
  telefono text,
  items jsonb not null default '[]'::jsonb,
  total numeric(10, 2),
  nota text,
  estado text not null default 'nuevo'
    check (estado in ('nuevo', 'preparando', 'listo', 'entregado', 'cancelado')),
  origen text not null default 'web'
    check (origen in ('web', 'whatsapp', 'manual')),
  pago text,
  actualizado_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists pedidos_created_at_idx on public.pedidos (created_at desc);
create index if not exists pedidos_estado_idx on public.pedidos (estado);

-- ---------- seguridad ----------
alter table public.productos enable row level security;
alter table public.pedidos enable row level security;

drop policy if exists "productos lectura publica" on public.productos;
create policy "productos lectura publica"
  on public.productos for select
  to anon, authenticated
  using (activo);

drop policy if exists "productos admin" on public.productos;
create policy "productos admin"
  on public.productos for all
  to authenticated
  using (true) with check (true);

drop policy if exists "pedidos admin" on public.pedidos;
create policy "pedidos admin"
  on public.pedidos for all
  to authenticated
  using (true) with check (true);

-- el sitio público puede crear pedidos, pero no leerlos
drop policy if exists "pedidos alta publica" on public.pedidos;
create policy "pedidos alta publica"
  on public.pedidos for insert
  to anon
  with check (true);

-- ---------- permisos ----------
grant usage on schema public to anon, authenticated;
grant select on public.productos to anon, authenticated;
grant all on public.productos to authenticated;
grant all on public.pedidos to authenticated;
grant insert on public.pedidos to anon;

-- ---------- fotos ----------
insert into storage.buckets (id, name, public)
values ('productos', 'productos', true)
on conflict (id) do nothing;

drop policy if exists "fotos lectura" on storage.objects;
create policy "fotos lectura"
  on storage.objects for select
  using (bucket_id = 'productos');

drop policy if exists "fotos admin" on storage.objects;
create policy "fotos admin"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'productos')
  with check (bucket_id = 'productos');

-- ---------- datos iniciales ----------
insert into public.productos (nombre, categoria, precio, descripcion, destacado, orden)
select * from (values
  ('Combo 5 piezas', 'Combos', '$6', '5 piezas de pollo, 8 arepas y ensalada.', true, 1),
  ('Combo 10 piezas', 'Combos', '$12', '10 piezas de pollo, 18 arepas, ensalada y 1 refresco.', true, 2),
  ('Salchipapas personales', 'Salchipapas', '$3', 'Papas fritas con salchicha. Para uno.', false, 3),
  ('Salchipapas medianas', 'Salchipapas', '$5', 'Papas fritas con salchicha. Para compartir entre dos.', false, 4),
  ('Salchipapas familiares', 'Salchipapas', '$10', 'Papas fritas con salchicha. Para la mesa grande.', false, 5),
  ('Cochino 1 kg', 'Cochino', '$12', '1 kilo de cochino, arepas, ensalada y 1 refresco.', true, 6)
) as v(nombre, categoria, precio, descripcion, destacado, orden)
where not exists (select 1 from public.productos);

-- ---------- menú de navegación ----------
create table if not exists public.navegacion (
  id uuid primary key default gen_random_uuid(),
  etiqueta text not null,
  href text not null,
  orden int not null default 0,
  activo boolean not null default true
);

alter table public.navegacion enable row level security;

drop policy if exists "navegacion lectura publica" on public.navegacion;
create policy "navegacion lectura publica"
  on public.navegacion for select
  to anon, authenticated
  using (activo);

drop policy if exists "navegacion admin" on public.navegacion;
create policy "navegacion admin"
  on public.navegacion for all
  to authenticated
  using (true) with check (true);

grant select on public.navegacion to anon, authenticated;
grant all on public.navegacion to authenticated;

insert into public.navegacion (etiqueta, href, orden)
select * from (values
  ('La carta', '#carta', 1),
  ('Sobre la Moño', '#sobre', 2),
  ('Dónde encontrarnos', '#visita', 3)
) as v(etiqueta, href, orden)
where not exists (select 1 from public.navegacion);

-- ---------- seguimiento del pedido ----------
alter table public.pedidos add column if not exists codigo text;
alter table public.pedidos
  alter column codigo set default upper(substr(md5(random()::text), 1, 6));
create unique index if not exists pedidos_codigo_idx on public.pedidos (codigo);

-- consulta pública por código, solo pedidos de las últimas 12 horas
create or replace function public.estado_pedido(p_codigo text)
returns table (
  codigo text,
  cliente text,
  estado text,
  total numeric,
  items jsonb,
  nota text,
  created_at timestamptz,
  actualizado_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select p.codigo, p.cliente, p.estado, p.total, p.items, p.nota, p.created_at, p.actualizado_at
  from public.pedidos p
  where upper(p.codigo) = upper(trim(p_codigo))
    and p.created_at > now() - interval '12 hours'
  limit 1;
$$;

grant execute on function public.estado_pedido(text) to anon, authenticated;
