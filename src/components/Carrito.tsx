import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type Prod = { id: string; nombre: string; precio: string };
type Linea = { nombre: string; precio: string; cantidad: number };

type Datos = { nombre: string; telefono: string; nota: string };
type Enviado = { lineas: Linea[]; total: number; nombre: string; telefono: string; nota: string };

const CLAVE = 'rincon_pedido';

function precioNum(p: string) {
  let s = String(p).replace(/[^0-9.,]/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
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
      return `• ${l.cantidad} × *${l.nombre}*${detalle} = *$${sub}*`;
    })
    .join('\n');

  const partes = [
    `*Hola, soy ${e.nombre}.*`,
    '',
    'Quiero hacer este pedido:',
    '',
    lineas,
    '',
    `*Total: $${e.total}*`,
  ];

  if (e.nota.trim()) {
    partes.push('', `*Nota:* ${e.nota.trim()}`);
  }

  if (e.telefono.trim()) {
    partes.push('', `*Mi teléfono:* ${e.telefono.trim()}`);
  }

  return partes.join('\n');
}

export default function Carrito({
  productos,
  whatsapp,
}: {
  productos: Prod[];
  whatsapp: string;
}) {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(false);
  const [enviado, setEnviado] = useState<Enviado | null>(null);
  const [error, setError] = useState('');

  const total = lineas.reduce((s, l) => s + precioNum(l.precio) * l.cantidad, 0);
  const cantidad = lineas.reduce((s, l) => s + l.cantidad, 0);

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
        setAbierto(true);
        return;
      }
      if (t.closest('[data-open-cart]')) {
        e.preventDefault();
        setOk(false);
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

  function cambiar(nombre: string, delta: number) {
    setLineas((prev) =>
      prev
        .map((l) => (l.nombre === nombre ? { ...l, cantidad: l.cantidad + delta } : l))
        .filter((l) => l.cantidad > 0),
    );
  }

  async function confirmar() {
    if (!supabase) {
      setError('No se pudo conectar. Escribinos por WhatsApp.');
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
    setEnviando(true);
    setError('');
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
    });
    setOk(true);
    setLineas([]);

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
              <h2>Tu pedido</h2>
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

                <div className="cart-ok__actions">
                  <a
                    className="btn btn--primary"
                    href={linkWhatsApp}
                    target="_blank"
                    rel="noopener"
                  >
                    Enviar por WhatsApp
                  </a>
                  <button className="btn btn--ghost" onClick={() => setAbierto(false)}>
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="cart-lines">
                  {productos.map((p) => {
                    const l = lineas.find((x) => x.nombre === p.nombre);
                    const n = l?.cantidad || 0;
                    return (
                      <div key={p.id} className={n > 0 ? 'cart-line is-on' : 'cart-line'}>
                        <div>
                          <strong>{p.nombre}</strong>
                          <span>{p.precio}</span>
                        </div>
                        <div className="cart-stepper">
                          {n > 0 && (
                            <button onClick={() => cambiar(p.nombre, -1)} aria-label="Quitar uno">
                              −
                            </button>
                          )}
                          {n > 0 && <span>{n}</span>}
                          <button onClick={() => cambiar(p.nombre, 1)} aria-label="Agregar uno">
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
                  </span>
                  <button
                    className="btn btn--primary"
                    onClick={confirmar}
                    disabled={enviando || cantidad === 0}
                  >
                    {enviando ? 'Enviando…' : 'Confirmar pedido'}
                  </button>
                </div>
                <p className="cart-hint">Pagás al recibir. Te contactamos para coordinar.</p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
