/**
 * Rivendy Music sur le site — règles PURES (Omnicanal lot D, 2026-10-21).
 * Miroir de l'app 1.4.9 (`lib/features/musique/logic/musique_logic.dart`,
 * `musique_queue.dart`, `core/utils/storage_thumb.dart`) : mêmes seuils, même
 * façon de compter, mêmes vignettes. Sans import : testé sous Node par
 * `node --test features/music/music-logic.test.mjs` (npm run check:music).
 * Les vraies règles d'argent (écoute payable, plafonds, Premium) restent dans
 * les fonctions du serveur ; ce fichier ne décide rien de ce qui se paie.
 */

/** Colonnes LUES (jamais `select('*')` : les fichiers audio sont fermés aux clients). */
export const RELEASE_COLUMNS =
  "id, kind, title, artist_id, artist_name, featuring, description, cover_url, genre_id, country_id, island_id, release_date, is_premium, explicit, featured_rank, published_at, label_name, p_line, play_artists(name)";
export const TRACK_COLUMNS =
  "id, release_id, position, title, featuring, duration_seconds, has_preview, audio_status, is_free, explicit, allow_shorts";
/** Audit 23, lot M2 : page d'une sortie — crédits et invités en plus (les paroles se lisent à part). */
export const TRACK_RELEASE_PAGE_COLUMNS =
  `${TRACK_COLUMNS}, credit_authors, credit_composers, credit_producers, music_track_guests(artist_id, name, status, position)`;
export const ARTIST_COLUMNS = "id, user_id, name, genre, country_id, bio, avatar_url, banner_url, island_id";

export interface MusicRelease {
  id: string;
  kind: string;
  title: string;
  artist_id: string | null;
  artist_name?: string | null;
  featuring?: string | null;
  description?: string | null;
  cover_url?: string | null;
  genre_id?: string | null;
  country_id?: string | null;
  island_id?: string | null;
  release_date?: string | null;
  is_premium?: boolean | null;
  explicit?: boolean | null;
  featured_rank?: number | null;
  published_at?: string | null;
  /** Lot M2 : label et ligne ℗, écrits par l'artiste. */
  label_name?: string | null;
  p_line?: string | null;
  play_artists?: { name?: string | null } | null;
  music_release_countries?: Array<{ country_id: string }> | null;
}

export interface MusicTrack {
  id: string;
  release_id: string;
  position: number;
  title: string;
  featuring?: string | null;
  duration_seconds?: number | null;
  has_preview?: boolean | null;
  audio_status?: string | null;
  is_free?: boolean | null;
  explicit?: boolean | null;
  /** Lot M2 : crédits et invités (page d'une sortie). */
  credit_authors?: string | null;
  credit_composers?: string | null;
  credit_producers?: string | null;
  music_track_guests?: MusicGuest[] | null;
  music_releases?: MusicRelease | null;
  /** Côté compte, jamais en base du titre : ajouté en favori ou à la playlist, ou dernière écoute (ISO). */
  added_at?: string | null;
}

/** Nom affiché : l'artiste du compte, sinon le nom saisi, sinon « Rivendy ». */
export function artistName(r: Pick<MusicRelease, "artist_name" | "play_artists"> | null | undefined): string {
  return r?.play_artists?.name?.trim() || r?.artist_name?.trim() || "Rivendy";
}

/** « Artiste · feat. X ». */
export function trackSubtitle(t: Pick<MusicTrack, "featuring">, r: MusicRelease | null | undefined): string {
  const feat = t.featuring?.trim() || r?.featuring?.trim();
  return feat ? `${artistName(r)} · feat. ${feat}` : artistName(r);
}

// ── Lot M2 de l'audit 23 (2026-12-12) : invités, crédits, label et ℗ ────────
// Miroir de lib/features/musique/logic/musique_credits.dart (app).

/** Invité d'un titre : profil Rivendy (lien une fois ACCEPTÉ) ou nom libre. */
export interface MusicGuest {
  artist_id?: string | null;
  name: string;
  /** free, pending ou accepted (les refus ne sont jamais lisibles). */
  status?: string | null;
  position?: number | null;
}

/** Invités lus en ligne, dans l'ordre, sans refus ni nom vide. */
export function guestsOf(t: Pick<MusicTrack, "music_track_guests">): MusicGuest[] {
  return [...(t.music_track_guests ?? [])]
    .filter((g) => (g.name ?? "").trim() !== "" && g.status !== "refused")
    .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0));
}

/** Un nom de la ligne « feat. » : `artistId` quand il renvoie à la page de l'artiste. */
export type FeatPart = { name: string; artistId: string | null };

/**
 * Les invités d'un titre : un profil qui a accepté devient un lien ; un nom
 * libre ou une demande en attente reste du texte. Sans invités, l'ancien
 * texte libre du titre, sinon celui de la sortie (comme `trackSubtitle`).
 */
