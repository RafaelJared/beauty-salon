import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import WhatsAppFloat from "@/components/ui/WhatsAppFloat";
import MapFloat from "@/components/ui/MapFloat";
import PerfGuard from "@/components/ui/PerfGuard";
import { PERF_SCRIPT } from "@/lib/perfScript";
import Navbar from "@/components/sections/Navbar";
import Footer from "@/components/sections/Footer";

const SALON_NAME =
  process.env.NEXT_PUBLIC_SALON_NAME ?? "AURÉ Beauty Lounge";

export const metadata: Metadata = {
  title: {
    default: `${SALON_NAME} | Salón de Belleza Premium`,
    template: `%s | ${SALON_NAME}`,
  },

  description:
    "Salón de belleza femenino premium. Tintes, alisados, cortes, uñas y más. Reserva tu cita ahora.",

  keywords: [
    "salón de belleza",
    "tintes de cabello",
    "alisados",
    "corte de cabello",
    "pintado de uñas",
    "belleza femenina",
    "planchados",
    "ondas",
  ],

  openGraph: {
    type: "website",
    locale: "es_SV",
    url: "https://aurebeautylounge.sivariasv.com/",
    siteName: SALON_NAME,
    title: `${SALON_NAME} | Salón de Belleza Premium`,
    description:
      "Salón de belleza femenino premium. Tintes, alisados, cortes, uñas y más.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: `${SALON_NAME} | Salón de Belleza Premium`,
    description: "Salón de belleza femenino premium.",
  },

  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },

  metadataBase: new URL(
    "https://aurebeautylounge.sivariasv.com"
  ),
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className="scroll-smooth" suppressHydrationWarning>
      <head>
        {/* Detecta equipos lentos antes de pintar (texto fijo, sin datos externos) */}
        <script dangerouslySetInnerHTML={{ __html: PERF_SCRIPT }} />
        <meta
          name="facebook-domain-verification"
          content="sfrdtbn74yupbejx9a7rogndv41h1i"
        />
      </head>

      <body className="bg-bg font-body antialiased">
        <PerfGuard />
        <Navbar />

        <main>{children}</main>

        <Footer />

        <MapFloat />

        <WhatsAppFloat />

        <Toaster
          position="bottom-center"
          toastOptions={{
            style: {
              background: "#fff",
              color: "#54483E",
              fontFamily: "var(--font-inter)",
              fontSize: "14px",
              borderRadius: "50px",
              border: "1px solid #E2D3BF",
              padding: "12px 20px",
              boxShadow: "0 8px 40px rgba(84,72,62,0.15)",
            },

            success: {
              iconTheme: {
                primary: "#B99B7D",
                secondary: "#fff",
              },
            },
          }}
        />
      </body>
    </html>
  );
}