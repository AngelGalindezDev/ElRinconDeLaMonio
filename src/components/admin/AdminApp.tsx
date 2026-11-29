import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase, setRecordar, type Gasto, type ItemPedido, type Pedido, type Producto } from '../../lib/supabase';
import { DIAS, type DiaHorario } from '../../lib/config';
import { diasEntre, fechaCaracas, sumarDias } from '../../lib/tiempo';

const ESTADOS = ['nuevo', 'preparando', 'listo', 'entregado', 'cancelado'];

/** Pitido corto con el sintetizador del navegador (sin archivos de audio). */
function sonar() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const t0 = ctx.currentTime;
    [880, 1320].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gan = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gan.gain.setValueAtTime(0.0001, t0 + i * 0.18);
      gan.gain.exponentialRampToValueAtTime(0.28, t0 + i * 0.18 + 0.02);
      gan.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.16);
      osc.connect(gan).connect(ctx.destination);
      osc.start(t0 + i * 0.18);
      osc.stop(t0 + i * 0.18 + 0.2);
    });
    setTimeout(() => void ctx.close(), 900);
  } catch {
    /* si el navegador bloquea el audio, seguimos */
  }
}

function telefonoWa(tel: string) {
  let d = tel.replace(/\D/g, '');
  if (d.startsWith('0')) d = d.slice(1);
  if (!d.startsWith('58')) d = `58${d}`;
  return d;
}

function mensajeEstado(p: Pedido, estado: string) {
  const nombre = (p.cliente || '').trim().split(' ')[0] || 'hola';
  const codigo = p.codigo ? ` Tu código es ${p.codigo}.` : '';

  if (estado === 'preparando') {
    return `Hola ${nombre}, ya estamos preparando tu pedido.${codigo}`;
  }
  if (estado === 'listo') {
    return `Hola ${nombre}, tu pedido está listo.${codigo} Te esperamos en El Rincón de la Moño.`;
  }
  if (estado === 'entregado') {
    return `Hola ${nombre}, ¡gracias por tu pedido! Esperamos que lo disfrutes.`;
  }
  if (estado === 'cancelado') {
    return `Hola ${nombre}, tu pedido fue cancelado. Si fue un error, escribinos.`;
  }
  return '';
}

function avisarNavegador(cantidad: number, cliente: string, total: number) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification(cantidad === 1 ? 'Pedido nuevo' : `${cantidad} pedidos nuevos`, {
      body: `${cliente} · $${total}`,
      tag: 'pedido-nuevo',
    });
  } catch {
    /* algunos navegadores no dejan notificar */
  }
}

// todas las fechas del panel se manejan en hora de Venezuela
const hoyISO = () => fechaCaracas();

const diaISO = (iso: string) => fechaCaracas(new Date(iso));

const anioActual = Number(fechaCaracas().slice(0, 4));
const ANIOS = [anioActual, anioActual - 1, anioActual - 2];

const PERIODOS: { valor: string; texto: string }[] = [
  { valor: 'hoy', texto: 'Hoy' },
  { valor: 'd1', texto: 'Hace 1 día' },
  { valor: 'd2', texto: 'Hace 2 días' },
  { valor: 'd3', texto: 'Hace 3 días' },
  { valor: 's1', texto: 'Hace 1 semana' },
  { valor: 's2', texto: 'Hace 2 semanas' },
  { valor: 'm1', texto: 'Hace 1 mes' },
  { valor: 'm2', texto: 'Hace 2 meses' },
  { valor: 'm3', texto: 'Hace 3 meses' },
  { valor: 'm6', texto: 'Hace 6 meses' },
  { valor: 'm9', texto: 'Hace 9 meses' },
  ...ANIOS.map((a) => ({ valor: 'y' + a, texto: String(a) })),
  { valor: 'todo', texto: 'Todo' },
];

type Periodo = string;

function diasAtras(dia: string) {
  return diasEntre(dia, fechaCaracas());
}

function rango(p: Periodo): { desde: string; hasta: string } | null {
  const hoy = fechaCaracas();
  if (p === 'todo') return null;
  if (p === 'hoy') return { desde: hoy, hasta: hoy };
  if (p.startsWith('y')) {
    const a = Number(p.slice(1));
    return { desde: `${a}-01-01`, hasta: `${a}-12-31` };
  }
  const dias: Record<string, number> = {
    d1: 1,
    d2: 2,
    d3: 3,
    s1: 7,
    s2: 14,
    m1: 30,
    m2: 60,
    m3: 120,
    m6: 240,
    m9: 365,
  };
  const atras = dias[p];
  if (!atras) return null;
  return { desde: sumarDias(hoy, -atras), hasta: hoy };
}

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