export function featParts(t: Pick<MusicTrack, "featuring" | "music_track_guests">, r?: Pick<MusicRelease, "featuring"> | null): FeatPart[] {
  const guests = guestsOf(t);
  if (guests.length > 0) {
    return guests.map((g) => ({ name: g.name.trim(), artistId: g.status === "accepted" && g.artist_id ? g.artist_id : null }));
  }
  const legacy = t.featuring?.trim() || r?.featuring?.trim();
  return legacy ? [{ name: legacy, artistId: null }] : [];
}

/** Profils invités qui ont accepté, sans doublon (menu « … » : « Aller à l'artiste · Zaïna »). */
export function linkedGuests(guests: MusicGuest[]): Array<{ artistId: string; name: string }> {
  const seen = new Set<string>();
  const out: Array<{ artistId: string; name: string }> = [];
  for (const g of guests) {
    if (g.status === "accepted" && g.artist_id && !seen.has(g.artist_id)) {
      seen.add(g.artist_id);
      out.push({ artistId: g.artist_id, name: g.name.trim() });
    }
  }
  return out;
}

/** Rôles des crédits d'un titre, dans l'ordre ; vides omis. */
export function trackCredits(t: Pick<MusicTrack, "credit_authors" | "credit_composers" | "credit_producers">): Array<{ role: string; names: string }> {
  const out: Array<{ role: string; names: string }> = [];
  const add = (role: string, v: string | null | undefined) => { const names = v?.trim(); if (names) out.push({ role, names }); };
  add("Auteur", t.credit_authors);
  add("Compositeur", t.credit_composers);
  add("Producteur", t.credit_producers);
  return out;
}

/** Au moins un titre crédité : le bouton « Crédits » s'affiche. */
export function releaseHasCredits(tracks: Array<Pick<MusicTrack, "credit_authors" | "credit_composers" | "credit_producers">>): boolean {
  return tracks.some((t) => trackCredits(t).length > 0);
}

/** Ligne ℗ affichée : avec son symbole devant. */
export function pLineText(raw: string): string {
  const t = raw.trim();
  return t.startsWith("℗") ? t : `℗ ${t}`;
}

/** Lignes du bas de la page d'une sortie, sous la date : label puis ℗. */
export function rightsLines(r: Pick<MusicRelease, "label_name" | "p_line">): string[] {
  const out: string[] = [];
  if (r.label_name?.trim()) out.push(`Label : ${r.label_name.trim()}`);
  if (r.p_line?.trim()) out.push(pLineText(r.p_line));
  return out;
}

/** Paroles affichables : retours Windows ramenés, bords nettoyés ; null si vide. */
export function lyricsText(raw: string | null | undefined): string | null {
  const t = raw?.replace(/\r\n/g, "\n").trim();
  return t ? t : null;
}

/** Un titre se lit quand son fichier est prêt. */
export function isPlayable(t: Pick<MusicTrack, "audio_status">): boolean {
  return t.audio_status === "ready";
}

/** Sortie disponible dans un marché : aucune restriction = partout. */
export function availableIn(r: Pick<MusicRelease, "music_release_countries">, market: string | null): boolean {
  const rows = r.music_release_countries ?? [];
  if (rows.length === 0) return true;
  return !!market && rows.some((c) => c.country_id === market);
}

/** Libellé de la sortie (single, EP, album…). */
export function releaseKindLabel(kind: string | null | undefined): string {
  switch (kind) {
    case "single": return "Single";
    case "ep": return "EP";
    case "album": return "Album";
    case "mixtape": return "Mixtape";
    case "compilation": return "Compilation";
    default: return kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : "";
  }
}

/**
 * Rayons de la page artiste — audit 23, lot M1 (« Artiste 1 », choisi par le
 * propriétaire le 2026-12-11, comme dans l'app) : albums, EP, puis singles,
 * dans l'ordre reçu (le plus récent d'abord), sans rayon vide. La base ne
 * connaît que ces trois types ; un type inconnu irait avec les singles, comme
 * dans l'app (`MusiqueKind.of`).
 */
export function discography<R extends Pick<MusicRelease, "kind">>(releases: R[]): Array<{
  kind: "album" | "ep" | "single"; label: string; count: string; releases: R[];
}> {
  const groupOf = (k: string) => (k === "album" || k === "ep" ? k : "single");
  const rows = [
    { kind: "album" as const, label: "Albums", one: "album", many: "albums" },
    { kind: "ep" as const, label: "EP", one: "EP", many: "EP" },
    { kind: "single" as const, label: "Singles", one: "single", many: "singles" },
  ];
  return rows
    .map(({ kind, label, one, many }) => {
      const list = releases.filter((r) => groupOf(r.kind) === kind);
      return { kind, label, count: `${list.length} ${list.length > 1 ? many : one}`, releases: list };
    })
    .filter((g) => g.releases.length > 0);
}

