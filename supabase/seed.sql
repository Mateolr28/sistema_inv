-- Datos FICTICIOS para la demo. No contiene datos reales de clientes.
-- Usuarios de prueba. Las contraseñas NO van en el repo: reemplaza CAMBIAR_* antes de ejecutar
-- (las de la demo actual están en supabase/credenciales-demo.local, ignorado por git).
--   admin@demo.test     (rol admin, ve todos los locales)
--   vendedor@demo.test  (rol vendedor, solo "Local Centro")

insert into public.locales (id, nombre, direccion) values
  ('11111111-1111-1111-1111-111111111111', 'Local Centro', 'Calle 10 # 5-20 (ficticia)'),
  ('22222222-2222-2222-2222-222222222222', 'Local Norte', 'Carrera 15 # 100-30 (ficticia)')
on conflict (id) do nothing;

-- Sin productos de ejemplo: se registran desde la app escaneando el código de barras.

-- Usuarios de prueba (el trigger crear_perfil crea su fila en perfiles).
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'admin@demo.test', 'CAMBIAR_ADMIN'),
      ('aaaaaaaa-0000-0000-0000-000000000002'::uuid, 'vendedor@demo.test', 'CAMBIAR_VENDEDOR')
    ) as t(id, email, pass)
  loop
    if not exists (select 1 from auth.users where id = u.id) then
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new
      ) values (
        '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
        extensions.crypt(u.pass, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
      );
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), u.id, u.id::text,
        jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
        'email', now(), now(), now());
    end if;
  end loop;
end $$;

update public.perfiles set rol = 'admin', nombre = 'Admin Demo', local_id = null
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.perfiles set rol = 'vendedor', nombre = 'Vendedora Demo', local_id = '11111111-1111-1111-1111-111111111111'
  where id = 'aaaaaaaa-0000-0000-0000-000000000002';
