export type Enlace = {
  id: string;
  etiqueta: string;
  href: string;
  orden: number;
  activo: boolean;
};

const DEF: Enlace[] = [
  { id: '1', etiqueta: 'La carta', href: '/home#carta', orden: 1, activo: true },
  { id: '2', etiqueta: 'Sobre la Moño', href: '/home#sobre', orden: 2, activo: true },
  { id: '3', etiqueta: 'Dónde encontrarnos', href: '/home#donde', orden: 3, activo: true },
];

export async function getNavegacion(): Promise<Enlace[]> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return DEF;

  try {
    const res = await fetch(
      `${url}/rest/v1/navegacion?select=*&activo=eq.true&order=orden.asc`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );
    if (!res.ok) return DEF;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return DEF;
    return rows as Enlace[];
  } catch {
    return DEF;
  }
}