/** 3:07 ; 1:02:05. */
export function formatDuration(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(Number(seconds ?? 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

/** « 12 titres · 41 min ». */
export function releaseMeta(tracks: Array<Pick<MusicTrack, "duration_seconds">>): string {
  const total = tracks.reduce((s, t) => s + Number(t.duration_seconds ?? 0), 0);
  const n = tracks.length;
  const minutes = Math.round(total / 60);
  return `${n} titre${n > 1 ? "s" : ""}${minutes > 0 ? ` · ${minutes} min` : ""}`;
}

const THUMB_BUCKETS = new Set(["music-images", "play-images"]);

/**
 * Vignette Supabase Storage (même règle que l'app) : seulement pour les
 * buckets music-images et play-images, en https. Sinon l'URL d'origine.
 * `resize=contain` : avec la seule largeur et le mode par défaut (cover),
 * Supabase garde la hauteur d'origine et RECADRE — une pochette carrée de
 * 1329 px revenait en 320×1329 et s'affichait zoomée sur son centre
 * (constaté en production le 2026-10-22).
 */
export function thumbUrl(url: string | null | undefined, width: 160 | 320 | 480 | 720): string | null {
  if (!url || !url.startsWith("https://")) return url ?? null;
  const m = url.match(/^(https:\/\/[^/]+)\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  if (!m || !THUMB_BUCKETS.has(m[2])) return url;
  const path = m[3].split("?")[0];
  return `${m[1]}/storage/v1/render/image/public/${m[2]}/${path}?width=${width}&resize=contain&quality=70`;
}

/** Mouvement dans le Rivendy Hit : « Nouveau », « ▲ 3 », « ▼ 2 », « = ». */
export function hitMovement(rank: number, previousRank: number | null | undefined): string {
  if (previousRank == null) return "Nouveau";
  if (previousRank > rank) return `▲ ${previousRank - rank}`;
  if (previousRank < rank) return `▼ ${rank - previousRank}`;
  return "=";
}

// ── Comptage : mêmes règles que l'app ──────────────────────────────────────

/** Secondes d'écoute réelle avant de compter : 30, ou toute la durée d'un titre plus court. */
export function countThreshold(durationSeconds: number | null | undefined): number {
  const d = Number(durationSeconds ?? 0);
  return d > 0 && d < 30 ? d : 30;
}

/**
 * Le temps d'écoute ne grandit que pendant la lecture, et par pas de 2 s au
 * plus : un saut dans le titre ne compte pas.
 */
export function addListened(listened: number, previousPosition: number, position: number): number {
  const delta = position - previousPosition;
  return delta > 0 && delta <= 2 ? listened + delta : listened;
}

/** Faut-il compter maintenant ? Jamais un extrait, jamais deux fois. */
export function shouldCount(p: { listened: number; duration: number | null | undefined; preview: boolean; counted: boolean }): boolean {
  if (p.preview || p.counted) return false;
  return p.listened >= countThreshold(p.duration);
}

/** Lien du titre suivant demandé à 70 % du titre, ou 20 s avant la fin. */
export function shouldPrefetchNext(position: number, duration: number | null | undefined): boolean {
  const d = Number(duration ?? 0);
  if (!(d > 0)) return false;
  return position >= 0.7 * d || d - position <= 20;
}

/** Un lien signé se réutilise 10 min au plus, s'il reste valable 2 min. */
export function grantStillUsable(fetchedAt: number, expiresAt: number, now: number): boolean {
  return now - fetchedAt <= 10 * 60_000 && expiresAt - now >= 2 * 60_000;
}

/** Codes après lesquels la file passe au titre suivant au lieu de s'arrêter. */
export const SKIPPABLE_STREAM_ERRORS = new Set(["not_in_territory", "not_found", "no_audio", "pass_required"]);

/** Messages du site pour `musique-stream-url` (le site peut parler de Rivendy+). */
export function streamErrorMessage(code: string | null | undefined): string {
  switch (code) {
    case "not_authenticated": return "Connectez-vous pour écouter.";
    case "too_many_requests": return "Trop de demandes d’écoute : patientez quelques minutes.";
    case "pass_required": return "Titre réservé aux abonnés Rivendy+.";
    case "not_in_territory": return "Ce titre n’est pas disponible dans votre pays.";
    case "no_market": return "Votre compte n’a pas de pays enregistré : complétez votre profil.";
    case "not_found": return "Ce titre n’est plus disponible.";
    case "no_audio": return "Ce titre n’est pas encore prêt.";
    case "too_many_streams": return "Rivendy+ est déjà écouté ou regardé sur deux écrans.";
    default: return "La lecture n’a pas pu démarrer. Réessayez.";
  }
}

// ── File d'attente ─────────────────────────────────────────────────────────

export type RepeatMode = "off" | "all" | "one";

/** Mode de répétition suivant : désactivé → toute la file → ce titre. */
export function nextRepeat(mode: RepeatMode): RepeatMode {
  return mode === "off" ? "all" : mode === "all" ? "one" : "off";
}

/** Index suivant, ou null à la fin de la file (répétition « toute la file » : retour au début). */
export function nextIndex(index: number, length: number, repeat: RepeatMode): number | null {
  if (length === 0) return null;
  if (repeat === "one") return index;
  if (index + 1 < length) return index + 1;
  return repeat === "all" ? 0 : null;
}

/** « Suivant », demandé par l'auditeur : même quand un titre se répète, il passe au suivant. */
export function skipNextIndex(index: number, length: number, repeat: RepeatMode): number | null {
  return nextIndex(index, length, repeat === "one" ? "all" : repeat);
}

/** « Précédent » : après 3 s de lecture, on reprend le titre au début. */
export function previousAction(index: number, position: number): { restart: boolean; index: number } {
  if (position > 3 || index === 0) return { restart: true, index };
  return { restart: false, index: index - 1 };
}

/**
 * Aléatoire : le titre en cours reste premier, le reste est mélangé.
 * [random] injectable pour les essais.
 */
export function shuffleKeepingCurrent<T>(items: T[], current: number, random: () => number = Math.random): T[] {
  if (items.length === 0) return [];
  const head = items[current];
  const rest = items.filter((_, i) => i !== current);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [head, ...rest];
}

/** Nom de playlist : 1 à 60 caractères. */
export function isValidPlaylistName(name: string): boolean {
  const n = name.trim();
  return n.length >= 1 && n.length <= 60;
}

/** Recherche : à partir de 2 caractères. */
export function searchable(query: string): boolean {
  return query.trim().length >= 2;
}

// ── Découverte (refonte du 2026-10-22) ─────────────────────────────────────

export type GenreRef = { id: string; name: string; position?: number | null };

/**
 * Filtres de genre : seulement les genres qui ont au moins une sortie dans
 * ce qui est affiché (jamais une puce qui ne donne rien), dans l'ordre du
 * dashboard.
 */
export function availableGenres<G extends GenreRef>(
  releases: Array<Pick<MusicRelease, "genre_id">>, genres: G[],
): G[] {
  const used = new Set(releases.map((r) => r.genre_id).filter((g): g is string => !!g));
  return genres
    .filter((g) => used.has(g.id))
    .sort((a, b) => (a.position ?? 100) - (b.position ?? 100) || a.name.localeCompare(b.name, "fr"));
}

/** Sorties d'un genre ; `null` = toutes. */
export function filterByGenre<R extends Pick<MusicRelease, "genre_id">>(releases: R[], genre: string | null): R[] {
  return genre ? releases.filter((r) => r.genre_id === genre) : releases;
}

/** Artistes des sorties, sans doublon, dans l'ordre d'apparition. */
export function distinctArtistIds(releases: Array<Pick<MusicRelease, "artist_id">>): string[] {
  const seen = new Set<string>();
  for (const r of releases) if (r.artist_id) seen.add(r.artist_id);
  return [...seen];
}

/** Sorties sans doublon (la sélection et les nouveautés se recouvrent). */
export function uniqueReleases<R extends Pick<MusicRelease, "id">>(lists: R[][]): R[] {
  const seen = new Set<string>();
  const out: R[] = [];
  for (const list of lists) for (const r of list) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
  return out;
}

/** Année d'une sortie (date de sortie, sinon de publication). */
export function releaseYear(r: Pick<MusicRelease, "release_date" | "published_at">): string {
  return r.release_date?.slice(0, 4) || r.published_at?.slice(0, 4) || "";
}

/** Chemin public partagé (les pages de titre renvoient vers leur sortie). */
export function musicSharePath(kind: "track" | "release" | "artist" | "playlist", id: string): string {
  switch (kind) {
    case "track": return `/music/track/${id}`;
    case "release": return `/music/album/${id}`;
    case "artist": return `/artist/${id}`;
    case "playlist": return `/music/playlist/${id}`;
  }
}

/**
 * Action demandée sans compte (aimer, enregistrer, suivre, ranger, écouter),
 * gardée le temps de la connexion puis reprise sur la même page. Une action
 * périmée (30 min) ou mal formée est ignorée.
 */
export type PendingMusicAction = {
  /** « save_playlist » : enregistrer une playlist (audit 23, lot M3). */
  kind: "like" | "save" | "save_playlist" | "follow" | "playlist" | "play";
  id: string;
  path: string;
  label: string;
  at: number;
};

const PENDING_KINDS = new Set<PendingMusicAction["kind"]>(["like", "save", "save_playlist", "follow", "playlist", "play"]);
export const PENDING_MAX_AGE_MS = 30 * 60_000;

export function parsePendingAction(raw: string | null, now: number): PendingMusicAction | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PendingMusicAction>;
    if (!v || typeof v !== "object") return null;
    if (!v.kind || !PENDING_KINDS.has(v.kind)) return null;
    if (typeof v.id !== "string" || !v.id || typeof v.path !== "string" || !v.path.startsWith("/")) return null;
    if (v.path.startsWith("//")) return null;
    if (typeof v.at !== "number" || now - v.at > PENDING_MAX_AGE_MS || v.at > now + 60_000) return null;
    return { kind: v.kind, id: v.id, path: v.path, label: typeof v.label === "string" ? v.label.slice(0, 120) : "", at: v.at };
  } catch {
    return null;
  }
}

/** La page de retour est-elle celle de l'action (sans la requête) ? */
export function samePath(a: string, b: string): boolean {
  const clean = (p: string) => (p.split("?")[0].replace(/\/+$/, "") || "/");
  return clean(a) === clean(b);
}

// ── Finitions du 2026-10-22 (lecteur, composition de l'accueil) ───────────

/**
 * Durée affichée par le lecteur. Celle du fichier dès qu'il est chargé ;
 * avant, la durée VÉRIFIÉE du titre en base (une file reprise après un
 * rechargement n'a encore rien chargé : elle affichait « 0:00 / 0:00 »).
 * `null` = inconnue (chargement en cours, ou titre sans durée enregistrée).
 */
export function playerDuration(p: { ready: boolean; mediaDuration: number; trackDuration: number | null | undefined }): number | null {
  if (p.ready && Number.isFinite(p.mediaDuration) && p.mediaDuration > 0) return p.mediaDuration;
  const t = Number(p.trackDuration ?? 0);
  return Number.isFinite(t) && t > 0 ? t : null;
}

/** « 3:29 », ou « –:–– » quand la durée n'est pas (encore) connue. */
export function formatPlayerTime(seconds: number | null): string {
  return seconds === null ? "–:––" : formatDuration(seconds);
}

// ── Mise en page « application » du 2026-10-22 (bibliothèque, panneaux) ────

export type LibraryKind = "liked" | "playlist" | "album" | "artist";

/** Une entrée de « Ma bibliothèque » : uniquement des données du compte. */
export type LibraryEntry = {
  key: string;
  kind: LibraryKind;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  cover: string | null;
  /** Pochettes d'une playlist (mosaïque), dans l'ordre des titres. */
  covers?: string[];
  /** Playlist Rivendy enregistrée (lot M3) : sa pochette (couleur, ou image toute faite). */
  rivendy?: { tone: number | null; image: string | null };
  /** Ajouté (enregistré, suivi, créé) — ISO. */
  addedAt: string | null;
  /** Dernière utilisation connue (écoute, modification) — ISO. */
  usedAt: string | null;
  /** « Titres likés » reste en tête, comme une playlist épinglée. */
  pinned?: boolean;
};

export type LibrarySort = "recent" | "added" | "alpha";

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) || 0 : 0);

