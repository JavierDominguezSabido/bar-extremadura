// CORS: solo los orígenes de la web del bar. Módulo puro: se testea con Node.
// ALLOWED_ORIGINS es una lista separada por comas; cada entrada puede llevar
// un "*" para las URLs de preview, p. ej. https://*-bar-extremadura.xxx.workers.dev
// (el "*" solo casa con letras, números y guiones, nunca con puntos).

export function origenPermitido(origen: string | null, permitidos: string[]): boolean {
  if (!origen) return false;
  return permitidos.some((p) => {
    if (!p.includes("*")) return p === origen;
    const re = new RegExp("^" + p.split("*").map(escapar).join("[a-z0-9-]+") + "$");
    return re.test(origen);
  });
}

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

export function listaDeOrigenes(valor: string | undefined): string[] {
  return (valor ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

export function cabecerasCors(origen: string | null, permitidos: string[], metodos: string): Record<string, string> {
  const base: Record<string, string> = { Vary: "Origin" };
  if (!origenPermitido(origen, permitidos)) return base;
  return {
    ...base,
    "Access-Control-Allow-Origin": origen!,
    "Access-Control-Allow-Methods": metodos,
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Access-Control-Max-Age": "86400",
  };
}
