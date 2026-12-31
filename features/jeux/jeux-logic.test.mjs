// Rivendy Jeux sur le site (2026-12-31).
//   node --test features/jeux/jeux-logic.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DUEL_DOOR, GAME_HOSTS, JEUX_CATALOG, PHARE_ID } from "./jeux-catalog.ts";
import {
  choicesOf, decodeSave, eveningKey, findGames, fits, hasGame, isLocked, lockedLine, playIdOf, publicGames, publishMessage, publishProblem,
  readGameMessage, readResume, recordOf, reportMessage, roomTopic, saveKey, savesOf, scopeFor, stepLabel, streakOf,
} from "./jeux-logic.ts";

const games = publicGames(JEUX_CATALOG);
const game = (id) => JEUX_CATALOG.find((e) => e.id === id);
const titles = (q) => findGames(q, games).map((e) => e.title);
// Ce que le vrai jeu répond (relevé par l'application, phare_v34_resume.json).
const neuf = { nom: "Naïm", heros: "naim", neuf: true, marche: 1, mot: "", portes: [], etoiles: 0, suite: 0, soir: "", tempete: 0, fouille: 0, pages: [0, 48], paliers: 0, iles: [["Ngazidja", 0, 12], ["Mwali", 0, 28], ["Ndzuwani", 0, 42], ["Maoré", 0, 42]] };
const enRoute = { ...neuf, nom: "Awa", heros: "naima", neuf: false, marche: 23, mot: "Cap sur Mwali : 22 maisons sur 28", portes: ["soir", "tempete", "fouille", "ami", "carnet", "carte"], etoiles: 105, suite: 3, soir: "2026-12-26", enigme: ["2026-12-25", 2], tempete: 18, fouille: 11, pages: [1, 48], paliers: 1, iles: [["Ngazidja", 12, 12], ["Mwali", 22, 28], ["Ndzuwani", 0, 42], ["Maoré", 0, 42]] };

test("le catalogue tient debout : identifiants uniques, images présentes, jeux nés d'un jeu réel", () => {
  assert.equal(new Set(JEUX_CATALOG.map((e) => e.id)).size, JEUX_CATALOG.length);
  for (const e of JEUX_CATALOG) {
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(GAME_HOSTS[playIdOf(e)], e.id);
    for (const img of [e.cover, e.banner, ...e.screenshots]) assert.ok(fs.existsSync(`public${img}`), img);
  }
  for (const h of Object.values(GAME_HOSTS)) assert.equal(new URL(h.address).protocol, "https:");
});

test("un brouillon n'existe pas sur le site", () => {
  assert.deepEqual(publicGames([{ ...game(PHARE_ID), status: "draft" }]), []);
});

test("chercher : nom, genre, mots voisins, fautes", () => {
  assert.equal(titles("TEMPÊTE")[0], "La Tempête");
  assert.equal(titles("tempette")[0], "La Tempête");
  assert.equal(titles("la voix du phare")[0], "La Voix du phare");
  assert.equal(titles("l’énigme")[0], "L’Énigme du soir");
  assert.deepEqual(titles("mer"), ["La Tempête"]);
  assert.ok(titles("à deux").includes("Le Duel") && !titles("à deux").includes("La Tempête"));
  assert.deepEqual(titles("lampe").sort(), ["La Grande Fouille", "La Tempête", "La Voix du phare"].sort());
  for (const q of ["", "  ", "zzzz", "duel lune"]) assert.deepEqual(titles(q), [], q);
});

test("une puce n'existe que si elle trie", () => {
  const c = choicesOf(games);
  assert.deepEqual(c.map((x) => x.label), ["À deux", "Quiz", "Réflexion", "Deux minutes"]);
  assert.deepEqual(games.filter((e) => fits(c[2], e)).map((e) => e.id), ["la-grande-fouille", "l-enigme-du-soir"]);
});

test("la première nuit d'abord : c'est le jeu qui ouvre les portes", () => {
  const locked = (r) => games.filter((e) => isLocked(e, r)).map((e) => e.id);
  assert.deepEqual(locked(null), ["la-tempete", "la-grande-fouille", "l-enigme-du-soir"]);
  assert.deepEqual(locked(readResume(neuf)), ["la-tempete", "la-grande-fouille", "l-enigme-du-soir"]);
  assert.deepEqual(locked(readResume(enRoute)), []);
  assert.equal(game("le-duel").within.door, DUEL_DOOR);
  assert.equal(lockedLine(3, "la première nuit"), "Trois jeux s’ouvrent après la première nuit");
});

