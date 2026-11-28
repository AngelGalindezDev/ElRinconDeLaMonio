import local from '../data/productos.json';

export type ProductoWeb = {
  id: string;
  nombre: string;
  categoria: string;
  precio: string;
  precio_antes?: string | null;
  descripcion: string;
  imagen?: string;
  imagen_url?: string | null;
  destacado?: boolean;
};

/**
 * Lee los productos desde Supabase en build. Si no hay credenciales o falla,
 * usa el JSON local para que el sitio nunca se rompa.
 */
export async function getProductos(): Promise<ProductoWeb[]> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  const fallback = local as ProductoWeb[];

  if (!url || !key) return fallback;

  try {
    const res = await fetch(
      `${url}/rest/v1/productos?select=id,nombre,categoria,precio,precio_antes,descripcion,imagen_url,destacado,agotado,sugerido,mas_pedido&activo=eq.true&sugerido=eq.false&order=orden.asc`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );
    if (!res.ok) return fallback;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return fallback;

    // mientras no haya foto subida, usa la imagen de reemplazo local por nombre
    const porNombre = new Map(fallback.map((p) => [p.nombre, p.imagen]));
    return rows.map((r: ProductoWeb) => ({ ...r, imagen: porNombre.get(r.nombre) }));
  } catch {
    return fallback;
  }
}
