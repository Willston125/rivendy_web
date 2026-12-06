// Notifications du site sur l'ordinateur ou le téléphone (web push, 2026-12-06).
//
// Le site passe par le MÊME Firebase que l'app : le navigateur obtient un jeton
// Firebase Cloud Messaging, enregistré dans `device_tokens` par la RPC
// `register_device_token(jeton, 'web')`, et `push-notify` (dashboard) l'envoie
// comme à un téléphone. Aucune table, aucune clé privée côté site : la paire de
// clés Web Push est créée dans la console Firebase, et seule la partie PUBLIQUE
// arrive ici.
//
// Règles PURES, sans navigateur ni Supabase :
//   node --test features/notifications/web-push-logic.test.mjs  (npm run check:webpush)

/**
 * Projet Firebase de Rivendy — identifiants PUBLICS, les mêmes que l'app
 * (`rivendy_app/lib/core/config/firebase_options.dart`) et que la garde de
 * `push-notify` (`EXPECTED_FCM_PROJECT_ID`). Un jeton d'un autre projet serait
 * refusé par FCM (SENDER_ID_MISMATCH) et purgé : changer de projet = changer
 * les trois.
 */
export const FIREBASE_PROJECT_ID = "rivendy-62c84";
export const FIREBASE_SENDER_ID = "845512245758";

/** Service worker des notifications (public/), et sa portée. */
export const WEB_PUSH_SW_URL = "/rivendy-push-sw.js";
export const WEB_PUSH_SW_SCOPE = "/";

/** Clé du navigateur (localStorage) : qui a activé les notifications ici. */
export const WEB_PUSH_STORAGE_KEY = "rivendy.webpush";

/** Un enregistrement rafraîchi au plus une fois par jour (jeton, session). */
export const WEB_PUSH_REFRESH_MS = 24 * 60 * 60 * 1000;

export type FirebaseWebConfig = {
  apiKey: string;
  appId: string;
  projectId: string;
  messagingSenderId: string;
  vapidKey: string;
};

/**
 * Configuration Firebase du site, ou null tant qu'elle est incomplète — le
 * bouton « Activer » ne s'affiche alors PAS (fonction éteinte, pas cassée).
 * Refuse l'identifiant d'une autre application du projet (l'app Android :
 * `1:…:android:…`) ou d'un autre projet : erreur de copie la plus probable.
 */
export function firebaseWebConfigFrom(env: {
  apiKey?: string | null;
  appId?: string | null;
  vapidKey?: string | null;
}): FirebaseWebConfig | null {
  const apiKey = (env.apiKey ?? "").trim();
  const appId = (env.appId ?? "").trim();
  const vapidKey = (env.vapidKey ?? "").trim();
  if (!/^[A-Za-z0-9_-]{20,}$/.test(apiKey)) return null;
  if (!new RegExp(`^1:${FIREBASE_SENDER_ID}:web:[0-9a-f]+$`).test(appId)) return null;
  // Clé publique P-256 non compressée = 65 octets = 87 caractères base64url.
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(vapidKey)) return null;
  return {
    apiKey,
    appId,
    projectId: FIREBASE_PROJECT_ID,
    messagingSenderId: FIREBASE_SENDER_ID,
    vapidKey,
  };
}

/**
 * Ce que le navigateur retient : le compte qui a activé les notifications,
 * si l'abonnement est en place, son jeton (pour le désinscrire) et la date du
 * dernier enregistrement. Le jeton n'est pas un secret : seul le compte de
 * service de `push-notify` peut s'en servir pour envoyer.
 */
export type WebPushRecord = {
  userId: string;
  active: boolean;
  token: string | null;
  syncedAt: number;
};

export function parseWebPushRecord(raw: string | null | undefined): WebPushRecord | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.userId !== "string" || v.userId.length === 0) return null;
  return {
    userId: v.userId,
    active: v.active === true,
    token: typeof v.token === "string" && v.token.length > 0 ? v.token : null,
    syncedAt: typeof v.syncedAt === "number" && Number.isFinite(v.syncedAt) ? v.syncedAt : 0,
  };
}

export function serializeWebPushRecord(record: WebPushRecord): string {
  return JSON.stringify(record);
}

export type WebPushPermission = "granted" | "denied" | "default" | "unsupported";

/**
 * Que faire au chargement d'une page ou quand le compte change :
 *  - « refresh » : le compte qui a activé est connecté, l'autorisation tient →
 *    réenregistrer le navigateur (nouvelle session après une reconnexion,
 *    jeton renouvelé par Firebase), au plus une fois par jour s'il est actif ;
 *  - « detach » : personne, ou un AUTRE compte, est connecté alors que
 *    l'abonnement est en place → le couper sur ce navigateur, pour qu'un
 *    ordinateur partagé n'affiche pas les notifications du compte précédent.
 *    Le compte reste retenu : il retrouvera ses notifications à sa prochaine
 *    connexion, sans nouveau clic ;
 *  - « none » : rien.
 */
export function webPushSyncAction(input: {
  authLoading: boolean;
  userId: string | null;
  record: WebPushRecord | null;
  permission: WebPushPermission;
  now: number;
}): "refresh" | "detach" | "none" {
  const { authLoading, userId, record, permission, now } = input;
  if (authLoading || !record) return "none";
  if (userId !== record.userId) return record.active ? "detach" : "none";
  if (permission !== "granted") return "none";
  if (!record.active) return "refresh";
  return now - record.syncedAt >= WEB_PUSH_REFRESH_MS ? "refresh" : "none";
}

export type WebPushUiState =
  | "hidden" // configuration absente : rien à montrer
  | "unsupported" // navigateur sans notifications
  | "ios-home-screen" // iPhone/iPad dans Safari : écran d'accueil d'abord
  | "denied" // bloquées dans les réglages du navigateur
  | "off"
  | "on";

/** État affiché sur la page Notifications du compte. */
export function webPushUiState(input: {
  configured: boolean;
  supported: boolean;
  iosBrowserTab: boolean;
  permission: WebPushPermission;
  record: WebPushRecord | null;
  userId: string | null;
}): WebPushUiState {
  const { configured, supported, iosBrowserTab, permission, record, userId } = input;
  if (!configured) return "hidden";
  if (!supported) return iosBrowserTab ? "ios-home-screen" : "unsupported";
  if (permission === "denied") return "denied";
  const mine = record !== null && userId !== null && record.userId === userId;
  return mine && record.active && permission === "granted" ? "on" : "off";
}

/**
 * iPhone ou iPad dans un onglet de navigateur (pas depuis l'écran d'accueil) :
 * Apple n'y donne les notifications qu'au site ajouté à l'écran d'accueil.
 * Les iPad récents se présentent comme un Mac : on les reconnaît au tactile.
 */
export function isIosBrowserTab(input: {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
}): boolean {
  if (input.standalone) return false;
  const ua = input.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  return /Macintosh/.test(ua) && input.maxTouchPoints > 1;
}
