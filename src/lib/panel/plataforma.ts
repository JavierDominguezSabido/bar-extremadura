// Qué móvil es (para las instrucciones de instalación) y utilidades de Web Push.
// Módulo puro: se testea con Node.

export type Plataforma = "iphone" | "android" | "otro";

// iPadOS se presenta como un Mac; se distingue porque tiene pantalla táctil.
export function plataforma(ua: string, maxTouchPoints = 0): Plataforma {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)) return "iphone";
  if (/Android/i.test(ua)) return "android";
  return "otro";
}

// Etiqueta para la lista de dispositivos con avisos ("iPhone", "Android · Chrome", … "· preview")
export function etiquetaDispositivo(ua: string, maxTouchPoints: number, origen: string, origenProduccion: string): string {
  const p = plataforma(ua, maxTouchPoints);
  let nombre = p === "iphone" ? (/iPad/i.test(ua) || /Macintosh/i.test(ua) ? "iPad" : "iPhone") : p === "android" ? "Android" : "Ordenador";
  if (p !== "iphone") {
    const nav = /SamsungBrowser/i.test(ua) ? "Samsung Internet" : /Edg\//i.test(ua) ? "Edge" : /Firefox\//i.test(ua) ? "Firefox" : /Chrome\//i.test(ua) ? "Chrome" : /Safari\//i.test(ua) ? "Safari" : "";
    if (nav) nombre += ` · ${nav}`;
  }
  if (origenProduccion && origen !== origenProduccion) nombre += " · preview";
  return nombre.slice(0, 120);
}

// Clave VAPID pública (base64url) → bytes para pushManager.subscribe()
export function base64urlABytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ArrayBuffer de la suscripción (p256dh, auth) → base64url, como lo espera la tabla
export function bytesABase64url(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  let bin = "";
  for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
