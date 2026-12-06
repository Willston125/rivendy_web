// Service worker des notifications du site (public/rivendy-push-sw.js), 2026-12-06.
// Exécuté dans un bac à sable Node avec un faux `self` : ce qui s'affiche, ce
// qui s'ouvre au clic, et qu'aucun lien ne sort du site.
// node --test features/notifications/web-push-sw.test.mjs  (npm run check:webpush)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../../public/rivendy-push-sw.js", import.meta.url), "utf8");

function loadWorker({ origin = "https://www.rivendy.com", windows = [] } = {}) {
  const handlers = {};
  const shown = [];
  const opened = [];
  const self = {
    location: new URL("/rivendy-push-sw.js", origin),
    addEventListener: (type, fn) => {
      handlers[type] = fn;
    },
    skipWaiting: () => Promise.resolve(),
    registration: {
      showNotification: (title, options) => {
        shown.push({ title, options });
        return Promise.resolve();
      },
    },
    clients: {
      claim: () => Promise.resolve(),
      matchAll: () => Promise.resolve(windows),
      openWindow: (url) => {
        opened.push(url);
        return Promise.resolve(null);
      },
    },
  };
  vm.runInNewContext(SOURCE, { self, URL });
  return { handlers, shown, opened };
}

async function push(worker, payload) {
  let pending;
  worker.handlers.push({
    data: payload === undefined ? null : { json: () => (typeof payload === "string" ? JSON.parse(payload) : payload) },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  return worker.shown.at(-1);
}

async function click(worker, path) {
  let pending;
  let closed = false;
  worker.handlers.notificationclick({
    notification: { data: { path }, close: () => (closed = true) },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  assert.equal(closed, true);
}

test("aucun gestionnaire fetch : le service worker n'intercepte aucune page", () => {
  const w = loadWorker();
  assert.equal(w.handlers.fetch, undefined);
  assert.deepEqual(Object.keys(w.handlers).sort(), ["activate", "install", "notificationclick", "push"]);
});

test("charge FCM complète : titre, texte, image https, destination du lien", async () => {
  const w = loadWorker();
  const n = await push(w, {
    notification: { title: "Nouvelle commande", body: "2 articles", image: "https://cdn.example/x.jpg" },
    data: { notification_id: "n1", link: "https://www.rivendy.com/wallet" },
    fcmOptions: { link: "https://www.rivendy.com/orders" },
  });
  assert.equal(n.title, "Nouvelle commande");
  assert.equal(n.options.body, "2 articles");
  assert.equal(n.options.image, "https://cdn.example/x.jpg");
  assert.equal(n.options.tag, "n1");
  assert.equal(n.options.icon, "/brand/rivendy-logo-mark-192.png");
  // fcmOptions.link passe avant data.link.
  assert.equal(n.options.data.path, "/orders");
});

test("sans fcmOptions : data.link ; sans rien : la liste des notifications", async () => {
  const w = loadWorker();
  assert.equal((await push(w, { notification: { title: "t" }, data: { link: "/products/abc?x=1" } })).options.data.path, "/products/abc?x=1");
  assert.equal((await push(w, { notification: { title: "t" } })).options.data.path, "/notifications");
});

test("charge vide ou illisible : une notification s'affiche quand même (exigence du navigateur)", async () => {
  const w = loadWorker();
  const a = await push(w, undefined);
  assert.equal(a.title, "Rivendy");
  const b = await push(w, "pas du json");
  assert.equal(b.title, "Rivendy");
  assert.equal(b.options.data.path, "/notifications");
});

test("image non https ignorée", async () => {
  const w = loadWorker();
  const n = await push(w, { notification: { title: "t", image: "http://cdn.example/x.jpg" } });
  assert.equal(n.options.image, undefined);
});

test("lien hors du site (autre domaine, javascript:, //…) → liste des notifications", async () => {
  const w = loadWorker();
  for (const link of [
    "https://evil.example/phish",
    "javascript:alert(1)",
    "//evil.example/x",
    "http://www.rivendy.com/orders",
    "https://www.rivendy.com.evil.example/x",
  ]) {
    const n = await push(w, { notification: { title: "t" }, fcmOptions: { link } });
    assert.equal(n.options.data.path, "/notifications", link);
  }
});

test("adresse de Rivendy ouverte sur le site qui a installé le service worker (aperçu Vercel)", async () => {
  const w = loadWorker({ origin: "https://rivendy-web-git-x.vercel.app" });
  const n = await push(w, { notification: { title: "t" }, fcmOptions: { link: "https://www.rivendy.com/play/title/abc" } });
  assert.equal(n.options.data.path, "/play/title/abc");
  await click(w, n.options.data.path);
  assert.deepEqual(w.opened, ["https://rivendy-web-git-x.vercel.app/play/title/abc"]);
});

test("clic sans onglet du site ouvert → nouvel onglet sur la page", async () => {
  const w = loadWorker({ windows: [{ url: "https://autre.example/" }] });
  await click(w, "/orders");
  assert.deepEqual(w.opened, ["https://www.rivendy.com/orders"]);
});

test("clic avec un onglet du site ouvert → ramené devant et dirigé vers la page", async () => {
  const navigated = [];
  const tab = {
    url: "https://www.rivendy.com/",
    focus() {
      return Promise.resolve(this);
    },
    navigate(url) {
      navigated.push(url);
      return Promise.resolve(this);
    },
  };
  const w = loadWorker({ windows: [tab] });
  await click(w, "/wallet");
  assert.deepEqual(navigated, ["https://www.rivendy.com/wallet"]);
  assert.deepEqual(w.opened, []);
});

test("onglet impossible à diriger → nouvel onglet en repli", async () => {
  const tab = {
    url: "https://www.rivendy.com/",
    focus() {
      return Promise.resolve(this);
    },
    navigate() {
      return Promise.reject(new TypeError("not controlled"));
    },
  };
  const w = loadWorker({ windows: [tab] });
  await click(w, "/wallet");
  assert.deepEqual(w.opened, ["https://www.rivendy.com/wallet"]);
});

test("chemin trafiqué dans la notification elle-même → liste des notifications", async () => {
  const w = loadWorker();
  await click(w, "https://evil.example/");
  assert.deepEqual(w.opened, ["https://www.rivendy.com/notifications"]);
});
