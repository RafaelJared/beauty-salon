// Enlaces de WhatsApp para todo el sitio.
//
// Se usa api.whatsapp.com/send en lugar de wa.me: el redireccionamiento de
// wa.me daña los emojis de 4 bytes (💅 📅 👤 📱 🕐 …) y en WhatsApp aparecen
// como un rectángulo (�). Con api.whatsapp.com los emojis llegan completos.

export const WA_NUMBER = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "50369741855"
).replace(/\D/g, "");

/** Enlace para abrir un chat de WhatsApp, opcionalmente con un mensaje ya escrito */
export function whatsappLink(text?: string, phone: string = WA_NUMBER): string {
  const base = `https://api.whatsapp.com/send?phone=${phone.replace(/\D/g, "")}`;
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
}
