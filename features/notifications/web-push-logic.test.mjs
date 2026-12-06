// Notifications du site (web push) — règles pures (2026-12-06).
// node --test features/notifications/web-push-logic.test.mjs  (npm run check:webpush)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FIREBASE_PROJECT_ID,
  FIREBASE_SENDER_ID,
  WEB_PUSH_REFRESH_MS,
  firebaseWebConfigFrom,
  isIosBrowserTab,
  parseWebPushRecord,
  serializeWebPushRecord,
  webPushSyncAction,
  webPushUiState,
} from "./web-push-logic.ts";

// Valeurs de forme seulement (aucune vraie clé).
const API_KEY = "AIzaTestTestTestTestTestTestTestTest123";
const WEB_APP_ID = `1:${FIREBASE_SENDER_ID}:web:0123456789abcdef`;
const VAPID = "B" + "A".repeat(86);

test("configuration complète → projet et expéditeur de Rivendy imposés", () => {
  assert.deepEqual(firebaseWebConfigFrom({ apiKey: ` ${API_KEY} `, appId: WEB_APP_ID, vapidKey: VAPID }), {
    apiKey: API_KEY,
    appId: WEB_APP_ID,
    projectId: FIREBASE_PROJECT_ID,
    messagingSenderId: FIREBASE_SENDER_ID,
    vapidKey: VAPID,
  });
});

test("configuration absente ou incomplète → fonction éteinte (null)", () => {
  assert.equal(firebaseWebConfigFrom({}), null);
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: WEB_APP_ID }), null);
  assert.equal(firebaseWebConfigFrom({ apiKey: "", appId: WEB_APP_ID, vapidKey: VAPID }), null);
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: "", vapidKey: VAPID }), null);
});

test("identifiant de l'app Android ou d'un autre projet → refusé", () => {
  const android = `1:${FIREBASE_SENDER_ID}:android:e1f9be78cbf4682d8f40af`;
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: android, vapidKey: VAPID }), null);
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: "1:111111111111:web:abc123", vapidKey: VAPID }), null);
});

test("clé VAPID mal copiée (espaces, trop courte, clé privée de 43 caractères) → refusée", () => {
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: WEB_APP_ID, vapidKey: "B" + "A".repeat(40) }), null);
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: WEB_APP_ID, vapidKey: VAPID.slice(0, 40) + " " + VAPID.slice(40) }), null);
  assert.equal(firebaseWebConfigFrom({ apiKey: API_KEY, appId: WEB_APP_ID, vapidKey: "x".repeat(43) }), null);
});

test("enregistrement du navigateur : aller-retour et lectures défensives", () => {
  const r = { userId: "u1", active: true, token: "tok", syncedAt: 42 };
  assert.deepEqual(parseWebPushRecord(serializeWebPushRecord(r)), r);
  assert.equal(parseWebPushRecord(null), null);
  assert.equal(parseWebPushRecord("pas du json"), null);
  assert.equal(parseWebPushRecord("[]"), null);
  assert.equal(parseWebPushRecord(JSON.stringify({ active: true })), null);
  assert.deepEqual(parseWebPushRecord(JSON.stringify({ userId: "u1", active: "oui", token: "", syncedAt: "x" })), {
    userId: "u1",
    active: false,
    token: null,
    syncedAt: 0,
  });
});

const NOW = 1_800_000_000_000;
const rec = (over = {}) => ({ userId: "u1", active: true, token: "tok", syncedAt: NOW, ...over });
const sync = (over = {}) =>
  webPushSyncAction({ authLoading: false, userId: "u1", record: rec(), permission: "granted", now: NOW, ...over });

test("synchronisation : rien tant que la connexion se résout, ni sans activation", () => {
  assert.equal(sync({ authLoading: true, userId: null }), "none");
  assert.equal(sync({ record: null }), "none");
});

test("déconnexion ou autre compte sur ce navigateur → abonnement coupé ici", () => {
  assert.equal(sync({ userId: null }), "detach");
  assert.equal(sync({ userId: "u2" }), "detach");
  // Déjà coupé : rien à refaire.
  assert.equal(sync({ userId: null, record: rec({ active: false }) }), "none");
  assert.equal(sync({ userId: "u2", record: rec({ active: false }) }), "none");
});

test("le compte qui a activé revient → réenregistré sans nouveau clic", () => {
  assert.equal(sync({ record: rec({ active: false }) }), "refresh");
});

test("compte actif : réenregistré au plus une fois par jour", () => {
  assert.equal(sync(), "none");
  assert.equal(sync({ record: rec({ syncedAt: NOW - WEB_PUSH_REFRESH_MS + 1 }) }), "none");
  assert.equal(sync({ record: rec({ syncedAt: NOW - WEB_PUSH_REFRESH_MS }) }), "refresh");
});

test("autorisation retirée dans le navigateur → on ne relance rien", () => {
  assert.equal(sync({ permission: "denied", record: rec({ active: false }) }), "none");
  assert.equal(sync({ permission: "default", record: rec({ syncedAt: 0 }) }), "none");
});

const ui = (over = {}) =>
  webPushUiState({
    configured: true,
    supported: true,
    iosBrowserTab: false,
    permission: "default",
    record: null,
    userId: "u1",
    ...over,
  });

test("page Notifications : bouton caché tant que Firebase n'est pas configuré", () => {
  assert.equal(ui({ configured: false }), "hidden");
});

test("page Notifications : navigateur incompatible, iPhone, notifications bloquées", () => {
  assert.equal(ui({ supported: false }), "unsupported");
  assert.equal(ui({ supported: false, iosBrowserTab: true }), "ios-home-screen");
  assert.equal(ui({ permission: "denied" }), "denied");
});

test("page Notifications : activé seulement pour le compte qui a activé, autorisation donnée", () => {
  assert.equal(ui(), "off");
  assert.equal(ui({ permission: "granted", record: rec() }), "on");
  assert.equal(ui({ permission: "granted", record: rec({ userId: "u2" }) }), "off");
  assert.equal(ui({ permission: "granted", record: rec({ active: false }) }), "off");
  assert.equal(ui({ permission: "default", record: rec() }), "off");
});

test("iPhone et iPad dans Safari, mais pas depuis l'écran d'accueil ni sur un vrai Mac", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  assert.equal(isIosBrowserTab({ userAgent: iphone, maxTouchPoints: 5, standalone: false }), true);
  assert.equal(isIosBrowserTab({ userAgent: iphone, maxTouchPoints: 5, standalone: true }), false);
  assert.equal(isIosBrowserTab({ userAgent: mac, maxTouchPoints: 5, standalone: false }), true); // iPad récent
  assert.equal(isIosBrowserTab({ userAgent: mac, maxTouchPoints: 0, standalone: false }), false);
});
