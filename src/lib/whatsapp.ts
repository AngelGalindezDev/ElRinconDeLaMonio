import negocio from '../data/negocio.json';

/** Deja el número en formato internacional de Venezuela: 0424… → 58424… */
export function normalizarNumero(tel: string) {
  let d = String(tel || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = d.slice(1);
  if (!d.startsWith('58')) d = `58${d}`;
  return d;
}

export function waLink(mensaje = 'Hola! Quería consultar por un pedido.', numero?: string) {
  const tel = normalizarNumero(numero || negocio.whatsapp);
  return `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`;
}
