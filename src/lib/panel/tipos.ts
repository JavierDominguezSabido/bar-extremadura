// Tipos de las tablas que usa el panel (la definición real está en supabase/migrations/).

export type Estado = "pendiente" | "confirmada" | "rechazada" | "cancelada";

export type Reserva = {
  id: string;
  created_at: string;
  fecha: string;          // YYYY-MM-DD (Madrid)
  hora: string;           // HH:MM:SS (Madrid)
  turno_id: number;
  personas: number;
  nombre: string;
  telefono: string;       // E.164
  email: string | null;
  comentario: string | null;
  estado: Estado;
  origen: "web" | "telefono";
};

export type Turno = {
  id: number;
  nombre: string;
  hora_inicio: string;    // HH:MM:SS
  hora_fin: string;       // última hora reservable
  intervalo_min: number;
  max_personas: number;
  dias_semana: number[];  // 1 = lunes … 7 = domingo
  activo: boolean;
  orden: number;
};

export type Ajustes = {
  dias_cierre: number[];
  antelacion_min_horas: number;
  dias_max_antelacion: number;
  max_personas_reserva: number;
  reservas_abiertas: boolean;
};

export type Cierre = {
  id: number;
  fecha_inicio: string;
  fecha_fin: string;
  turno_id: number | null; // null = todo el día
  motivo: string | null;
};

export const ACTIVAS: Estado[] = ["pendiente", "confirmada"];
export const esActiva = (r: Pick<Reserva, "estado">) => ACTIVAS.includes(r.estado);
