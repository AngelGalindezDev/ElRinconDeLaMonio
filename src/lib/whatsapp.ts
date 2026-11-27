import negocio from '../data/negocio.json';

export function waLink(mensaje = 'Hola! Quería consultar por un pedido.') {
  return `https://wa.me/${negocio.whatsapp}?text=${encodeURIComponent(mensaje)}`;
}
