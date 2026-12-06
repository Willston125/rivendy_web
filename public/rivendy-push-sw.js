/*
 * Rivendy — service worker des notifications du site (web push, 2026-12-06).
 *
 * Affiche les notifications que `push-notify` (dashboard) envoie par Firebase
 * Cloud Messaging au navigateur, et ouvre la bonne page au clic. C'est tout :
 * AUCUN gestionnaire `fetch`, rien en cache, aucune page interceptée.
 *
 * Volontairement sans le SDK Firebase : il se charge depuis gstatic.com, que
 * la règle de sécurité du site (Content-Security-Policy, next.config.ts)
 * bloque. Le navigateur remet ici la charge FCM telle quelle :
 *   { notification: { title, body, image, icon }, data: { …, link },
 *     fcmOptions: { link }, from, fcmMessageId, … }
 *
 * Testé sous Node : features/notifications/web-push-sw.test.mjs
 * (npm run check:webpush).
 */

/* Page ouverte quand la notification n'indique pas de destination sûre. */
var FALLBACK_PATH = "/notifications";
var ICON = "/brand/rivendy-logo-mark-192.png";
/* Adresses complètes admises (push-notify écrit https://www.rivendy.com/…) :
   le chemin s'ouvre alors sur le site qui a installé ce service worker. */
var RIVENDY_HOSTS = ["www.rivendy.com", "rivendy.com"];

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

function text(value) {
  return typeof value === "string" ? value : "";
}

function readPayload(event) {
  try {
    var payload = event.data ? event.data.json() : null;
    return payload && typeof payload === "object" ? payload : {};
  } catch {
    return {};
  }
}

/*
 * Chemin du site à ouvrir : un chemin (/…) ou une adresse complète de Rivendy
 * ou de ce site. Tout le reste (autre domaine, javascript:, //…) → la liste
 * des notifications. Jamais d'ouverture hors du site.
 */
function safePath(raw) {
  var value = text(raw);
  if (value.length === 0 || value.length > 500) return FALLBACK_PATH;
  var url;
  try {
    url = new URL(value, self.location.origin);
  } catch {
    return FALLBACK_PATH;
  }
  var sameSite = url.origin === self.location.origin;
  var rivendy = url.protocol === "https:" && RIVENDY_HOSTS.indexOf(url.host) !== -1;
  if (!sameSite && !rivendy) return FALLBACK_PATH;
  var path = url.pathname + url.search;
  if (path.charAt(0) !== "/" || path.indexOf("//") === 0) return FALLBACK_PATH;
  return path;
}

self.addEventListener("push", function (event) {
  var payload = readPayload(event);
  var notification = payload.notification && typeof payload.notification === "object" ? payload.notification : {};
  var data = payload.data && typeof payload.data === "object" ? payload.data : {};
  var fcmOptions = payload.fcmOptions && typeof payload.fcmOptions === "object" ? payload.fcmOptions : {};

  var title = text(notification.title).trim() || "Rivendy";
  var options = {
    body: text(notification.body),
    icon: ICON,
    // Une même notification ne s'affiche qu'une fois (envoi répété).
    tag: text(data.notification_id) || undefined,
    data: { path: safePath(fcmOptions.link || data.link || notification.click_action) },
  };
  var image = text(notification.image);
  if (image.indexOf("https://") === 0) options.image = image;

  // Le navigateur EXIGE une notification visible pour chaque push reçue.
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var data = event.notification.data || {};
  var target = new URL(safePath(data.path), self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (windows) {
      for (var i = 0; i < windows.length; i++) {
        var client = windows[i];
        if (new URL(client.url).origin !== self.location.origin) continue;
        // Un onglet du site est ouvert : on le ramène devant, sur la bonne page.
        return client
          .focus()
          .then(function (focused) {
            return focused.navigate(target);
          })
          .catch(function () {
            return self.clients.openWindow(target);
          });
      }
      return self.clients.openWindow(target);
    }),
  );
});
