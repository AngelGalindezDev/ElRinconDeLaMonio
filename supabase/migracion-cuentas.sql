-- Descuentos y contabilidad
alter table public.productos add column if not exists precio_antes text;

create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  descripcion text not null,
  monto numeric(10, 2) not null,
  fecha date not null default current_date,
  created_at timestamptz not null default now()
);

alter table public.gastos enable row level security;

drop policy if exists "gastos admin" on public.gastos;
create policy "gastos admin"
  on public.gastos for all
  to authenticated
  using (true) with check (true);

grant usage on schema public to authenticated;
grant all on public.gastos to authenticated;
