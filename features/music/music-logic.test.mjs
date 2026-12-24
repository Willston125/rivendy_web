// Rivendy Music sur le site — règles pures (Omnicanal lot D, 2026-10-21).
// node --test features/music/music-logic.test.mjs  (npm run check:music)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  artistName, trackSubtitle, isPlayable, availableIn, releaseKindLabel, formatDuration, releaseMeta,
  thumbUrl, hitMovement, countThreshold, addListened, shouldCount, shouldPrefetchNext, grantStillUsable,
  SKIPPABLE_STREAM_ERRORS, streamErrorMessage, nextRepeat, nextIndex, skipNextIndex, previousAction, shuffleKeepingCurrent,
  isValidPlaylistName, searchable, discography,
} from "./music-logic.ts";

test("nom de l'artiste : compte, puis nom saisi, puis Rivendy", () => {
  assert.equal(artistName({ play_artists: { name: "Nawal" }, artist_name: "X" }), "Nawal");
  assert.equal(artistName({ play_artists: null, artist_name: " Cheikh MC " }), "Cheikh MC");
  assert.equal(artistName({ play_artists: { name: "" }, artist_name: null }), "Rivendy");
  assert.equal(trackSubtitle({ featuring: "Mze" }, { artist_name: "A" }), "A · feat. Mze");
});

test("lecture : seulement un fichier prêt ; marché : aucune restriction = partout", () => {
  assert.ok(isPlayable({ audio_status: "ready" }));
  assert.ok(!isPlayable({ audio_status: "processing" }));
  assert.ok(availableIn({ music_release_countries: [] }, "KM"));
  assert.ok(availableIn({ music_release_countries: [{ country_id: "KM" }] }, "KM"));
  assert.ok(!availableIn({ music_release_countries: [{ country_id: "DJ" }] }, "KM"));
  assert.ok(!availableIn({ music_release_countries: [{ country_id: "DJ" }] }, null));
});

test("libellés et durées", () => {
  assert.equal(releaseKindLabel("ep"), "EP");
  assert.equal(releaseKindLabel("album"), "Album");
  assert.equal(formatDuration(187), "3:07");
  assert.equal(formatDuration(3725), "1:02:05");
  assert.equal(releaseMeta([{ duration_seconds: 1200 }, { duration_seconds: 1260 }]), "2 titres · 41 min");
  assert.equal(releaseMeta([{ duration_seconds: 20 }]), "1 titre");
});

test("vignettes : seulement music-images et play-images, en https", () => {
  const u = "https://x.supabase.co/storage/v1/object/public/music-images/artists/a/1.jpg";
  // resize=contain : proportions gardées (sans lui, Supabase recadre à la hauteur d'origine).
  assert.equal(thumbUrl(u, 320), "https://x.supabase.co/storage/v1/render/image/public/music-images/artists/a/1.jpg?width=320&resize=contain&quality=70");
  const other = "https://x.supabase.co/storage/v1/object/public/products/1.jpg";
  assert.equal(thumbUrl(other, 320), other);
  assert.equal(thumbUrl("http://x/a.jpg", 160), "http://x/a.jpg");
  assert.equal(thumbUrl(null, 160), null);
});

test("Rivendy Hit : mouvement", () => {
  assert.equal(hitMovement(3, null), "Nouveau");
  assert.equal(hitMovement(2, 5), "▲ 3");
  assert.equal(hitMovement(6, 4), "▼ 2");
  assert.equal(hitMovement(1, 1), "=");
});

