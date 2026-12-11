import type { MetadataRoute } from "next";
import { BAR } from "@/web/datos";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/reservar/", "/privacidad/", "/aviso-legal/"].map((ruta) => ({ url: `${BAR.web}${ruta}` }));
}
