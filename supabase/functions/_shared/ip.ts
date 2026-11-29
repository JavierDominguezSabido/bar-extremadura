// IP del cliente → hash HMAC-SHA256 (hex). No se guarda la IP en ningún sitio.
// Solo usa Web Crypto: se testea con Node.

// Orden de preferencia: cf-connecting-ip (lo pone Cloudflare y el cliente no
// lo puede falsear al pasar por él), x-real-ip y el primer x-forwarded-for.
// El límite por IP es una capa secundaria (las principales son Turnstile y el
// teléfono); qué cabecera llega de verdad en Supabase se comprueba tras desplegar.
const CABECERAS = ["cf-connecting-ip", "x-real-ip", "x-forwarded-for"] as const;

export function ipDeLaPeticion(headers: Headers): string | null {
  const fuente = fuenteDeLaIp(headers);
  const ip = fuente ? headers.get(fuente)!.split(",")[0].trim() : null;
  return ip && ip.length <= 64 ? ip : null;
}

// De qué cabecera sale la IP (para el log: el nombre, nunca el valor).
export function fuenteDeLaIp(headers: Headers): string | null {
  return CABECERAS.find((h) => headers.get(h)) ?? null;
}

export async function hashIp(ip: string, secreto: string): Promise<string> {
  const enc = new TextEncoder();
  const clave = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, enc.encode(ip)));
  return Array.from(firma, (b) => b.toString(16).padStart(2, "0")).join("");
}
