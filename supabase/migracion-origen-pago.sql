-- Migración para bases ya creadas (idempotente)
alter table public.pedidos add column if not exists origen text not null default 'web';
do $$ begin
  alter table public.pedidos add constraint pedidos_origen_check
    check (origen in ('web', 'whatsapp', 'manual'));
exception when duplicate_object then null;
end $$;
alter table public.pedidos add column if not exists pago text;
alter table public.pedidos add column if not exists actualizado_at timestamptz;
create index if not exists pedidos_estado_idx on public.pedidos (estado);
