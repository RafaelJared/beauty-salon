import Hero from "@/components/sections/Hero";
import TrustBar from "@/components/sections/TrustBar";
import BeforeAfter from "@/components/sections/BeforeAfter";
import Gallery from "@/components/sections/Gallery";
import FAQ from "@/components/sections/FAQ";
import FinalCTA from "@/components/sections/FinalCTA";
import Contact from "@/components/sections/Contact";

// "Resultados reales" (antes/después) está oculto mientras se decide qué hacer
// con él. El componente sigue intacto en components/sections/BeforeAfter.tsx;
// para volver a mostrarlo basta con cambiar esta bandera a true.
const SHOW_BEFORE_AFTER = false;

// La reserva ya no va en el inicio: vive en su propia página (/agendar).

export default function Home() {
  return (
    <>
      <Hero />
      <TrustBar />
      {SHOW_BEFORE_AFTER && <BeforeAfter />}
      {/* "Tu momento" + Opiniones (carrusel 1 a 1) */}
      <FinalCTA />
      <Gallery />
      <FAQ />
      <Contact />
    </>
  );
}
