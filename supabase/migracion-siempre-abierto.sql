-- Pruebas: ignorar el horario sin borrar la configuración
alter table public.configuracion
  add column if not exists forzar_abierto boolean not null default false;
