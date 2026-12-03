import type { Metadata } from "next";

// El panel no debe aparecer en buscadores
export const metadata: Metadata = {
  title: "Administración",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