/** La plus récente de plusieurs dates ISO (null si aucune). */
export function latestIso(...isos: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  for (const d of isos) if (d && (!best || time(d) > time(best))) best = d;
  return best;
}

/** Tri de la bibliothèque : l'entrée épinglée d'abord, puis le critère choisi. */
export function sortLibrary(entries: LibraryEntry[], sort: LibrarySort): LibraryEntry[] {
  const by = (a: LibraryEntry, b: LibraryEntry) => {
    if (sort === "alpha") return a.title.localeCompare(b.title, "fr", { sensitivity: "base" });
    if (sort === "added") return time(b.addedAt) - time(a.addedAt) || a.title.localeCompare(b.title, "fr");
    return time(latestIso(b.usedAt, b.addedAt)) - time(latestIso(a.usedAt, a.addedAt)) || a.title.localeCompare(b.title, "fr");
  };
  return [...entries].sort((a, b) => (!!a.pinned === !!b.pinned ? by(a, b) : a.pinned ? -1 : 1));
}

/** Filtre (type + texte, sans accents). Le filtre « Playlists » garde « Titres likés ». */
export function filterLibrary(entries: LibraryEntry[], kind: LibraryKind | null, query: string): LibraryEntry[] {
  const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
  const q = fold(query);
  return entries.filter((e) => {
    if (kind && !(e.kind === kind || (kind === "playlist" && e.kind === "liked"))) return false;
    return !q || fold(e.title).includes(q) || fold(e.subtitle).includes(q);
  });
}

