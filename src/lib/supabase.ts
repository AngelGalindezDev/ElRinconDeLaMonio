import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

// "Recordarme": guarda la sesión en localStorage (persistente) o en sessionStorage
// (se borra al cerrar el navegador). La preferencia se guarda en localStorage.rm.
const almacen = {
  getItem: (key: string) => {
    try {
      return sessionStorage.getItem(key) ?? localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      if (localStorage.getItem('rm') === 'session') {
        localStorage.removeItem(key);
        sessionStorage.setItem(key, value);
      } else {
        sessionStorage.removeItem(key);
        localStorage.setItem(key, value);
      }
    } catch {
      /* noop */
    }
  },
  removeItem: (key: string) => {
    try {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    } catch {
      /* noop */
    }
  },
};

export function setRecordar(recordar: boolean) {
  try {
    localStorage.setItem('rm', recordar ? 'local' : 'session');
  } catch {
    /* noop */
  }
}

export const supabase =
  typeof window !== 'undefined' && url && key
    ? createClient(url, key, {
        auth: { storage: almacen, persistSession: true, autoRefreshToken: true },
      })
    : null;

export type Producto = {
  id: string;
  nombre: string;
  categoria: string;
  precio: string;
  precio_antes?: string | null;
  descripcion: string;
  imagen_url: string | null;
  destacado: boolean;
  agotado?: boolean;
  sugerido?: boolean;
  mas_pedido?: boolean;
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
  codigo: string | null;
  comprobante_url: string | null;
  created_at: string;
};

export type Gasto = {
  id: string;
  descripcion: string;
  monto: number;
  fecha: string;
};
