// Rivendy Musique, lot M3 (2026-12-12) : les playlists Rivendy sur le site.
//   node --test features/music/music-rivendy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAYLIST_TONES, countryIdsAvailableIn, hexToRgb, homePlaylists, playlistAvailableIn, rivendyUpdatedLabel,
  shortDateFr, toneOf,
} from "./music-rivendy.ts";

test("8 couleurs, les mêmes que le dashboard ; une valeur inconnue prend la première", () => {
  assert.deepEqual(PLAYLIST_TONES.map((t) => t.id), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(PLAYLIST_TONES.map((t) => t.bg),
    ["#0A6F64", "#8C3B5E", "#B4432B", "#7A5A1E", "#3C4A8C", "#0A4A44", "#2F6B33", "#3B3A3F"]);
  assert.equal(toneOf(3).name, "Corail");
  assert.equal(toneOf(null).id, 1);
  assert.equal(toneOf(9).id, 1);
});

test("teinte de l’en-tête depuis la couleur", () => {
  assert.deepEqual(hexToRgb("#B4432B"), [180, 67, 43]);
  assert.deepEqual(hexToRgb("pas une couleur"), [10, 111, 100]);
});

test("marchés : aucun = tous ; sinon le marché du visiteur", () => {
  assert.equal(playlistAvailableIn({ music_playlist_countries: [] }, "DJ"), true);
  assert.equal(playlistAvailableIn({ music_playlist_countries: null }, null), true);
  assert.equal(playlistAvailableIn({ music_playlist_countries: [{ country_id: "KM" }] }, "KM"), true);
  assert.equal(playlistAvailableIn({ music_playlist_countries: [{ country_id: "KM" }] }, "DJ"), false);
  assert.equal(playlistAvailableIn({ music_playlist_countries: [{ country_id: "KM" }] }, null), false);
  assert.equal(countryIdsAvailableIn(null, "DJ"), true);
  assert.equal(countryIdsAvailableIn(["KM"], "DJ"), false);
  assert.equal(countryIdsAvailableIn(["KM", "DJ"], "DJ"), true);
});

test("accueil : celles du marché, dans l’ordre du dashboard", () => {
  const rows = [
    { id: "c", name: "C", description: null, home_rank: 3, music_playlist_countries: [] },
    { id: "a", name: "A", description: null, home_rank: 1, music_playlist_countries: [{ country_id: "KM" }] },
    { id: "b", name: "B", description: null, home_rank: 2, music_playlist_countries: [{ country_id: "DJ" }] },
  ];
  assert.deepEqual(homePlaylists(rows, "KM").map((p) => p.id), ["a", "c"]);
  assert.deepEqual(homePlaylists(rows, "DJ").map((p) => p.id), ["b", "c"]);
  assert.deepEqual(rows.map((p) => p.id), ["c", "a", "b"]);
});

test("« Mise à jour le 12 déc. » : titres, sinon mise en ligne", () => {
  assert.equal(shortDateFr("2026-12-11T22:30:00Z", "Indian/Comoro"), "12 déc.");
  assert.equal(shortDateFr(null), "");
  assert.equal(rivendyUpdatedLabel({ tracks_updated_at: "2026-12-11T08:00:00Z", published_at: "2026-12-04T08:00:00Z" },
    "Indian/Comoro"), "Mise à jour le 11 déc.");
  assert.equal(rivendyUpdatedLabel({ tracks_updated_at: null, published_at: "2026-12-04T08:00:00Z" }, "Indian/Comoro"),
    "Mise à jour le 4 déc.");
  assert.equal(rivendyUpdatedLabel({ tracks_updated_at: null, published_at: null, updated_at: null }), "");
});
