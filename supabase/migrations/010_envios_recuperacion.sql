-- 010 (27-dic-2026): límite de envíos de "Olvidé mi contraseña".
-- Solo agrega una tabla; no toca datos ni cuentas existentes.
-- Guarda solo huellas (sha256) del correo y del origen, nunca el correo ni la dirección.
-- Solo la usa la función del servidor olvide-contrasena (llave de servicio):
-- la app no la puede leer ni escribir (RLS sin políticas y sin permisos para anon/authenticated).
-- La misma función borra las filas de más de un día.

create table if not exists public.envios_recuperacion (
  id bigint generated always as identity primary key,
  correo_huella text not null,
  origen_huella text not null,
  creado_en timestamptz not null default now()
);
create index if not exists envios_recuperacion_correo on public.envios_recuperacion (correo_huella, creado_en);
create index if not exists envios_recuperacion_origen on public.envios_recuperacion (origen_huella, creado_en);
alter table public.envios_recuperacion enable row level security;
revoke all on table public.envios_recuperacion from anon, authenticated;
