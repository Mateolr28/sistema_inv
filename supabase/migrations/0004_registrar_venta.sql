-- Fase 2: venta atómica. Descuenta existencias, crea la venta con número consecutivo
-- (sin huecos: el contador se actualiza en la misma transacción), guarda ítems con el
-- precio del servidor y registra movimientos tipo 'venta'.
--
-- p_items: [{"producto_id": "<uuid>", "cantidad": <entero>}, ...]
-- Devuelve: {"venta_id": "<uuid>", "numero": <int>, "total": <numeric>}

create or replace function public.registrar_venta(p_local uuid, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_mi_local uuid := privado.mi_local();
  v_item record;
  v_precio numeric(12, 2);
  v_nombre text;
  v_disponible integer;
  v_total numeric(12, 2) := 0;
  v_numero integer;
  v_venta uuid;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if p_local is null then
    raise exception 'Falta el local' using errcode = '22023';
  end if;
  if not privado.es_admin() and (v_mi_local is null or p_local is distinct from v_mi_local) then
    raise exception 'Sin permiso sobre este local' using errcode = '42501';
  end if;
  if not exists (select 1 from public.locales where id = p_local) then
    raise exception 'El local no existe' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'La venta no puede tener más de 100 líneas' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e -> 'producto_id') is distinct from 'string'
       or (e ->> 'producto_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(e -> 'cantidad') is distinct from 'number'
       or (e ->> 'cantidad')::numeric <> trunc((e ->> 'cantidad')::numeric)
       or (e ->> 'cantidad')::numeric not between 1 and 1000
  ) then
    raise exception 'Hay líneas de venta inválidas (cantidad entera entre 1 y 1000)' using errcode = '22023';
  end if;

  -- Agrupa productos repetidos y procesa en orden fijo para evitar interbloqueos.
  create temp table if not exists _venta_lineas (producto_id uuid primary key, cantidad integer not null, precio numeric(12, 2))
    on commit drop;
  truncate _venta_lineas;
  insert into _venta_lineas (producto_id, cantidad)
  select (e ->> 'producto_id')::uuid, sum((e ->> 'cantidad')::integer)
  from jsonb_array_elements(p_items) e
  group by 1;

  for v_item in select producto_id, cantidad from _venta_lineas order by producto_id loop
    select p.precio, p.nombre into v_precio, v_nombre
    from public.productos p where p.id = v_item.producto_id
    for share;
    if not found then
      raise exception 'Un producto de la venta no existe' using errcode = '22023';
    end if;

    update public.existencias x
    set cantidad = x.cantidad - v_item.cantidad
    where x.producto_id = v_item.producto_id and x.local_id = p_local and x.cantidad >= v_item.cantidad;
    if not found then
      select coalesce((select x.cantidad from public.existencias x
                       where x.producto_id = v_item.producto_id and x.local_id = p_local), 0)
      into v_disponible;
      raise exception 'Stock insuficiente de "%": hay %, se piden %', v_nombre, v_disponible, v_item.cantidad
        using errcode = 'P0001';
    end if;

    update _venta_lineas set precio = v_precio where producto_id = v_item.producto_id;
    v_total := v_total + v_precio * v_item.cantidad;
  end loop;

  -- Número consecutivo: bloquea la fila del contador hasta el final de la transacción.
  update public.consecutivos set ultimo = ultimo + 1
  where clave = 'factura_prueba'
  returning ultimo into v_numero;
  if v_numero is null then
    raise exception 'Falta el contador de facturas' using errcode = 'P0001';
  end if;

  insert into public.ventas (numero, local_id, usuario_id, total)
  values (v_numero, p_local, auth.uid(), v_total)
  returning id into v_venta;

  insert into public.venta_items (venta_id, producto_id, cantidad, precio_unitario)
  select v_venta, l.producto_id, l.cantidad, l.precio from _venta_lineas l;

  insert into public.movimientos (producto_id, local_id, tipo, cantidad, venta_id, usuario_id)
  select l.producto_id, p_local, 'venta', l.cantidad, v_venta, auth.uid() from _venta_lineas l;

  return jsonb_build_object('venta_id', v_venta, 'numero', v_numero, 'total', v_total);
end $$;

revoke execute on function public.registrar_venta(uuid, jsonb) from public, anon;
grant execute on function public.registrar_venta(uuid, jsonb) to authenticated;
