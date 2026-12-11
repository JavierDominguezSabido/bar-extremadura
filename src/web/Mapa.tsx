"use client";
// El mapa de Google solo se carga si se pide: sin él, la página no descarga
// nada de Google ni deja sus cookies (y va más rápida con poca cobertura).
import { useState } from "react";
import { ENLACES } from "./datos";

export function Mapa() {
  const [ver, setVer] = useState(false);
  if (ver) {
    return (
      <iframe className="web-mapa" src={ENLACES.mapaEmbebido} title="Mapa: Bar Extremadura en Monesterio"
        loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
    );
  }
  return (
    <button type="button" className="web-mapa web-mapa-tapa" onClick={() => setVer(true)}>
      <span>Ver el mapa</span>
      <small>Se carga Google Maps</small>
    </button>
  );
}
