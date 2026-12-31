import type { GameEntry } from "./jeux-catalog";

/**
 * Rivendy Jeux sur le site — règles PURES, miroir de l'application
 * (lib/features/jeux/ : game_catalog, jeux_search, phare_resume,
 * phare_evening, game_rooms). Sans import à l'exécution : testé sous Node par
 * `node --test features/jeux/jeux-logic.test.mjs` (npm run check:jeux).
 *
 * L'accueil n'invente rien : tout ce qu'il montre d'une partie vient du
 * résumé que le jeu écrit avec elle. Une valeur absurde devient « rien ».
 */

// ── Catalogue ──────────────────────────────────────────────────────────────

export const PUBLIC_STATUS = new Set(["available", "comingSoon", "unavailable"]);

/** Les jeux visibles, dans l'ordre ; un brouillon n'existe pas, même par un lien. */
export function publicGames(catalog: GameEntry[]): GameEntry[] {
  return catalog.filter((e) => PUBLIC_STATUS.has(e.status)).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

export const isPlayable = (e: GameEntry) => e.status === "available";

/** Le jeu qui s'ouvre vraiment, et dont la partie est gardée. */
export const playIdOf = (e: GameEntry) => e.within?.gameId ?? e.id;

/** Une puce : un genre, ou un moment (« à deux », « deux minutes »). */
export type Choice = { id: string; label: string; title: string; color: string; image: string | null };

const G = "/jeux/genres";
const GENRES: Record<string, [string, string]> = {
  Action: ["#5B2A86", "action"],
  "Réflexion": ["#7A4322", "reflexion"],
  Aventure: ["#2F4A94", "aventure"],
  Sport: ["#1F6B43", "sport"],
  Course: ["#8A3350", "course"],
  Quiz: ["#1D5B8F", "quiz"],
  Cuisine: ["#97461F", "cuisine"],
};
const DUO: Choice = { id: "a-deux", label: "À deux", title: "À deux", color: "#0F5A72", image: `${G}/a_deux.webp` };
const QUICK: Choice = { id: "deux-minutes", label: "Deux minutes", title: "Deux minutes, pas plus", color: "#6D5417", image: `${G}/deux_minutes.webp` };

export function fits(choice: Choice, e: GameEntry): boolean {
  if (choice.id === DUO.id) return !!e.forTwo;
  if (choice.id === QUICK.id) return !!e.quick;
  return e.category === choice.label || !!e.alsoIn?.includes(choice.label);
}

/** Une puce n'existe que si elle trie : deux jeux au moins, et pas tous. */
export function choicesOf(games: GameEntry[]): Choice[] {
  const genres = [...new Set(games.flatMap((e) => [e.category, ...(e.alsoIn ?? [])]))].map((label): Choice => {
    const art = GENRES[label];
    return { id: plain(label).replace(/ /g, "-"), label, title: label, color: art?.[0] ?? "#17324F", image: art ? `${G}/${art[1]}.webp` : null };
  });
  return [DUO, ...genres, QUICK].filter((c) => {
    const n = games.filter((e) => fits(c, e)).length;
    return n >= 2 && n < games.length;
  });
}

// ── Chercher ───────────────────────────────────────────────────────────────

/** Des mots sans accent, sans apostrophe, sans majuscule. */
export function plain(text: string): string {
  return text.toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

const SMALL = new Set(["a", "au", "aux", "de", "des", "du", "en", "et", "l", "la", "le", "les", "un", "une", "d", "jeu", "jeux"]);

function wordsOf(query: string): string[] {
  const words = plain(query).replace(/\bdeux min\w*/g, "rapide").replace(/\ba deux\b/g, "adeux").split(" ").filter(Boolean);
  return words.length === 1 ? words : words.filter((w) => !SMALL.has(w));
}

/** Lettres à changer pour passer de a à b ; la fin de b est pardonnée (on écrit encore). */
function gap(a: string, b: string): number {
  let line = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++) next.push(Math.min(line[k] + 1, next[k - 1] + 1, line[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)));
    line = next;
  }
  return Math.min(...line.slice(Math.max(0, line.length - 3)));
}

