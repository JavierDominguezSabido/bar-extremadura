// Logotipo tipográfico: "BAR" pequeño, EXTREMADURA en Ibarra espaciada y
// Monesterio entre dos filetes, como la etiqueta de un jamón. Es texto (se lee
// y se escala), así que el nombre accesible lo pone quien lo usa.
export function Logotipo({ className = "" }: { className?: string }) {
  return (
    <span className={`logo ${className}`} aria-hidden="true">
      <span className="logo-bar">Bar</span>
      <span className="logo-nombre">Extremadura</span>
      <span className="logo-lugar">Monesterio</span>
    </span>
  );
}