test("le résumé du jeu est lu tel quel, et l'absurde devient rien", () => {
  const r = readResume(enRoute);
  assert.equal(stepLabel(r), "Marche 23");
  assert.equal(r.stars, 105);
  assert.equal(recordOf(game("la-tempete"), r), "Votre record : 18\u00a0pirogues");
  assert.equal(hasGame(readResume(neuf)), false);
  assert.equal(hasGame(readResume({ ...neuf, mot: "Première nuit, l’île se rallume" })), true);
  const fou = readResume({ neuf: false, marche: 1e9, etoiles: "x", portes: ["<b>", 3, "soir"], iles: [1, 2, 3, 4], pages: "?", mot: "a".repeat(200) });
  assert.deepEqual([fou.step, fou.stars, fou.doors, fou.isles, fou.pagesTotal, fou.line], [112, null, ["soir"], [], 0, ""]);
  assert.equal(readResume([1]), null);
});

test("le soir va de 5 h à 5 h aux Comores ; la suite tient un jour", () => {
  assert.equal(eveningKey(new Date("2026-12-27T01:59:00Z")), "2026-12-26");
  assert.equal(eveningKey(new Date("2026-12-27T02:00:00Z")), "2026-12-27");
  const at = (iso) => streakOf(readResume(enRoute), new Date(iso));
  assert.deepEqual([at("2026-12-26T18:00:00Z").title, at("2026-12-26T18:00:00Z").next], ["3 soirs de suite", "Encore 4 pour 40 étoiles"]);
  assert.deepEqual([at("2026-12-27T18:00:00Z").tonight, at("2026-12-27T18:00:00Z").next], [false, "Ce soir : +5 étoiles"]);
  assert.equal(at("2026-12-29T18:00:00Z").days, 0);
});

test("chacun sa partie, rangée comme dans l'application", () => {
  assert.equal(saveKey(scopeFor(null), PHARE_ID), "jeux_partie_v1:invite:voix-du-phare");
  assert.equal(scopeFor("ab-12/:x"), "u_ab-12x");
  assert.equal(decodeSave("pas du json"), null);
  assert.equal(decodeSave('{"resume":{}}'), null);
  assert.deepEqual(decodeSave('{"data":{"n":1},"at":5}'), { data: { n: 1 }, resume: {}, at: 5 });
});

test("un compte supprimé n'emporte que ses parties à lui", () => {
  const keys = [saveKey("u_a", PHARE_ID), saveKey("u_a", "autre-jeu"), saveKey("u_ab", PHARE_ID), saveKey("invite", PHARE_ID), "rivendy_country_id"];
  assert.deepEqual(savesOf("u_a", keys), keys.slice(0, 2));
});

test("seuls les messages du jeu passent", () => {
  assert.equal(readGameMessage('{"jeu":"phare","t":"bonjour"}', "phare").t, "bonjour");
  for (const m of [{ jeu: "phare", t: "x" }, '{"jeu":"autre","t":"x"}', "[]", "{", '{"jeu":"phare"}', null]) assert.equal(readGameMessage(m, "phare"), null);
  assert.equal(roomTopic("phare", "kusi7"), "jeu:phare:KUSI7");
  for (const c of ["", "a:b", "X".repeat(20), null]) assert.equal(roomTopic("phare", c), null);
});

test("une question signalée : lisible par l'équipe, et jamais trop longue pour une demande", () => {
  const texte = "1. « Quelle île ? »\nRéponse du jeu : Mwali.";
  assert.equal(reportMessage("La Voix du phare", { texte, nombre: 1 }), `[Rivendy Jeux] La Voix du phare : une question signalée\n\n${texte}`);
  assert.match(reportMessage("La Voix du phare", { texte, nombre: 3 }), /^\[Rivendy Jeux\] La Voix du phare : 3 questions signalées\n/);
  assert.match(reportMessage("X", { texte: "a\u0000b\tcdefghijkl", nombre: -4 }), /une question signalée\n\na b cdefghijkl$/);
  assert.ok(reportMessage("La Voix du phare", { texte: "x".repeat(1850), nombre: 99 }).length <= 2000);
  for (const m of [{}, { texte: "court" }, { texte: 12345678901 }, { texte: "x".repeat(1851) }]) assert.equal(reportMessage("X", m), null);
});

test("publier un jeu : jamais un fichier APK par un lien", () => {
  const r = { home: "googlePlay", name: "Mon jeu", link: "https://play.google.com/store/apps/details?id=com.a.b", note: "" };
  assert.equal(publishProblem(r), null);
  assert.ok(publishProblem({ ...r, link: "https://evil.test/details?id=com.a.b" }));
  assert.ok(publishProblem({ ...r, home: "web", link: "https://a.test/jeu.apk" }));
  assert.ok(publishProblem({ ...r, name: " " }));
  assert.match(publishMessage(r), /^\[Rivendy Jeux\] Publier un jeu — Google Play\nJeu : Mon jeu\nLien : /);
});
