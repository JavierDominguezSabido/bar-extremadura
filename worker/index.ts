// Worker de Cloudflare. Las páginas de out/ se sirven como estáticos sin pasar
// por aquí; este código solo se ejecuta cuando la ruta no coincide con ningún
// archivo (entonces devuelve el 404 de out/) y en el Cron Trigger.

import { rutaSegmentoRsc } from "./segmentos-rsc";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