/** Une faute, deux dans un mot long : c'est le même mot. */
function alike(typed: string, word: string): boolean {
  if (typed[0] !== word[0]) return false;
  if (typed.length > 4) return gap(typed, word) <= (typed.length > 6 ? 2 : 1);
  if (typed.length !== 4 || word.length !== 4) return false;
  return [...typed].filter((c, i) => c !== word[i]).length === 1;
}

function note(typed: string, e: GameEntry): number {
  let best = 0;
  const look = (text: string, weight: number, loose = true) => {
    for (const w of plain(text).split(" ")) {
      if (!w) continue;
      const part = w === typed ? 1.2 : w.startsWith(typed) ? 1 : typed.length > 2 && w.includes(typed) ? 0.5 : loose && alike(typed, w) ? 0.4 : 0;
      best = Math.max(best, part * weight);
    }
  };
  look(e.title, 10);
  look([e.category, ...(e.alsoIn ?? []), e.forTwo ? "adeux deux" : "", e.quick ? "rapide minutes" : "", e.playsOffline ? "sans reseau hors ligne" : ""].join(" "), 6);
  look(e.keywords, 5);
  look(e.tagline, 2, false);
  return best;
}

/** Les jeux qui répondent, le plus proche d'abord. Tous les mots doivent compter. */
export function findGames(query: string, games: GameEntry[]): GameEntry[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  return games
    .map((e, i) => {
      const notes = words.map((w) => note(w, e));
      return { e, i, total: notes.includes(0) ? 0 : notes.reduce((a, b) => a + b, 0) };
    })
    .filter((f) => f.total > 0)
    .sort((a, b) => b.total - a.total || a.i - b.i)
    .map((f) => f.e);
}

// ── Ce que le jeu dit d'une partie ─────────────────────────────────────────

export type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const count = (v: unknown, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), max) : null;
const words = (v: unknown, max: number): string => {
  const t = typeof v === "string" ? v.trim() : "";
  return t.length > max ? "" : t;
};
const evening = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** Les portes que le jeu annonce ; le duel (`deux`) est toujours ouvert. */
const ANNOUNCED = new Set(["soir", "carte", "tempete", "fouille", "ami", "carnet"]);
export const LAST_STEP = 112;

export type Resume = {
  guardian: "naim" | "naima";
  name: string;
  /** La première nuit n'est pas finie : pas encore de marche. */
  fresh: boolean;
  step: number;
  line: string;
  finished: boolean;
  doors: string[];
  stars: number | null;
  streak: number;
  lastEvening: string | null;
  riddleEvening: string | null;
  riddleFound: boolean;
  storm: number;
  search: number;
  pages: number;
  pagesTotal: number;
  finds: number | null;
  isles: { name: string; done: number; total: number }[];
};

export function readResume(data: unknown): Resume | null {
  if (!isObject(data)) return null;
  const fresh = data.neuf !== false;
  const line = words(data.mot, 80);
  const at = (list: unknown, i: number) => (Array.isArray(list) ? list[i] : undefined);
  const isles: Resume["isles"] = [];
  if (Array.isArray(data.iles) && data.iles.length === 4) {
    for (const i of data.iles) {
      const name = words(at(i, 0), 24);
      const total = count(at(i, 2), 200);
      const done = count(at(i, 1), total ?? 0);
      if (!name || !total || done === null) break;
      isles.push({ name, done, total });
    }
  }
  const all = isles.length === 4 ? isles : [];
  const pagesTotal = count(at(data.pages, 1), 999) ?? 0;
  return {
    guardian: data.heros === "naim" ? "naim" : "naima",
    name: words(data.nom, 24),
    fresh,
    step: count(data.marche, LAST_STEP) ?? 0,
    line,
    finished: !fresh && (all.length ? all.every((i) => i.done === i.total) : line === "Les quatre îles sont rallumées"),
    doors: Array.isArray(data.portes) ? data.portes.filter((d): d is string => typeof d === "string" && ANNOUNCED.has(d)) : [],
    stars: count(data.etoiles, 9999999),
    streak: count(data.suite, 9999) ?? 0,
    lastEvening: evening(data.soir),
    riddleEvening: evening(at(data.enigme, 0)),
    riddleFound: at(data.enigme, 1) === 2,
    storm: count(data.tempete, 99999) ?? 0,
    search: count(data.fouille, 99999) ?? 0,
    pages: count(at(data.pages, 0), pagesTotal) ?? 0,
    pagesTotal,
    finds: count(data.paliers, 8),
    isles: all,
  };
}

