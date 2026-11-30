-- Crea un producto y, opcionalmente, su stock inicial en un local, en una sola transacción.
-- El stock inicial queda registrado como movimiento de 'entrada' (nota "Stock inicial").
-- Solo admin: el catálogo de productos es global.
-- Devuelve: {"producto_id": "<uuid>", "cantidad": <int|null>}

create function public.crear_producto(
  p_nombre text,
  p_codigo text,
  p_precio numeric,
  p_local uuid default null,
  p_cantidad integer default 0
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := trim(coalesce(p_nombre, ''));
  v_codigo text := trim(coalesce(p_codigo, ''));
  v_producto uuid;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if not privado.es_admin() then
    raise exception 'Solo un administrador puede crear productos' using errcode = '42501';
  end if;
  if length(v_nombre) = 0 or length(v_nombre) > 120 then
    raise exception 'El nombre es obligatorio (máximo 120 caracteres)' using errcode = '22023';
  end if;
  if length(v_codigo) = 0 or length(v_codigo) > 64 then
    raise exception 'El código de barras es obligatorio (máximo 64 caracteres)' using errcode = '22023';
  end if;
  if p_precio is null or p_precio < 0 or p_precio <> trunc(p_precio) or p_precio > 9999999999 then
    raise exception 'El precio debe ser en pesos enteros, sin centavos' using errcode = '22023';
  end if;
  if p_cantidad is null or p_cantidad < 0 or p_cantidad > 100000 then
    raise exception 'La cantidad inicial debe estar entre 0 y 100000' using errcode = '22023';
  end if;
  if p_cantidad > 0 then
    if p_local is null then
      raise exception 'Elige el local donde queda el stock inicial' using errcode = '22023';
    end if;
    if not exists (select 1 from public.locales where id = p_local) then
      raise exception 'El local no existe' using errcode = '22023';
    end if;
  end if;

  begin
    insert into public.productos (nombre, codigo_barras, precio)
    values (v_nombre, v_codigo, p_precio)
    returning id into v_producto;
  exception when unique_violation then
    raise exception 'Ya existe un producto con el código de barras %', v_codigo using errcode = '23505';
  end;

  if p_cantidad > 0 then
    insert into public.existencias (producto_id, local_id, cantidad)
    values (v_producto, p_local, p_cantidad);
    insert into public.movimientos (producto_id, local_id, tipo, cantidad, nota, usuario_id)
    values (v_producto, p_local, 'entrada', p_cantidad, 'Stock inicial', auth.uid());
  end if;

  return jsonb_build_object('producto_id', v_producto,
                            'cantidad', case when p_cantidad > 0 then p_cantidad end);
end $$;

revoke execute on function public.crear_producto(text, text, numeric, uuid, integer) from public, anon;
grant execute on function public.crear_producto(text, text, numeric, uuid, integer) to authenticated;
