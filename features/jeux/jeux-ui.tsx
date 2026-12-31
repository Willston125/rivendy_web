import type { ReactNode } from "react";
import Link from "next/link";
import { Lock, Play } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { GameEntry } from "./jeux-catalog";

/**
 * Pièces communes de Rivendy Jeux : charte « nuit bleue » validée le
 * 2026-12-26 (jeux_theme.dart). UNE couleur vive, le turquoise clair. L'or
 * reste à Rivendy+ : l'ambre n'est ici que de la LUMIÈRE (une étoile, une
 * fenêtre allumée), jamais un bouton.
 */

export const homePath = "/jeux";
export const pagePath = (e: GameEntry) => `/jeux/fiche/${e.id}`;
export const playPath = (e: GameEntry) => `/jeux/jouer/${e.id}`;

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#26C6DA]";
export const primary = cn(
  "inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#26C6DA] font-bold text-[#03222B] transition hover:bg-[#4DD5E6] active:scale-[0.98] rvj-title",
  focusRing,
);

/** Image fixe du site : déjà réduite, jamais recalculée. */
export function Art({ src, alt = "", className, eager }: { src: string; alt?: string; className?: string; eager?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} />;
}

/** Une jaquette de la mosaïque : le titre est peint dedans. */
export function Jacket({ game, locked, eager }: { game: GameEntry; locked: boolean; eager?: boolean }) {
  return (
    <Link href={pagePath(game)} aria-label={locked ? `${game.title}, pas encore ouvert` : game.title}
      className={cn("group relative block aspect-square overflow-hidden rounded-[20px] bg-[#071526] shadow-[0_14px_30px_rgba(2,8,16,.45)] md:rounded-[24px]", focusRing)}>
      <Art src={game.cover} eager={eager} className={cn("h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]", locked && "brightness-[.62]")} />
      <span aria-hidden className="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/10" />
      {locked && (
        <span aria-hidden className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-[#061222]/80 text-[#FFC766]">
          <Lock className="h-4 w-4" />
        </span>
      )}
    </Link>
  );
}

/** Une ligne de résultat : jaquette, nom, un seul bouton. */
export function GameRow({ game, locked, resume }: { game: GameEntry; locked: boolean; resume: boolean }) {
  return (
    <li className="flex items-center gap-3.5 rounded-[20px] p-2 transition hover:bg-white/[0.04]">
      <Link href={pagePath(game)} className={cn("flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl", focusRing)}>
        <Art src={game.cover} className="h-[68px] w-[68px] shrink-0 rounded-2xl" />
        <span className="min-w-0">
          <span className="rvj-title block truncate text-[17px] font-extrabold text-[#F3F8FC]">{game.title}</span>
          <span className="mt-0.5 block truncate text-[13px] text-[#8EA4BC]">
            {[game.category, game.megabytes && `${game.megabytes} Mo`].filter(Boolean).join(" · ")}
          </span>
        </span>
      </Link>
      {locked ? (
        <Link href={pagePath(game)} className={cn("grid h-11 min-w-11 place-items-center rounded-[14px] bg-[#17324F] px-3 text-[#FFC766]", focusRing)} aria-label={`${game.title}, pas encore ouvert`}>
          <Lock className="h-4 w-4" aria-hidden />
        </Link>
      ) : (
        <Link href={playPath(game)} className={cn(primary, "h-11 px-4 text-[15px]")}>
          <Play className="h-4 w-4 fill-current" aria-hidden />
          {resume ? "Reprendre" : "Jouer"}
        </Link>
      )}
    </li>
  );
}

export function SectionTitle({ children, subtitle, aside }: { children: ReactNode; subtitle?: string; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="rvj-title text-[21px] font-extrabold leading-tight text-[#F3F8FC]">{children}</h2>
        {subtitle && <p className="mt-0.5 text-[14px] text-[#B7C8DA]">{subtitle}</p>}
      </div>
      {aside}
    </div>
  );
}
