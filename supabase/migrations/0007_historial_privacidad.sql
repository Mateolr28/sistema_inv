-- Correcciones de la revisión de 0006:
--  * El historial no muestra el email de otros usuarios a quien no es admin.
--  * Plan personalizado por ejecución (el filtro opcional por local usa su índice).
--  * Tope de offset; el límite del motivo se mide sobre el texto recortado.

create or replace function public.listar_movimientos(
  p_local uuid default null,
  p_tipo text default null,
  p_desde timestamptz default null,
  p_hasta timestamptz default null, -- exclusivo: enviar el día siguiente a las 00:00
  p_limite integer default 50,
  p_offset integer default 0
) returns table (
  id uuid,
  fecha timestamptz,
  tipo text,
  cantidad integer,
  nota text,
  venta_id uuid,
  venta_numero integer,
  producto_nombre text,
  codigo_barras text,
  local_nombre text,
  usuario text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_admin boolean := privado.es_admin();
  v_mi_local uuid := privado.mi_local();
  v_local uuid;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  if v_admin then
    v_local := p_local;
  else
    if v_mi_local is null then
      return;
    end if;
    if p_local is not null and p_local is distinct from v_mi_local then
      raise exception 'Sin permiso sobre este local' using errcode = '42501';
    end if;
    v_local := v_mi_local;
  end if;
  if p_tipo is not null and p_tipo not in ('entrada', 'venta', 'salida') then
    raise exception 'Tipo de movimiento inválido' using errcode = '22023';
  end if;

  return query
  select m.id, m.fecha, m.tipo, m.cantidad, m.nota, m.venta_id, v.numero,
         p.nombre, p.codigo_barras, l.nombre,
         case
           when pf.id is null then 'Usuario eliminado'
           when m.usuario_id = auth.uid() then coalesce(nullif(trim(pf.nombre), ''), 'Tú')
           else coalesce(nullif(trim(pf.nombre), ''),
                         case when v_admin then pf.email end,
                         'Usuario sin nombre')
         end
  from public.movimientos m
  join public.productos p on p.id = m.producto_id
  join public.locales l on l.id = m.local_id
  left join public.ventas v on v.id = m.venta_id
  left join public.perfiles pf on pf.id = m.usuario_id
  where (v_local is null or m.local_id = v_local)
    and (p_tipo is null or m.tipo = p_tipo)
    and (p_desde is null or m.fecha >= p_desde)
    and (p_hasta is null or m.fecha < p_hasta)
  order by m.fecha desc, m.id desc
  limit least(greatest(coalesce(p_limite, 50), 1), 200)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end $$;

alter function public.listar_movimientos(uuid, text, timestamptz, timestamptz, integer, integer)
  set plan_cache_mode = force_custom_plan;

create or replace function public.registrar_salida(
  p_producto uuid, p_local uuid, p_cantidad integer, p_motivo text
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_mi_local uuid := privado.mi_local();
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_nombre text;
  v_disponible integer;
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
  if length(v_motivo) = 0 then
    raise exception 'El motivo de la salida es obligatorio' using errcode = '22023';
  end if;
  if length(v_motivo) > 500 then
    raise exception 'El motivo no puede superar 500 caracteres' using errcode = '22023';
  end if;
  if not exists (select 1 from public.locales where id = p_local) then
    raise exception 'El local no existe' using errcode = '22023';
  end if;
  select nombre into v_nombre from public.productos where id = p_producto;
  if not found then
    raise exception 'El producto no existe' using errcode = '22023';
  end if;

  update public.existencias x
  set cantidad = x.cantidad - p_cantidad
  where x.producto_id = p_producto and x.local_id = p_local and x.cantidad >= p_cantidad
  returning x.cantidad into v_nueva;
  if not found then
    select coalesce((select x.cantidad from public.existencias x
                     where x.producto_id = p_producto and x.local_id = p_local), 0)
    into v_disponible;
    raise exception 'Stock insuficiente de "%": hay %, se quieren sacar %', v_nombre, v_disponible, p_cantidad
      using errcode = 'P0001';
  end if;

  insert into public.movimientos (producto_id, local_id, tipo, cantidad, nota, usuario_id)
  values (p_producto, p_local, 'salida', p_cantidad, v_motivo, auth.uid());

  return v_nueva;
end $$;
