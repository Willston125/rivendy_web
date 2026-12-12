"use client";

import { useId, useState } from "react";
import { Info, X } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { cn } from "@/lib/utils/cn";
import { artistName, rightsLines, trackCredits, type MusicRelease, type MusicTrack } from "./music-logic";
import { iconButton, secondaryButton } from "./music-ui";

/**
 * Audit 23, lot M2 (« Crédits 3 », 2026-12-12) : sous la date d'une sortie,
 * le label et la ligne ℗ ; le bouton « Crédits » ouvre la fenêtre des
 * crédits de tous les titres (auteur, compositeur, producteur). Miroir de
 * l'app (musique_credits_sheet.dart).
 */
export function ReleaseRights({ release }: { release: MusicRelease }) {
  const lines = rightsLines(release);
  if (lines.length === 0) return null;
  return (
    <p className="mx-2 mt-1 flex flex-col text-[13px] text-rvm-soft">
      {lines.map((l) => <span key={l}>{l}</span>)}
    </p>
  );
}

export function CreditsButton({ release, tracks }: { release: MusicRelease; tracks: MusicTrack[] }) {
  const [open, setOpen] = useState(false);
  const ids = useId();
  const credited = tracks.filter((t) => trackCredits(t).length > 0);
  if (credited.length === 0) return null;
  const rights = rightsLines(release);
  const n = tracks.length;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(secondaryButton, "mx-2 mt-4 border-rvm-line")}>
        <Info className="h-[18px] w-[18px] text-rvm-ink-accent" aria-hidden /> Crédits
      </button>
      {open ? (
        <DialogShell onClose={() => setOpen(false)} labelledBy={`${ids}-t`} layerClassName="z-[75]"
          panelClassName="rvm-scope flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border border-rvm-line bg-rvm-surface text-rvm-text shadow-2xl sm:rounded-3xl">
          <div className="flex items-start gap-2 px-5 pb-3 pt-5">
            <div className="min-w-0 flex-1">
              <h2 id={`${ids}-t`} className="font-rvm-display text-[22px] font-black">Crédits</h2>
              <p className="text-[13px] text-rvm-soft">{release.title} · {artistName(release)} · {n} titre{n > 1 ? "s" : ""}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className={iconButton}>
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            <ul>
              {credited.map((t) => (
                <li key={t.id} className="border-t border-rvm-line py-2.5">
                  <p className="text-[15px] font-bold">{t.position}. {t.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-rvm-soft">
                    {trackCredits(t).map((c, i) => (
                      <span key={c.role}>{i > 0 ? " · " : null}<b className="font-bold text-rvm-text">{c.role}</b> {c.names}</span>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
            {rights.length ? (
              <p className="flex flex-col border-t border-rvm-line pt-3 text-[13px] text-rvm-soft">
                {rights.map((l) => <span key={l}>{l}</span>)}
              </p>
            ) : null}
          </div>
        </DialogShell>
      ) : null}
    </>
  );
}
