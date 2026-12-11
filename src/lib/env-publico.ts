// Comprobación de las variables públicas del frontend (NEXT_PUBLIC_*).
//
// Todo lo que empieza por NEXT_PUBLIC_ acaba dentro del JavaScript que se
// descarga cualquiera. En producción vienen de las variables de build de
// Cloudflare (no hay .env.production en el repo). next.config.ts llama a esto en
// cada `next build`: si hay un nombre que no está en la lista o un valor que no
// tiene la forma esperada (por ejemplo, una clave secreta pegada por error), el
// build falla y no se publica nada.
//
// Los mensajes nunca incluyen el valor (saldría en los logs de build).

type Comprobacion = { requerida: boolean; valida: (v: string, local: boolean) => boolean; forma: string };

const URL_SUPABASE = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/;
const URL_LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):54321$/;

function esClaveVapidPublica(v: string): boolean {
  if (!/^[A-Za-z0-9_-]{87}$/.test(v)) return false;
  // 65 bytes sin comprimir: el primero es 0x04. "BA…" a "BP…" en base64url.
  return /^B[A-P]/.test(v);
}

export const VARIABLES_PUBLICAS: Record<string, Comprobacion> = {
  NEXT_PUBLIC_SUPABASE_URL: {
    requerida: true,
    valida: (v, local) => URL_SUPABASE.test(v) || (local && URL_LOCAL.test(v)),
    forma: "https://<ref>.supabase.co",
  },
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
    requerida: true,
    valida: (v) => /^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(v),
    forma: "sb_publishable_…",
  },
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: {
    requerida: true,
    valida: esClaveVapidPublica,
    forma: "clave VAPID pública en base64url (87 caracteres, empieza por B)",
  },
};

// Valores PÚBLICOS de producción (acaban igualmente en el JavaScript que se
// descarga cualquiera). En el build de Cloudflare se usan si falta la variable,
// para que publicar no dependa de configurar el panel de Cloudflare. Una variable
// de build con valor sigue teniendo prioridad (y se comprueba igual).
export const PRODUCCION: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: "https://woiizgaiihfbgdgjtwsi.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_hDWiCGWwMtv_8KJ577Qlhw_KIuckjSM",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "BBoFBlkEtwdo6DLlc1NOaA2IF2zte794SwRXoMyUhDDieKHve3HLL-6Hiwf_Jup8ye9pvXQ7faDlS0RSAhLQdAc",
};

// Formas de claves secretas que nunca pueden ir en el frontend.
const PARECE_SECRETO: [RegExp, string][] = [
  [/sb_secret_/, "una clave secreta de Supabase"],
  [/^eyJ/, "un JWT (¿la service_role o la anon antigua?)"],
  [/service_role/i, "algo de service_role"],
  [/^re_[A-Za-z0-9]/, "una API key de Resend"],
  [/"d"\s*:/, "una clave privada en JWK (¿la VAPID privada?)"],
  [/-----BEGIN/, "una clave privada"],
];

/**
 * Devuelve los errores (vacío si todo está bien).
 * @param enCI  en el build de Cloudflare: las variables requeridas tienen que estar
 *              y la URL tiene que ser la de la nube.
 */
export function comprobarEnvPublico(env: Record<string, string | undefined>, enCI: boolean): string[] {
  const errores: string[] = [];
  for (const [nombre, valor] of Object.entries(env)) {
    if (!nombre.startsWith("NEXT_PUBLIC_") || valor === undefined) continue;
    const secreto = PARECE_SECRETO.find(([re]) => re.test(valor));
    if (secreto) {
      errores.push(`${nombre} parece ${secreto[1]}. Quítala de las variables de build y, si ya se ha publicado, rótala.`);
      continue;
    }
    const c = VARIABLES_PUBLICAS[nombre];
    if (!c) {
      errores.push(`${nombre} no está en la lista de variables públicas permitidas (src/lib/env-publico.ts).`);
    } else if (valor !== "" && !c.valida(valor.trim(), !enCI)) {
      errores.push(`${nombre} no tiene la forma esperada (${c.forma}).`);
    }
  }
  if (enCI) {
    for (const [nombre, c] of Object.entries(VARIABLES_PUBLICAS)) {
      if (c.requerida && !env[nombre]) errores.push(`Falta ${nombre} en las variables de build de Cloudflare.`);
    }
  }
  return errores;
}
