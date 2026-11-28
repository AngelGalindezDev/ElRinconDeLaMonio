-- WhatsApp del negocio, editable desde el panel
alter table public.configuracion add column if not exists whatsapp text;

update public.configuracion
  set whatsapp = coalesce(nullif(whatsapp, ''), '04245138531')
  where id = 1;
