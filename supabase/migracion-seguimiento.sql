-- Seguimiento público del pedido por código, válido 12 horas
alter table public.pedidos add column if not exists codigo text;

update public.pedidos
  set codigo = upper(substr(md5(random()::text), 1, 6))
  where codigo is null;

alter table public.pedidos
  alter column codigo set default upper(substr(md5(random()::text), 1, 6));

create unique index if not exists pedidos_codigo_idx on public.pedidos (codigo);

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
  select
    p.codigo,
    p.cliente,
    p.estado,
    p.total,
    p.items,
    p.nota,
    p.created_at,
    p.actualizado_at
  from public.pedidos p
  where upper(p.codigo) = upper(trim(p_codigo))
    and p.created_at > now() - interval '12 hours'
  limit 1;
$$;

grant execute on function public.estado_pedido(text) to anon, authenticated;
