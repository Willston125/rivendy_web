"use client";

import Link from "next/link";
import { Bookmark, CheckCircle2, ChevronLeft, Play, Star, Wifi, Zap } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { GameEntry } from "./jeux-catalog";
import { isLocked, isPlayable, playIdOf, recordOf, stepLabel } from "./jeux-logic";
import { usePlayer, useResume } from "./jeux-saves";
import { Art, focusRing, homePath, playPath, primary } from "./jeux-ui";

/** La fiche d'un jeu : ce qu'il est, de vrais écrans, un seul bouton. */
const ICONS = { bolt: Zap, save: Bookmark, wifi: Wifi, check: CheckCircle2 };

export function GamePage({ game }: { game: GameEntry }) {
  const { scope } = usePlayer();
  const resume = useResume(scope, playIdOf(game));
  const locked = isLocked(game, resume);
  const record = recordOf(game, resume);
  const step = !game.within && resume ? stepLabel(resume) : null;
  const tags = [game.category, ...(game.alsoIn ?? []), ...(game.forTwo ? ["À deux"] : []), ...(game.megabytes ? [`${game.megabytes} Mo`] : [])];
  // Une porte fermée mène à la première nuit : le jeu entier, puis elle s'ouvre.
  const label = locked ? `${resume ? "Reprendre" : "Commencer"} ${game.within!.after}` : game.within || !resume ? "Jouer" : step ? `Reprendre, ${step.toLowerCase()}` : "Reprendre";

  const action = isPlayable(game) ? (
    <>
      <Link href={playPath(game)} className={cn(primary, "h-14 w-full px-7 text-[18px] md:w-auto md:min-w-[260px]")}>
        <Play className="h-[18px] w-[18px] fill-current" aria-hidden />
        {label}
      </Link>
      {locked && <p className="mt-2 text-center text-[13px] text-[#8EA4BC] md:text-left">{game.title} s’ouvre juste après</p>}
    </>
  ) : (
    <p className="text-[15px] font-semibold text-[#FFB3A1]">{game.status === "comingSoon" ? "Bientôt sur Rivendy Jeux." : "Ce jeu est momentanément indisponible. Revenez un peu plus tard."}</p>
  );

  return (
    <article className="pb-24 md:pb-0">
      <Link href={homePath} className={cn("mb-3 inline-flex h-11 items-center gap-1 rounded-full pl-1.5 pr-4 text-[14.5px] font-semibold text-[#DFF8FB] hover:bg-white/[0.06]", focusRing)}>
        <ChevronLeft className="h-5 w-5" aria-hidden />
        Tous les jeux
      </Link>
      <div className="relative h-[210px] overflow-hidden rounded-[26px] bg-[#071526] md:h-[320px]">
        <Art src={game.banner} eager className={cn("absolute inset-0 h-full w-full object-cover", !game.within && "object-[50%_36%]")} />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0A1A2E] to-transparent" />
      </div>
      <div className="relative -mt-14 flex items-end gap-4 px-3 md:-mt-20 md:gap-6 md:px-8">
        <Art src={game.cover} eager className="h-28 w-28 shrink-0 rounded-[24px] shadow-[0_16px_34px_rgba(2,8,16,.6)] md:h-44 md:w-44 md:rounded-[30px]" />
        <div className="min-w-0 pb-1 md:pb-3">
          <h1 className="rvj-title text-[27px] font-extrabold leading-[1.08] md:text-[40px]">{game.title}</h1>
          <p className="mt-1 text-[14px] font-semibold text-[#26C6DA]">Rivendy Jeux</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:px-8">
        <div>
          <ul className="flex flex-wrap gap-2">{tags.map((t) => <li key={t} className="rounded-lg bg-[#17324F] px-3 py-1.5 text-[13px] font-semibold">{t}</li>)}</ul>
          <p className="rvj-title mt-5 text-[19px] font-bold leading-snug md:text-[22px]">{game.tagline}</p>
          {record && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#10263F] px-3.5 py-2 text-[14.5px] font-bold text-[#FFE0A3]"><Star className="h-4 w-4 fill-[#FFC766] text-[#FFC766]" aria-hidden />{record}</p>
          )}
          <div className="mt-6 hidden md:block">{action}</div>
          <h2 className="rvj-title mt-8 text-[19px] font-extrabold">Le jeu</h2>
          <p className="mt-1.5 text-[15.5px] leading-relaxed text-[#B7C8DA]">{game.description}</p>
          <ul className="mt-6 space-y-3.5">
            {game.facts.map((f) => {
              const Icon = ICONS[f.icon];
              return (
                <li key={f.title} className="flex gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#17324F] text-[#26C6DA]"><Icon className="h-5 w-5" aria-hidden /></span>
                  <span><span className="block text-[15px] font-bold">{f.title}</span><span className="text-[14px] text-[#B7C8DA]">{f.detail}</span></span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="max-md:order-first">
          {game.rules ? (
            <div className="flex items-center gap-5">
              <Art src={game.screenshots[0]} alt={`Un écran de ${game.title}`} className="w-[44%] shrink-0 rounded-[18px] md:w-[52%]" />
              <div>
                <h2 className="rvj-title text-[17px] font-extrabold">Comment on joue</h2>
                <ol className="mt-3 space-y-3.5">
                  {game.rules.map((r, i) => (
                    <li key={r} className="flex gap-3 text-[14.5px] leading-snug text-[#D5E4EE]">
                      <span aria-hidden className="rvj-title grid h-8 w-7 shrink-0 place-items-center rounded-t-full rounded-b-md bg-gradient-to-b from-[#FFF0BD] to-[#FFC04D] text-[14px] font-extrabold text-[#3A2503]">{i + 1}</span>
                      {r}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0">
              {game.screenshots.map((s, i) => <li key={s} className="w-[150px] shrink-0 snap-start md:w-auto"><Art src={s} alt={`Écran ${i + 1} de ${game.title}`} className="w-full rounded-[18px]" /></li>)}
            </ul>
          )}
        </div>
      </div>
      {/* Téléphone : le bouton reste sous le pouce. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#223E5C] bg-[#0A1A2E]/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:hidden">{action}</div>
    </article>
  );
}