function fechaRelativa(iso: string) {
  const dias = diasEntre(diaISO(iso), fechaCaracas());

  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 7) return `Hace ${dias} días`;
  if (dias < 30) {
    const s = Math.floor(dias / 7);
    return `Hace ${s} ${s === 1 ? 'semana' : 'semanas'}`;
  }
  if (dias < 365) {
    const m = Math.floor(dias / 30);
    return `Hace ${m} ${m === 1 ? 'mes' : 'meses'}`;
  }
  return String(d.getFullYear());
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
  const [tab, setTab] = useState<'pedidos' | 'productos' | 'cuentas' | 'horario'>('pedidos');
  const [periodo, setPeriodo] = useState<Periodo>('hoy');
  const [filtroEstado, setFiltroEstado] = useState<string>('nuevo');
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [cfgAbierto, setCfgAbierto] = useState(true);
  const [cfgForzar, setCfgForzar] = useState(false);
  const [cfgDias, setCfgDias] = useState<DiaHorario[]>([]);
  const [cfgMargen, setCfgMargen] = useState(120);
  const [cfgSobreTexto, setCfgSobreTexto] = useState('');
  const [cfgSobreFoto, setCfgSobreFoto] = useState('');
  const [cfgWhatsapp, setCfgWhatsapp] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [gMonto, setGMonto] = useState('');
  const [gFecha, setGFecha] = useState(hoyISO);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [editando, setEditando] = useState<Producto | null>(null);
  const [nuevo, setNuevo] = useState<PedidoNuevo | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState('');
  const [visitas, setVisitas] = useState<{ hoy: number; ayer: number; semana: number; total: number } | null>(null);
  const [permiso, setPermiso] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied',
  );
  const desdeRef = useRef('');
  const vistosRef = useRef<Set<string>>(new Set());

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
    const [p, pr, gs, cf] = await Promise.all([
      supabase.from('pedidos').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('productos').select('*').order('orden', { ascending: true }),
      supabase.from('gastos').select('*').order('fecha', { ascending: false }).limit(300),
      supabase.from('configuracion').select('*').eq('id', 1),
    ]);
    if (p.data) {
      setPedidos(p.data as Pedido[]);
      for (const fila of p.data as Pedido[]) vistosRef.current.add(fila.id);
    }
    if (pr.data) setProductos(pr.data as Producto[]);
    if (gs.data) setGastos(gs.data as Gasto[]);
    const c = cf.data?.[0] as
      | { abierto?: boolean; forzar_abierto?: boolean; dias?: DiaHorario[]; margen_minutos?: number }
      | undefined;
    if (c) {
      setCfgAbierto(c.abierto !== false);
      setCfgForzar(c.forzar_abierto === true);
      setCfgDias(Array.isArray(c.dias) ? c.dias : []);
      setCfgMargen(Number(c.margen_minutos) || 0);
      setCfgSobreTexto(typeof c.sobre_texto === 'string' ? c.sobre_texto : '');
      setCfgSobreFoto(typeof c.sobre_foto_url === 'string' ? c.sobre_foto_url : '');
      setCfgWhatsapp(typeof c.whatsapp === 'string' ? c.whatsapp : '');
    }
  }, []);

  useEffect(() => {
    if (session) void cargar();
  }, [session, cargar]);

  // pedidos nuevos: en tiempo real y, por las dudas, revisión cada 30 s
  useEffect(() => {
    if (!session || !supabase) return;
    void cargarVisitas();
    let vivo = true;
    desdeRef.current = new Date(Date.now() - 60000).toISOString();

    const canal = supabase
      .channel('pedidos-nuevos')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'pedidos' },
        (payload) => {
          const p = payload.new as Pedido;
          if (!p?.id || vistosRef.current.has(p.id)) return;
          vistosRef.current.add(p.id);
          sonar();
          avisarNavegador(1, String(p.cliente), Number(p.total) || 0);
          setAviso('¡Pedido nuevo!');
          void cargar();
        },
      )
      .subscribe();

    const revisar = async () => {
      const { data } = await supabase!
        .from('pedidos')
        .select('id,cliente,total,created_at')
        .gt('created_at', desdeRef.current)
        .order('created_at', { ascending: true });
      if (!vivo || !data || data.length === 0) return;

      desdeRef.current = (data[data.length - 1] as { created_at: string }).created_at;
      const nuevos = data.filter((p) => !vistosRef.current.has(String(p.id)));
      if (nuevos.length === 0) return;

      for (const p of nuevos) vistosRef.current.add(String(p.id));
      sonar();
      avisarNavegador(nuevos.length, String(nuevos[0].cliente), Number(nuevos[0].total) || 0);
      setAviso(nuevos.length === 1 ? '¡Pedido nuevo!' : `¡${nuevos.length} pedidos nuevos!`);
      await cargar();
    };

    const timer = setInterval(() => void revisar(), 30000);
    return () => {
      vivo = false;
      clearInterval(timer);
      void supabase!.removeChannel(canal);
    };
  }, [session, cargar]);

  // el título de la pestaña muestra los pendientes
  useEffect(() => {
    const pendientes = pedidos.filter((p) => p.estado === 'nuevo').length;
    document.title =
      pendientes > 0
        ? `(${pendientes}) Panel · El Rincón de la Moño`
        : 'Panel · El Rincón de la Moño';
  }, [pedidos]);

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

    // los avisos no son opcionales: se piden al entrar
    if (!error && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      const r = await Notification.requestPermission();
      setPermiso(r);
    }
  }

  async function cargarVisitas() {
    if (!supabase) return;
    const hoy = fechaCaracas();
    const ayer = sumarDias(hoy, -1);
    const semana = sumarDias(hoy, -6);
    const contar = async (desde: string, hasta?: string) => {
      let q = supabase!.from('visitas').select('id', { count: 'exact', head: true }).gte('dia', desde);
      if (hasta) q = q.lte('dia', hasta);
      const { count } = await q;
      return count ?? 0;
    };
    const [h, a, s7, t] = await Promise.all([
      contar(hoy, hoy),
      contar(ayer, ayer),
      contar(semana, hoy),
      contar('2000-01-01'),
    ]);
    setVisitas({ hoy: h, ayer: a, semana: s7, total: t });
  }

  async function cambiarEstado(id: string, estado: string) {
    if (!supabase) return;
    const pedido = pedidos.find((p) => p.id === id);

    // al marcar listo o entregado se abre el WhatsApp del cliente con el aviso
    if (pedido && (estado === 'listo' || estado === 'entregado')) {
      avisarCliente(pedido, estado);
    }

    setPedidos((prev) => prev.map((p) => (p.id === id ? { ...p, estado } : p)));
    await supabase.from('pedidos').update({ estado }).eq('id', id);
  }

  async function borrarPedido(id: string) {
    if (!supabase || !confirm('¿Borrar este pedido?')) return;
    setPedidos((prev) => prev.filter((p) => p.id !== id));
    await supabase.from('pedidos').delete().eq('id', id);
  }

  async function copiarCodigo(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo);
      setAviso('Código copiado');
    } catch {
      setError('No se pudo copiar');
    }
  }

  async function copiar(p: Pedido) {
    const texto = [
      `Pedido de ${p.cliente}`,
      ...(p.items || []).map((i) => `${i.cantidad}× ${i.nombre} — ${i.precio}`),
      p.total != null ? `Total: $${p.total}` : '',
      p.pago ? `Pago: ${p.pago}` : '',
      p.nota ? `Nota: ${p.nota}` : '',
      p.codigo ? `Código: ${p.codigo}` : '',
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

  async function toggleProducto(
    p: Producto,
    campo: 'activo' | 'destacado' | 'agotado' | 'sugerido',
  ) {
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
    const url = `${data.publicUrl}?v=${Date.now()}`;
    setEditando({ ...editando, id, imagen_url: url });

    // si el producto ya existe, guardar la URL en la base al toque
    if (productos.some((x) => x.id === id)) {
      await supabase.from('productos').update({ imagen_url: url }).eq('id', id);
      await cargar();
      setAviso('Foto actualizada');
    }
    setSubiendo(false);
  }

  function descargarCsv(nombre: string, filas: (string | number)[][]) {
    const texto = filas
      .map((f) => f.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  }

  function fechaArchivo() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
  }

  function exportarPedidos() {
    const filas: (string | number)[][] = [
      ['Fecha', 'Hora', 'Cliente', 'Teléfono', 'Estado', 'Pago', 'Productos', 'Nota', 'Total USD', 'Código'],
      ...enPeriodo.map((p) => {
        const d = new Date(p.created_at);
        return [
          d.toLocaleDateString('es-VE'),
          d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
          p.cliente,
          p.telefono || '',
          p.estado,
          p.pago || '',
          (p.items || []).map((i) => `${i.cantidad}x ${i.nombre}`).join(' | '),
          p.nota || '',
          Number(p.total || 0).toFixed(2).replace('.', ','),
          p.codigo || '',
        ];
      }),
    ];
    descargarCsv(`pedidos-${fechaArchivo()}.csv`, filas);
    setAviso(`Exportados ${enPeriodo.length} pedidos`);
  }

  function exportarGastos() {
    const filas: (string | number)[][] = [
      ['Fecha', 'Descripción', 'Monto USD'],
      ...cuentas.gastosPeriodo.map((g) => [
        new Date(g.fecha + 'T12:00:00').toLocaleDateString('es-VE'),
        g.descripcion,
        Number(g.monto).toFixed(2).replace('.', ','),
      ]),
    ];
    descargarCsv(`gastos-${fechaArchivo()}.csv`, filas);
    setAviso(`Exportados ${cuentas.gastosPeriodo.length} gastos`);
  }

  async function marcarMasPedido(p: Producto) {
    if (!supabase) return;
    const nuevo = !p.mas_pedido;
    setProductos((prev) =>
      prev.map((x) => ({ ...x, mas_pedido: x.id === p.id ? nuevo : false })),
    );
    await supabase.from('productos').update({ mas_pedido: false }).neq('id', p.id);
    if (nuevo) await supabase.from('productos').update({ mas_pedido: true }).eq('id', p.id);
    setAviso(nuevo ? 'Marcado como el más pedido' : 'Sin más pedido');
  }

  async function subirSobre(file: File) {
    if (!supabase) return;
    setSubiendo(true);
    const blob = await optimizarImagen(file);
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `sobre-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage
      .from('productos')
      .upload(path, blob, { contentType: blob.type || 'image/webp', upsert: true });
    setSubiendo(false);
    if (error) {
      setError(error.message);
      return;
    }
    const { data } = supabase.storage.from('productos').getPublicUrl(path);
    setCfgSobreFoto(`${data.publicUrl}?v=${Date.now()}`);
    setAviso('Foto cargada: tocá Guardar');
  }

  async function guardarSobre() {
    if (!supabase) return;
    setSubiendo(true);
    const { error } = await supabase
      .from('configuracion')
      .update({ sobre_texto: cfgSobreTexto.trim() || null, sobre_foto_url: cfgSobreFoto || null })
      .eq('id', 1);
    setSubiendo(false);
    if (error) setError(error.message);
    else setAviso('Sobre la Moño guardado');
  }

  async function cambiarVisibilidad(p: Producto, valor: 'invisible' | 'visible' | 'compra') {
    if (!supabase) return;
    const cambio = {
      activo: valor !== 'invisible',
      sugerido: valor === 'compra',
    };
    setProductos((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...cambio } : x)));
    const { error } = await supabase.from('productos').update(cambio).eq('id', p.id);
    if (error) setError(error.message);
  }

  async function fijarForzar(valor: boolean) {
    setCfgForzar(valor);
    if (!supabase) return;
    const { error } = await supabase
      .from('configuracion')
      .update({ forzar_abierto: valor })
      .eq('id', 1);
    if (error) setError(error.message);
    else setAviso(valor ? 'Listo: siempre abierto' : 'Listo: volvió el horario');
  }

  async function fijarAbierto(valor: boolean) {
    setCfgAbierto(valor);
    if (!supabase) return;
    const { error } = await supabase
      .from('configuracion')
      .update({ abierto: valor })
      .eq('id', 1);
    if (error) setError(error.message);
    else setAviso(valor ? 'Tomando pedidos' : 'Pedidos pausados');
  }

  async function guardarHorario() {
    if (!supabase) return;
    setSubiendo(true);
    const { error } = await supabase
      .from('configuracion')
      .update({
        abierto: cfgAbierto,
        forzar_abierto: cfgForzar,
        dias: cfgDias,
        margen_minutos: Number(cfgMargen) || 0,
        whatsapp: cfgWhatsapp.trim() || null,
      })
      .eq('id', 1);
    setSubiendo(false);
    if (error) setError(error.message);
    else setAviso('Horario guardado');
  }

  function cambiarDia(dia: number, cambio: Partial<DiaHorario> | null) {
    setCfgDias((prev) => {
      const otros = prev.filter((d) => Number(d.dia) !== dia);
      if (cambio === null) return otros;
      const actual =
        prev.find((d) => Number(d.dia) === dia) || { dia, desde: '16:00', hasta: '23:00' };
      return [...otros, { ...actual, ...cambio }].sort((a, b) => Number(a.dia) - Number(b.dia));
    });
  }

  async function agregarGasto() {
    if (!supabase) return;
    if (!gDesc.trim() || !(Number(gMonto) > 0)) {
      setError('Completá descripción y monto.');
      return;
    }
    const { error } = await supabase
      .from('gastos')
      .insert({ descripcion: gDesc.trim(), monto: Number(gMonto), fecha: gFecha });
    if (error) {
      setError(error.message);
      return;
    }
    setGDesc('');
    setGMonto('');
    setAviso('Gasto agregado');
    await cargar();
  }

  async function borrarGasto(id: string) {
    if (!supabase || !confirm('¿Borrar este gasto?')) return;
    await supabase.from('gastos').delete().eq('id', id);
    await cargar();
  }

  const opciones = useMemo(() => {
    const dias = pedidos.map((p) => diasAtras(diaISO(p.created_at)));
    const hay = (min: number, max: number) => dias.some((d) => d >= min && d <= max);
    const anios = new Set(
      pedidos
        .filter((p) => diasAtras(diaISO(p.created_at)) > 365)
        .map((p) => String(new Date(p.created_at).getFullYear())),
    );
    const deltas: Record<string, [number, number]> = {
      d1: [1, 1],
      d2: [2, 2],
      d3: [3, 3],
      s1: [4, 7],
      s2: [8, 14],
      m1: [15, 30],
      m2: [31, 60],
      m3: [61, 120],
      m6: [121, 240],
      m9: [241, 365],
    };
    return PERIODOS.filter((o) => {
      if (o.valor === 'hoy' || o.valor === 'todo') return true;
      if (o.valor.startsWith('y')) return anios.has(o.valor.slice(1));
      const d = deltas[o.valor];
      return d ? hay(d[0], d[1]) : true;
    });
  }, [pedidos]);

  useEffect(() => {
    if (!opciones.some((o) => o.valor === periodo)) setPeriodo('hoy');
  }, [opciones, periodo]);

  const enPeriodo = useMemo(() => {
    const r = rango(periodo);
    return pedidos.filter((p) => {
      if (!r) return true;
      const dia = diaISO(p.created_at);
      return dia >= r.desde && dia <= r.hasta;
    });
  }, [pedidos, periodo]);

  const conteoEstados = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of enPeriodo) m[p.estado] = (m[p.estado] || 0) + 1;
    return m;
  }, [enPeriodo]);

  const visibles = useMemo(
    () =>
      filtroEstado === 'todos' ? enPeriodo : enPeriodo.filter((p) => p.estado === filtroEstado),
    [enPeriodo, filtroEstado],
  );

  const cuentas = useMemo(() => {
    const r = rango(periodo);
    const dentro = (dia: string) => !r || (dia >= r.desde && dia <= r.hasta);
    const ventas = pedidos
      .filter((p) => p.estado !== 'cancelado' && dentro(diaISO(p.created_at)))
      .reduce((s, p) => s + (Number(p.total) || 0), 0);
    const gastosPeriodo = gastos.filter((g) => dentro(g.fecha));
    const totalGastos = gastosPeriodo.reduce((s, g) => s + Number(g.monto), 0);
    return { ventas, totalGastos, ganancia: ventas - totalGastos, gastosPeriodo };
  }, [pedidos, gastos, periodo]);

  const porCategoria = useMemo(() => {
    const map = new Map<string, Producto[]>();
    for (const p of productos) {
      const arr = map.get(p.categoria) || [];
      arr.push(p);
      map.set(p.categoria, arr);
    }
    return [...map.entries()];
  }, [productos]);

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
            Menú
          </button>
          <button
            className={tab === 'cuentas' ? 'adm-tab is-on' : 'adm-tab'}
            onClick={() => setTab('cuentas')}
          >
            Cuentas
          </button>
          <button
            className={tab === 'horario' ? 'adm-tab is-on' : 'adm-tab'}
            onClick={() => setTab('horario')}
          >
            Horario
          </button>
        </nav>
        <button className="adm-tab" onClick={() => supabase?.auth.signOut()}>
          Salir
        </button>
      </header>

      {aviso && <p className="adm-aviso">{aviso}</p>}
      {error && <p className="adm-error">{error}</p>}

      {permiso !== 'granted' && (
        <div className={permiso === 'denied' ? 'adm-permiso is-denegado' : 'adm-permiso'}>
          {permiso === 'denied' ? (
            <span>
              Los avisos están <strong>bloqueados</strong> en este navegador. Tocá el candado de
              la barra de direcciones y permití las notificaciones: si no, no vas a escuchar los
              pedidos.
            </span>
          ) : (
            <>
              <span>Activá los avisos para escuchar cada pedido nuevo.</span>
              <button
                className="adm-btn adm-btn--primary"
                onClick={() => void Notification.requestPermission().then(setPermiso)}
              >
                Activar avisos
              </button>
            </>
          )}
        </div>
      )}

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

          {visitas && (
            <div className="adm-visitas">
              <div>
                <span>Visitas hoy</span>
                <strong>{visitas.hoy}</strong>
              </div>
              <div>
                <span>Ayer</span>
                <strong>{visitas.ayer}</strong>
              </div>
              <div>
                <span>7 días</span>
                <strong>{visitas.semana}</strong>
              </div>
              <div>
                <span>Total</span>
                <strong>{visitas.total}</strong>
              </div>
            </div>
          )}

          <div className="adm-filtros">
            <select
              className="adm-periodo"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              aria-label="Período"
            >
              {opciones.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.texto}
                </option>
              ))}
            </select>
            <button
              className="adm-btn adm-btn--primary adm-nuevo"
              onClick={() => setNuevo({ ...NUEVO_VACIO })}
            >
              + Pedido
            </button>
          </div>

          <div className="adm-estados-filtro">
            {ESTADOS.map((e) => (
              <button
                key={e}
                type="button"
                className={filtroEstado === e ? 'adm-chip is-on' : 'adm-chip'}
                onClick={() => setFiltroEstado(e)}
              >
                {e} <span className="adm-chip__n">{conteoEstados[e] || 0}</span>
              </button>
            ))}
            <button
              type="button"
              className={filtroEstado === 'todos' ? 'adm-chip is-on' : 'adm-chip'}
              onClick={() => setFiltroEstado('todos')}
            >
              Todos <span className="adm-chip__n">{enPeriodo.length}</span>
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
                      {fechaRelativa(p.created_at)}
                      {p.codigo && (
                        <button
                          type="button"
                          className="adm-codigo"
                          onClick={() => void copiarCodigo(p.codigo as string)}
                          title="Copiar el código de seguimiento"
                        >
                          {p.codigo}
                          <svg
                            viewBox="0 0 24 24"
                            width="11"
                            height="11"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="9" y="9" width="12" height="12" rx="2" />
                            <path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1" />
                          </svg>
                        </button>
                      )}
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
                  {p.comprobante_url && (
                    <a
                      className="adm-comprobante"
                      href={p.comprobante_url}
                      target="_blank"
                      rel="noopener"
                      title="Ver el comprobante del pago"
                    >
                      <img src={p.comprobante_url} alt="Comprobante del pago" loading="lazy" />
                    </a>
                  )}
                  <button className="adm-btn" onClick={() => copiar(p)}>
                    Copiar
                  </button>
                  {p.total != null && <strong className="adm-total">${p.total}</strong>}
                </div>

                <div className="adm-estados">
                  <label className="adm-estado-sel">
                    Estado
                    <select
                      value={p.estado}
                      onChange={(e) => cambiarEstado(p.id, e.target.value)}
                    >
                      {ESTADOS.map((e) => (
                        <option key={e} value={e}>
                          {e}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="adm-btn adm-btn--del" onClick={() => borrarPedido(p.id)}>
                    Borrar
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
            <h2>Menú</h2>
            <div className="adm-acciones">
              <button className="adm-btn" onClick={cargar}>
                Actualizar
              </button>
              <button className="adm-btn adm-btn--primary" onClick={() => setEditando({ ...VACIO })}>
                Nuevo
              </button>
            </div>
          </div>

          {porCategoria.map(([cat, items]) => (
            <div key={cat} className="adm-catblock">
              <h3 className="adm-cat">
                {cat} <span>{items.length}</span>
              </h3>
              <ul className="adm-productos">
                {items.map((p) => (
                  <li key={p.id}>
                    <div className={p.activo ? 'adm-prod' : 'adm-prod is-oculto'}>
                      <div className="adm-prod-fila">
                        {p.imagen_url ? (
                          <img src={p.imagen_url} alt="" />
                        ) : (
                          <div className="adm-prod-ph" />
                        )}
                        <div className="adm-prod-info">
                          <strong>{p.nombre}</strong>
                          <span className="adm-mute">
                            {p.precio}
                            {p.precio_antes ? ` · antes ${p.precio_antes}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={p.mas_pedido ? 'adm-top is-on' : 'adm-top'}
                          onClick={() => void marcarMasPedido(p)}
                          title={
                            p.mas_pedido
                              ? 'Es el más pedido (tocá para quitar)'
                              : 'Marcar como el más pedido'
                          }
                          aria-label="Marcar como el más pedido"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            width="17"
                            height="17"
                            fill="currentColor"
                            aria-hidden="true"
                          >
                            <path d="m12 3 2.6 5.6 6.1.8-4.5 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.3 9.4l6.1-.8Z" />
                          </svg>
                        </button>
                        <button className="adm-btn" onClick={() => setEditando({ ...p })}>
                          Editar
                        </button>
                      </div>

                      <div className="adm-toggles">
                        <select
                          className={
                            !p.activo
                              ? 'adm-vis'
                              : p.sugerido
                                ? 'adm-vis is-compra'
                                : 'adm-vis is-visible'
                          }
                          value={
                            !p.activo ? 'invisible' : p.sugerido ? 'compra' : 'visible'
                          }
                          onChange={(e) =>
                            void cambiarVisibilidad(
                              p,
                              e.target.value as 'invisible' | 'visible' | 'compra',
                            )
                          }
                          aria-label={`Visibilidad de ${p.nombre}`}
                        >
                          <option value="invisible">Invisible</option>
                          <option value="visible">Visible</option>
                          <option value="compra">Solo en compra</option>
                        </select>
                        <button
                          className={p.destacado ? 'adm-mini is-on' : 'adm-mini'}
                          onClick={() => toggleProducto(p, 'destacado')}
                        >
                          ★ Destacado
                        </button>
                        <button
                          className={p.agotado ? 'adm-mini is-on is-agotado' : 'adm-mini'}
                          onClick={() => toggleProducto(p, 'agotado')}
                        >
                          {p.agotado ? 'Agotado' : 'Se acabó'}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="adm-sobre">
            <div className="adm-sec-head">
              <h2>Sobre la Moño</h2>
              <button className="adm-btn adm-btn--primary" onClick={() => void guardarSobre()}>
                Guardar
              </button>
            </div>
            <p className="adm-mute" style={{ marginBottom: 10 }}>
              Es la foto y el texto de la sección "Sobre la Moño" de la web.
            </p>

            <label className="adm-sobre__texto">
              Texto
              <textarea
                rows={4}
                value={cfgSobreTexto}
                onChange={(e) => setCfgSobreTexto(e.target.value)}
                placeholder="Contá la historia del negocio…"
              />
            </label>

            <div className="adm-sobre__foto">
              {cfgSobreFoto ? <img src={cfgSobreFoto} alt="" /> : <div className="adm-prod-ph" />}
              <label className="adm-btn">
                {subiendo ? 'Subiendo…' : cfgSobreFoto ? 'Cambiar foto' : 'Subir foto'}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void subirSobre(f);
                  }}
                />
              </label>
            </div>
          </div>
        </section>
      )}

      {tab === 'cuentas' && (
        <section className="adm-sec">
          <div className="adm-sec-head">
            <h2>Cuentas</h2>
          </div>

          <div className="adm-filtros">
            <select
              className="adm-periodo"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              aria-label="Período"
            >
              {opciones.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.texto}
                </option>
              ))}
            </select>
          </div>

          <div className="adm-resumen adm-resumen--3">
            <div>
              <span>Ventas</span>
              <strong>${cuentas.ventas}</strong>
              <small>pedidos cobrados</small>
            </div>
            <div>
              <span>Gastos</span>
              <strong>${cuentas.totalGastos}</strong>
              <small>inversión</small>
            </div>
            <div className={cuentas.ganancia >= 0 ? 'is-pos' : 'is-neg'}>
              <span>Ganancia</span>
              <strong>${cuentas.ganancia}</strong>
              <small>ventas − gastos</small>
            </div>
          </div>

          <form
            className="adm-gasto-form"
            onSubmit={(e) => {
              e.preventDefault();
              void agregarGasto();
            }}
          >
            <label>
              Descripción
              <input
                value={gDesc}
                onChange={(e) => setGDesc(e.target.value)}
                placeholder="Pollo, carbón, bolsas…"
                required
              />
            </label>
            <label>
              Monto
              <input
                type="number"
                step="0.01"
                min="0"
                value={gMonto}
                onChange={(e) => setGMonto(e.target.value)}
                placeholder="0"
                required
              />
            </label>
            <label>
              Fecha
              <input type="date" value={gFecha} onChange={(e) => setGFecha(e.target.value)} />
            </label>
            <button className="adm-btn adm-btn--primary">Agregar gasto</button>
          </form>

          <h3 className="adm-sub">Gastos del período</h3>
          {cuentas.gastosPeriodo.length === 0 ? (
            <p className="adm-mute">Sin gastos en este período.</p>
          ) : (
            <ul className="adm-gastos">
              {cuentas.gastosPeriodo.map((g) => (
                <li key={g.id}>
                  <span>
                    {new Date(g.fecha + 'T12:00:00').toLocaleDateString('es-VE', {
                      day: '2-digit',
                      month: '2-digit',
                    })}{' '}
                    · {g.descripcion}
                  </span>
                  <strong>${Number(g.monto)}</strong>
                  <button className="adm-x" onClick={() => borrarGasto(g.id)} aria-label="Borrar">
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="adm-exportar">
            <div>
              <strong>Exportar</strong>
              <small>Planilla para Excel del período elegido</small>
            </div>
            <button className="adm-btn" onClick={exportarPedidos}>
              Pedidos
            </button>
            <button className="adm-btn" onClick={exportarGastos}>
              Gastos
            </button>
          </div>
        </section>
      )}

      {tab === 'horario' && (
        <section className="adm-sec">
          <div className="adm-sec-head">
            <h2>Horario</h2>
            <button className="adm-btn adm-btn--primary" onClick={() => void guardarHorario()}>
              Guardar
            </button>
          </div>

          <p className="adm-mute" style={{ marginBottom: 12 }}>
            Fuera de este horario la web no deja confirmar pedidos.
          </p>

          <label className="adm-wa">
            WhatsApp del negocio
            <input
              value={cfgWhatsapp}
              onChange={(e) => setCfgWhatsapp(e.target.value)}
              inputMode="tel"
              placeholder="04245138531"
            />
            <small>Se usa en "Escríbenos", en el carrito y en el seguimiento del pedido.</small>
          </label>

          <label className="adm-check adm-horario-abierto">
            <input
              type="checkbox"
              checked={cfgAbierto}
              onChange={(e) => void fijarAbierto(e.target.checked)}
            />
            Tomando pedidos
          </label>

          <label className={cfgForzar ? 'adm-check adm-forzar is-on' : 'adm-check adm-forzar'}>
            <input
              type="checkbox"
              checked={cfgForzar}
              onChange={(e) => void fijarForzar(e.target.checked)}
            />
            Siempre abierto <small>(pruebas)</small>
          </label>

          {cfgForzar && (
            <p className="adm-mute adm-forzar__nota">
              Se ignoran los días y las horas. Al apagarlo vuelve el horario de arriba, tal como
              estaba.
            </p>
          )}

          <ul className="adm-horarios">
            {[1, 2, 3, 4, 5, 6, 0].map((dia) => {
              const h = cfgDias.find((d) => Number(d.dia) === dia);
              return (
                <li key={dia} className="adm-dia">
                  <label className="adm-check">
                    <input
                      type="checkbox"
                      checked={Boolean(h)}
                      onChange={(e) => cambiarDia(dia, e.target.checked ? {} : null)}
                    />
                    {DIAS[dia]}
                  </label>

                  {h ? (
                    <span className="adm-dia__horas">
                      <input
                        type="time"
                        value={h.desde}
                        onChange={(e) => cambiarDia(dia, { desde: e.target.value })}
                      />
                      <span>a</span>
                      <input
                        type="time"
                        value={h.hasta}
                        onChange={(e) => cambiarDia(dia, { hasta: e.target.value })}
                      />
                    </span>
                  ) : (
                    <span className="adm-mute adm-dia__cerrado">Cerrado</span>
                  )}
                </li>
              );
            })}
          </ul>

          <label className="adm-margen">
            Últimos pedidos
            <span>
              <input
                type="number"
                min={0}
                max={240}
                step={15}
                value={cfgMargen}
                onChange={(e) => setCfgMargen(Number(e.target.value))}
              />{' '}
              minutos antes de cerrar
            </span>
          </label>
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
              <label>
                Precio antes
                <input
                  value={editando.precio_antes || ''}
                  onChange={(e) => setEditando({ ...editando, precio_antes: e.target.value })}
                  placeholder="Opcional"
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
