// Notifications du site — côté navigateur (web push, 2026-12-06).
//
// Règles pures et explications : `web-push-logic.ts`. Ici, seulement ce qui
// touche au navigateur : autorisation, service worker, jeton Firebase, et les
// deux RPC déjà en base — `register_device_token(jeton, 'web')` et
// `unregister_device_token(jeton)`. Aucune table, aucun SQL nouveau.
//
// Le SDK Firebase n'est chargé QUE pour activer ou rafraîchir (import
// dynamique) : un visiteur qui n'a rien activé ne le télécharge jamais.

import { supabase } from "@/lib/supabase/client";
import {
  WEB_PUSH_STORAGE_KEY,
  WEB_PUSH_SW_SCOPE,
  WEB_PUSH_SW_URL,
  firebaseWebConfigFrom,
  isIosBrowserTab,
  parseWebPushRecord,
  serializeWebPushRecord,
  webPushSyncAction,
  type FirebaseWebConfig,
  type WebPushPermission,
  type WebPushRecord,
} from "@/features/notifications/web-push-logic";

/**
 * Configuration Firebase du site (valeurs PUBLIQUES, posées dans Vercel).
 * `NEXT_PUBLIC_*` est inlinée au build, et seulement si la variable est écrite
 * en toutes lettres : ne pas factoriser ces trois lignes. Absente → null, et
 * rien ne s'affiche (voir `.env.local.example`).
 */
export const WEB_PUSH_CONFIG: FirebaseWebConfig | null = firebaseWebConfigFrom({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
});

/** Émis à chaque changement de l'activation sur ce navigateur (carte de la page). */
export const WEB_PUSH_CHANGED_EVENT = "rivendy:webpush-changed";

const FIREBASE_APP_NAME = "rivendy-web-push";

class WebPushError extends Error {
  constructor(readonly code: "unsupported" | "no_token" | "sw") {
    super(code);
  }
}

export function pushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function pushPermission(): WebPushPermission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export function iosBrowserTab(): boolean {
  if (typeof window === "undefined") return false;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIosBrowserTab({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0, standalone });
}

export function readWebPushRecord(): WebPushRecord | null {
  if (typeof window === "undefined") return null;
  try {
    return parseWebPushRecord(window.localStorage.getItem(WEB_PUSH_STORAGE_KEY));
  } catch {
    return null; // stockage refusé (navigation privée stricte)
  }
}

function writeWebPushRecord(record: WebPushRecord | null) {
  try {
    if (record) window.localStorage.setItem(WEB_PUSH_STORAGE_KEY, serializeWebPushRecord(record));
    else window.localStorage.removeItem(WEB_PUSH_STORAGE_KEY);
  } catch {
    /* stockage refusé : l'activation tient pour cette visite seulement */
  }
  announceWebPushChange();
}

export function announceWebPushChange() {
  window.dispatchEvent(new Event(WEB_PUSH_CHANGED_EVENT));
}

/** Service worker installé ET actif : Firebase y attache l'abonnement. */
async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(WEB_PUSH_SW_URL, { scope: WEB_PUSH_SW_SCOPE });
  if (registration.active) return registration;
  const worker = registration.installing ?? registration.waiting;
  if (!worker) throw new WebPushError("sw");
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new WebPushError("sw")), 15_000);
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") {
        window.clearTimeout(timer);
        resolve();
      } else if (worker.state === "redundant") {
        window.clearTimeout(timer);
        reject(new WebPushError("sw"));
      }
    });
  });
  return registration;
}

