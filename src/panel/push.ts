"use client";
// Service worker y Web Push del panel.
import { supabase, ORIGEN_PRODUCCION, VAPID_PUBLICA } from "./supabase";
import { base64urlABytes, bytesABase64url, etiquetaDispositivo } from "@/lib/panel/plataforma";

export function soportaPush(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function estaInstalada(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export async function registrarServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/panel/sw.js", { scope: "/panel/" });
  } catch {
    return null;
  }
}

async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/panel/")) ?? (await registrarServiceWorker());
}

async function guardar(sub: PushSubscription): Promise<void> {
  const { error } = await supabase().from("push_suscripciones").upsert(
    {
      endpoint: sub.endpoint,
      p256dh: bytesABase64url(sub.getKey("p256dh")),
      auth: bytesABase64url(sub.getKey("auth")),
      dispositivo: etiquetaDispositivo(navigator.userAgent, navigator.maxTouchPoints, location.origin, ORIGEN_PRODUCCION),
    },
    { onConflict: "endpoint" },
  );
  if (error) throw error;
}

export async function suscripcionActual(): Promise<PushSubscription | null> {
  if (!soportaPush()) return null;
  const reg = await registro();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

// Tiene que llamarse desde un toque (iOS lo exige para pedir permiso)
export async function activarAvisos(): Promise<"activados" | "denegado" | "no_disponible"> {
  if (!soportaPush() || !VAPID_PUBLICA) return "no_disponible";
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") return "denegado";
  const reg = await registro();
  if (!reg) return "no_disponible";
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64urlABytes(VAPID_PUBLICA) }));
  await guardar(sub);
  return "activados";
}

export async function desactivarAvisos(): Promise<void> {
  const sub = await suscripcionActual();
  if (!sub) return;
  await supabase().from("push_suscripciones").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

// Cada vez que se abre el panel: si el permiso está concedido, la suscripción
// de este navegador tiene que estar en la tabla (por si cambió el endpoint o
// se borró al caducar). No pide permiso nunca.
export async function resincronizarAvisos(): Promise<void> {
  if (!soportaPush() || Notification.permission !== "granted" || !VAPID_PUBLICA) return;
  try {
    const reg = await registro();
    if (!reg) return;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64urlABytes(VAPID_PUBLICA) });
    }
    await guardar(sub);
  } catch {
    // Sin conexión o el navegador no deja suscribirse sin un toque: se reintenta la próxima vez
  }
}

// Número de pendientes en el icono de la app (si el navegador lo admite)
export function ponerInsignia(n: number): void {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (n > 0) nav.setAppBadge?.(n)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch { /* no soportado */ }
}
