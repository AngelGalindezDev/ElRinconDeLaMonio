import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key) : null;

export type Producto = {
  id: string;
  nombre: string;
  categoria: string;
  precio: string;
  descripcion: string;
  imagen_url: string | null;
  destacado: boolean;
  orden: number;
  activo: boolean;
};

export type ItemPedido = {
  nombre: string;
  cantidad: number;
  precio: string;
};

export type Pedido = {
  id: string;
  cliente: string;
  telefono: string | null;
  items: ItemPedido[];
  total: number | null;
  nota: string | null;
  estado: string;
  origen: string | null;
  pago: string | null;
  created_at: string;
};
