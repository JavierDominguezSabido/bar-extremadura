// Service worker del panel (/panel/). Escrito a mano: solo avisos.
// - No guarda páginas ni datos en caché: el panel siempre enseña datos al día.
// - push: enseña la notificación y, si el panel está abierto, le pide que recargue.
// - notificationclick: abre el panel en la reserva del aviso, en ESTE origen
//   (así una preview no te manda a producción).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let datos = {};
  try { datos = e.data ? e.data.json() : {}; } catch { datos = { body: e.data ? e.data.text() : "" }; }
  const titulo = datos.title || "Reservas";
  const opciones = {
    body: datos.body || "",
    tag: datos.tag || undefined,
    data: { url: datos.url || "/panel/", reserva_id: datos.reserva_id || null },
    icon: "/panel/icon-192.png",
    badge: "/panel/icon-192.png",
    lang: "es",
    renotify: !!datos.tag,
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(titulo, opciones);
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const v of ventanas) v.postMessage({ tipo: "reserva_nueva", reserva_id: opciones.data.reserva_id });
  })());
});

// Solo la ruta y la query del enlace, siempre dentro de /panel/ de este origen
function destino(url) {
  try {
    const u = new URL(url, self.location.origin);
    const ruta = u.pathname.startsWith("/panel/") ? u.pathname : "/panel/";
    return new URL(ruta + u.search, self.location.origin).href;
  } catch {
    return new URL("/panel/", self.location.origin).href;
  }
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = destino(e.notification.data && e.notification.data.url);
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const panel = ventanas.find((v) => new URL(v.url).pathname.startsWith("/panel/"));
    if (panel) {
      await panel.focus();
      if ("navigate" in panel) { try { await panel.navigate(url); return; } catch { /* sigue abajo */ } }
    }
    await self.clients.openWindow(url);
  })());
});

// Si el navegador renueva la suscripción, el panel la vuelve a guardar la
// próxima vez que se abra (desde aquí no hay sesión para hacerlo).