/** Jeton FCM de ce navigateur ; crée l'abonnement au besoin (autorisation déjà donnée). */
async function fcmToken(config: FirebaseWebConfig): Promise<string> {
  const [{ getApps, initializeApp }, { getMessaging, getToken, isSupported }] = await Promise.all([
    import("firebase/app"),
    import("firebase/messaging"),
  ]);
  if (!(await isSupported())) throw new WebPushError("unsupported");
  const app =
    getApps().find((a) => a.name === FIREBASE_APP_NAME) ??
    initializeApp(
      {
        apiKey: config.apiKey,
        appId: config.appId,
        projectId: config.projectId,
        messagingSenderId: config.messagingSenderId,
      },
      FIREBASE_APP_NAME,
    );
  const registration = await activeRegistration();
  const token = await getToken(getMessaging(app), {
    vapidKey: config.vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) throw new WebPushError("no_token");
  return token;
}

/** Le jeton rejoint ceux des téléphones, lié au compte et à la session en cours. */
async function registerToken(token: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("register_device_token", { p_token: token, p_platform: "web" });
  return !error && (data as { ok?: boolean } | null)?.ok === true;
}

/**
 * Coupe l'abonnement de CE navigateur, sans le SDK ni la base : FCM répondra
 * UNREGISTERED au prochain envoi, et `push-notify` purgera le jeton.
 */
async function unsubscribeHere(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration(WEB_PUSH_SW_SCOPE);
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    /* rien à couper */
  }
}

export type EnableResult = { ok: true } | { ok: false; reason: "denied" | "dismissed" | "unsupported" | "failed" };

/**
 * Active les notifications de `userId` sur ce navigateur.
 * ⚠️ `Notification.requestPermission()` doit partir DANS le clic, avant tout
 * `await` (Safari refuse la demande sinon) : l'appelant passe sa promesse.
 */
export async function enableWebPush(
  userId: string,
  permission: Promise<NotificationPermission>,
): Promise<EnableResult> {
  const config = WEB_PUSH_CONFIG;
  if (!config || !pushSupported()) return { ok: false, reason: "unsupported" };
  let answer: NotificationPermission;
  try {
    answer = await permission;
  } catch {
    return { ok: false, reason: "failed" };
  }
  if (answer !== "granted") {
    announceWebPushChange(); // l'état « bloquées » doit s'afficher tout de suite
    return { ok: false, reason: answer === "denied" ? "denied" : "dismissed" };
  }
  try {
    const token = await fcmToken(config);
    if (!(await registerToken(token))) return { ok: false, reason: "failed" };
    writeWebPushRecord({ userId, active: true, token, syncedAt: Date.now() });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof WebPushError && e.code === "unsupported" ? "unsupported" : "failed" };
  }
}

/**
 * Désactive sur ce navigateur, au choix de l'utilisateur : le jeton quitte la
 * base, l'abonnement est coupé, et le compte n'est plus retenu (pas de retour
 * automatique à la prochaine connexion).
 */
export async function disableWebPush(): Promise<void> {
  const record = readWebPushRecord();
  if (record?.token) {
    // Échec possible (hors ligne) sans conséquence : l'abonnement coupé
    // ci-dessous fait purger le jeton au prochain envoi.
    await supabase.rpc("unregister_device_token", { p_token: record.token });
  }
  await unsubscribeHere();
  writeWebPushRecord(null);
}

let syncInFlight: Promise<void> | null = null;

/**
 * Au chargement d'une page et à chaque changement de compte (`WebPushSync`) :
 * réenregistre le compte qui a activé, ou coupe l'abonnement quand il n'est
 * plus connecté ici (`webPushSyncAction`).
 */
export function syncWebPush(userId: string | null, authLoading: boolean): Promise<void> {
  if (!WEB_PUSH_CONFIG || !pushSupported()) return Promise.resolve();
  const config = WEB_PUSH_CONFIG;
  // Ne lève jamais : un échec se rattrape au prochain chargement.
  const run = async () => {
    try {
      const record = readWebPushRecord();
      const action = webPushSyncAction({
        authLoading,
        userId,
        record,
        permission: pushPermission(),
        now: Date.now(),
      });
      if (action === "detach" && record) {
        await unsubscribeHere();
        writeWebPushRecord({ ...record, active: false, token: null });
      } else if (action === "refresh" && record && userId) {
        const token = await fcmToken(config);
        if (await registerToken(token)) writeWebPushRecord({ userId, active: true, token, syncedAt: Date.now() });
      }
    } catch {
      /* nouvel essai au prochain chargement */
    }
  };
  // Une synchronisation à la fois : la suivante part après, avec l'état à jour
  // (relu dans `run`, pas capturé à l'appel).
  const next = (syncInFlight ?? Promise.resolve()).then(run);
  syncInFlight = next;
  void next.then(() => {
    if (syncInFlight === next) syncInFlight = null;
  });
  return next;
}