test("comptage : 30 s d'écoute réelle, pas de saut, jamais un extrait", () => {
  assert.equal(countThreshold(200), 30);
  assert.equal(countThreshold(20), 20);
  assert.equal(countThreshold(null), 30);
  let l = 0;
  l = addListened(l, 0, 1.5);
  l = addListened(l, 1.5, 60);
  assert.equal(l, 1.5);
  l = addListened(l, 60, 59);
  assert.equal(l, 1.5);
  assert.ok(shouldCount({ listened: 30, duration: 200, preview: false, counted: false }));
  assert.ok(!shouldCount({ listened: 29.9, duration: 200, preview: false, counted: false }));
  assert.ok(!shouldCount({ listened: 40, duration: 200, preview: true, counted: false }));
  assert.ok(!shouldCount({ listened: 40, duration: 200, preview: false, counted: true }));
  assert.ok(shouldCount({ listened: 20, duration: 20, preview: false, counted: false }));
});

test("titre suivant demandé à 70 % ou 20 s avant la fin ; lien réutilisable", () => {
  assert.ok(!shouldPrefetchNext(100, 200));
  assert.ok(shouldPrefetchNext(140, 200));
  assert.ok(shouldPrefetchNext(35, 50));
  assert.ok(!shouldPrefetchNext(10, 0));
  const now = 1_000_000;
  assert.ok(grantStillUsable(now - 60_000, now + 5 * 60_000, now));
  assert.ok(!grantStillUsable(now - 11 * 60_000, now + 5 * 60_000, now));
  assert.ok(!grantStillUsable(now - 60_000, now + 60_000, now));
});

test("erreurs de lecture : messages et titres à passer", () => {
  assert.ok(SKIPPABLE_STREAM_ERRORS.has("pass_required"));
  assert.ok(!SKIPPABLE_STREAM_ERRORS.has("too_many_requests"));
  assert.match(streamErrorMessage("pass_required"), /Rivendy\+/);
  assert.notEqual(streamErrorMessage("x"), streamErrorMessage("no_audio"));
});

test("file d'attente : répétition, suivant, précédent, aléatoire", () => {
  assert.equal(nextRepeat("off"), "all");
  assert.equal(nextRepeat("all"), "one");
  assert.equal(nextRepeat("one"), "off");
  assert.equal(nextIndex(0, 3, "off"), 1);
  assert.equal(nextIndex(2, 3, "off"), null);
  assert.equal(nextIndex(2, 3, "all"), 0);
  assert.equal(nextIndex(1, 3, "one"), 1);
  // « Suivant » touché par l'auditeur : un titre qui se répète cède quand même la place.
  assert.deepEqual([skipNextIndex(1, 3, "one"), skipNextIndex(2, 3, "one")], [2, 0]);
  assert.deepEqual([skipNextIndex(0, 3, "off"), skipNextIndex(2, 3, "off"), skipNextIndex(2, 3, "all")], [1, null, 0]);
  assert.deepEqual(previousAction(2, 10), { restart: true, index: 2 });
  assert.deepEqual(previousAction(2, 1), { restart: false, index: 1 });
  assert.deepEqual(previousAction(0, 1), { restart: true, index: 0 });
  const s = shuffleKeepingCurrent(["a", "b", "c", "d"], 2, () => 0);
  assert.equal(s[0], "c");
  assert.deepEqual([...s].sort(), ["a", "b", "c", "d"]);
});

test("playlist et recherche", () => {
  assert.ok(isValidPlaylistName("Mes sons"));
  assert.ok(!isValidPlaylistName("   "));
  assert.ok(!isValidPlaylistName("x".repeat(61)));
  assert.ok(searchable("ab"));
  assert.ok(!searchable(" a "));
});

// ── Refonte du 2026-10-22 ──────────────────────────────────────────────────
import {
  availableGenres, filterByGenre, distinctArtistIds, uniqueReleases, releaseYear, musicSharePath,
  parsePendingAction, samePath, PENDING_MAX_AGE_MS,
} from "./music-logic.ts";

