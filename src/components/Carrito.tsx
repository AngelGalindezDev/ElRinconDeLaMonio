import { useEffect, useState, type ChangeEvent } from 'react';
import { supabase } from '../lib/supabase';
import { traerProductos } from '../lib/productosCliente';
import { estadoHorario, traerConfig, type Config } from '../lib/config';

type Prod = {
  id: string;
  nombre: string;
  precio: string;
  agotado?: boolean;
  sugerido?: boolean;
  imagen?: string;
};
type Linea = { nombre: string; precio: string; cantidad: number };

type Datos = { nombre: string; telefono: string; nota: string };
type PagoMovil = {
  codigo?: string;
  banco: string;
  telefono: string;
  cedula: string;
  titular: string;
};

type Enviado = {
  lineas: Linea[];
  total: number;
  nombre: string;
  telefono: string;
  nota: string;
  codigo: string;
  pago: string;
};

const CLAVE = 'rincon_pedido';
const CLAVE_CARRITO = 'rincon_carrito';

function precioNum(p: string) {
  let s = String(p).replace(/[^0-9.,]/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
}

function nuevoCodigo() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += abc[Math.floor(Math.random() * abc.length)];
  return c;
}

function bs(n: number) {
  return n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function leerLineas(): Linea[] {
  try {
    const raw = localStorage.getItem(CLAVE_CARRITO);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((l) => l && typeof l.nombre === 'string' && Number(l.cantidad) > 0)
      .map((l) => ({
        nombre: String(l.nombre),
        precio: String(l.precio ?? ''),
        cantidad: Number(l.cantidad) || 0,
      }));
  } catch {
    return [];
  }
}

function guardarLineas(lineas: Linea[]) {
  try {
    if (lineas.length === 0) localStorage.removeItem(CLAVE_CARRITO);
    else localStorage.setItem(CLAVE_CARRITO, JSON.stringify(lineas));
  } catch {
    /* sin almacenamiento */
  }
}

function leerDatos(): Datos {
  try {
    const raw = localStorage.getItem(CLAVE);
    if (!raw) return { nombre: '', telefono: '', nota: '' };
    const d = JSON.parse(raw) as Partial<Datos>;
    return {
      nombre: typeof d.nombre === 'string' ? d.nombre : '',
      telefono: typeof d.telefono === 'string' ? d.telefono : '',
      nota: typeof d.nota === 'string' ? d.nota : '',
    };
  } catch {
    return { nombre: '', telefono: '', nota: '' };
  }
}

function guardarDatos(d: Datos) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(d));
  } catch {
    /* si el navegador no deja guardar, seguimos igual */
  }
}

// WhatsApp resalta con *un* asterisco a cada lado (*texto*), no con dos.
function mensajePedido(e: Enviado) {
  const lineas = e.lineas
    .map((l) => {
      const unitario = precioNum(l.precio);
      const sub = unitario * l.cantidad;
      const detalle = l.cantidad > 1 ? ` (${l.precio} c/u)` : '';
      return `• ${l.cantidad} × ${l.nombre}${detalle} = $${sub}`;
    })
    .join('\n');

  const partes = [
    `Hola, soy *${e.nombre}*.`,
    '',
    'Quiero hacer este pedido:',
    '',
    lineas,
    '',
    `Total: *$${e.total}*`,
  ];

  if (e.nota.trim()) {
    partes.push('', `Nota: *${e.nota.trim()}*`);
  }

  if (e.pago) {
    partes.push('', `Pago: *${e.pago}*`);
  }

  if (e.telefono.trim()) {
    partes.push('', `Mi teléfono: *${e.telefono.trim()}*`);
  }

  if (e.codigo) {
    partes.push('', `Código del pedido: *${e.codigo}*`);
  }

  return partes.join('\n');
}

