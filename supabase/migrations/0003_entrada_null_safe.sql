-- Corrige registrar_entrada: un usuario sin local (mi_local() NULL) pasaba el control de permisos.
-- Añade validaciones de existencia y rango, y privilegios por defecto en el esquema privado.

alter default privileges in schema privado revoke execute on functions from public;

create or replace function public.registrar_entrada(
  p_producto uuid, p_local uuid, p_cantidad integer, p_nota text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_mi_local uuid := privado.mi_local();
  v_nueva integer;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if p_local is null or p_producto is null then
    raise exception 'Falta el local o el producto' using errcode = '22023';
  end if;
  if not privado.es_admin() and (v_mi_local is null or p_local is distinct from v_mi_local) then
    raise exception 'Sin permiso sobre este local' using errcode = '42501';
  end if;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > 100000 then
    raise exception 'La cantidad debe estar entre 1 y 100000' using errcode = '22023';
  end if;
  if length(coalesce(p_nota, '')) > 500 then
    raise exception 'La nota no puede superar 500 caracteres' using errcode = '22023';
  end if;
  if not exists (select 1 from public.locales where id = p_local) then
    raise exception 'El local no existe' using errcode = '22023';
  end if;
  if not exists (select 1 from public.productos where id = p_producto) then
    raise exception 'El producto no existe' using errcode = '22023';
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

-- Estado explícito de permisos (no depender del historial de migraciones).
revoke execute on function public.registrar_entrada(uuid, uuid, integer, text) from public, anon;
grant execute on function public.registrar_entrada(uuid, uuid, integer, text) to authenticated;
revoke execute on function privado.es_admin() from public, anon;
revoke execute on function privado.mi_local() from public, anon;
grant execute on function privado.es_admin() to authenticated;
grant execute on function privado.mi_local() to authenticated;
revoke execute on function privado.crear_perfil() from public, anon, authenticated;
