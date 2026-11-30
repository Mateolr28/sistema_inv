# Inventario Demo

MVP de inventario multi-local con React + TypeScript + Supabase. **Demo con datos ficticios.**

## Estado
- [x] Fase 1: locales, productos y existencias (entradas de stock, lector USB con código + Enter)
- [x] Fase 2: venta por escaneo (lector USB y cámara del celular), con numeración consecutiva e idempotencia
- [x] Fase 3: historial de movimientos (filtros por local, tipo y fechas) y salidas con motivo
- [x] Fase 4: factura PDF de prueba ("DOCUMENTO DE PRUEBA, SIN VALIDEZ FISCAL", no es factura electrónica DIAN)

## Desarrollo
```bash
cp .env.example .env.local   # completa URL y publishable key de Supabase
npm install
npm run dev                  # http://localhost:5173
npm run dev:https            # HTTPS en la red local, para probar la cámara desde el celular
```

## Base de datos
- Migraciones en `supabase/migrations/` (aplicar en orden).
- `supabase/seed.sql` crea datos ficticios; reemplaza las contraseñas `CAMBIAR_*` antes de ejecutarlo.
- Seguridad: RLS por local (cada usuario solo ve su local; admin ve todos). El stock solo se modifica mediante funciones RPC.

## Factura de prueba
`node --experimental-strip-types scripts/ejemplo-factura.ts` genera un PDF de ejemplo (45 ítems, textos al límite) en la carpeta temporal del sistema, para revisar el diseño sin la app.
