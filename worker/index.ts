// Worker de Cloudflare. Las páginas de out/ se sirven como estáticos sin pasar
// por aquí; este código solo se ejecuta cuando la ruta no coincide con ningún
// archivo (entonces devuelve el 404 de out/) y en el Cron Trigger.

export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },

  // Keepalive de Supabase: se rellena en la fase de base de datos, junto con
  // `triggers.crons` en wrangler.jsonc. De momento no hace nada.
  async scheduled(controller) {
    console.log(`scheduled (${controller.cron}): keepalive pendiente`);
  },
} satisfies ExportedHandler<Env>;