/** Quelque chose à reprendre ? Le jeu sauve aussi avant que l'on ait commencé. */
export const hasGame = (r: Resume | null): r is Resume => !!r && (!r.fresh || r.line !== "");

export const stepLabel = (r: Resume): string | null => (r.fresh || r.finished || !r.step ? null : `Marche ${r.step}`);

/** « La première nuit d'abord » : c'est le JEU qui dit ce qui est ouvert, jamais l'accueil. */
export const isLocked = (e: GameEntry, r: Resume | null): boolean => !!e.within?.after && !r?.doors.includes(e.within.door);

export function recordOf(e: GameEntry, r: Resume | null): string | null {
  const many = (n: number, one: string, more: string) => `Votre record : ${n}\u00a0${n === 1 ? one : more}`;
  if (r && e.within?.door === "tempete" && r.storm) return many(r.storm, "pirogue", "pirogues");
  if (r && e.within?.door === "fouille" && r.search) return many(r.search, "image", "images");
  return null;
}

const NUMBERS = ["", "Un", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit"];
export const lockedLine = (n: number, after: string): string =>
  n === 1 ? `Un jeu s’ouvre après ${after}` : `${NUMBERS[n] ?? n} jeux s’ouvrent après ${after}`;

// ── Le soir ────────────────────────────────────────────────────────────────

/** Un « soir » va de 5 h à 5 h, heure des Comores (UTC + 3) : comme `Lune.cle` dans le jeu. */
export const eveningKey = (now: Date): string => new Date(now.getTime() - 2 * 36e5).toISOString().slice(0, 10);

const between = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
export const WEEK = 7;
export const gift = (n: number): number => (n % WEEK === 0 ? 40 : n % WEEK === 3 ? 15 : 5);

export type Streak = { days: number; lit: number; tonight: boolean; title: string; next: string };

export function streakOf(r: Resume, now: Date): Streak {
  const since = r.lastEvening ? between(r.lastEvening, eveningKey(now)) : -1;
  // Hier ou ce soir : la suite tient. Avant-hier : le jeu repartira d'un.
  const holds = r.streak >= 1 && (since === 0 || since === 1);
  const days = holds ? r.streak : 0;
  const lit = !holds || (since === 1 && days % WEEK === 0) ? 0 : ((days - 1) % WEEK) + 1;
  const tonight = holds && since === 0;
  return {
    days,
    lit,
    tonight,
    title: days === 0 ? "Vos soirs" : days === 1 ? (tonight ? "Premier soir" : "Un soir déjà") : `${days} soirs de suite`,
    next: !tonight ? `Ce soir : +${gift(lit + 1)} étoiles` : lit === WEEK ? `+${gift(WEEK)} étoiles !` : `Encore ${WEEK - lit} pour ${gift(WEEK)} étoiles`,
  };
}

// ── La partie, sur cet appareil ────────────────────────────────────────────

/** À qui est la partie : un compte, ou « invite ». Même règle que l'application. */
export function scopeFor(userId: string | null | undefined): string {
  const id = (userId ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return id ? `u_${id}` : "invite";
}
export const saveKey = (scope: string, gameId: string): string => `jeux_partie_v1:${scope}:${gameId}`;

/** Les parties d'une personne, parmi tout ce que garde le navigateur. */
export const savesOf = (scope: string, keys: string[]): string[] => keys.filter((k) => k.startsWith(saveKey(scope, "")));

export type GameSave = { data: Json; resume: Json; at: number };
/** Une partie finie et un an de soirs pèsent 19 Ko ; au-delà de 128 Ko, ce n'est pas une partie. */
export const MAX_SAVE = 131072;

export function decodeSave(raw: string | null): GameSave | null {
  if (!raw) return null;
  try {
    const s: unknown = JSON.parse(raw);
    return isObject(s) && isObject(s.data) ? { data: s.data, resume: isObject(s.resume) ? s.resume : {}, at: Number(s.at) || 0 } : null;
  } catch {
    return null;
  }
}

// ── Le fil avec le jeu ─────────────────────────────────────────────────────

/** Un message du jeu : du texte JSON, à son nom. Tout le reste est ignoré. */
export function readGameMessage(data: unknown, key: string): Json | null {
  if (typeof data !== "string" || data.length > 3_000_000) return null;
  try {
    const m: unknown = JSON.parse(data);
    return isObject(m) && m.jeu === key && typeof m.t === "string" ? m : null;
  } catch {
    return null;
  }
}

/** Ce qu'une demande d'aide accepte (create_support_request) : 2 000 signes, titre compris. */
const MAX_REPORT = 1850;

/**
 * Les questions que le joueur croit fausses (« Une erreur ? », message
 * « signaler » du jeu), telles que l'équipe les lira dans « Demandes d'aide ».
 * Le jeu les garde et les envoie groupées ; un texte vide ou trop long est refusé.
 */
export function reportMessage(title: string, m: Json): string | null {
  // Les retours à la ligne restent ; tout autre signe de commande devient une espace.
  const text = typeof m.texte === "string" ? m.texte.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ").trim() : "";
  if (text.length < 10 || text.length > MAX_REPORT) return null;
  const n = Math.min(99, Math.max(1, Math.trunc(Number(m.nombre)) || 1));
  return `[Rivendy Jeux] ${title} : ${n > 1 ? `${n} questions signalées` : "une question signalée"}\n\n${text}`;
}

/** Le canal d'un salon à deux : `jeu:<jeu>:<code>` ; null si l'un des deux est douteux. */
export function roomTopic(game: string, code: unknown): string | null {
  const c = String(code ?? "").trim().toUpperCase();
  return /^[a-z0-9-]{2,40}$/.test(game) && /^[A-Z0-9]{3,12}$/.test(c) ? `jeu:${game}:${c}` : null;
}

// ── Publier un jeu ─────────────────────────────────────────────────────────

export type GameHome = "googlePlay" | "web" | "apk";
export const HOME_LABEL: Record<GameHome, string> = { googlePlay: "Google Play", web: "Navigateur", apk: "Fichier APK" };
export type PublishRequest = { home: GameHome; name: string; link: string; note: string };

const url = (v: string): URL | null => {
  try {
    return new URL(v.trim());
  } catch {
    return null;
  }
};

export function isPlayLink(v: string): boolean {
  const u = url(v);
  return !!u && u.protocol === "https:" && u.host === "play.google.com" && u.pathname === "/store/apps/details" &&
    /^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/.test(u.searchParams.get("id") ?? "");
}
export function isWebLink(v: string): boolean {
  const u = url(v);
  return !!u && u.protocol === "https:" && u.host.includes(".") && !u.pathname.toLowerCase().endsWith(".apk");
}

/** Ce qui manque, dans les mots du créateur ; null si tout y est. */
export function publishProblem(r: PublishRequest): string | null {
  if (r.name.trim().length < 2) return "Donnez le nom de votre jeu.";
  if (r.home === "googlePlay" && !isPlayLink(r.link)) return "Collez le lien de sa fiche Google Play : https://play.google.com/store/apps/details?id=…";
  if (r.home === "web" && !isWebLink(r.link)) return "Collez une adresse qui commence par https://, où l’on peut l’essayer.";
  if (r.home === "apk" && r.note.trim().length < 10) return "Dites-nous en une phrase où vous en êtes.";
  return null;
}

/** Le message reçu dans « Demandes d'aide » du dashboard : le même que celui de l'application. */
export function publishMessage(r: PublishRequest): string {
  return [
    `[Rivendy Jeux] Publier un jeu — ${HOME_LABEL[r.home]}`,
    `Jeu : ${r.name.trim()}`,
    ...(r.home === "apk" ? [] : [`Lien : ${r.link.trim()}`]),
    ...(r.note.trim() ? [`Message : ${r.note.trim()}`] : []),
    "Le créateur affirme que le jeu, ses images et sa musique sont à lui, sans argent à parier, sans haine, sans contenu pour adultes.",
  ].join("\n");
}
