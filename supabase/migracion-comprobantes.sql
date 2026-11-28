-- Comprobante de pago adjunto al pedido
alter table public.pedidos add column if not exists comprobante_url text;

-- Bucket público (nombres aleatorios) para las capturas de Pago Móvil
insert into storage.buckets (id, name, public)
values ('comprobantes', 'comprobantes', true)
on conflict (id) do nothing;

drop policy if exists "comprobantes subida" on storage.objects;
create policy "comprobantes subida"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'comprobantes');

drop policy if exists "comprobantes lectura" on storage.objects;
create policy "comprobantes lectura"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'comprobantes');

drop policy if exists "comprobantes admin" on storage.objects;
create policy "comprobantes admin"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'comprobantes')
  with check (bucket_id = 'comprobantes');
