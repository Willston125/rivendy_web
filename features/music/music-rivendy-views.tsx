"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CircleCheck, CirclePlus, ListMusic, Lock, Share2 } from "lucide-react";
import { useAuth } from "@/features/auth/auth-provider";
import { useHomeMarket } from "@/features/media/use-home-market";
import { useDialogs } from "@/features/ui/dialogs";
import { cn } from "@/lib/utils/cn";
import { isPlaylistSaved, setPlaylistSaved, type Playlist, type RivendyPlaylistHit } from "./music-api";
import { CollectionPage, MetaLine, useCoverTint } from "./music-collection";
import { MUSIC_LIBRARY_EVENT, emitLibraryChange, useMusicLibrary, type LibraryEventDetail } from "./music-library";
import { availableIn, totalDurationLabel, type MusicTrack } from "./music-logic";
import { hexToRgb, playlistAvailableIn, rivendyUpdatedLabel, toneOf, type RivendyPlaylist } from "./music-rivendy";
import { EmptyState, PlayAllButton, Section, ShuffleButton, TrackList, iconButton, secondaryButton, toQueue } from "./music-ui";
import { RivendyPlaylistCover } from "./rivendy-playlist-cover";

/**
 * Rivendy Musique, lot M3 de l'audit 23 (2026-12-12) — les playlists Rivendy sur le site, d'après le
 * canevas validé : « Accueil 1 » (un rayon « Playlists Rivendy » avant les nouveautés), « Pochette 1 »
 * (couleur et nom, ou image toute faite) et « Page 1 » (comme une sortie : écouter, aléatoire,
 * enregistrer). Préparées au dashboard ; un titre dont la sortie n'est pas proposée dans le marché du
 * visiteur y est masqué. Une playlist Rivendy ne se signale pas et ne se modifie pas ici.
 */

const countLabel = (n: number) => `${n} titre${n > 1 ? "s" : ""}`;

