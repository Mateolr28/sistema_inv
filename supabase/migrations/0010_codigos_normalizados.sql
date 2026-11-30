-- Normalización de códigos de barras (revisión de 0009):
--  * Se limpian espacios y caracteres de control de los extremos (lectores USB envían \r o \t).
--  * UPC-A (12 dígitos) se guarda como EAN-13 anteponiendo '0', igual que lo hace el frontend
--    (src/lib/codigo.ts). Así la cámara (12 dígitos) y el lector USB (13) encuentran el mismo producto.
--  * La tabla solo acepta ASCII imprimible sin espacios en el código.
--  * El alta de productos pasa solo por crear_producto (se quita el insert directo del admin).

create function privado.normalizar_codigo(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when c ~ '^[0-9]{12}$' then '0' || c
    else c
  end
  from (select regexp_replace(coalesce(p, ''), '^[[:space:][:cntrl:]]+|[[:space:][:cntrl:]]+$', '', 'g') as c) s
$$;
revoke execute on function privado.normalizar_codigo(text) from public, anon;
grant execute on function privado.normalizar_codigo(text) to authenticated;

-- Datos existentes
update public.productos set codigo_barras = privado.normalizar_codigo(codigo_barras)
where codigo_barras is distinct from privado.normalizar_codigo(codigo_barras);

alter table public.productos
  add constraint productos_codigo_imprimible check (codigo_barras ~ '^[!-~]+$');

drop policy "admin crea productos" on public.productos;

create or replace function public.crear_producto(
  p_nombre text,
  p_codigo text,
  p_precio numeric,
  p_local uuid default null,
  p_cantidad integer default 0
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := regexp_replace(coalesce(p_nombre, ''), '^[[:space:][:cntrl:]]+|[[:space:][:cntrl:]]+$', '', 'g');
  v_codigo text := privado.normalizar_codigo(p_codigo);
  v_producto uuid;
  v_constraint text;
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
  if v_codigo !~ '^[!-~]+$' then
    raise exception 'El código de barras solo puede tener letras, números y símbolos, sin espacios' using errcode = '22023';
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
    perform 1 from public.locales where id = p_local for key share;
    if not found then
      raise exception 'El local no existe' using errcode = '22023';
    end if;
  end if;

  begin
    insert into public.productos (nombre, codigo_barras, precio)
    values (v_nombre, v_codigo, p_precio)
    returning id into v_producto;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'productos_codigo_barras_key' then
      raise exception 'Ya existe un producto con el código de barras "%"', v_codigo using errcode = '23505';
    end if;
    raise;
  end;

  if p_cantidad > 0 then
    insert into public.existencias (producto_id, local_id, cantidad)
    values (v_producto, p_local, p_cantidad);
    insert into public.movimientos (producto_id, local_id, tipo, cantidad, nota, usuario_id)
    values (v_producto, p_local, 'entrada', p_cantidad, 'Stock inicial', auth.uid());
  end if;

  return jsonb_build_object('producto_id', v_producto, 'codigo_barras', v_codigo,
                            'cantidad', case when p_cantidad > 0 then p_cantidad end);
end $$;
