// Generado desde Supabase (generate_typescript_types) y recortado a lo que usa la app.
// Regenerar cuando cambie el esquema.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: { PostgrestVersion: '17.1' }
  public: {
    Tables: {
      locales: {
        Row: { id: string; nombre: string; direccion: string | null; creado_en: string }
        Insert: { id?: string; nombre: string; direccion?: string | null; creado_en?: string }
        Update: { id?: string; nombre?: string; direccion?: string | null; creado_en?: string }
        Relationships: []
      }
      perfiles: {
        Row: { id: string; local_id: string | null; rol: string; nombre: string | null; email: string | null }
        Insert: { id: string; local_id?: string | null; rol?: string; nombre?: string | null; email?: string | null }
        Update: { id?: string; local_id?: string | null; rol?: string; nombre?: string | null; email?: string | null }
        Relationships: [
          { foreignKeyName: 'perfiles_local_id_fkey'; columns: ['local_id']; isOneToOne: false; referencedRelation: 'locales'; referencedColumns: ['id'] },
        ]
      }
      productos: {
        Row: { id: string; nombre: string; codigo_barras: string; precio: number; creado_en: string }
        Insert: { id?: string; nombre: string; codigo_barras: string; precio: number; creado_en?: string }
        Update: { id?: string; nombre?: string; codigo_barras?: string; precio?: number; creado_en?: string }
        Relationships: []
      }
      existencias: {
        Row: { producto_id: string; local_id: string; cantidad: number }
        Insert: { producto_id: string; local_id: string; cantidad?: number }
        Update: { producto_id?: string; local_id?: string; cantidad?: number }
        Relationships: [
          { foreignKeyName: 'existencias_local_id_fkey'; columns: ['local_id']; isOneToOne: false; referencedRelation: 'locales'; referencedColumns: ['id'] },
          { foreignKeyName: 'existencias_producto_id_fkey'; columns: ['producto_id']; isOneToOne: false; referencedRelation: 'productos'; referencedColumns: ['id'] },
        ]
      }
      movimientos: {
        Row: { id: string; producto_id: string; local_id: string; tipo: string; cantidad: number; venta_id: string | null; nota: string | null; fecha: string; usuario_id: string }
        Insert: { id?: string; producto_id: string; local_id: string; tipo: string; cantidad: number; venta_id?: string | null; nota?: string | null; fecha?: string; usuario_id?: string }
        Update: { id?: string; producto_id?: string; local_id?: string; tipo?: string; cantidad?: number; venta_id?: string | null; nota?: string | null; fecha?: string; usuario_id?: string }
        Relationships: [
          { foreignKeyName: 'movimientos_local_id_fkey'; columns: ['local_id']; isOneToOne: false; referencedRelation: 'locales'; referencedColumns: ['id'] },
          { foreignKeyName: 'movimientos_producto_id_fkey'; columns: ['producto_id']; isOneToOne: false; referencedRelation: 'productos'; referencedColumns: ['id'] },
        ]
      }
      ventas: {
        Row: { id: string; numero: number; local_id: string; usuario_id: string; total: number; fecha: string; idempotencia: string | null; local_nombre: string; local_direccion: string | null }
        Insert: { id?: string; numero: number; local_id: string; usuario_id?: string; total: number; fecha?: string }
        Update: { id?: string; numero?: number; local_id?: string; usuario_id?: string; total?: number; fecha?: string }
        Relationships: [
          { foreignKeyName: 'ventas_local_id_fkey'; columns: ['local_id']; isOneToOne: false; referencedRelation: 'locales'; referencedColumns: ['id'] },
        ]
      }
      venta_items: {
        Row: { id: string; venta_id: string; linea: number; producto_id: string; cantidad: number; precio_unitario: number; nombre_producto: string; codigo_barras: string }
        Insert: { id?: string; venta_id: string; producto_id: string; cantidad: number; precio_unitario: number }
        Update: { id?: string; venta_id?: string; producto_id?: string; cantidad?: number; precio_unitario?: number }
        Relationships: [
          { foreignKeyName: 'venta_items_venta_id_fkey'; columns: ['venta_id']; isOneToOne: false; referencedRelation: 'ventas'; referencedColumns: ['id'] },
          { foreignKeyName: 'venta_items_producto_id_fkey'; columns: ['producto_id']; isOneToOne: false; referencedRelation: 'productos'; referencedColumns: ['id'] },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      registrar_entrada: {
        Args: { p_producto: string; p_local: string; p_cantidad: number; p_nota?: string }
        Returns: number
      }
      crear_producto: {
        Args: { p_nombre: string; p_codigo: string; p_precio: number; p_local?: string; p_cantidad?: number }
        Returns: Json
      }
      registrar_salida: {
        Args: { p_producto: string; p_local: string; p_cantidad: number; p_motivo: string }
        Returns: number
      }
      listar_movimientos: {
        Args: {
          p_local?: string
          p_tipo?: string
          p_desde?: string
          p_hasta?: string
          p_limite?: number
          p_offset?: number
        }
        Returns: {
          id: string
          fecha: string
          tipo: string
          cantidad: number
          nota: string | null
          venta_id: string | null
          venta_numero: number | null
          producto_nombre: string
          codigo_barras: string
          local_nombre: string
          usuario: string
        }[]
      }
      registrar_venta: {
        Args: { p_local: string; p_items: Json; p_idempotencia: string }
        Returns: Json
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
