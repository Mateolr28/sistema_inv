-- Límites de datos (revisión fase 4): precios en pesos enteros y longitudes acotadas,
-- para que la factura PDF siempre cuadre y quepa en la página.
alter table public.productos
  add constraint productos_precio_entero check (precio = trunc(precio)),
  add constraint productos_nombre_largo check (length(nombre) <= 120),
  add constraint productos_codigo_largo check (length(codigo_barras) <= 64);

alter table public.locales
  add constraint locales_nombre_largo check (length(nombre) <= 120),
  add constraint locales_direccion_largo check (direccion is null or length(direccion) <= 200);
