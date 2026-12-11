// Datos del bar que usa la web pública (una sola fuente: si cambian, aquí).
export const BAR = {
  nombre: "Bar Extremadura",
  direccion: "Paseo de Extremadura, 109",
  cp: "06260",
  localidad: "Monesterio",
  provincia: "Badajoz",
  telefono: "604 17 79 63",
  telefonoE164: "+34604177963",
  email: "barextremadura.monesterio@gmail.com",
  web: "https://bar-extremadura.barextremadura-monesterio.workers.dev",
};

export const ENLACES = {
  llamar: `tel:${BAR.telefonoE164}`,
  whatsapp: "https://wa.me/34604177963",
  comoLlegar:
    "https://www.google.com/maps/dir/?api=1&destination=" +
    encodeURIComponent(`Bar Extremadura, ${BAR.direccion}, ${BAR.cp} ${BAR.localidad}, ${BAR.provincia}`),
  resenas:
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(`Bar Extremadura ${BAR.direccion} ${BAR.localidad}`),
  mapaEmbebido:
    "https://maps.google.com/maps?output=embed&q=" +
    encodeURIComponent(`Bar Extremadura, ${BAR.direccion}, ${BAR.cp} ${BAR.localidad}`),
};

// Platos que más se piden (de Google Maps). Descripciones propias, sin precios
// hasta que el dueño pase la carta. `foto`: clave de src/media/manifest.json.
export const PLATOS: { nombre: string; texto: string; foto?: string }[] = [
  { nombre: "Jamón ibérico de Monesterio", texto: "En tapa, en ración o en bocadillo. Monesterio es tierra de jamón.", foto: "platos/jamon" },
  { nombre: "Carrilladas en salsa", texto: "Guiso de cuchara lento, de los que se mojan con pan.", foto: "platos/carrilladas" },
  { nombre: "Presa ibérica", texto: "A la plancha, jugosa, con su punto.", foto: "platos/presa" },
  { nombre: "Pulpo a la gallega", texto: "Con papas asadas, pimentón y buen aceite.", foto: "platos/pulpo" },
  { nombre: "Chipirones y chocos", texto: "A la plancha o fritos, para compartir.", foto: "platos/chipirones" },
  { nombre: "Ensaladilla de gambas", texto: "Fresquita, la de toda la vida.", foto: "platos/ensaladilla" },
  { nombre: "Serranito", texto: "Lomo, jamón y pimiento en pan tierno. Ideal si vas de camino.", foto: "platos/serranito" },
  { nombre: "Postres caseros", texto: "Piña con crema catalana, churros y granizado de limón.", foto: "platos/postres" },
];

// Titular del negocio para el aviso legal y la privacidad.
// shortcut: pendiente de que el dueño pase nombre y NIF; rellenar aquí antes de quitar el noindex.
export const TITULAR = {
  nombre: "", // p. ej. "Nombre Apellido Apellido" o la razón social
  nif: "",
};
export const PENDIENTE = "(pendiente de completar)";
