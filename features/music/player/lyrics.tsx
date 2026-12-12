"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, MicVocal, Pause, Play } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { cn } from "@/lib/utils/cn";
import { fetchLyrics } from "../music-api";
import { artistName, formatPlayerTime, playerDuration, type MusicRelease, type MusicTrack } from "../music-logic";
import { useMusicPlayer, useMusicProgress } from "./music-player-provider";

/**
 * Audit 23, lot M2 (« Paroles 2 », 2026-12-12) : le bouton « Paroles » du
 * lecteur agrandi n'apparaît que si le titre a des paroles ; il les ouvre en
 * plein écran, sur le vert profond de Rivendy Musique, avec la progression et
 * Lecture / Pause. Miroir de l'app (musique_lyrics_screen.dart).
 */
export function LyricsButton({ track, release }: { track: MusicTrack; release: MusicRelease }) {
  const [lyrics, setLyrics] = useState<{ id: string; text: string | null } | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchLyrics(track.id).then((text) => { if (alive) setLyrics({ id: track.id, text }); }, () => { /* pas de bouton */ });
    return () => { alive = false; };
  }, [track.id]);
  const text = lyrics?.id === track.id ? lyrics.text : null;
  if (!text) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-rvm-raised px-4 text-sm font-bold text-rvm-text transition hover:bg-rvm-raised-hover">
        <MicVocal className="h-[18px] w-[18px] text-rvm-ink-accent" aria-hidden /> Paroles
      </button>
      {open ? <LyricsView track={track} release={release} text={text} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function LyricsView({ track, release, text, onClose }: { track: MusicTrack; release: MusicRelease; text: string; onClose: () => void }) {
  const ids = useId();
  const p = useMusicPlayer();
  const { position, duration, ready } = useMusicProgress();
  const total = playerDuration({ ready, mediaDuration: duration, trackDuration: track.duration_seconds });
  const ratio = total ? Math.min(1, position / total) : 0;
  // Le titre suivant referme la vue (ses paroles ne sont pas celles-ci).
  const currentId = p.current?.track.id;
  useEffect(() => { if (currentId && currentId !== track.id) onClose(); }, [currentId, track.id, onClose]);

  return (
    <DialogShell onClose={onClose} labelledBy={`${ids}-t`} layerClassName="z-[80]"
      panelClassName="rvm-scope rvm-deep fixed inset-0 flex flex-col bg-rvm-deep text-white">
      <header className="flex items-center gap-1 px-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} aria-label="Fermer les paroles"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/10">
          <ChevronDown className="h-7 w-7" aria-hidden />
        </button>
        <div className="min-w-0">
          <h2 id={`${ids}-t`} className="text-sm font-bold">Paroles</h2>
          <p className="truncate text-xs text-white/85">{track.title} · {artistName(release)}</p>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        <p className="mx-auto max-w-2xl whitespace-pre-line font-rvm-display text-2xl font-extrabold leading-relaxed sm:text-3xl">{text}</p>
      </div>
      <footer className="flex items-center gap-4 bg-rvm-raised px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        <div className="min-w-0 flex-1">
          <span className="block h-1 overflow-hidden rounded-full bg-white/30" aria-hidden>
            <span className="block h-full rounded-full bg-rvm-accent" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </span>
          <span className="mt-2 flex justify-between text-xs tabular-nums text-white/85">
            <span>{formatPlayerTime(position)}</span>
            <span>{total ? formatPlayerTime(total) : "–:––"}</span>
          </span>
        </div>
        <button type="button" onClick={p.toggle} aria-label={p.playing ? "Pause" : "Lecture"}
          className={cn("inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-rvm-accent text-rvm-on-accent")}>
          {p.playing ? <Pause className="h-6 w-6 fill-current" aria-hidden /> : <Play className="h-6 w-6 fill-current" aria-hidden />}
        </button>
      </footer>
    </DialogShell>
  );
}