/** Le rayon de l'accueil (rien s'il n'y a aucune playlist en ligne dans le marché). */
export function RivendyPlaylistsRow({ playlists }: { playlists: RivendyPlaylist[] }) {
  if (playlists.length === 0) return null;
  return (
    <Section title="Playlists Rivendy" subtitle="Choisies par l’équipe Rivendy">
      <ul aria-label="Playlists Rivendy"
        className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 @2xl:mx-0 @2xl:px-0">
        {playlists.map((p, i) => (
          <li key={p.id} className="w-[42%] shrink-0 snap-start @md:w-[28%] @2xl:w-[168px]">
            <Link href={`/music/playlist/${p.id}`} className="group block rounded-md">
              <RivendyPlaylistCover name={p.name} tone={p.cover_tone} imageUrl={p.cover_url} size={320} priority={i < 2}
                className="transition group-hover:brightness-95" />
              <span className="mt-2 block truncate text-[15px] font-bold text-rvm-text">{p.name}</span>
              {p.description ? <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-rvm-soft">{p.description}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** « Playlists » dans les résultats d'une recherche (déjà filtrées par marché). */
export function RivendyPlaylistResults({ hits }: { hits: RivendyPlaylistHit[] }) {
  if (hits.length === 0) return null;
  return (
    <Section title="Playlists">
      <ul className="grid gap-1 @xl:grid-cols-2 @4xl:grid-cols-3">
        {hits.map((h) => (
          <li key={h.id}>
            <Link href={`/music/playlist/${h.id}`} className="flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-rvm-text/[0.07]">
              <span className="h-14 w-14 shrink-0">
                <RivendyPlaylistCover name={h.name} tone={h.cover_tone} imageUrl={h.cover_url} size={160} rounded="rounded" className="h-14 w-14" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">{h.name}</span>
                <span className="block truncate text-[13px] text-rvm-soft">Playlist Rivendy · {countLabel(h.tracks)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** « Enregistrer » une playlist dans Ma bibliothèque (la même ligne que l'app). */
export function SavePlaylistButton({ playlist }: { playlist: { id: string; name: string } }) {
  const { user } = useAuth();
  const library = useMusicLibrary();
  const dialogs = useDialogs();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!user) { setSaved(false); return; }
    let alive = true;
    void isPlaylistSaved(playlist.id).then((v) => { if (alive) setSaved(v); }).catch(() => {});
    return () => { alive = false; };
  }, [user, playlist.id]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<LibraryEventDetail>).detail;
      if (d?.kind === "save_playlist" && d.id === playlist.id) setSaved(d.on);
    };
    window.addEventListener(MUSIC_LIBRARY_EVENT, on);
    return () => window.removeEventListener(MUSIC_LIBRARY_EVENT, on);
  }, [playlist.id]);

  async function toggle() {
    if (!user) { library.requireLogin({ kind: "save_playlist", id: playlist.id, label: playlist.name }); return; }
    const next = !saved;
    setSaved(next);
    const ok = await setPlaylistSaved(playlist.id, next);
    if (!ok) { setSaved(!next); dialogs.notify("Action impossible pour l’instant. Réessayez.", "error"); return; }
    emitLibraryChange({ kind: "save_playlist", id: playlist.id, on: next });
    dialogs.notify(next ? "Playlist enregistrée dans votre bibliothèque" : "Retirée de votre bibliothèque", next ? "success" : "info");
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={saved}
      aria-label={saved ? `Retirer « ${playlist.name} » de votre bibliothèque` : `Enregistrer « ${playlist.name} » dans votre bibliothèque`}
      title={saved ? "Retirer de votre bibliothèque" : "Enregistrer dans votre bibliothèque"}
      className={cn(iconButton, "h-12 w-12", saved ? "text-rvm-ink-accent hover:text-rvm-ink-accent" : "text-rvm-soft")}>
      {saved ? <CircleCheck className="h-7 w-7 fill-rvm-ink-accent text-rvm-surface" aria-hidden /> : <CirclePlus className="h-7 w-7" aria-hidden />}
    </button>
  );
}

/** Page d'une playlist Rivendy : comme une sortie (« Page 1 »). */
export function RivendyPlaylistView({ playlist, tracks }: { playlist: Playlist; tracks: MusicTrack[] }) {
  const market = useHomeMarket();
  const library = useMusicLibrary();
  const shown = useMemo(
    () => tracks.filter((t) => !t.music_releases || availableIn(t.music_releases, market)),
    [tracks, market],
  );
  const queue = useMemo(() => toQueue(shown), [shown]);
  const imageTint = useCoverTint(playlist.cover_url ?? null);
  const tint = playlist.cover_url ? imageTint : hexToRgb(toneOf(playlist.cover_tone).bg);
  const offered = playlistAvailableIn(playlist, market);
  const total = shown.reduce((s, t) => s + Number(t.duration_seconds ?? 0), 0);
  const source = { label: playlist.name, href: `/music/playlist/${playlist.id}` };

  return (
    <CollectionPage tint={tint} kicker="Playlist Rivendy" title={playlist.name}
      cover={<RivendyPlaylistCover name={playlist.name} tone={playlist.cover_tone} imageUrl={playlist.cover_url} size={480} priority
        className="shadow-2xl shadow-rvm-deep/50" />}
      description={playlist.description}
      meta={<MetaLine parts={[
        rivendyUpdatedLabel(playlist) || null,
        offered ? countLabel(shown.length) : null,
        offered && total ? totalDurationLabel(total) : null,
      ]} />}
      compactActions={offered ? <PlayAllButton items={queue} source={source} variant="round" className="h-11 w-11" /> : undefined}
      actions={offered ? (
        <>
          <PlayAllButton items={queue} source={source} variant="round" />
          <ShuffleButton items={queue} source={source} />
          <SavePlaylistButton playlist={playlist} />
          <button type="button" onClick={() => void library.share("playlist", playlist.id, playlist.name)} aria-label="Partager la playlist"
            title="Partager" className={cn(iconButton, "h-12 w-12 text-rvm-soft")}>
            <Share2 className="h-6 w-6" aria-hidden />
          </button>
        </>
      ) : null}>
      {!offered ? (
        <EmptyState icon={Lock} title="Cette playlist n’est pas proposée dans votre pays"
          action={<Link href="/music" className={secondaryButton}>Retour à la musique</Link>} />
      ) : queue.length === 0 ? (
        <EmptyState icon={ListMusic} title="Ses titres ne sont pas disponibles dans votre pays"
          action={<Link href="/music" className={secondaryButton}>Retour à la musique</Link>} />
      ) : (
        <TrackList items={queue} label={`Titres de ${playlist.name}`} source={source} stickyHeader />
      )}
    </CollectionPage>
  );
}
