-- Fase 1: esquema base, RLS y RPC de entradas de stock.
-- El stock (existencias, movimientos, ventas) solo se escribe vía funciones RPC.

create table public.locales (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  direccion text,
  creado_en timestamptz not null default now()
);

create table public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  local_id uuid references public.locales on delete restrict,
  rol text not null default 'vendedor' check (rol in ('admin', 'vendedor')),
  nombre text,
  email text
);
create index on public.perfiles (local_id);

create table public.productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  codigo_barras text not null unique check (length(trim(codigo_barras)) > 0),
  precio numeric(12, 2) not null check (precio >= 0),
  creado_en timestamptz not null default now()
);

create table public.existencias (
  producto_id uuid not null references public.productos on delete cascade,
  local_id uuid not null references public.locales on delete cascade,
  cantidad integer not null default 0 check (cantidad >= 0),
  primary key (producto_id, local_id)
);
create index on public.existencias (local_id);

create table public.ventas (
  id uuid primary key default gen_random_uuid(),
  numero integer not null unique,
  local_id uuid not null references public.locales,
  usuario_id uuid not null default auth.uid() references auth.users,
  total numeric(12, 2) not null check (total >= 0),
  fecha timestamptz not null default now()
);
create index on public.ventas (local_id, fecha desc);

create table public.venta_items (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references public.ventas on delete cascade,
  producto_id uuid not null references public.productos,
  cantidad integer not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null check (precio_unitario >= 0)
);
create index on public.venta_items (venta_id);

create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos,
  local_id uuid not null references public.locales,
  tipo text not null check (tipo in ('entrada', 'venta', 'salida')),
  cantidad integer not null check (cantidad > 0),
  venta_id uuid references public.ventas,
  nota text,
  fecha timestamptz not null default now(),
  usuario_id uuid not null default auth.uid() references auth.users
);
create index on public.movimientos (local_id, fecha desc);
create index on public.movimientos (producto_id);

create table public.consecutivos (
  clave text primary key,
  ultimo integer not null default 0
);
insert into public.consecutivos (clave, ultimo) values ('factura_prueba', 0);

-- Helpers. security definer para leer perfiles sin recursión de RLS.
create function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin')
$$;

create function public.mi_local() returns uuid
language sql stable security definer set search_path = '' as $$
  select local_id from public.perfiles where id = auth.uid()
$$;

-- Perfil automático (vendedor sin local) al registrarse un usuario.
create function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;

create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- RLS
alter table public.locales enable row level security;
alter table public.perfiles enable row level security;
alter table public.productos enable row level security;
alter table public.existencias enable row level security;
alter table public.ventas enable row level security;
alter table public.venta_items enable row level security;
alter table public.movimientos enable row level security;
alter table public.consecutivos enable row level security; -- sin políticas: solo vía RPC

create policy "ver locales" on public.locales for select to authenticated
  using ((select public.es_admin()) or id = (select public.mi_local()));
create policy "admin crea locales" on public.locales for insert to authenticated
  with check ((select public.es_admin()));
create policy "admin edita locales" on public.locales for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin borra locales" on public.locales for delete to authenticated
  using ((select public.es_admin()));

create policy "ver perfiles" on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select public.es_admin()));
create policy "admin edita perfiles" on public.perfiles for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "ver productos" on public.productos for select to authenticated using (true);
create policy "admin crea productos" on public.productos for insert to authenticated
  with check ((select public.es_admin()));
create policy "admin edita productos" on public.productos for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin borra productos" on public.productos for delete to authenticated
  using ((select public.es_admin()));

create policy "ver existencias" on public.existencias for select to authenticated
  using ((select public.es_admin()) or local_id = (select public.mi_local()));
create policy "ver movimientos" on public.movimientos for select to authenticated
  using ((select public.es_admin()) or local_id = (select public.mi_local()));
create policy "ver ventas" on public.ventas for select to authenticated
  using ((select public.es_admin()) or local_id = (select public.mi_local()));
create policy "ver items" on public.venta_items for select to authenticated
  using (exists (
    select 1 from public.ventas v
    where v.id = venta_id and ((select public.es_admin()) or v.local_id = (select public.mi_local()))
  ));

-- RPC: entrada de stock
create function public.registrar_entrada(
  p_producto uuid, p_local uuid, p_cantidad integer, p_nota text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_nueva integer;
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad debe ser mayor que cero'; end if;
  if not (public.es_admin() or p_local = public.mi_local()) then
    raise exception 'Sin permiso sobre este local';
  end if;

  insert into public.existencias (producto_id, local_id, cantidad)
  values (p_producto, p_local, p_cantidad)
  on conflict (producto_id, local_id)
  do update set cantidad = public.existencias.cantidad + excluded.cantidad
  returning cantidad into v_nueva;

  insert into public.movimientos (producto_id, local_id, tipo, cantidad, nota, usuario_id)
  values (p_producto, p_local, 'entrada', p_cantidad, nullif(trim(p_nota), ''), auth.uid());

  return v_nueva;
end $$;

-- Permisos de ejecución: solo usuarios autenticados.
revoke execute on function public.registrar_entrada(uuid, uuid, integer, text) from public, anon;
grant execute on function public.registrar_entrada(uuid, uuid, integer, text) to authenticated;
revoke execute on function public.crear_perfil() from public, anon, authenticated;
revoke execute on function public.es_admin() from public, anon;
revoke execute on function public.mi_local() from public, anon;
grant execute on function public.es_admin() to authenticated;
grant execute on function public.mi_local() to authenticated;
