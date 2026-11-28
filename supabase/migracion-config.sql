-- Productos agotados
alter table public.productos add column if not exists agotado boolean not null default false;

-- Configuración del negocio (horarios y estado de la tienda)
create table if not exists public.configuracion (
  id int primary key default 1,
  abierto boolean not null default true,
  dias jsonb not null default '[]'::jsonb,
  margen_minutos int not null default 120,
  updated_at timestamptz not null default now(),
  constraint configuracion_unica check (id = 1)
);

insert into public.configuracion (id, dias)
values (1, '[{"dia":5,"desde":"16:00","hasta":"23:00"},{"dia":6,"desde":"16:00","hasta":"23:00"},{"dia":0,"desde":"16:00","hasta":"23:00"}]'::jsonb)
on conflict (id) do nothing;

alter table public.configuracion enable row level security;

drop policy if exists "configuracion lectura" on public.configuracion;
create policy "configuracion lectura"
  on public.configuracion for select
  to anon, authenticated
  using (true);

drop policy if exists "configuracion admin" on public.configuracion;
create policy "configuracion admin"
  on public.configuracion for all
  to authenticated
  using (true) with check (true);

grant select on public.configuracion to anon, authenticated;
grant all on public.configuracion to authenticated;
