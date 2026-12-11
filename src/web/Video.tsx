"use client";
// Vídeo de ambiente: sin sonido, en bucle y solo mientras se ve. No descarga
// nada hasta entonces, y nunca si el usuario pide menos movimiento o ahorro
// de datos (entonces se queda la imagen fija que haya debajo o el poster).
import { useEffect, useRef, useState } from "react";

type Conexion = { saveData?: boolean };

export function Video({ src, srcGrande, poster, className }: {
  src: string; srcGrande?: string; poster?: string; className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const ahorro = (navigator as Navigator & { connection?: Conexion }).connection?.saveData;
    if (ahorro || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        if (!v.src) v.src = srcGrande && matchMedia("(min-width: 900px)").matches ? srcGrande : src;
        v.play().catch(() => {}); // si el navegador no deja, se queda la imagen fija
      } else {
        v.pause();
      }
    }, { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [src, srcGrande]);

  return (
    <video ref={ref} className={className} data-visible={visible || undefined} poster={poster}
      muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1}
      onPlaying={() => setVisible(true)} />
  );
}
