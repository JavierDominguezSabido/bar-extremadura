// Iconos de trazo del panel (sustituyen a los emojis, que cambian según el móvil).
// Decorativos: el texto de al lado dice lo que hacen.
const TRAZOS = {
  reservas: "M7 3h10a2 2 0 0 1 2 2v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2Zm2 5h6M9 12h6M9 16h4",
  ajustes: "M4 7h10m4 0h2M4 17h4m4 0h8M16 5v4M10 15v4",
  avisos: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4a2 2 0 0 0 4 0",
  llamar: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z",
  mensaje: "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 5h8M8 13h5",
  cambiar: "M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4",
  anular: "M6 6l12 12M18 6 6 18",
  recuperar: "M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4",
  anterior: "M15 5l-7 7 7 7",
  siguiente: "M9 5l7 7-7 7",
  mas: "M12 5v14M5 12h14",
} as const;

export function Icono({ nombre, className }: { nombre: keyof typeof TRAZOS; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