test("genres : seulement ceux qui ont une sortie, dans l'ordre du dashboard", () => {
  const genres = [
    { id: "rap", name: "Rap", position: 40 },
    { id: "twarab", name: "Twarab", position: 10 },
    { id: "zouk", name: "Zouk", position: 50 },
  ];
  const releases = [{ genre_id: "rap" }, { genre_id: "twarab" }, { genre_id: null }, { genre_id: "rap" }];
  assert.deepEqual(availableGenres(releases, genres).map((g) => g.id), ["twarab", "rap"]);
  assert.deepEqual(availableGenres([], genres), []);
  assert.equal(filterByGenre(releases, "rap").length, 2);
  assert.equal(filterByGenre(releases, null).length, 4);
});

test("artistes et sorties sans doublon, année", () => {
  assert.deepEqual(distinctArtistIds([{ artist_id: "a" }, { artist_id: null }, { artist_id: "b" }, { artist_id: "a" }]), ["a", "b"]);
  assert.deepEqual(uniqueReleases([[{ id: "1" }, { id: "2" }], [{ id: "2" }, { id: "3" }]]).map((r) => r.id), ["1", "2", "3"]);
  assert.equal(releaseYear({ release_date: "2026-05-01", published_at: "2025-01-01" }), "2026");
  assert.equal(releaseYear({ release_date: null, published_at: "2025-01-01T10:00:00Z" }), "2025");
  assert.equal(releaseYear({ release_date: null, published_at: null }), "");
});

test("liens partagés", () => {
  assert.equal(musicSharePath("track", "t1"), "/music/track/t1");
  assert.equal(musicSharePath("release", "r1"), "/music/album/r1");
  assert.equal(musicSharePath("artist", "a1"), "/artist/a1");
  assert.equal(musicSharePath("playlist", "p1"), "/music/playlist/p1");
});

test("action en attente de connexion : valide, récente, chemin interne", () => {
  const now = 1_000_000_000;
  const ok = JSON.stringify({ kind: "like", id: "t1", path: "/music/album/r1", label: "Bahari", at: now - 1000 });
  assert.deepEqual(parsePendingAction(ok, now), { kind: "like", id: "t1", path: "/music/album/r1", label: "Bahari", at: now - 1000 });
  const old = JSON.stringify({ kind: "like", id: "t1", path: "/music", label: "", at: now - PENDING_MAX_AGE_MS - 1 });
  assert.equal(parsePendingAction(old, now), null);
  assert.equal(parsePendingAction(JSON.stringify({ kind: "pay", id: "t1", path: "/music", at: now }), now), null);
  assert.equal(parsePendingAction(JSON.stringify({ kind: "like", id: "t1", path: "https://x.com", at: now }), now), null);
  assert.equal(parsePendingAction(JSON.stringify({ kind: "like", id: "t1", path: "//x.com", at: now }), now), null);
  assert.equal(parsePendingAction("{oops", now), null);
  assert.equal(parsePendingAction(null, now), null);
  assert.ok(samePath("/music/album/r1?t=2", "/music/album/r1/"));
  assert.ok(!samePath("/music", "/music/hit"));
});

// ── Finitions du 2026-10-22 ────────────────────────────────────────────────
import { playerDuration, formatPlayerTime } from "./music-logic.ts";

test("lecteur : durée du fichier une fois chargé, sinon celle du titre en base, sinon inconnue", () => {
  // File reprise après rechargement : rien n'est chargé → la durée du titre (plus de « 0:00 »).
  assert.equal(playerDuration({ ready: false, mediaDuration: 0, trackDuration: 209 }), 209);
  // Fichier chargé (extrait de 30 s compris) : la vraie durée du fichier.
  assert.equal(playerDuration({ ready: true, mediaDuration: 30, trackDuration: 209 }), 30);
  // Métadonnées pas encore là (NaN) : la durée en base.
  assert.equal(playerDuration({ ready: true, mediaDuration: NaN, trackDuration: 186 }), 186);
  assert.equal(playerDuration({ ready: false, mediaDuration: 0, trackDuration: null }), null);
  assert.equal(playerDuration({ ready: false, mediaDuration: 0, trackDuration: 0 }), null);
  assert.equal(formatPlayerTime(209), "3:29");
  assert.equal(formatPlayerTime(null), "–:––");
});

