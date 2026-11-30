-- Datos FICTICIOS para la demo. No contiene datos reales de clientes.
-- Usuarios de prueba. Las contraseñas NO van en el repo: reemplaza CAMBIAR_* antes de ejecutar
-- (las de la demo actual están en supabase/credenciales-demo.local, ignorado por git).
--   admin@demo.test     (rol admin, ve todos los locales)
--   vendedor@demo.test  (rol vendedor, solo "Local Centro")

insert into public.locales (id, nombre, direccion) values
  ('11111111-1111-1111-1111-111111111111', 'Local Centro', 'Calle 10 # 5-20 (ficticia)'),
  ('22222222-2222-2222-2222-222222222222', 'Local Norte', 'Carrera 15 # 100-30 (ficticia)')
on conflict (id) do nothing;

-- Códigos EAN-13 con prefijo 20 (uso interno, no colisionan con productos reales).
insert into public.productos (nombre, codigo_barras, precio) values
  ('Labial mate rojo', '2000000000015', 32000),
  ('Base líquida tono 2', '2000000000022', 58000),
  ('Máscara de pestañas', '2000000000039', 41000),
  ('Esmalte nude', '2000000000046', 12000),
  ('Crema hidratante 50 ml', '2000000000053', 45000),
  ('Protector solar FPS 50', '2000000000060', 62000),
  ('Shampoo 400 ml', '2000000000077', 28000),
  ('Acondicionador 400 ml', '2000000000084', 29000),
  ('Perfume floral 30 ml', '2000000000091', 120000),
  ('Delineador negro', '2000000000107', 18000),
  ('Rubor durazno', '2000000000114', 35000),
  ('Desmaquillante bifásico', '2000000000121', 39000),
  ('Sérum vitamina C', '2000000000138', 85000),
  ('Brocha para base', '2000000000145', 24000),
  ('Gel antibacterial 60 ml', '2000000000152', 8000)
on conflict (codigo_barras) do nothing;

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

-- Stock inicial con su movimiento de entrada (historial consistente).
do $$
declare
  p record;
  l uuid;
begin
  foreach l in array array['11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid]
  loop
    for p in select id from public.productos loop
      if not exists (select 1 from public.existencias where producto_id = p.id and local_id = l) then
        insert into public.existencias (producto_id, local_id, cantidad) values (p.id, l, 10);
        insert into public.movimientos (producto_id, local_id, tipo, cantidad, nota, usuario_id)
        values (p.id, l, 'entrada', 10, 'Stock inicial (seed)', 'aaaaaaaa-0000-0000-0000-000000000001');
      end if;
    end loop;
  end loop;
end $$;
