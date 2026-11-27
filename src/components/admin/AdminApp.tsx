import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase, type Pedido, type Producto } from '../../lib/supabase';

const ESTADOS = ['nuevo', 'preparando', 'listo', 'entregado', 'cancelado'];

const VACIO: Producto = {
  id: '',
  nombre: '',
  categoria: 'Combos',
  precio: '',
  descripcion: '',
  imagen_url: null,
  destacado: false,
  orden: 99,
  activo: true,
};

function hora(iso: string) {
  return new Date(iso).toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}


const MAX_W = 1200;
const MAX_H = 1500;

/** Achica y convierte a WebP antes de subir. Si falla, devuelve el original. */
async function optimizarImagen(file: File): Promise<Blob> {
  if (file.size < 180_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, MAX_W / bitmap.width, MAX_H / bitmap.height);
    const w = Math.round(bitmap.width * escala);
    const h = Math.round(bitmap.height * escala);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.82));
    return blob ?? file;
  } catch {
    return file;
  }
}

export default function AdminApp() {
  const [session, setSession] = useState<any>(null);
  const [listo, setListo] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [pass, setPass] = useState('');
  const [verPass, setVerPass] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [tab, setTab] = useState<'pedidos' | 'productos'>('pedidos');
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [editando, setEditando] = useState<Producto | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!supabase) {
      setListo(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setListo(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const cargar = useCallback(async () => {
    if (!supabase) return;
    const [p, pr] = await Promise.all([
      supabase.from('pedidos').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('productos').select('*').order('orden', { ascending: true }),
    ]);
    if (p.data) setPedidos(p.data as Pedido[]);
    if (pr.data) setProductos(pr.data as Producto[]);
  }, []);

  useEffect(() => {
    if (session) void cargar();
  }, [session, cargar]);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    setCargando(true);
    const email = usuario.includes('@')
      ? usuario.trim().toLowerCase()
      : `${usuario.trim().toLowerCase()}@rincon.local`;
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: pass.startsWith('rincon') ? pass : `rincon${pass}`,
    });
    if (error) setError('Usuario o contraseña incorrectos.');
    setCargando(false);
  }

  async function cambiarEstado(id: string, estado: string) {
    if (!supabase) return;
    setPedidos((prev) => prev.map((p) => (p.id === id ? { ...p, estado } : p)));
    await supabase.from('pedidos').update({ estado }).eq('id', id);
  }

  async function borrarPedido(id: string) {
    if (!supabase || !confirm('¿Borrar este pedido?')) return;
    setPedidos((prev) => prev.filter((p) => p.id !== id));
    await supabase.from('pedidos').delete().eq('id', id);
  }

  async function guardarProducto(p: Producto) {
    if (!supabase) return;
    setSubiendo(true);
    setError('');
    const esNuevo = !productos.some((x) => x.id === p.id);
    const id = p.id || crypto.randomUUID();
    const fila = { ...p, id, orden: Number(p.orden) || 99 };

    const { error } = esNuevo
      ? await supabase.from('productos').insert(fila)
      : await supabase.from('productos').update(fila).eq('id', id);

    if (error) {
      setError(error.message);
      setSubiendo(false);
      return;
    }
    setEditando(null);
    setAviso(esNuevo ? 'Producto creado' : 'Producto actualizado');
    await cargar();
    setSubiendo(false);
  }

  async function borrarProducto(id: string) {
    if (!supabase || !confirm('¿Borrar este producto?')) return;
    await supabase.from('productos').delete().eq('id', id);
    await cargar();
  }

  async function subirFoto(file: File) {
    if (!supabase || !editando) return;
    setSubiendo(true);
    const id = editando.id || crypto.randomUUID();
    const blob = await optimizarImagen(file);
    const ext = blob.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() || 'jpg');
    const path = `${id}.${ext}`;
    const { error } = await supabase.storage
      .from('productos')
      .upload(path, blob, {
        upsert: true,
        cacheControl: '3600',
        contentType: blob.type || file.type,
      });
    if (error) {
      setError(error.message);
      setSubiendo(false);
      return;
    }
    const { data } = supabase.storage.from('productos').getPublicUrl(path);
    setEditando({ ...editando, id, imagen_url: `${data.publicUrl}?v=${Date.now()}` });
    setSubiendo(false);
  }

  async function salir() {
    await supabase?.auth.signOut();
  }

  if (!supabase) {
    return (
      <div className="adm-center">
        <p className="adm-error">
          Faltan <code>PUBLIC_SUPABASE_URL</code> y <code>PUBLIC_SUPABASE_ANON_KEY</code> en el
          archivo <code>.env</code>.
        </p>
      </div>
    );
  }

  if (!listo) return <div className="adm-center">Cargando…</div>;

  if (!session) {
    return (
      <div className="adm-center">
        <form className="adm-login" onSubmit={entrar}>
          <h1>El Rincón de la Moño</h1>
          <p>Panel de administración</p>
          <label>
            Usuario
            <input
              type="text"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Usuario"
              required
            />
          </label>
          <label>
            Contraseña
            <div className="adm-pass">
              <input
                type={verPass ? 'text' : 'password'}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="current-password"
                inputMode="numeric"
                required
              />
              <button
                type="button"
                className="adm-pass-btn"
                onClick={() => setVerPass((v) => !v)}
                aria-label={verPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {verPass ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </label>
          {error && <p className="adm-error">{error}</p>}
          <button className="adm-btn adm-btn--primary" disabled={cargando}>
            {cargando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="adm">
      <header className="adm-head">
        <strong>Panel</strong>
        <nav>
          <button
            className={tab === 'pedidos' ? 'adm-tab is-on' : 'adm-tab'}
            onClick={() => setTab('pedidos')}
          >
            Pedidos
          </button>
          <button
            className={tab === 'productos' ? 'adm-tab is-on' : 'adm-tab'}
            onClick={() => setTab('productos')}
          >
            Carta
          </button>
        </nav>
        <button className="adm-tab" onClick={salir}>
          Salir
        </button>
      </header>

      {aviso && <p className="adm-aviso">{aviso}</p>}
      {error && <p className="adm-error">{error}</p>}

      {tab === 'pedidos' && (
        <section className="adm-sec">
          <div className="adm-sec-head">
            <h2>Pedidos</h2>
            <button className="adm-btn" onClick={cargar}>
              Actualizar
            </button>
          </div>

          {pedidos.length === 0 && <p className="adm-mute">Todavía no hay pedidos.</p>}

          <ul className="adm-pedidos">
            {pedidos.map((p) => (
              <li key={p.id} className={`adm-pedido is-${p.estado}`}>
                <div className="adm-pedido-top">
                  <div>
                    <strong>{p.cliente}</strong>
                    <span className="adm-mute">{hora(p.created_at)}</span>
                  </div>
                  <span className={`adm-estado is-${p.estado}`}>{p.estado}</span>
                </div>

                <ul className="adm-items">
                  {(p.items || []).map((it, i) => (
                    <li key={i}>
                      <span>
                        {it.cantidad}× {it.nombre}
                      </span>
                      <span className="adm-mute">{it.precio}</span>
                    </li>
                  ))}
                </ul>

                {p.nota && <p className="adm-nota">{p.nota}</p>}

                <div className="adm-pedido-foot">
                  {p.telefono && (
                    <a className="adm-btn" href={`tel:${p.telefono}`}>
                      Llamar
                    </a>
                  )}
                  {p.telefono && (
                    <a
                      className="adm-btn adm-btn--wa"
                      href={`https://wa.me/${p.telefono.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener"
                    >
                      WhatsApp
                    </a>
                  )}
                  {p.total != null && <strong className="adm-total">${p.total}</strong>}
                </div>

                <div className="adm-estados">
                  {ESTADOS.map((e) => (
                    <button
                      key={e}
                      className={p.estado === e ? 'adm-chip is-on' : 'adm-chip'}
                      onClick={() => cambiarEstado(p.id, e)}
                    >
                      {e}
                    </button>
                  ))}
                  <button className="adm-chip adm-chip--del" onClick={() => borrarPedido(p.id)}>
                    borrar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'productos' && (
        <section className="adm-sec">
          <div className="adm-sec-head">
            <h2>Carta</h2>
            <button className="adm-btn adm-btn--primary" onClick={() => setEditando({ ...VACIO })}>
              Nuevo
            </button>
          </div>

          <ul className="adm-productos">
            {productos.map((p) => (
              <li key={p.id}>
                <div className="adm-prod">
                  {p.imagen_url ? (
                    <img src={p.imagen_url} alt="" />
                  ) : (
                    <div className="adm-prod-ph" />
                  )}
                  <div className="adm-prod-info">
                    <strong>{p.nombre}</strong>
                    <span className="adm-mute">
                      {p.categoria} · {p.precio}
                    </span>
                  </div>
                  <button className="adm-btn" onClick={() => setEditando({ ...p })}>
                    Editar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editando && (
        <div className="adm-modal" role="dialog" aria-modal="true">
          <form
            className="adm-form"
            onSubmit={(e) => {
              e.preventDefault();
              void guardarProducto(editando);
            }}
          >
            <h2>{editando.id ? 'Editar producto' : 'Nuevo producto'}</h2>

            <label>
              Nombre
              <input
                value={editando.nombre}
                onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                required
              />
            </label>

            <div className="adm-row">
              <label>
                Categoría
                <input
                  value={editando.categoria}
                  onChange={(e) => setEditando({ ...editando, categoria: e.target.value })}
                />
              </label>
              <label>
                Precio
                <input
                  value={editando.precio}
                  onChange={(e) => setEditando({ ...editando, precio: e.target.value })}
                  placeholder="$6"
                  required
                />
              </label>
            </div>

            <label>
              Descripción
              <textarea
                rows={3}
                value={editando.descripcion}
                onChange={(e) => setEditando({ ...editando, descripcion: e.target.value })}
              />
            </label>

            <div className="adm-row">
              <label>
                Orden
                <input
                  type="number"
                  value={editando.orden}
                  onChange={(e) => setEditando({ ...editando, orden: Number(e.target.value) })}
                />
              </label>
              <label className="adm-check">
                <input
                  type="checkbox"
                  checked={editando.destacado}
                  onChange={(e) => setEditando({ ...editando, destacado: e.target.checked })}
                />
                Destacado
              </label>
              <label className="adm-check">
                <input
                  type="checkbox"
                  checked={editando.activo}
                  onChange={(e) => setEditando({ ...editando, activo: e.target.checked })}
                />
                Visible
              </label>
            </div>

            <label>
              Foto
              <input
                type="file"
                accept="image/*"
                onChange={(e) => e.target.files?.[0] && subirFoto(e.target.files[0])}
              />
            </label>
            {editando.imagen_url && <img className="adm-preview" src={editando.imagen_url} alt="" />}

            <div className="adm-form-foot">
              <button type="button" className="adm-btn" onClick={() => setEditando(null)}>
                Cancelar
              </button>
              {editando.id && (
                <button
                  type="button"
                  className="adm-btn adm-btn--del"
                  onClick={() => {
                    borrarProducto(editando.id);
                    setEditando(null);
                  }}
                >
                  Borrar
                </button>
              )}
              <button className="adm-btn adm-btn--primary" disabled={subiendo}>
                {subiendo ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