// ── Mise en page « application » ───────────────────────────────────────────
import {
  latestIso, sortLibrary, filterLibrary, libraryKinds, totalDurationLabel, addedAtLabel, clampPanel, fitPanels, headerTint,
} from "./music-logic.ts";

const E = (o) => ({ key: o.kind + o.id, href: "/", cover: null, subtitle: "", addedAt: null, usedAt: null, ...o });

test("bibliothèque : « Titres likés » en tête, puis récents, ajoutés, ou alphabétique", () => {
  const items = [
    E({ kind: "album", id: "a", title: "Zouk love", addedAt: "2026-10-01T10:00:00Z", usedAt: "2026-10-20T10:00:00Z" }),
    E({ kind: "playlist", id: "p", title: "Éclats", addedAt: "2026-10-10T10:00:00Z", usedAt: "2026-10-10T10:00:00Z" }),
    E({ kind: "liked", id: "liked", title: "Titres likés", pinned: true, addedAt: "2026-09-01T10:00:00Z" }),
    E({ kind: "artist", id: "r", title: "Ali", addedAt: "2026-10-15T10:00:00Z" }),
  ];
  assert.deepEqual(sortLibrary(items, "recent").map((e) => e.id), ["liked", "a", "r", "p"]);
  assert.deepEqual(sortLibrary(items, "added").map((e) => e.id), ["liked", "r", "p", "a"]);
  assert.deepEqual(sortLibrary(items, "alpha").map((e) => e.id), ["liked", "r", "p", "a"]);
  assert.equal(latestIso(null, "2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z"), "2026-02-01T00:00:00Z");
  assert.equal(latestIso(null, undefined), null);
});

test("bibliothèque : filtres présents seulement, recherche sans accents", () => {
  const items = [
    E({ kind: "liked", id: "liked", title: "Titres likés", pinned: true }),
    E({ kind: "album", id: "a", title: "Mélodie", subtitle: "Album • Waza" }),
  ];
  assert.deepEqual(libraryKinds(items), ["playlist", "album"]);
  assert.deepEqual(libraryKinds([]), []);
  assert.deepEqual(filterLibrary(items, "playlist", "").map((e) => e.id), ["liked"]);
  assert.deepEqual(filterLibrary(items, null, "melo").map((e) => e.id), ["a"]);
  assert.deepEqual(filterLibrary(items, null, "waza").map((e) => e.id), ["a"]);
});

test("durée totale et date d'ajout", () => {
  assert.equal(totalDurationLabel(209), "3 min 29 s");
  assert.equal(totalDurationLabel(1873), "31 min 13 s");
  assert.equal(totalDurationLabel(3600 * 2 + 300), "2 h 05 min");
  assert.equal(totalDurationLabel(90_000), "plus de 24 h");
  assert.equal(totalDurationLabel(45), "45 s");
  const now = Date.parse("2026-10-22T15:00:00");
  assert.equal(addedAtLabel("2026-10-22T08:00:00", now), "aujourd’hui");
  assert.equal(addedAtLabel("2026-10-21T23:00:00", now), "hier");
  assert.equal(addedAtLabel("2026-10-17T12:00:00", now), "il y a 5 jours");
  assert.equal(addedAtLabel("2026-02-14T12:00:00", now), "14 févr. 2026");
  assert.equal(addedAtLabel(null, now), "");
});

test("panneaux : bornes, et le centre garde sa largeur minimale", () => {
  assert.equal(clampPanel(500, 240, 440), 440);
  assert.equal(clampPanel(100, 240, 440), 240);
  assert.equal(clampPanel(NaN, 240, 440), 240);
  // 1280 px utiles : 440 + 440 + 480 > 1280 → la droite cède d'abord, puis la gauche.
  assert.deepEqual(fitPanels({ available: 1280, left: 440, right: 440, leftMin: 240, rightMin: 280, centerMin: 480 }), { left: 440, right: 360 });
  assert.deepEqual(fitPanels({ available: 1000, left: 440, right: 440, leftMin: 240, rightMin: 280, centerMin: 480 }), { left: 240, right: 280 });
  assert.deepEqual(fitPanels({ available: 1600, left: 300, right: 340, leftMin: 240, rightMin: 280, centerMin: 480 }), { left: 300, right: 340 });
});

