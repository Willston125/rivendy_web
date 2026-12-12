/**
 * Rivendy Musique, lot M3 de l'audit 23 (2026-12-12) — les playlists Rivendy sur le site. Module PUR
 * (sans import) : accueil, page d'une playlist, « Ma bibliothèque » et recherche ; testé sous Node
 * (`node --test features/music/music-rivendy.test.mjs`).
 *
 * Une playlist Rivendy est une playlist SANS propriétaire (`is_rivendy`), préparée par l'équipe au
 * dashboard ; la base ne rend que celles EN LIGNE (RLS). Ses marchés : aucune ligne = tous les marchés,
 * comme une sortie. Mêmes 8 couleurs de pochette que le dashboard (lib/music-rivendy-playlists.ts) et l'app.
 */

/** Les 8 couleurs de pochette (`cover_tone` 1 à 8), dans l'ordre du canevas M3. */
export const PLAYLIST_TONES = [
  { id: 1, name: "Lagon", bg: "#0A6F64", ring: "#D6FF36" },
  { id: 2, name: "Ylang", bg: "#8C3B5E", ring: "#F5B8CF" },
  { id: 3, name: "Corail", bg: "#B4432B", ring: "#FFD08A" },
  { id: 4, name: "Vanille", bg: "#7A5A1E", ring: "#F5D36B" },
  { id: 5, name: "Océan", bg: "#3C4A8C", ring: "#9FB4FF" },
  { id: 6, name: "Nuit", bg: "#0A4A44", ring: "#6FE3C8" },
  { id: 7, name: "Mangrove", bg: "#2F6B33", ring: "#D6FF36" },
  { id: 8, name: "Volcan", bg: "#3B3A3F", ring: "#F5B83D" },
] as const;

export type PlaylistTone = (typeof PLAYLIST_TONES)[number];

/** Couleur d'une pochette (la première si la valeur est absente ou inconnue). */
export function toneOf(id: number | null | undefined): PlaylistTone {
  return PLAYLIST_TONES.find((t) => t.id === id) ?? PLAYLIST_TONES[0];
}

/** « #B4432B » → [180, 67, 43] (teinte de l'en-tête d'une page). */
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return [10, 111, 100];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/** Colonnes d'une playlist Rivendy (accueil, bibliothèque), avec ses marchés. */
export const RIVENDY_PLAYLIST_COLUMNS =
  "id, name, description, is_rivendy, cover_tone, cover_url, home_rank, published_at, tracks_updated_at, updated_at, " +
  "music_playlist_countries(country_id)";

export type RivendyPlaylist = {
  id: string;
  name: string;
  description: string | null;
  is_rivendy?: boolean | null;
  cover_tone?: number | null;
  cover_url?: string | null;
  home_rank?: number | null;
  published_at?: string | null;
  tracks_updated_at?: string | null;
  updated_at?: string | null;
  music_playlist_countries?: Array<{ country_id: string }> | null;
};

/** Marchés d'une playlist : aucune ligne = tous les marchés (et un visiteur sans marché les voit). */
export function playlistAvailableIn(p: Pick<RivendyPlaylist, "music_playlist_countries">, market: string | null): boolean {
  const rows = p.music_playlist_countries ?? [];
  if (rows.length === 0) return true;
  return !!market && rows.some((c) => c.country_id === market);
}

/** Même règle pour une ligne de recherche (`country_ids` NULL = tous les marchés). */
export function countryIdsAvailableIn(ids: readonly string[] | null | undefined, market: string | null): boolean {
  if (!ids || ids.length === 0) return true;
  return !!market && ids.includes(market);
}

/** « 12 déc. » ; fuseau du navigateur, sauf pour les essais. */
export function shortDateFr(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", ...(timeZone ? { timeZone } : {}) }).format(d);
}

/** « Mise à jour le 12 déc. » : quand des titres sont entrés ou sortis, sinon la mise en ligne. */
export function rivendyUpdatedLabel(p: Pick<RivendyPlaylist, "tracks_updated_at" | "published_at" | "updated_at">,
  timeZone?: string): string {
  const date = shortDateFr(p.tracks_updated_at ?? p.published_at ?? p.updated_at, timeZone);
  return date ? `Mise à jour le ${date}` : "";
}

/** Playlists de l'accueil : celles du marché, dans l'ordre choisi au dashboard. */
export function homePlaylists<T extends RivendyPlaylist>(rows: readonly T[], market: string | null): T[] {
  return rows.filter((p) => playlistAvailableIn(p, market))
    .slice()
    .sort((a, b) => (a.home_rank ?? Number.MAX_SAFE_INTEGER) - (b.home_rank ?? Number.MAX_SAFE_INTEGER));
}
