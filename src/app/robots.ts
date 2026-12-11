import type { MetadataRoute } from "next";
import { BAR } from "@/web/datos";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/panel/" },
    sitemap: `${BAR.web}/sitemap.xml`,
  };
}
