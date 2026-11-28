-- Menú de navegación editable desde el panel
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

grant usage on schema public to anon, authenticated;
grant select on public.navegacion to anon, authenticated;
grant all on public.navegacion to authenticated;

insert into public.navegacion (etiqueta, href, orden)
select * from (values
  ('La carta', '#carta', 1),
  ('Sobre la Moño', '#sobre', 2),
  ('Dónde encontrarnos', '#visita', 3)
) as v(etiqueta, href, orden)
where not exists (select 1 from public.navegacion);