test("teinte d'en-tête : assombrie jusqu'à un texte blanc lisible", () => {
  const f = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  for (const c of [[250, 240, 200], [0, 191, 165], [30, 30, 60]]) {
    const t = headerTint(c);
    assert.ok(1.05 / (lum(t) + 0.05) >= 4.5, `${c} → ${t}`);
  }
  assert.deepEqual(headerTint([30, 30, 60]), [30, 30, 60]);
});

import {
  HOME_SHOWS, HOME_GRID, HOME_HIT, usefulRubrics, genreTone, rythmeTagline, GENRE_TONES, installHint, INSTALL_HINT_SNOOZE_MS, musicNavActive, releaseState, RELEASE_STATE_LABEL,
  homeTop, releaseStateLabel,
} from "./music-logic.ts";

test("homeTop : une seule bannière en haut, jamais de pub pour Rivendy+ ni dans le doute", () => {
  const base = { plusSettled: true, plusReady: true, plusActive: false, adLoading: false, hasAd: true };
  assert.equal(homeTop(base), "ad");
  assert.equal(homeTop({ ...base, hasAd: false }), "selection");
  // Statut Rivendy+ pas encore lu, puis affiches pas encore lues : on attend, sans montrer la bannière verte.
  assert.equal(homeTop({ ...base, plusSettled: false, plusReady: false }), "wait");
  assert.equal(homeTop({ ...base, adLoading: true, hasAd: false }), "wait");
  // Abonné, ou lecture du statut en échec : la sélection, même si une affiche traîne en mémoire.
  assert.equal(homeTop({ ...base, plusActive: true }), "selection");
  assert.equal(homeTop({ ...base, plusReady: false }), "selection");
});

test("navigation : Découvrir, Rechercher, Hit ; jamais ailleurs", () => {
  assert.equal(musicNavActive("/music"), "discover");
  assert.equal(musicNavActive("/music/"), "discover");
  assert.equal(musicNavActive("/music/explore?q=afro"), "search");
  assert.equal(musicNavActive("/music/search"), "search");
  assert.equal(musicNavActive("/music/hit"), "hit");
  assert.equal(musicNavActive("/music/album/abc"), null);
  assert.equal(musicNavActive("/music/artiste"), null);
  assert.equal(musicNavActive("/artist/abc"), null);
});

test("sorties d'un artiste : mêmes états et libellés que l'app", () => {
  assert.equal(releaseState("published", "approved"), "published");
  assert.equal(releaseState("archived", null), "archived");
  assert.equal(releaseState("draft", "pending"), "pending");
  assert.equal(releaseState("draft", "rejected"), "rejected");
  assert.equal(releaseState("draft", "approved"), "approved");
  assert.equal(releaseState("draft", null), "draft");
  assert.equal(releaseState(null, undefined), "draft");
  assert.equal(RELEASE_STATE_LABEL.pending, "En vérification");
  assert.equal(RELEASE_STATE_LABEL.published, "En ligne");
});

test("publication automatique (lot B) : en préparation, programmée, gardée", () => {
  assert.equal(releaseStateLabel("pending", true), "En préparation");
  assert.equal(releaseStateLabel("pending", false), "En vérification");
  assert.equal(releaseStateLabel("pending", undefined), "En vérification");
  assert.equal(releaseStateLabel("approved", true), "Programmée");
  assert.equal(releaseStateLabel("approved", null), "Validée");
  assert.equal(releaseStateLabel("published", true), "En ligne");
});

