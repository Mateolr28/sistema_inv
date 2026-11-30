-- Correcciones de la revisión de registrar_venta:
--  * Sin tabla temporal (riesgo en SECURITY DEFINER y carga de catálogo): arrays.
--  * Cantidades como 1.0 se convierten bien (numeric -> integer).
--  * Validaciones con CASE (no depender del orden de evaluación de OR).
--  * Límite de 1000 por producto tras agrupar; total con error claro si desborda.
--  * Clave de idempotencia: un reintento devuelve la misma venta.
--  * Copia de datos para la factura (nombre/código de producto, nombre/dirección de local, orden de línea).

alter table public.ventas
  add column idempotencia uuid unique,
  add column local_nombre text,
  add column local_direccion text;

alter table public.venta_items
  add column linea smallint,
  add column nombre_producto text,
  add column codigo_barras text;

-- Rellena ventas existentes (si las hubiera) y luego exige los campos.
update public.ventas v set local_nombre = l.nombre, local_direccion = l.direccion
from public.locales l where l.id = v.local_id and v.local_nombre is null;
update public.venta_items i set nombre_producto = p.nombre, codigo_barras = p.codigo_barras
from public.productos p where p.id = i.producto_id and i.nombre_producto is null;
with n as (select id, row_number() over (partition by venta_id order by id) as k from public.venta_items where linea is null)
update public.venta_items i set linea = n.k from n where n.id = i.id;

alter table public.ventas alter column local_nombre set not null;
alter table public.venta_items
  alter column linea set not null,
  alter column nombre_producto set not null,
  alter column codigo_barras set not null,
  add constraint venta_items_linea_unica unique (venta_id, linea);

drop function public.registrar_venta(uuid, jsonb);

create function public.registrar_venta(p_local uuid, p_items jsonb, p_idempotencia uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_mi_local uuid := privado.mi_local();
  v_existente record;
  v_local record;
  v_ids uuid[];
  v_cants integer[];
  v_precios numeric(12, 2)[] := '{}';
  v_nombres text[] := '{}';
  v_codigos text[] := '{}';
  v_prod record;
  v_disponible integer;
  v_total numeric(12, 2);
  v_numero integer;
  v_venta uuid;
  i integer;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if p_local is null or p_idempotencia is null then
    raise exception 'Falta el local o la clave de la venta' using errcode = '22023';
  end if;
  if not privado.es_admin() and (v_mi_local is null or p_local is distinct from v_mi_local) then
    raise exception 'Sin permiso sobre este local' using errcode = '42501';
  end if;

  -- Idempotencia: serializa reintentos con la misma clave y devuelve la venta ya hecha.
  perform pg_advisory_xact_lock(hashtextextended(p_idempotencia::text, 0));
  select v.id, v.numero, v.total, v.usuario_id into v_existente
  from public.ventas v where v.idempotencia = p_idempotencia;
  if found then
    if v_existente.usuario_id is distinct from auth.uid() then
      raise exception 'Clave de venta inválida' using errcode = '22023';
    end if;
    return jsonb_build_object('venta_id', v_existente.id, 'numero', v_existente.numero,
                              'total', v_existente.total, 'repetida', true);
  end if;

  select l.nombre, l.direccion into v_local from public.locales l where l.id = p_local;
  if not found then
    raise exception 'El local no existe' using errcode = '22023';
  end if;

  if (case when jsonb_typeof(p_items) is distinct from 'array' then true
           else jsonb_array_length(p_items) = 0 end) then
    raise exception 'La venta no tiene productos' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'La venta no puede tener más de 100 líneas' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where case
      when jsonb_typeof(e) <> 'object' then true
      when jsonb_typeof(e -> 'producto_id') is distinct from 'string' then true
      when (e ->> 'producto_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then true
      when jsonb_typeof(e -> 'cantidad') is distinct from 'number' then true
      when (e ->> 'cantidad')::numeric <> trunc((e ->> 'cantidad')::numeric) then true
      when (e ->> 'cantidad')::numeric not between 1 and 1000 then true
      else false
    end
  ) then
    raise exception 'Hay líneas de venta inválidas (cantidad entera entre 1 y 1000)' using errcode = '22023';
  end if;

  -- Agrupa productos repetidos; orden fijo por producto_id para evitar interbloqueos.
  select array_agg(s.producto_id order by s.producto_id), array_agg(s.cantidad order by s.producto_id)
  into v_ids, v_cants
  from (
    select (e ->> 'producto_id')::uuid as producto_id,
           sum((e ->> 'cantidad')::numeric)::integer as cantidad
    from jsonb_array_elements(p_items) e
    group by 1
  ) s;

  for i in 1 .. array_length(v_ids, 1) loop
    if v_cants[i] > 1000 then
      raise exception 'No se pueden vender más de 1000 unidades de un mismo producto' using errcode = '22023';
    end if;

    select p.precio, p.nombre, p.codigo_barras into v_prod
    from public.productos p where p.id = v_ids[i]
    for share;
    if not found then
      raise exception 'Un producto de la venta no existe' using errcode = '22023';
    end if;

    update public.existencias x
    set cantidad = x.cantidad - v_cants[i]
    where x.producto_id = v_ids[i] and x.local_id = p_local and x.cantidad >= v_cants[i];
    if not found then
      select coalesce((select x.cantidad from public.existencias x
                       where x.producto_id = v_ids[i] and x.local_id = p_local), 0)
      into v_disponible;
      raise exception 'Stock insuficiente de "%": hay %, se piden %', v_prod.nombre, v_disponible, v_cants[i]
        using errcode = 'P0001';
    end if;

    v_precios := v_precios || v_prod.precio;
    v_nombres := v_nombres || v_prod.nombre;
    v_codigos := v_codigos || v_prod.codigo_barras;
  end loop;

  begin
    select sum(u.c * u.p) into v_total from unnest(v_cants, v_precios) as u(c, p);
  exception when numeric_value_out_of_range then
    raise exception 'El total de la venta es demasiado grande' using errcode = '22003';
  end;

  -- Número consecutivo: el contador queda bloqueado hasta el fin de la transacción (sin huecos).
  update public.consecutivos set ultimo = ultimo + 1
  where clave = 'factura_prueba'
  returning ultimo into v_numero;
  if v_numero is null then
    raise exception 'Falta el contador de facturas' using errcode = 'P0001';
  end if;

  insert into public.ventas (numero, local_id, usuario_id, total, idempotencia, local_nombre, local_direccion)
  values (v_numero, p_local, auth.uid(), v_total, p_idempotencia, v_local.nombre, v_local.direccion)
  returning id into v_venta;

  insert into public.venta_items (venta_id, linea, producto_id, cantidad, precio_unitario, nombre_producto, codigo_barras)
  select v_venta, u.k, u.id, u.c, u.p, u.n, u.cb
  from unnest(v_ids, v_cants, v_precios, v_nombres, v_codigos) with ordinality as u(id, c, p, n, cb, k);

  insert into public.movimientos (producto_id, local_id, tipo, cantidad, venta_id, usuario_id)
  select u.id, p_local, 'venta', u.c, v_venta, auth.uid()
  from unnest(v_ids, v_cants) as u(id, c);

  return jsonb_build_object('venta_id', v_venta, 'numero', v_numero, 'total', v_total, 'repetida', false);
end $$;

revoke execute on function public.registrar_venta(uuid, jsonb, uuid) from public, anon;
grant execute on function public.registrar_venta(uuid, jsonb, uuid) to authenticated;
