-- Mueve los helpers de RLS a un esquema no expuesto por la API REST.
-- Las políticas siguen funcionando (referencian la función por OID).
create schema if not exists privado;
grant usage on schema privado to authenticated;
alter function public.es_admin() set schema privado;
alter function public.mi_local() set schema privado;
alter function public.crear_perfil() set schema privado;

create or replace function public.registrar_entrada(
  p_producto uuid, p_local uuid, p_cantidad integer, p_nota text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_nueva integer;
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad debe ser mayor que cero'; end if;
  if not (privado.es_admin() or p_local = privado.mi_local()) then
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
