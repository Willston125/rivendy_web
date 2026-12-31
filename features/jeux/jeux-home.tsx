"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lock, Play, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { DUEL_DOOR, JEUX_CATALOG, PHARE_ID, type GameEntry } from "./jeux-catalog";
import {
  choicesOf, eveningKey, findGames, fits, gift, isLocked, isPlayable, lockedLine, playIdOf, publicGames, stepLabel, streakOf, WEEK,
  type Choice, type Resume,
} from "./jeux-logic";
import { PublishDialog } from "./jeux-publish";
import { usePlayer, useResume } from "./jeux-saves";
import { Art, focusRing, GameRow, Jacket, pagePath, playPath, primary, SectionTitle } from "./jeux-ui";

/**
 * L'accueil de Rivendy Jeux : la vitrine validée par le propriétaire le
 * 2026-12-26 (« oui je valides », jeux_home_screen.dart). Dès l'ouverture : la
 * recherche, les genres, et une mosaïque de jeux. Celui du joueur est en grand.
 * Un rayon n'apparaît que s'il a quelque chose à montrer.
 */
const games = publicGames(JEUX_CATALOG);
const choices = choicesOf(games);

export function JeuxHome() {
  const { scope } = usePlayer();
  const resume = useResume(scope, PHARE_ID);
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState<Choice | null>(null);
  const publish = useRef<HTMLDialogElement>(null);
  const found = useMemo(() => findGames(query, games), [query]);
  const searching = query.trim() !== "";
  const openPublish = () => publish.current?.showModal();

  const list = searching ? found : choice ? games.filter((e) => fits(choice, e)) : null;
  return (
    <>
      <h1 className="sr-only">Rivendy Jeux</h1>
      <form role="search" onSubmit={(e) => e.preventDefault()}
        className="flex h-[52px] items-center gap-3 rounded-full border border-[#26C6DA]/25 bg-[#17324F]/85 pl-5 pr-2 transition focus-within:border-[#26C6DA]">
        <Search className="h-5 w-5 shrink-0 text-[#26C6DA]" aria-hidden />
        <input type="search" value={query} maxLength={40} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un jeu" aria-label="Chercher un jeu"
          enterKeyHint="search" autoComplete="off" spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[16px] text-[#F3F8FC] placeholder:text-[#B7C8DA] focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
        {query && (
          <button type="button" onClick={() => setQuery("")} aria-label="Effacer la recherche" className={cn("grid h-10 w-10 place-items-center rounded-full text-[#B7C8DA] hover:bg-white/[0.06]", focusRing)}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        )}
      </form>

      {!searching && choices.length > 0 && (
        <div role="group" aria-label="Choisir un genre" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          <Chip on={!choice} onClick={() => setChoice(null)} label="Tous" />
          {choices.map((c) => <Chip key={c.id} on={choice?.id === c.id} onClick={() => setChoice(choice?.id === c.id ? null : c)} label={c.label} color={c.color} image={c.image} />)}
        </div>
      )}

      {list ? <Listing games={list} title={searching ? null : choice!.title} resume={resume} /> : <Shop resume={resume} onPublish={openPublish} />}
      <PublishDialog ref={publish} />
    </>
  );
}

function Chip({ on, onClick, label, color, image }: { on: boolean; onClick: () => void; label: string; color?: string; image?: string | null }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} style={on ? undefined : { backgroundColor: color ?? "#17324F" }}
      className={cn("rvj-title flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold transition hover:brightness-110", image && "pl-2.5", on ? "bg-[#26C6DA] text-[#03222B]" : "text-white", focusRing)}>
      {image && <Art src={image} className="h-7 w-7" eager />}
      {label}
    </button>
  );
}

function Listing({ games: list, title, resume }: { games: GameEntry[]; title: string | null; resume: Resume | null }) {
  return (
    <section className="mt-6" aria-live="polite">
      <SectionTitle>{title ?? (list.length ? (list.length === 1 ? "1 jeu" : `${list.length} jeux`) : "Aucun jeu trouvé")}</SectionTitle>
      {list.length ? (
        <ul className="grid gap-1.5 md:grid-cols-2">
          {list.map((e) => <GameRow key={e.id} game={e} locked={isLocked(e, resume)} resume={!!resume && e.id === PHARE_ID} />)}
        </ul>
      ) : (
        <p className="text-[15px] text-[#B7C8DA]">Essayez un autre mot : « quiz », « lampe », « à deux »…</p>
      )}
    </section>
  );
}

