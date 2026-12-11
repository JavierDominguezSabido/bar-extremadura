// Foto optimizada (npm run media → src/media/manifest.json). Si la foto aún no
// existe, no pinta nada: el diseño funciona sin fotos y mejora al añadirlas.
import manifest from "@/media/manifest.json";

type Entrada = { src: string; ancho: number; alto: number; anchos: number[]; formatos: string[] };

export function existeFoto(clave?: string): boolean {
  return !!clave && clave in manifest;
}

export function Foto({ clave, alt, sizes, prioridad, className }: {
  clave?: string; alt: string; sizes: string; prioridad?: boolean; className?: string;
}) {
  const f = clave ? (manifest as Record<string, Entrada>)[clave] : undefined;
  if (!f) return null;
  const srcset = (formato: string) => f.anchos.map((w) => `${f.src}-${w}.${formato} ${w}w`).join(", ");
  const mayor = f.anchos[f.anchos.length - 1];
  return (
    <picture>
      {f.formatos.includes("avif") && <source type="image/avif" srcSet={srcset("avif")} sizes={sizes} />}
      <img
        className={className}
        src={`${f.src}-${mayor}.webp`}
        srcSet={srcset("webp")}
        sizes={sizes}
        width={f.ancho}
        height={f.alto}
        alt={alt}
        loading={prioridad ? "eager" : "lazy"}
        fetchPriority={prioridad ? "high" : undefined}
        decoding="async"
      />
    </picture>
  );
}