export default function Carrito({
  productos,
  whatsapp,
  pagoMovil,
}: {
  productos: Prod[];
  whatsapp: string;
  pagoMovil?: PagoMovil;
}) {
  const [catalogo, setCatalogo] = useState<Prod[]>(productos);
  const [tasa, setTasa] = useState<number | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [hidratado, setHidratado] = useState(false);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [nota, setNota] = useState('');
  const [paso, setPaso] = useState<'datos' | 'pago'>('datos');
  const hayPagoMovil = Boolean(pagoMovil?.banco?.trim() && pagoMovil?.telefono?.trim());
  const [metodo, setMetodo] = useState<'pagomovil' | 'recibir'>(
    hayPagoMovil ? 'pagomovil' : 'recibir',
  );
  const [copiado, setCopiado] = useState('');
  const [referencia, setReferencia] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(false);
  const [enviado, setEnviado] = useState<Enviado | null>(null);
  const [error, setError] = useState('');

  const sugeridos = catalogo.filter((p) => p.sugerido && !p.agotado);

  const total = lineas.reduce((s, l) => s + precioNum(l.precio) * l.cantidad, 0);
  const cantidad = lineas.reduce((s, l) => s + l.cantidad, 0);

  // la carta puede cambiar sin recargar: el menú vivo avisa por evento
  useEffect(() => {
    const poner = (lista: unknown) => {
      if (!Array.isArray(lista)) return;
      setCatalogo(
        lista.map((p) => ({
          id: String(p.id),
          nombre: String(p.nombre),
          precio: String(p.precio),
          agotado: Boolean(p.agotado),
          sugerido: Boolean(p.sugerido),
          imagen: p.imagen ? String(p.imagen) : p.imagen_url ? String(p.imagen_url) : undefined,
        })),
      );
    };
    const onMenu = (e: Event) => poner((e as CustomEvent).detail);
    window.addEventListener('menu-actualizado', onMenu);
    void traerProductos().then((l) => l && poner(l));
    return () => window.removeEventListener('menu-actualizado', onMenu);
  }, []);

  // horario del negocio: se refresca al abrir el carrito y cada minuto
  useEffect(() => {
    let vivo = true;
    const cargar = () => {
      void traerConfig().then((c) => {
        if (vivo) setConfig(c);
      });
    };
    cargar();
    const timer = setInterval(cargar, 60000);
    const alVolver = () => {
      if (document.visibilityState === 'visible') cargar();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);

  const horario = config ? estadoHorario(config) : { abierto: true, mensaje: '' };

  // tasa del dólar para mostrar el total en bolívares
  useEffect(() => {
    let vivo = true;
    fetch('https://ve.dolarapi.com/v1/dolares/oficial')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const n = Number(d?.promedio);
        if (vivo && n > 0) setTasa(n);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  // si recarga la página, el pedido sigue armado
  useEffect(() => {
    setLineas(leerLineas());
    setHidratado(true);
  }, []);

  // se guarda a cada cambio; al quedar vacío (o completar el pedido) se borra
  useEffect(() => {
    if (!hidratado) return;
    guardarLineas(lineas);
  }, [lineas, hidratado]);

  // si cambió un precio en el menú, se actualiza lo que ya estaba en el carrito
  useEffect(() => {
    if (catalogo.length === 0) return;
    setLineas((prev) => {
      let cambio = false;
      const nuevo = prev.map((l) => {
        const p = catalogo.find((x) => x.nombre === l.nombre);
        if (p && p.precio !== l.precio) {
          cambio = true;
          return { ...l, precio: p.precio };
        }
        return l;
      });
      return cambio ? nuevo : prev;
    });
  }, [catalogo]);

  // recuperar nombre, teléfono y nota de la visita anterior
  useEffect(() => {
    const d = leerDatos();
    setNombre(d.nombre);
    setTelefono(d.telefono);
    setNota(d.nota);
  }, []);

  // recordar lo que va escribiendo
  useEffect(() => {
    guardarDatos({ nombre, telefono, nota });
  }, [nombre, telefono, nota]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const add = t.closest('[data-add]') as HTMLElement | null;
      if (add) {
        e.preventDefault();
        const id = add.dataset.id!;
        const nombre = add.dataset.nombre!;
        const precio = add.dataset.precio!;
        setLineas((prev) => {
          const existe = prev.find((l) => l.nombre === nombre);
          if (existe) {
            return prev.map((l) =>
              l.nombre === nombre ? { ...l, cantidad: l.cantidad + 1 } : l,
            );
          }
          return [...prev, { nombre, precio, cantidad: 1 }];
        });
        // al agregar, guardamos los datos del cliente tal como están
        guardarDatos({ nombre, telefono, nota });
        setOk(false);
        setEnviado(null);
        setPaso('datos');
        void traerConfig().then(setConfig);
        setAbierto(true);
        return;
      }
      if (t.closest('[data-open-cart]')) {
        e.preventDefault();
        setOk(false);
        setPaso('datos');
        void traerConfig().then(setConfig);
        setAbierto(true);
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nombre, telefono, nota]);

  useEffect(() => {
    document.body.style.overflow = abierto ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [abierto]);

  function cambiar(p: Prod, delta: number) {
    setLineas((prev) => {
      const existe = prev.find((l) => l.nombre === p.nombre);
      // si todavía no estaba en el pedido, el + lo agrega
      if (!existe) {
        return delta > 0
          ? [...prev, { nombre: p.nombre, precio: p.precio, cantidad: delta }]
          : prev;
      }
      return prev
        .map((l) => (l.nombre === p.nombre ? { ...l, cantidad: l.cantidad + delta } : l))
        .filter((l) => l.cantidad > 0);
    });
  }

  // achica la captura antes de subirla (las fotos del celular pesan mucho)
  async function achicar(file: File): Promise<Blob> {
    try {
      const bitmap = await createImageBitmap(file);
      const max = 1400;
      const escala = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * escala);
      canvas.height = Math.round(bitmap.height * escala);
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((res) =>
        canvas.toBlob((b) => res(b || file), 'image/jpeg', 0.85),
      );
    } catch {
      return file;
    }
  }

  async function subirComprobante(file: File): Promise<string | null> {
    if (!supabase) return null;
    const blob = await achicar(file);
    const ruta = `${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from('comprobantes')
      .upload(ruta, blob, { contentType: 'image/jpeg' });
    if (error) return null;
    const { data } = supabase.storage.from('comprobantes').getPublicUrl(ruta);
    return data.publicUrl;
  }

  function elegirCaptura(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('La captura tiene que ser una imagen.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('La imagen es muy pesada (máximo 12 MB).');
      return;
    }
    setError('');
    setArchivo(file);
    setPreview(URL.createObjectURL(file));
  }

  function quitarCaptura() {
    setArchivo(null);
    setPreview('');
  }

  // formato que pide el banco: código, cédula, teléfono y monto (uno por línea)
  function datosBanco() {
    if (!pagoMovil) return '';
    const monto = tasa ? (total * tasa).toFixed(2).replace('.', ',') : String(total);
    const cedula = pagoMovil.cedula.replace(/\D/g, '');
    return [pagoMovil.codigo || '', cedula, pagoMovil.telefono, monto]
      .filter(Boolean)
      .join('\n');
  }

  async function copiar(texto: string, campo: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(campo);
      setTimeout(() => setCopiado(''), 1600);
    } catch {
      /* si el navegador no deja copiar, el dato igual se ve */
    }
  }

  function confirmar() {
    if (!horario.abierto) {
      setError(horario.mensaje);
      return;
    }
    if (!nombre.trim() || telefono.trim().length < 7) {
      setError('Completá tu nombre y un teléfono.');
      return;
    }
    if (lineas.length === 0) {
      setError('Agregá al menos un producto.');
      return;
    }
    const agotado = lineas.find((l) => catalogo.find((p) => p.nombre === l.nombre)?.agotado);
    if (agotado) {
      setError(`${agotado.nombre} se acabó. Quitalo del pedido para seguir.`);
      return;
    }
    setError('');
    setPaso('pago');
  }

  async function enviar() {
    if (!supabase) {
      setError('No se pudo conectar. Escribinos por WhatsApp.');
      return;
    }
    const conPagoMovil = metodo === 'pagomovil' && hayPagoMovil;

    if (conPagoMovil) {
      if (referencia.trim().length !== 4) {
        setError('La referencia son 4 números.');
        return;
      }
      if (!archivo) {
        setError('Adjuntá la captura del pago.');
        return;
      }
    }

    setEnviando(true);
    setError('');

    let comprobante: string | null = null;
    if (conPagoMovil && archivo) {
      comprobante = await subirComprobante(archivo);
      if (!comprobante) {
        setEnviando(false);
        setError('No pudimos subir la captura. Probá de nuevo.');
        return;
      }
    }

    const codigo = nuevoCodigo();
    const pagoTexto = conPagoMovil
      ? `Pago Móvil · ${referencia.trim()}`
      : 'Al recibir';

    const { error } = await supabase.from('pedidos').insert({
      cliente: nombre.trim(),
      telefono: telefono.trim(),
      items: lineas.map((l) => ({
        nombre: l.nombre,
        precio: l.precio,
        cantidad: l.cantidad,
      })),
      total,
      nota: nota.trim() || null,
      estado: 'nuevo',
      origen: 'web',
      pago: pagoTexto,
      comprobante_url: comprobante,
      codigo,
    });
    setEnviando(false);
    if (error) {
      setError('No pudimos enviar el pedido. Probá de nuevo.');
      return;
    }

    setEnviado({
      lineas: [...lineas],
      total,
      nombre: nombre.trim(),
      telefono: telefono.trim(),
      nota,
      codigo,
      pago: pagoTexto,
    });
    setOk(true);
    setLineas([]);
    setPaso('datos');
    setReferencia('');
    quitarCaptura();

    // la nota era para este pedido: se borra. Nombre y teléfono quedan.
    setNota('');
    guardarDatos({ nombre, telefono, nota: '' });
  }

  const linkWhatsApp = enviado
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(mensajePedido(enviado))}`
    : '';

  return (
    <>
      {cantidad > 0 && !abierto && (
        <button className="cart-bar" onClick={() => setAbierto(true)}>
          <span>
            {cantidad} {cantidad === 1 ? 'producto' : 'productos'}
          </span>
          <strong>${total}</strong>
          <span className="cart-bar__cta">Ver pedido</span>
        </button>
      )}

      {abierto && (
        <div className="cart-modal" role="dialog" aria-modal="true" aria-label="Tu pedido">
          <div className="cart-panel">
            <div className="cart-head">
              <h2>{paso === 'pago' && !ok ? 'Pago' : 'Tu pedido'}</h2>
              <button className="cart-x" onClick={() => setAbierto(false)} aria-label="Cerrar">
                ×
              </button>
            </div>

            {ok && enviado ? (
              <div className="cart-ok">
                <p className="cart-ok__icon">
                  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
                    <path d="M4 12.5l5.2 5.2L20 6.8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </p>
                <h3>Pedido recibido</h3>
                <p>
                  Ya nos llegó. Si querés adelantarlo, mandanos el resumen por WhatsApp tal como
                  quedó armado.
                </p>

                {/* se ve como lo va a leer el cliente: los *texto* van en negrita */}
                <div className="cart-resumen">
                  {mensajePedido(enviado)
                    .split(/(\*[^*\n]+\*)/g)
                    .map((parte, i) =>
                      parte.startsWith('*') && parte.endsWith('*') && parte.length > 2 ? (
                        <strong key={i}>{parte.slice(1, -1)}</strong>
                      ) : (
                        <span key={i}>{parte}</span>
                      ),
                    )}
                </div>

                <div className="cart-codigo">
                  <span>
                    Código <strong>{enviado.codigo}</strong>
                  </span>
                  <button
                    type="button"
                    className="cart-codigo__copiar"
                    onClick={() => copiar(enviado.codigo, 'codigo')}
                    aria-label="Copiar el código de seguimiento"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.9"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="9" y="9" width="12" height="12" rx="2" />
                      <path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1" />
                    </svg>
                    {copiado === 'codigo' ? '¡Copiado!' : 'Copiar'}
                  </button>
                  <span className="cart-codigo__nota">Vale 12 horas</span>
                </div>

                <div className="cart-ok__actions">
                  <a
                    className="btn btn--primary"
                    href={linkWhatsApp}
                    target="_blank"
                    rel="noopener"
                  >
                    Enviar por WhatsApp
                  </a>
                  <a className="btn btn--ghost" href={`/home/?c=${enviado.codigo}#pedido`}>
                    Ver estado
                  </a>
                  <button className="btn btn--ghost" onClick={() => setAbierto(false)}>
                    Cerrar
                  </button>
                </div>
              </div>
            ) : paso === 'pago' ? (
              <div className="cart-pago">
                <button className="cart-volver" onClick={() => setPaso('datos')}>
                  ← Volver
                </button>

                <h3>¿Cómo pagás?</h3>

                <div className="cart-metodos">
                  <button
                    type="button"
                    className={metodo === 'recibir' ? 'cart-metodo is-on' : 'cart-metodo'}
                    onClick={() => setMetodo('recibir')}
                  >
                    Al recibir
                  </button>
                  {hayPagoMovil && (
                    <button
                      type="button"
                      className={metodo === 'pagomovil' ? 'cart-metodo is-on' : 'cart-metodo'}
                      onClick={() => setMetodo('pagomovil')}
                    >
                      Pago Móvil
                    </button>
                  )}
                  <span className="cart-metodo is-pronto" aria-disabled="true">
                    Próximamente más
                  </span>
                </div>

                {metodo === 'pagomovil' && hayPagoMovil ? (
                  <>
                    <p className="cart-pago__monto">Monto a transferir</p>
                    <p className="cart-monto">
                      <strong>{tasa ? bs(total * tasa) : total}</strong>
                    </p>
                    <p className="cart-pago__usd">
                      Equivale a ${total}
                      {tasa ? ' · tasa BCV del día' : ''}
                    </p>

                    <dl className="cart-datos">
                      <div>
                        <dt>Banco</dt>
                        <dd>
                          {pagoMovil.codigo ? `${pagoMovil.codigo} · ` : ''}
                          {pagoMovil.banco}
                        </dd>
                      </div>
                      <div>
                        <dt>Teléfono</dt>
                        <dd>{pagoMovil.telefono}</dd>
                      </div>
                      <div>
                        <dt>Cédula</dt>
                        <dd>{pagoMovil.cedula}</dd>
                      </div>
                      {pagoMovil.titular.trim() && (
                        <div>
                          <dt>Titular</dt>
                          <dd>{pagoMovil.titular}</dd>
                        </div>
                      )}
                    </dl>

                    <button
                      type="button"
                      className="cart-copiar-todo"
                      onClick={() => copiar(datosBanco(), 'todo')}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.9"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="9" y="9" width="12" height="12" rx="2" />
                        <path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1" />
                      </svg>
                      {copiado === 'todo' ? '¡Copiado!' : 'Copiar datos'}
                    </button>

                    <label className="cart-ref">
                      Número de referencia
                      <input
                        value={referencia}
                        onChange={(e) =>
                          setReferencia(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="0000"
                        aria-label="Número de referencia de 4 dígitos"
                      />
                    </label>

                    <div className="cart-captura">
                      <span className="cart-captura__label">Captura del pago</span>
                      {preview ? (
                        <div className="cart-captura__vista">
                          <img src={preview} alt="Comprobante del pago" />
                          <button
                            type="button"
                            className="cart-captura__quitar"
                            onClick={quitarCaptura}
                          >
                            Quitar
                          </button>
                        </div>
                      ) : (
                        <label className="cart-captura__subir">
                          <input type="file" accept="image/*" onChange={elegirCaptura} />
                          <span>Subir captura</span>
                        </label>
                      )}
                    </div>

                    <p className="cart-hint">
                      Pagá el monto y adjuntá la captura: así confirmamos tu pedido al toque.
                    </p>
                  </>
                ) : (
                  <p className="cart-pago__nota">Pagás en efectivo cuando recibís el pedido.</p>
                )}

                {error && <p className="cart-error">{error}</p>}

                <div className="cart-foot">
                  <span className="cart-total">
                    Total <strong>${total}</strong>
                    <small className={tasa && total > 0 ? 'cart-bs' : 'cart-bs is-vacio'}>
                      {tasa && total > 0 ? `≈ Bs ${bs(total * tasa)}` : '≈ Bs 0,00'}
                    </small>
                  </span>
                  <button className="btn btn--primary" onClick={enviar} disabled={enviando}>
                    {enviando ? 'Enviando…' : 'Enviar pedido'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {!horario.abierto && <p className="cart-cerrado">{horario.mensaje}</p>}

                {sugeridos.length > 0 && (
                  <div className="cart-sugeridos">
                    {sugeridos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="cart-sugerido"
                        onClick={() => cambiar(p, 1)}
                      >
                        {p.imagen ? (
                          <img src={p.imagen} alt="" loading="lazy" />
                        ) : (
                          <span className="cart-sugerido__vacio" aria-hidden="true" />
                        )}
                        <span>
                          ¿Sumás un <strong>{p.nombre}</strong>?
                        </span>
                        <em>{p.precio}</em>
                        <b>+</b>
                      </button>
                    ))}
                  </div>
                )}

                <div className="cart-lines">
                  {catalogo.map((p) => {
                    const l = lineas.find((x) => x.nombre === p.nombre);
                    const n = l?.cantidad || 0;
                    return (
                      <div key={p.id} className={n > 0 ? 'cart-line is-on' : 'cart-line'}>
                        <div className="cart-line__info">
                          {p.imagen ? (
                            <img
                              className="cart-line__foto"
                              src={p.imagen}
                              alt=""
                              loading="lazy"
                            />
                          ) : (
                            <span className="cart-line__foto cart-line__foto--vacia" aria-hidden="true" />
                          )}
                          <div>
                            <strong>{p.nombre}</strong>
                            <span>{p.agotado ? 'Agotado' : p.precio}</span>
                          </div>
                        </div>
                        <div className="cart-stepper">
                          <button
                            type="button"
                            onClick={() => cambiar(p, -1)}
                            disabled={n === 0}
                            aria-label={`Quitar uno de ${p.nombre}`}
                          >
                            −
                          </button>
                          <span>{n}</span>
                          <button
                            type="button"
                            onClick={() => cambiar(p, 1)}
                            disabled={Boolean(p.agotado)}
                            aria-label={`Agregar uno de ${p.nombre}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="cart-form">
                  <label>
                    Nombre
                    <input
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      autoComplete="name"
                      placeholder="Tu nombre"
                      required
                    />
                  </label>
                  <label>
                    Teléfono afiliado a WhatsApp
                    <input
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="0414… (con WhatsApp)"
                      required
                    />
                  </label>
                  <label>
                    Nota
                    <textarea
                      rows={2}
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                      placeholder="Dirección, hora, sin cebolla…"
                    />
                  </label>
                </div>

                {error && <p className="cart-error">{error}</p>}

                <div className="cart-foot">
                  <span className="cart-total">
                    Total <strong>${total}</strong>
                    {/* el renglón del bolívar está siempre: así no salta el alto */}
                    <small className={tasa && total > 0 ? 'cart-bs' : 'cart-bs is-vacio'}>
                      {tasa && total > 0 ? `≈ Bs ${bs(total * tasa)}` : '≈ Bs 0,00'}
                    </small>
                  </span>
                  <button
                    className="btn btn--primary"
                    onClick={confirmar}
                    disabled={cantidad === 0 || !horario.abierto}
                  >
                    {horario.abierto ? 'Continuar' : 'Cerrado'}
                  </button>
                </div>
                <p className="cart-hint">Delivery gratis en todo Mijagüito.</p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
