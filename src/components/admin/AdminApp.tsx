import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase, setRecordar, type ItemPedido, type Pedido, type Producto } from '../../lib/supabase';
import type { Enlace } from '../../lib/navegacion';

const ESTADOS = ['nuevo', 'preparando', 'listo', 'entregado', 'cancelado'];

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const diaISO = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const PAGOS = ['Efectivo', 'Pago móvil', 'Transferencia', 'Zelle', 'Por cobrar'];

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

const MAX_W = 1200;
const MAX_H = 1500;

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

function hora(iso: string) {
  return new Date(iso).toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function esHoy(iso: string) {
  const d = new Date(iso);
  const h = new Date();
  return (
    d.getDate() === h.getDate() &&
    d.getMonth() === h.getMonth() &&
    d.getFullYear() === h.getFullYear()
  );
}

function precioNum(p: string | null | undefined) {
  if (!p) return 0;
  let s = String(p).replace(/[^0-9.,]/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
}

type Linea = { nombre: string; precio: string; cantidad: number };

type PedidoNuevo = {
  cliente: string;
  telefono: string;
  pago: string;
  origen: 'whatsapp' | 'manual';
  nota: string;
  lineas: Linea[];
};

const NUEVO_VACIO: PedidoNuevo = {
  cliente: '',
  telefono: '',
  pago: 'Efectivo',
  origen: 'whatsapp',
  nota: '',
  lineas: [],
};

export default function AdminApp() {
  const [session, setSession] = useState<any>(null);
  const [listo, setListo] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [pass, setPass] = useState('');
  const [verPass, setVerPass] = useState(false);
  const [recordar, setRecordarState] = useState(true);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [tab, setTab] = useState<'pedidos' | 'productos' | 'menu'>('pedidos');
  const [filtro, setFiltro] = useState<'todos' | 'nuevo' | 'preparando' | 'listo'>('todos');
  const [desde, setDesde] = useState(hoyISO);
  const [hasta, setHasta] = useState(hoyISO);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [enlaces, setEnlaces] = useState<Enlace[]>([]);
  const [editando, setEditando] = useState<Producto | null>(null);
  const [nuevo, setNuevo] = useState<PedidoNuevo | null>(null);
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
    const [p, pr, nv] = await Promise.all([
      supabase.from('pedidos').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('productos').select('*').order('orden', { ascending: true }),
      supabase.from('navegacion').select('*').order('orden', { ascending: true }),
    ]);
    if (p.data) setPedidos(p.data as Pedido[]);
    if (pr.data) setProductos(pr.data as Producto[]);
    if (nv.data) setEnlaces(nv.data as Enlace[]);
  }, []);

  useEffect(() => {
    if (session) void cargar();
  }, [session, cargar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(''), 3000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    setCargando(true);
    const email = usuario.includes('@')
      ? usuario.trim().toLowerCase()
      : `${usuario.trim().toLowerCase()}@rincon.local`;
    setRecordar(recordar);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: /^\d{4}$/.test(pass) ? `rincon${pass}` : pass,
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

  async function copiar(p: Pedido) {
    const texto = [
      `Pedido de ${p.cliente}`,
      ...(p.items || []).map((i) => `${i.cantidad}× ${i.nombre} — ${i.precio}`),
      p.total != null ? `Total: $${p.total}` : '',
      p.pago ? `Pago: ${p.pago}` : '',
      p.nota ? `Nota: ${p.nota}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setAviso('Pedido copiado');
    } catch {
      setError('No se pudo copiar');
    }
  }

  async function guardarPedido() {
    if (!supabase || !nuevo) return;
    if (!nuevo.cliente.trim() || nuevo.lineas.length === 0) {
      setError('Falta el cliente o los productos.');
      return;
    }
    setSubiendo(true);
    setError('');
    const total = nuevo.lineas.reduce((s, l) => s + precioNum(l.precio) * l.cantidad, 0);
    const { error } = await supabase.from('pedidos').insert({
      cliente: nuevo.cliente.trim(),
      telefono: nuevo.telefono.trim() || null,
      items: nuevo.lineas,
      total,
      nota: nuevo.nota.trim() || null,
      estado: 'nuevo',
      origen: nuevo.origen,
      pago: nuevo.pago,
    });
    if (error) {
      setError(error.message);
      setSubiendo(false);
      return;
    }
    setNuevo(null);
    setAviso('Pedido cargado');
    await cargar();
    setSubiendo(false);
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

  async function guardarEnlace(e: Enlace) {
    if (!supabase) return;
    setSubiendo(true);
    const { error } = await supabase
      .from('navegacion')
      .update({
        etiqueta: e.etiqueta,
        href: e.href,
        orden: Number(e.orden) || 0,
        activo: e.activo,
      })
      .eq('id', e.id);
    setSubiendo(false);
    if (error) setError(error.message);
    else setAviso('Menú actualizado');
  }

  async function nuevoEnlace() {
    if (!supabase) return;
    const orden = (enlaces[enlaces.length - 1]?.orden || 0) + 1;
    await supabase
      .from('navegacion')
      .insert({ etiqueta: 'Nuevo enlace', href: '#', orden });
    await cargar();
  }

  async function borrarEnlace(id: string) {
    if (!supabase || !confirm('¿Borrar este enlace?')) return;
    await supabase.from('navegacion').delete().eq('id', id);
    await cargar();
  }

  function editarEnlace(e: Enlace) {
    setEnlaces((prev) => prev.map((x) => (x.id === e.id ? e : x)));
  }

  async function toggleProducto(p: Producto, campo: 'activo' | 'destacado') {
    if (!supabase) return;
    const valor = !p[campo];
    setProductos((prev) => prev.map((x) => (x.id === p.id ? { ...x, [campo]: valor } : x)));
    await supabase.from('productos').update({ [campo]: valor }).eq('id', p.id);
  }

  async function subirFoto(file: File) {
    if (!supabase || !editando) return;
    setSubiendo(true);
    const id = editando.id || crypto.randomUUID();
    const blob = await optimizarImagen(file);
    const ext = blob.type === 'image/webp' ? 'webp' : file.name.split('.').pop() || 'jpg';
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

  const visibles = useMemo(() => {
    return pedidos.filter((p) => {
      if (filtro !== 'todos' && p.estado !== filtro) return false;
      const dia = diaISO(p.created_at);
      if (desde && dia < desde) return false;
      if (hasta && dia > hasta) return false;
      return true;
    });
  }, [pedidos, filtro, desde, hasta]);

  const resumen = useMemo(() => {
    const deHoy = pedidos.filter((p) => esHoy(p.created_at) && p.estado !== 'cancelado');
    return {
      total: deHoy.reduce((s, p) => s + (Number(p.total) || 0), 0),
      cantidad: deHoy.length,
      nuevos: pedidos.filter((p) => p.estado === 'nuevo').length,
    };
  }, [pedidos]);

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
              onChange={(e) => setUsuario(e.target.value.toLowerCase())}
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
          <label className="adm-check adm-check--login">
            <input
              type="checkbox"
              checked={recordar}
              onChange={(e) => setRecordarState(e.target.checked)}
            />
            Recordarme en este dispositivo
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
            Pedidos{resumen.nuevos > 0 && <span className="adm-badge">{resumen.nuevos}</span>}
          </button>
          <button
            className={tab === 'productos' ? 'adm-tab is-on' : 'adm-tab'}
            onClick={() => setTab('productos')}
          >
            Carta
          </button>
          <button
            className={tab === 'menu' ? 'adm-tab is-on' : 'adm-tab'}
            onClick={() => setTab('menu')}
          >
            Menú
          </button>
        </nav>
        <button className="adm-tab" onClick={() => supabase?.auth.signOut()}>
          Salir
        </button>
      </header>

      {aviso && <p className="adm-aviso">{aviso}</p>}
      {error && <p className="adm-error">{error}</p>}

      {tab === 'pedidos' && (
        <section className="adm-sec">
          <div className="adm-resumen">
            <div>
              <span>Hoy</span>
              <strong>${resumen.total}</strong>
              <small>{resumen.cantidad === 1 ? '1 pedido' : `${resumen.cantidad} pedidos`}</small>
            </div>
            <div>
              <span>Sin atender</span>
              <strong>{resumen.nuevos}</strong>
              <small>pedidos nuevos</small>
            </div>
          </div>

          <div className="adm-fechas">
            <label>
              Desde
              <input
                type="date"
                value={desde}
                max={hasta || undefined}
                onChange={(e) => setDesde(e.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={hasta}
                min={desde || undefined}
                onChange={(e) => setHasta(e.target.value)}
              />
            </label>
            <button
              className="adm-btn"
              onClick={() => {
                setDesde(hoyISO());
                setHasta(hoyISO());
              }}
            >
              Hoy
            </button>
            <button
              className="adm-btn"
              onClick={() => {
                setDesde('');
                setHasta('');
              }}
            >
              Ver todo
            </button>
          </div>

          <div className="adm-filtros">
            {(['todos', 'nuevo', 'preparando', 'listo'] as const).map((f) => (
              <button
                key={f}
                className={filtro === f ? 'adm-chip is-on' : 'adm-chip'}
                onClick={() => setFiltro(f)}
              >
                {f}
              </button>
            ))}
            <button className="adm-btn adm-btn--primary adm-nuevo" onClick={() => setNuevo({ ...NUEVO_VACIO })}>
              + Pedido
            </button>
          </div>

          {visibles.length === 0 && <p className="adm-mute">No hay pedidos en este filtro.</p>}

          <ul className="adm-pedidos">
            {visibles.map((p) => (
              <li key={p.id} className={`adm-pedido is-${p.estado}`}>
                <div className="adm-pedido-top">
                  <div>
                    <strong>{p.cliente}</strong>
                    <span className="adm-mute">
                      {hora(p.created_at)}
                      {p.origen && p.origen !== 'web' && (
                        <em className={`adm-origen is-${p.origen}`}>{p.origen}</em>
                      )}
                      {p.pago && <em className="adm-pago">{p.pago}</em>}
                    </span>
                  </div>
                  <span className={`adm-estado is-${p.estado}`}>{p.estado}</span>
                </div>

                <ul className="adm-items">
                  {(p.items || []).map((it, i) => (
                    <li key={i}>
                      <span>
                        {it.cantidad}× {it.nombre}
                      </span>
                      <span className="adm-mute">${precioNum(it.precio) * it.cantidad}</span>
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
                  <button className="adm-btn" onClick={() => copiar(p)}>
                    Copiar
                  </button>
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
            <div className="adm-acciones">
              <button className="adm-btn" onClick={cargar}>
                Actualizar
              </button>
              <button className="adm-btn adm-btn--primary" onClick={() => setEditando({ ...VACIO })}>
                Nuevo
              </button>
            </div>
          </div>

          <ul className="adm-productos">
            {productos.map((p) => (
              <li key={p.id}>
                <div className="adm-prod">
                  {p.imagen_url ? <img src={p.imagen_url} alt="" /> : <div className="adm-prod-ph" />}
                  <div className="adm-prod-info">
                    <strong>{p.nombre}</strong>
                    <span className="adm-mute">
                      {p.categoria} · {p.precio}
                    </span>
                    <div className="adm-toggles">
                      <button
                        className={p.activo ? 'adm-mini is-on' : 'adm-mini'}
                        onClick={() => toggleProducto(p, 'activo')}
                      >
                        {p.activo ? 'Visible' : 'Oculto'}
                      </button>
                      <button
                        className={p.destacado ? 'adm-mini is-on' : 'adm-mini'}
                        onClick={() => toggleProducto(p, 'destacado')}
                      >
                        ★ Destacado
                      </button>
                    </div>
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

      {tab === 'menu' && (
        <section className="adm-sec">
          <div className="adm-sec-head">
            <h2>Menú del sitio</h2>
            <button className="adm-btn adm-btn--primary" onClick={nuevoEnlace}>
              Nuevo enlace
            </button>
          </div>
          <p className="adm-mute" style={{ marginBottom: 12 }}>
            Son los enlaces que aparecen arriba en la web. Podés usar anclas (#carta) o una URL
            completa.
          </p>

          <ul className="adm-enlaces">
            {enlaces.map((e) => (
              <li key={e.id} className="adm-enlace">
                <div className="adm-row">
                  <label>
                    Etiqueta
                    <input
                      value={e.etiqueta}
                      onChange={(ev) => editarEnlace({ ...e, etiqueta: ev.target.value })}
                    />
                  </label>
                  <label>
                    Enlace
                    <input
                      value={e.href}
                      onChange={(ev) => editarEnlace({ ...e, href: ev.target.value })}
                    />
                  </label>
                </div>
                <div className="adm-enlace-foot">
                  <label className="adm-check">
                    <input
                      type="checkbox"
                      checked={e.activo}
                      onChange={(ev) => editarEnlace({ ...e, activo: ev.target.checked })}
                    />
                    Visible
                  </label>
                  <label>
                    Orden
                    <input
                      type="number"
                      value={e.orden}
                      onChange={(ev) => editarEnlace({ ...e, orden: Number(ev.target.value) })}
                    />
                  </label>
                  <button className="adm-btn adm-btn--del" onClick={() => borrarEnlace(e.id)}>
                    Borrar
                  </button>
                  <button className="adm-btn adm-btn--primary" onClick={() => guardarEnlace(e)}>
                    Guardar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {nuevo && (
        <div className="adm-modal" role="dialog" aria-modal="true">
          <form
            className="adm-form"
            onSubmit={(e) => {
              e.preventDefault();
              void guardarPedido();
            }}
          >
            <h2>Nuevo pedido</h2>

            <div className="adm-row">
              <label>
                Cliente
                <input
                  value={nuevo.cliente}
                  onChange={(e) => setNuevo({ ...nuevo, cliente: e.target.value })}
                  placeholder="Nombre"
                  required
                />
              </label>
              <label>
                Teléfono con WhatsApp
                <input
                  value={nuevo.telefono}
                  onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })}
                  inputMode="tel"
                  placeholder="0414…"
                />
              </label>
            </div>

            <div className="adm-row">
              <label>
                Pago
                <select
                  value={nuevo.pago}
                  onChange={(e) => setNuevo({ ...nuevo, pago: e.target.value })}
                >
                  {PAGOS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Origen
                <select
                  value={nuevo.origen}
                  onChange={(e) =>
                    setNuevo({ ...nuevo, origen: e.target.value as 'whatsapp' | 'manual' })
                  }
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="manual">Mostrador</option>
                </select>
              </label>
            </div>

            <div className="adm-lineas">
              {nuevo.lineas.length === 0 && <p className="adm-mute">Agregá productos abajo.</p>}
              {nuevo.lineas.map((l, i) => (
                <div key={i} className="adm-linea">
                  <span>
                    {l.cantidad}× {l.nombre}
                  </span>
                  <span>
                    ${precioNum(l.precio) * l.cantidad}
                    <button
                      type="button"
                      className="adm-x"
                      onClick={() =>
                        setNuevo({ ...nuevo, lineas: nuevo.lineas.filter((_, j) => j !== i) })
                      }
                      aria-label="Quitar"
                    >
                      ×
                    </button>
                  </span>
                </div>
              ))}
            </div>

            <div className="adm-addlinea">
              <select id="prod-sel" defaultValue="">
                <option value="" disabled>
                  Agregar producto…
                </option>
                {productos
                  .filter((p) => p.activo)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} — {p.precio}
                    </option>
                  ))}
              </select>
              <input id="prod-cant" type="number" min="1" defaultValue="1" />
              <button
                type="button"
                className="adm-btn"
                onClick={() => {
                  const sel = document.getElementById('prod-sel') as HTMLSelectElement;
                  const cant = document.getElementById('prod-cant') as HTMLInputElement;
                  const prod = productos.find((p) => p.id === sel.value);
                  const cantidad = Math.max(1, Number(cant.value) || 1);
                  if (!prod) return;
                  setNuevo({
                    ...nuevo,
                    lineas: [
                      ...nuevo.lineas,
                      { nombre: prod.nombre, precio: prod.precio, cantidad },
                    ],
                  });
                  sel.value = '';
                  cant.value = '1';
                }}
              >
                Sumar
              </button>
            </div>

            <label>
              Nota
              <textarea
                rows={2}
                value={nuevo.nota}
                onChange={(e) => setNuevo({ ...nuevo, nota: e.target.value })}
                placeholder="Sin cebolla, entregar a las 7…"
              />
            </label>

            <p className="adm-total-linea">
              Total:{' '}
              <strong>
                ${nuevo.lineas.reduce((s, l) => s + precioNum(l.precio) * l.cantidad, 0)}
              </strong>
            </p>

            <div className="adm-form-foot">
              <button type="button" className="adm-btn" onClick={() => setNuevo(null)}>
                Cancelar
              </button>
              <button className="adm-btn adm-btn--primary" disabled={subiendo}>
                {subiendo ? 'Guardando…' : 'Guardar pedido'}
              </button>
            </div>
          </form>
        </div>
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
