-- Contador de visitas: una fila por persona y día (hora de Venezuela)
create table if not exists public.visitas (
  id bigserial primary key,
  creado timestamptz not null default now(),
  dia date not null default ((now() at time zone 'America/Caracas')::date),
  ruta text,
  referidor text,
  dispositivo text
);

create index if not exists visitas_dia_idx on public.visitas (dia);

alter table public.visitas enable row level security;

drop policy if exists "visitas_insert_anon" on public.visitas;
create policy "visitas_insert_anon" on public.visitas
  for insert to anon, authenticated with check (true);

drop policy if exists "visitas_select_auth" on public.visitas;
create policy "visitas_select_auth" on public.visitas
  for select to authenticated using (true);

grant insert on public.visitas to anon;
grant usage, select on sequence public.visitas_id_seq to anon;

grant select on public.visitas to authenticated;
