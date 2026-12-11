// Worker de Cloudflare. Las páginas de out/ se sirven como estáticos sin pasar
// por aquí; este código solo se ejecuta cuando la ruta no coincide con ningún
// archivo (entonces devuelve el 404 de out/) y en el Cron Trigger.

import { rutaSegmentoRsc } from "./segmentos-rsc";
import { leerRango } from "./rangos";

// Vídeos (wrangler.jsonc los manda aquí con run_worker_first): responde 206 a
// las peticiones por rangos, que Safari en iOS exige para reproducirlos.
async function servirVideo(request: Request, env: Env): Promise<Response> {
  const sinRango = new Headers(request.headers);
  sinRango.delete("Range");
  const r = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: sinRango }));
  if (r.status !== 200) return r;
  const cabeceras = new Headers(r.headers);
  cabeceras.set("Accept-Ranges", "bytes");
  if (request.method !== "GET" || !request.headers.has("Range")) return new Response(r.body, { status: 200, headers: cabeceras });

  const datos = await r.arrayBuffer(); // son de 1-2 MB
  const rango = leerRango(request.headers.get("Range"), datos.byteLength);
  if (rango === null) return new Response(datos, { status: 200, headers: cabeceras });
  if (rango === "invalido") {
    cabeceras.set("Content-Range", `bytes */${datos.byteLength}`);
    return new Response(null, { status: 416, headers: cabeceras });
  }
  cabeceras.set("Content-Range", `bytes ${rango.inicio}-${rango.fin}/${datos.byteLength}`);
  cabeceras.set("Content-Length", String(rango.fin - rango.inicio + 1));
  return new Response(datos.slice(rango.inicio, rango.fin + 1), { status: 206, headers: cabeceras });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/media/video/")) return servirVideo(request, env);
    const alternativa = rutaSegmentoRsc(url.pathname);
    if (alternativa) {
      url.pathname = alternativa;
      const r = await env.ASSETS.fetch(new Request(url, request));
      if (r.ok) return r;
    }
    return env.ASSETS.fetch(request);
  },

  // Keepalive de Supabase (cron diario de wrangler.jsonc): pide la
  // disponibilidad de hoy, que hace una consulta real a Postgres. Así el
  // proyecto Free no se pausa por inactividad.
  async scheduled(controller, env) {
    // (string: mientras esté vacío en wrangler.jsonc, el tipo generado es "")
    const supabaseUrl: string = env.SUPABASE_URL;
    if (!supabaseUrl) {
      console.error(`keepalive (${controller.cron}): falta SUPABASE_URL en wrangler.jsonc`);
      return;
    }
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
    const url = `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/disponibilidad?fecha=${hoy}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      // Al lanzar el error, la ejecución del cron sale como fallida en los logs de Cloudflare.
      throw new Error(`keepalive: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
    console.log(`keepalive (${controller.cron}): ok`);
  },
} satisfies ExportedHandler<Env>;
