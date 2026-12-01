import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { whatsappLink } from "@/lib/whatsapp";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function buildWhatsAppLink(
  phone: string,
  message: string
): string {
  // api.whatsapp.com conserva los emojis (wa.me los convierte en "�")
  return whatsappLink(message, phone);
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("es-SV", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
