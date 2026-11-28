-- Productos que se ofrecen rápido en el carrito (refresco, postre…)
alter table public.productos add column if not exists sugerido boolean not null default false;

insert into public.productos (nombre, categoria, precio, descripcion, activo, destacado, sugerido, orden)
select 'Refresco', 'Bebidas', '$1', 'Lata o botella bien fría.', true, false, true, 10
where not exists (select 1 from public.productos where nombre = 'Refresco');