/** Filtres proposés : seulement les types présents dans la bibliothèque. */
export function libraryKinds(entries: LibraryEntry[]): Array<"playlist" | "album" | "artist"> {
  const has = (k: LibraryKind) => entries.some((e) => e.kind === k);
  const out: Array<"playlist" | "album" | "artist"> = [];
  if (has("playlist") || has("liked")) out.push("playlist");
  if (has("album")) out.push("album");
  if (has("artist")) out.push("artist");
  return out;
}

/** Durée totale d'une liste : « 3 min 29 s », « 2 h 05 min », « plus de 24 h ». */
export function totalDurationLabel(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s >= 24 * 3600) return "plus de 24 h";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return r > 0 ? `${m} min ${String(r).padStart(2, "0")} s` : `${m} min`;
  return `${r} s`;
}

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Date d'ajout : « aujourd’hui », « hier », « il y a 5 jours », puis « 14 févr. 2026 ». */
export function addedAtLabel(iso: string | null | undefined, now: number): string {
  const t = time(iso);
  if (!t) return "";
  const startOf = (x: number) => { const d = new Date(x); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((startOf(now) - startOf(t)) / 86_400_000);
  if (days <= 0) return "aujourd’hui";
  if (days === 1) return "hier";
  if (days < 7) return `il y a ${days} jours`;
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Largeur d'un panneau gardée dans ses bornes (bibliothèque, panneau de lecture). */
export function clampPanel(width: number, min: number, max: number): number {
  if (!Number.isFinite(width)) return min;
  return Math.min(max, Math.max(min, Math.round(width)));
}

/**
 * Largeurs réellement affichées : le panneau central garde au moins
 * `centerMin` ; on réduit d'abord le panneau de droite, puis la bibliothèque.
 */
export function fitPanels(p: { available: number; left: number; right: number; leftMin: number; rightMin: number; centerMin: number }):
  { left: number; right: number } {
  let { left, right } = p;
  let over = left + right + p.centerMin - p.available;
  if (over > 0) { const r = Math.max(0, Math.min(over, right - p.rightMin)); right -= r; over -= r; }
  if (over > 0) { const l = Math.max(0, Math.min(over, left - p.leftMin)); left -= l; }
  return { left, right };
}

/**
 * Teinte d'en-tête tirée d'une pochette : assombrie jusqu'à ce que le texte
 * blanc reste lisible (contraste 4,5:1 au moins). Entrée et sortie en [r, g, b].
 */
export function headerTint(rgb: [number, number, number]): [number, number, number] {
  const f = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (c: number[]) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  let c = rgb.map((x) => Math.max(0, Math.min(255, Math.round(x)))) as [number, number, number];
  for (let k = 0; k < 20 && 1.05 / (lum(c) + 0.05) < 4.5; k++) c = c.map((x) => Math.round(x * 0.85)) as [number, number, number];
  return c;
}

// ── Lot « Musique web » (2026-10-23) ───────────────────────────────────────

/** Ce que l'accueil montre déjà en entier : titres du Hit, sorties, artistes. */
export const HOME_SHOWS = { hit: 5, releases: 12, artists: 12 } as const;

export type HomeRubric = "hit" | "explore" | "artists" | "clips";

/**
 * Raccourcis de rubrique qui apportent quelque chose : tant que l'accueil
 * montre déjà tout le catalogue, un raccourci vers une page qui le répète,
 * ou vers une page vide (aucun clip), est retiré.
 */
export function usefulRubrics(c: { hitTracks: number; releases: number; artists: number; clips: number }): HomeRubric[] {
  const out: HomeRubric[] = [];
  if (c.hitTracks > HOME_SHOWS.hit) out.push("hit");
  if (c.releases > HOME_SHOWS.releases) out.push("explore");
  if (c.artists > HOME_SHOWS.artists) out.push("artists");
  if (c.clips > 0) out.push("clips");
  return out;
}

// ── Accueil « fraîcheur » (2026-10-29, référence du propriétaire) ─────────

/**
 * Nouveautés de l'accueil (réglages du 2026-10-29, maquette du
 * propriétaire) : quatre grandes cartes paysage qui remplissent la rangée
 * (la pochette entière, jamais rognée), qui défilent au doigt sur
 * téléphone ; s'il y a moins de sorties, de vraies cartes (un genre, le
 * Hit) complètent la rangée, jamais un vide.
 */
export const HOME_GRID = 4;

/** Phrases d'envie des cartes « rythme », par genre (nom sans accent ni majuscule). */
const RYTHME_TAGLINES: Record<string, string> = {
  afro: "Des sons pour se laisser aller.",
  afrobeat: "Des sons pour se laisser aller.",
  afrobeats: "Des sons pour se laisser aller.",
  rap: "Les flows qui font bouger.",
  "hip-hop": "Les flows qui font bouger.",
  zouk: "Pour danser à deux.",
  twarab: "Les mélodies de l’archipel.",
  reggae: "Le soleil en musique.",
  gospel: "Des voix qui élèvent.",
};

/**
 * Sous-titre d'une carte « À chaque envie, son rythme » : une phrase qui
 * donne envie (maquette) plutôt qu'un nombre de sorties, qui fait paraître
 * le catalogue vide. Genre inconnu : une phrase neutre, toujours vraie.
 */
export function rythmeTagline(genreName: string): string {
  const key = genreName.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
  return RYTHME_TAGLINES[key] ?? `Les sorties ${genreName.trim()} du moment.`;
}

/** Le Rivendy Hit de l'accueil : les trois premiers titres (« Les titres du moment »). */
export const HOME_HIT = 3;

/** Haut de l'accueil : une place d'attente, l'affiche sponsorisée, ou la bannière « La sélection Rivendy ». */
export type HomeTop = "wait" | "ad" | "selection";

/**
 * Une seule grande bannière en haut de l'accueil (2026-11-03, visuel validé
 * par le propriétaire) : l'affiche sponsorisée quand il y en a une en ligne,
 * sinon la bannière « La sélection Rivendy ». Abonné Rivendy+, ou statut
 * illisible : jamais de pub. Tant que l'on ne sait pas, une place d'attente :
 * la bannière verte n'apparaît jamais pour être remplacée par la pub.
 */
export function homeTop(p: { plusSettled: boolean; plusReady: boolean; plusActive: boolean; adLoading: boolean; hasAd: boolean }): HomeTop {
  if (!p.plusSettled) return "wait";
  if (!p.plusReady || p.plusActive) return "selection";
  if (p.adLoading) return "wait";
  return p.hasAd ? "ad" : "selection";
}

/** Tuiles de genre (page Explorer) : une couleur par position (jetons --rvm-genre-* de site.css), texte blanc lisible. */
export const GENRE_TONES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--rvm-genre-${n})`);

export function genreTone(index: number): string {
  const n = GENRE_TONES.length;
  return GENRE_TONES[((Math.trunc(index) % n) + n) % n];
}

// ── Navigation et espace artiste (lot 2, 2026-10-29) ───────────────────────

export type MusicNavKey = "discover" | "search" | "hit" | "radio";

/** Entrée de la navigation active pour une adresse ; Rivendy Play, hors de la Musique, ne l'est jamais. */
export function musicNavActive(pathname: string): MusicNavKey | null {
  const p = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === "/music") return "discover";
  if (p.startsWith("/music/explore") || p.startsWith("/music/search")) return "search";
  if (p.startsWith("/music/hit")) return "hit";
  if (p.startsWith("/music/radio")) return "radio";
  return null;
}

export type ReleaseState = "draft" | "pending" | "approved" | "rejected" | "published" | "archived";

/** État d'une sortie envoyée par un artiste : la règle de l'app (`studioStateOf`). */
export function releaseState(status: string | null | undefined, reviewStatus: string | null | undefined): ReleaseState {
  if (status === "published") return "published";
  if (status === "archived") return "archived";
  if (reviewStatus === "pending") return "pending";
  if (reviewStatus === "rejected") return "rejected";
  if (reviewStatus === "approved") return "approved";
  return "draft";
}

/** Libellés de l'app (`studioStateLabel`). */
export const RELEASE_STATE_LABEL: Record<ReleaseState, string> = {
  draft: "Brouillon", rejected: "Refusée", pending: "En vérification", approved: "Validée", published: "En ligne", archived: "Retirée",
};

/**
 * Publication automatique (lot B, 2026-11-28) : `publish_when_ready` distingue une sortie dont le
 * son est EN PRÉPARATION (en ligne dans quelques minutes) d'une sortie gardée pour vérification, et
 * une sortie validée qui attend sa date de sortie (« Programmée »).
 */
export function releaseStateLabel(state: ReleaseState, publishWhenReady: boolean | null | undefined): string {
  if (publishWhenReady && state === "pending") return "En préparation";
  if (publishWhenReady && state === "approved") return "Programmée";
  return RELEASE_STATE_LABEL[state];
}

export type InstallHint = "ios" | "android" | null;
/** « Plus tard » : l'invitation se tait 30 jours. */
export const INSTALL_HINT_SNOOZE_MS = 30 * 24 * 3_600_000;

/**
 * Téléphone : comment garder Rivendy Musique sous la main. iPhone (aucune
 * appli iOS) : « Sur l'écran d'accueil » ; Android : l'appli Rivendy. Rien
 * dans le navigateur intégré d'une appli, une fois installée, ni pendant
 * 30 jours après « Plus tard ».
 */
export function installHint(p: { ua: string; standalone: boolean; touchPoints: number; dismissedAt: number | null; now: number }): InstallHint {
  if (p.standalone) return null;
  if (p.dismissedAt !== null && p.now - p.dismissedAt < INSTALL_HINT_SNOOZE_MS) return null;
  if (/FBAN|FBAV|FB_IAB|Instagram|Snapchat|TikTok|Line\/|; wv\)/i.test(p.ua)) return null;
  if (/iPhone|iPod|iPad/.test(p.ua) || (/Macintosh/.test(p.ua) && p.touchPoints > 1)) return "ios";
  if (/Android/.test(p.ua)) return "android";
  return null;
}

// ── Cartes publicitaires pendant l'écoute (2026-11-06) ─────────────────────
// Miroirs à garder alignés : l'application (musique_poster_logic.dart) et le
// dashboard (lib/music-poster.ts).

/** Rythme réglé au dashboard (page « Affiches Musique »), en secondes. */
export type PosterRhythm = {
  enabled: boolean;
  maxPerTrack: number;
  firstAfter: number;
  minGap: number;
  showSeconds: number;
  minTrack: number;
};

/** Une carte en ligne pour ce marché. */
export type MusicPoster = {
  id: string;
  title: string;
  body: string;
  image_url: string;
  cta_label: string;
  link_type: string;
  link_value: string;
};

export type MusicPosterPlan = { rhythm: PosterRhythm; posters: MusicPoster[] };

/** Pas de nouvelle carte dans les 20 dernières secondes d'un titre. */
export const POSTER_TAIL_SECONDS = 20;

/** Dans le doute (panne, réponse illisible) : rien. Un abonné ne doit jamais voir une carte par erreur. */
export const EMPTY_POSTER_PLAN: MusicPosterPlan = {
  rhythm: { enabled: false, maxPerTrack: 3, firstAfter: 30, minGap: 60, showSeconds: 15, minTrack: 60 },
  posters: [],
};

/** Réponse de `music_poster_plan` : liste vide pour un abonné, sans carte en ligne, ou réglage coupé. */
export function parsePosterPlan(raw: unknown): MusicPosterPlan {
  if (!raw || typeof raw !== "object") return EMPTY_POSTER_PLAN;
  const m = raw as Record<string, unknown>;
  const read = (key: string, fallback: number) => (typeof m[key] === "number" ? (m[key] as number) : fallback);
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const posters = (Array.isArray(m.posters) ? m.posters : []).map((p) => {
    const e = (p ?? {}) as Record<string, unknown>;
    return {
      id: text(e.id), title: text(e.title), body: text(e.body), image_url: text(e.image_url),
      cta_label: text(e.cta_label), link_type: text(e.link_type) || "none", link_value: text(e.link_value),
    };
  }).filter((p) => p.id && p.image_url);
  return {
    rhythm: {
      enabled: m.enabled === true,
      maxPerTrack: read("max_per_track", 3),
      firstAfter: read("first_after_s", 30),
      minGap: read("min_gap_s", 60),
      showSeconds: read("show_s", 15),
      minTrack: read("min_track_s", 60),
    },
    posters,
  };
}

export function posterPlanIsEmpty(plan: MusicPosterPlan): boolean {
  return !plan.rhythm.enabled || plan.posters.length === 0;
}

/**
 * Moments d'un titre où une carte peut passer, en secondes ÉCOUTÉES : la
 * première à `firstAfter`, les autres réparties jusqu'à 20 s de la fin, jamais
 * plus proches que `minGap`.
 */
export function posterSlots(duration: number, r: PosterRhythm): number[] {
  if (!r.enabled || r.maxPerTrack < 1 || duration < r.minTrack) return [];
  const room = duration - r.firstAfter - POSTER_TAIL_SECONDS;
  if (room < 0) return [];
  const fit = r.minGap > 0 ? Math.floor(room / r.minGap) + 1 : r.maxPerTrack;
  const count = Math.min(fit, r.maxPerTrack);
  if (count <= 1) return [r.firstAfter];
  const step = room / (count - 1);
  return Array.from({ length: count }, (_, i) => Math.round(r.firstAfter + i * step));
}

/**
 * Avance dans les moments d'un titre : `due` une seule fois par moment
 * atteint. Tous les moments déjà passés sont consommés, qu'une carte s'ouvre
 * ou non : un saut en avant n'en montre qu'une, et rien ne surgit au retour
 * sur la page.
 */
export function posterStep(slots: number[], next: number, listened: number): { due: boolean; next: number } {
  let i = next;
  while (i < slots.length && listened >= slots[i]) i += 1;
  return { due: i > next, next: i };
}

/** Prochaine carte à partir de `cursor`, sans celles déjà vues sur ce titre. -1 : il n'en reste aucune. */
export function nextPoster(ids: string[], shownOnTrack: Set<string>, cursor: number): number {
  const n = ids.length;
  if (n === 0) return -1;
  const start = ((cursor % n) + n) % n;
  for (let k = 0; k < n; k += 1) {
    const i = (start + k) % n;
    if (!shownOnTrack.has(ids[i])) return i;
  }
  return -1;
}

/** Pas de bouton sans lien : une catégorie ne s'ouvre pas dans l'application, le dashboard ne la propose pas. */
export function posterHasLink(p: Pick<MusicPoster, "link_type" | "link_value">): boolean {
  return !!p.link_value && ["product", "store", "external"].includes(p.link_type);
}

export function posterCta(p: Pick<MusicPoster, "cta_label">): string {
  return p.cta_label.trim() || "Voir l’offre";
}
