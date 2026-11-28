export type ProductoWeb = {
  id: string;
  nombre: string;
  categoria: string;
  precio: string;
  precio_antes?: string | null;
  descripcion: string;
  imagen_url?: string | null;
  destacado?: boolean;
  agotado?: boolean;
  sugerido?: boolean;
  mas_pedido?: boolean;
  activo?: boolean;
  orden?: number;
};

/** Trae la carta actual desde Supabase (solo productos visibles). */
export async function traerProductos({
  incluirSoloCompra = false,
}: { incluirSoloCompra?: boolean } = {}): Promise<ProductoWeb[] | null> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const filtro = incluirSoloCompra
    ? 'activo=eq.true'
    : 'activo=eq.true&sugerido=eq.false';

  try {
    const res = await fetch(
      `${url}/rest/v1/productos?select=id,nombre,categoria,precio,precio_antes,descripcion,imagen_url,destacado,agotado,sugerido,mas_pedido,activo,orden&${filtro}&order=orden.asc`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: 'no-store' },
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? (rows as ProductoWeb[]) : null;
  } catch {
    return null;
  }
}