test("accueil, petit catalogue : pas de raccourci vers une page qui répète l'accueil ou une page vide", () => {
  // Le catalogue d'aujourd'hui : 2 sorties, 2 titres au Hit, 1 artiste, aucun clip.
  assert.deepEqual(usefulRubrics({ hitTracks: 2, releases: 2, artists: 1, clips: 0 }), []);
  assert.deepEqual(usefulRubrics({ hitTracks: 2, releases: 2, artists: 1, clips: 3 }), ["clips"]);
  assert.deepEqual(
    usefulRubrics({ hitTracks: HOME_SHOWS.hit + 1, releases: HOME_SHOWS.releases + 1, artists: HOME_SHOWS.artists + 1, clips: 1 }),
    ["hit", "explore", "artists", "clips"],
  );
  assert.deepEqual(usefulRubrics({ hitTracks: HOME_SHOWS.hit, releases: HOME_SHOWS.releases, artists: HOME_SHOWS.artists, clips: 0 }), []);
});

test("écran d'accueil : iPhone, appli Android, jamais dans une appli ni après « Plus tard »", () => {
  const now = Date.UTC(2026, 9, 23);
  const base = { standalone: false, touchPoints: 5, dismissedAt: null, now };
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
  const android = "Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";
  const webview = "Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0 Mobile Safari/537.36";
  const facebook = `${iphone} [FBAN/FBIOS;FBAV/480.0]`;
  const desktop = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";
  assert.equal(installHint({ ...base, ua: iphone }), "ios");
  assert.equal(installHint({ ...base, ua: ipad }), "ios");
  assert.equal(installHint({ ...base, ua: ipad, touchPoints: 0 }), null); // un vrai Mac
  assert.equal(installHint({ ...base, ua: android }), "android");
  assert.equal(installHint({ ...base, ua: webview }), null);
  assert.equal(installHint({ ...base, ua: facebook }), null);
  assert.equal(installHint({ ...base, ua: desktop, touchPoints: 0 }), null);
  assert.equal(installHint({ ...base, ua: iphone, standalone: true }), null);
  assert.equal(installHint({ ...base, ua: iphone, dismissedAt: now - 1000 }), null);
  assert.equal(installHint({ ...base, ua: iphone, dismissedAt: now - INSTALL_HINT_SNOOZE_MS - 1 }), "ios");
});

test("accueil « fraîcheur » : 5 nouveautés, 3 titres du Hit, une couleur par genre qui revient au début", () => {
  assert.equal(HOME_GRID, 4);
  assert.equal(HOME_HIT, 3);
  assert.equal(genreTone(0), GENRE_TONES[0]);
  assert.equal(genreTone(GENRE_TONES.length + 1), GENRE_TONES[1]);
  assert.equal(genreTone(-1), GENRE_TONES[GENRE_TONES.length - 1]);
});

test("rythmeTagline : une phrase d’envie par genre, jamais un nombre", () => {
  assert.equal(rythmeTagline("Afro"), "Des sons pour se laisser aller.");
  assert.equal(rythmeTagline(" RAP "), "Les flows qui font bouger.");
  assert.equal(rythmeTagline("Hip-Hop"), "Les flows qui font bouger.");
  assert.equal(rythmeTagline("Zoùk"), "Pour danser à deux.");
  assert.equal(rythmeTagline("Salegy"), "Les sorties Salegy du moment.");
});

import {
  EMPTY_POSTER_PLAN, nextPoster, parsePosterPlan, posterCta, posterHasLink, posterPlanIsEmpty, posterSlots, posterStep,
} from "./music-logic.ts";

const RHYTHM = { enabled: true, maxPerTrack: 3, firstAfter: 30, minGap: 60, showSeconds: 15, minTrack: 60 };