function Shop({ resume, onPublish }: { resume: Resume | null; onPublish: () => void }) {
  const playable = games.filter(isPlayable);
  const big = playable.find((e) => !e.within) ?? playable[0];
  const waiting = games.filter((e) => !isPlayable(e));
  if (!big) {
    return <p className="rvj-title mt-16 text-center text-[20px] font-extrabold">Les jeux arrivent sur Rivendy</p>;
  }
  const around = playable.filter((e) => e !== big);
  const locked = around.filter((e) => isLocked(e, resume));
  // « Votre jeu ici » remplit la dernière rangée, si elle a une place : la mosaïque n'a jamais de trou.
  const cells = around.length + 4;
  return (
    <>
      <div className="mt-4 grid grid-cols-3 gap-2.5 md:grid-cols-4 md:gap-4">
        <Feature game={big} resume={resume} />
        {around.map((e) => <Jacket key={e.id} game={e} locked={isLocked(e, resume)} eager />)}
        <button type="button" onClick={onPublish}
          className={cn("rvj-title flex aspect-square flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-[#26C6DA]/50 p-2 text-[13.5px] font-bold leading-tight text-[#DFF8FB] transition hover:bg-[#26C6DA]/10 md:rounded-[24px] md:text-[16px]",
            cells % 3 === 0 && "max-md:hidden", cells % 4 === 0 && "md:hidden", focusRing)}>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#26C6DA] text-[#03222B]"><Plus className="h-6 w-6" aria-hidden /></span>
          Votre jeu ici
        </button>
      </div>
      {locked.length > 0 && (
        <p className="mt-3.5 flex items-center gap-2 text-[14.5px] text-[#B7C8DA]">
          <Lock className="h-[18px] w-[18px] shrink-0 text-[#FFC766]" aria-hidden />
          {lockedLine(locked.length, locked[0].within!.after!)}
        </p>
      )}

      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-9 md:grid-cols-2">
        {resume?.doors.includes("soir") && <Tonight resume={resume} />}
        <Duo />
        {/* Seule sur sa rangée, elle prend toute la largeur. */}
        <Creators onPublish={onPublish} wide={!!resume?.doors.includes("soir")} />
      </div>

      {waiting.length > 0 && (
        <section className="mt-9">
          <SectionTitle>Bientôt</SectionTitle>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">{waiting.map((e) => <Jacket key={e.id} game={e} locked={false} />)}</div>
        </section>
      )}
    </>
  );
}

/** La grande tuile : le phare, son gardien, et où l'on en est. */
function Feature({ game, resume }: { game: GameEntry; resume: Resume | null }) {
  const step = resume && stepLabel(resume);
  return (
    <div className="group relative col-span-2 row-span-2 aspect-square overflow-hidden rounded-[26px] bg-[#071526] shadow-[0_16px_34px_rgba(2,8,16,.45)]">
      <Link href={pagePath(game)} aria-label={`${game.title}, voir la fiche`} className={cn("absolute inset-0 rounded-[26px]", focusRing)}>
        <Art src={game.banner} eager className="absolute inset-0 h-full w-full object-cover object-[50%_37%] transition duration-500 group-hover:scale-[1.02]" />
        <Art src="/jeux/phare/titre.webp" eager className="absolute right-[3%] top-[4%] w-[60%]" />
        <Art src={`/jeux/phare/${resume?.guardian ?? "naima"}_joie.webp`} eager className="absolute -right-[4%] bottom-[9%] w-[50%]" />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#061222] via-[#061222]/70 to-transparent" />
      </Link>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 md:inset-x-5 md:bottom-5">
        {resume ? (
          <p className="mb-2 max-w-[62%] pl-1 md:mb-3.5">
            <span className="rvj-title block text-[14px] font-extrabold leading-tight text-[#F3F8FC] md:text-[24px]">{step ?? "Votre partie"}</span>
            <span className="block text-balance text-[12px] font-semibold leading-snug text-[#D5E4EE] md:mt-0.5 md:text-[16px]">{resume.line}</span>
          </p>
        ) : (
          <p className="rvj-title mb-3.5 hidden max-w-[56%] pl-1 text-[21px] font-bold leading-snug text-[#F3F8FC] md:block">{game.tagline}</p>
        )}
        <Link href={playPath(game)} aria-label={resume ? `Reprendre la partie de ${game.title}` : `Jouer à ${game.title}`} className={cn(primary, "pointer-events-auto h-11 w-full text-[16px] md:h-14 md:text-[19px]")}>
          <Play className="h-[18px] w-[18px] fill-current" aria-hidden />
          {resume ? "Reprendre" : "Jouer"}
        </Link>
      </div>
    </div>
  );
}

