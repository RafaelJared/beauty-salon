"use client";
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

export const STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente", confirmed: "Confirmada", cancelled: "Cancelada", completed: "Completada", no_show: "No asistió",
};

export function StatusChip({ status }: { status: string }) {
  return <span className={`chip border status-${status}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`card max-h-[92vh] w-full overflow-y-auto rounded-b-none sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line/60 bg-white px-5 py-3">
          <h2 className="font-display text-xl text-ink">{title}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-ink-soft hover:bg-bg" aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** Mensajes breves en pantalla */
let push: ((m: { text: string; kind: "ok" | "error" }) => void) | null = null;
export const toast = { ok: (text: string) => push?.({ text, kind: "ok" }), error: (text: string) => push?.({ text, kind: "error" }) };

export function Toaster() {
  const [items, setItems] = useState<{ id: number; text: string; kind: "ok" | "error" }[]>([]);
  useEffect(() => {
    push = (m) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x, { id, ...m }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500);
    };
    return () => { push = null; };
  }, []);
  return (
    <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col gap-2" role="status" aria-live="polite">
      {items.map((i) => (
        <div key={i.id} className={`rounded-full px-4 py-2 text-sm shadow-card ${i.kind === "ok" ? "bg-ink text-white" : "bg-red-600 text-white"}`}>{i.text}</div>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft/70">{hint}</span>}
    </label>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-10 text-center text-sm text-ink-soft/70">{children}</p>
);