test("cartes : moments d'une chanson, les mêmes que l'application", () => {
  assert.deepEqual(posterSlots(150, RHYTHM), [30, 130]);
  assert.deepEqual(posterSlots(210, RHYTHM), [30, 110, 190]);
  assert.deepEqual(posterSlots(422, RHYTHM), [30, 216, 402]);
  assert.equal(posterSlots(169, RHYTHM).length, 2);
  assert.equal(posterSlots(170, RHYTHM).length, 3);
  assert.deepEqual(posterSlots(90, RHYTHM), [30]);
  assert.deepEqual(posterSlots(59, RHYTHM), []);
  assert.deepEqual(posterSlots(30, RHYTHM), []);
  assert.deepEqual(posterSlots(422, { ...RHYTHM, maxPerTrack: 1 }), [30]);
  assert.deepEqual(posterSlots(422, { ...RHYTHM, enabled: false }), []);
  assert.deepEqual(posterSlots(70, { ...RHYTHM, firstAfter: 60 }), []);
});

test("cartes : une fois par moment, un saut n'en montre qu'une", () => {
  assert.deepEqual(posterStep([30, 110], 0, 29), { due: false, next: 0 });
  assert.deepEqual(posterStep([30, 110], 0, 30), { due: true, next: 1 });
  assert.deepEqual(posterStep([30, 110], 1, 31), { due: false, next: 1 });
  assert.deepEqual(posterStep([30, 110, 190], 0, 200), { due: true, next: 3 });
  assert.deepEqual(posterStep([30, 110, 190], 3, 400), { due: false, next: 3 });
});

test("cartes : rotation, jamais deux fois la même sur un titre", () => {
  assert.equal(nextPoster(["a", "b"], new Set(), 0), 0);
  assert.equal(nextPoster(["a", "b"], new Set(), 3), 1);
  assert.equal(nextPoster(["a", "b"], new Set(["a"]), 0), 1);
  assert.equal(nextPoster(["a", "b"], new Set(["a", "b"]), 0), -1);
  assert.equal(nextPoster([], new Set(), 0), -1);
});

test("cartes : réponse du serveur, rien dans le doute", () => {
  const plan = parsePosterPlan({
    enabled: true, max_per_track: 2, first_after_s: 40, min_gap_s: 90, show_s: 12, min_track_s: 80,
    posters: [
      { id: "x", title: "Titre", body: "Texte", image_url: "https://img", cta_label: "Réserver", link_type: "store", link_value: "s" },
      { id: "sans-image", title: "T", image_url: "" },
    ],
  });
  assert.equal(plan.rhythm.maxPerTrack, 2);
  assert.equal(plan.rhythm.minTrack, 80);
  assert.equal(plan.posters.length, 1);
  assert.equal(posterPlanIsEmpty(plan), false);
  assert.equal(posterPlanIsEmpty(parsePosterPlan({ enabled: true, posters: [] })), true);
  assert.equal(posterPlanIsEmpty(parsePosterPlan(null)), true);
  assert.equal(posterPlanIsEmpty(parsePosterPlan("erreur")), true);
  assert.equal(posterPlanIsEmpty(EMPTY_POSTER_PLAN), true);
});

test("cartes : bouton seulement avec un lien qui s'ouvre partout", () => {
  assert.ok(posterHasLink({ link_type: "store", link_value: "s" }));
  assert.ok(posterHasLink({ link_type: "external", link_value: "https://x" }));
  assert.ok(!posterHasLink({ link_type: "none", link_value: "" }));
  assert.ok(!posterHasLink({ link_type: "category", link_value: "Femme" }));
  assert.ok(!posterHasLink({ link_type: "whatsapp", link_value: "77" }));
  assert.ok(!posterHasLink({ link_type: "product", link_value: "" }));
  assert.equal(posterCta({ cta_label: "  " }), "Voir l’offre");
  assert.equal(posterCta({ cta_label: " Réserver " }), "Réserver");
});