/** « Ce soir » : l'énigme, la même pour tous, et les soirs de suite. */
function Tonight({ resume }: { resume: Resume }) {
  const now = new Date();
  const riddle = games.find((e) => e.within?.door === "soir");
  if (!riddle) return null;
  const done = resume.riddleEvening === eveningKey(now);
  const streak = streakOf(resume, now);
  return (
    <section>
      <SectionTitle subtitle={new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(now)}>Ce soir</SectionTitle>
      <Link href={playPath(riddle)} className={cn("relative block h-[190px] overflow-hidden rounded-[24px] bg-[#071526]", focusRing)}>
        <Art src="/jeux/phare/soir.webp" className="absolute inset-0 h-full w-full object-cover" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#061222]/90 via-[#061222]/45 to-transparent" />
        <Art src="/jeux/phare/lune.webp" className="absolute right-4 top-4 h-14 w-14" />
        <span className="absolute bottom-4 left-5 right-5">
          <span className="rvj-title block text-[20px] font-extrabold">{done ? (resume.riddleFound ? "Trouvée !" : "Pas cette fois") : "L’énigme du soir"}</span>
          <span className="block text-[14px] text-[#D5E4EE]">{done ? "La prochaine arrive demain" : "La même pour tous, un seul essai"}</span>
        </span>
      </Link>
      <div className="mt-2.5 rounded-[20px] bg-[#10263F] px-4 py-3.5">
        <p className="flex justify-between gap-3 text-[13.5px] text-[#B7C8DA]"><span className="rvj-title text-[15px] font-extrabold text-[#F3F8FC]">{streak.title}</span>{streak.next}</p>
        <ol aria-hidden className="mt-2.5 grid grid-cols-7 gap-2 text-center text-[11.5px] text-[#8EA4BC]">
          {Array.from({ length: WEEK }, (_, i) => (
            <li key={i}><span className={cn("mx-auto mb-1 block h-7 w-[22px] rounded-t-full border", i < streak.lit ? "border-[#FFF0BD] bg-gradient-to-b from-[#FFF0BD] to-[#FFC04D] shadow-[0_0_12px_rgba(255,199,102,.45)]" : "border-[#35557A] bg-[#0A1A2E]")} />+{gift(i + 1)}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Duo() {
  const duel = games.find((e) => e.within?.door === DUEL_DOOR && playIdOf(e) === PHARE_ID);
  if (!duel) return null;
  return (
    <section>
      <SectionTitle subtitle="Un téléphone, deux joueurs">Jouez à deux</SectionTitle>
      <Link href={pagePath(duel)} className={cn("relative block h-[190px] overflow-hidden rounded-[24px] bg-[#071526] md:h-[230px]", focusRing)}>
        <Art src={duel.banner} className="absolute inset-0 h-full w-full object-cover" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#061222]/95 via-[#061222]/25 to-transparent" />
        <span className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
          <span>
            <span className="rvj-title block text-[20px] font-extrabold">{duel.title}</span>
            <span className="block text-[14px] text-[#D5E4EE]">Cinq maisons, et c’est gagné</span>
          </span>
          <ArrowRight className="h-6 w-6 shrink-0 text-[#26C6DA]" aria-hidden />
        </span>
      </Link>
    </section>
  );
}

function Creators({ onPublish, wide }: { onPublish: () => void; wide: boolean }) {
  return (
    <section className={cn("flex flex-col items-start justify-center rounded-[24px] border border-[#26C6DA]/20 bg-[#10263F] p-6", wide && "md:col-span-2")}>
      <h2 className="rvj-title text-[22px] font-extrabold">Vous créez des jeux ?</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-[#B7C8DA]">Faites-les jouer sur Rivendy. Chaque jeu est regardé par notre équipe avant d’être montré.</p>
      <button type="button" onClick={onPublish} className={cn("rvj-title mt-5 inline-flex h-12 items-center gap-2 rounded-[14px] border border-[#26C6DA]/60 px-5 text-[16px] font-bold text-[#DFF8FB] transition hover:bg-[#26C6DA]/10", focusRing)}>
        <Plus className="h-5 w-5" aria-hidden />
        Publier un jeu
      </button>
    </section>
  );
}