test("page artiste (audit 23, lot M1) : un rayon par type, albums, EP puis singles, sans rayon vide", () => {
  const r = (id, kind) => ({ id, kind });
  const groups = discography([r("s1", "single"), r("a1", "album"), r("s2", "single"), r("a2", "album")]);
  assert.deepEqual(groups.map((g) => [g.kind, g.label, g.count, g.releases.map((x) => x.id)]), [
    ["album", "Albums", "2 albums", ["a1", "a2"]],
    ["single", "Singles", "2 singles", ["s1", "s2"]],
  ]);
  assert.deepEqual(discography([r("e", "ep")]).map((g) => g.count), ["1 EP"]);
  assert.deepEqual(discography([r("x", "inconnu")]).map((g) => g.kind), ["single"]);
  assert.deepEqual(discography([]), []);
});

// ── Audit 23, lot M2 (2026-12-12) : invités, crédits, label et ℗, paroles ──
import {
  featParts, guestsOf, linkedGuests, trackCredits, releaseHasCredits, pLineText, rightsLines, lyricsText,
  RELEASE_COLUMNS, TRACK_COLUMNS, TRACK_RELEASE_PAGE_COLUMNS,
} from "./music-logic.ts";

test("M2 : ligne « feat. » — un profil qui a accepté devient un lien, le reste du texte", () => {
  const t = {
    featuring: "Zaïna, Said Bacar, Nawal M.",
    music_track_guests: [
      { artist_id: "p", name: "Nawal M.", status: "pending", position: 3 },
      { artist_id: "z", name: "Zaïna", status: "accepted", position: 1 },
      { artist_id: null, name: "Said Bacar", status: "free", position: 2 },
      { artist_id: "x", name: "Refus", status: "refused", position: 0 },
    ],
  };
  assert.deepEqual(featParts(t), [
    { name: "Zaïna", artistId: "z" }, { name: "Said Bacar", artistId: null }, { name: "Nawal M.", artistId: null },
  ]);
  // Sans invités : l'ancien texte du titre, sinon celui de la sortie (comme trackSubtitle).
  assert.deepEqual(featParts({ featuring: "Kassim" }), [{ name: "Kassim", artistId: null }]);
  assert.deepEqual(featParts({ featuring: null }, { featuring: "Mze" }), [{ name: "Mze", artistId: null }]);
  assert.deepEqual(featParts({ featuring: null }), []);
  assert.deepEqual(guestsOf(t).map((g) => g.name), ["Zaïna", "Said Bacar", "Nawal M."]);
  assert.deepEqual(linkedGuests([...t.music_track_guests, t.music_track_guests[1]]), [{ artistId: "z", name: "Zaïna" }]);
});

test("M2 : crédits, label et ℗, paroles ; colonnes", () => {
  assert.deepEqual(trackCredits({ credit_authors: " Ali Mze ", credit_composers: "", credit_producers: "Studio Ylang" }),
    [{ role: "Auteur", names: "Ali Mze" }, { role: "Producteur", names: "Studio Ylang" }]);
  assert.equal(releaseHasCredits([{ credit_authors: null }, { credit_producers: "X" }]), true);
  assert.equal(releaseHasCredits([{ credit_authors: "  " }]), false);
  assert.deepEqual(rightsLines({ label_name: "Mwezi Records", p_line: "2026 Mwezi Records" }), ["Label : Mwezi Records", "℗ 2026 Mwezi Records"]);
  assert.equal(pLineText("℗ 2025 X"), "℗ 2025 X");
  assert.deepEqual(rightsLines({}), []);
  assert.equal(lyricsText("  Sur la mer\r\nla pirogue  "), "Sur la mer\nla pirogue");
  assert.equal(lyricsText("   "), null);
  assert.ok(RELEASE_COLUMNS.includes("label_name, p_line"));
  assert.ok(!TRACK_COLUMNS.includes("lyrics"), "jamais les paroles dans les listes");
  assert.ok(TRACK_RELEASE_PAGE_COLUMNS.includes("music_track_guests("));
});
