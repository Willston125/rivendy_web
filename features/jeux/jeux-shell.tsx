"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import { useCountry } from "@/features/country/country-provider";
import { marketHomePath } from "@/lib/seo";
import { cn } from "@/lib/utils/cn";
import { PHARE_ID } from "./jeux-catalog";
import { PlayerCard } from "./jeux-player-card";
import { usePlayer, useResume } from "./jeux-saves";
import { Art, focusRing, homePath } from "./jeux-ui";

/**
 * Coque de Rivendy Jeux sur le site : la nuit bleue, l'en-tête de l'univers
 * (« rivendy JEUX », le score toujours en haut) et une fin de page. L'en-tête
 * de la marketplace est masqué (HideInJeux), comme pour Play et Musique.
 * Pendant une partie (/jeux/jouer/…), le jeu a tout l'écran : rien d'autre.
 */

const WORLDS = [
  { href: "/music", label: "Musique" },
  { href: "/play", label: "Play" },
];

/** On est déjà passé par l'accueil ou une fiche : en quittant le jeu, on y revient. */
let cameFromInside = false;
export const arrivedFromInside = () => cameFromInside;

export function JeuxShell({ fontClassName, children }: { fontClassName: string; children: ReactNode }) {
  const playing = (usePathname() ?? "").startsWith("/jeux/jouer/");
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.world = "jeux";
    return () => { delete html.dataset.world; };
  }, []);
  useEffect(() => { if (!playing) cameFromInside = true; }, [playing]);

  return (
    <div className={cn("rvj-scope", fontClassName)}>
      {playing ? children : (
        <div className="relative isolate flex min-h-[100dvh] flex-col">
          <div aria-hidden className="rvj-sky absolute inset-x-0 top-0 -z-10 h-[460px]" />
          <JeuxHeader />
          <div className="mx-auto w-full max-w-[1080px] flex-1 px-4 pb-16 sm:px-6">{children}</div>
          <JeuxFooter />
        </div>
      )}
    </div>
  );
}

function JeuxHeader() {
  const { country } = useCountry();
  const player = usePlayer();
  const resume = useResume(player.scope, PHARE_ID);
  const card = useRef<HTMLDialogElement>(null);
  const home = country?.id ? marketHomePath(country.id) : "/";
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1080px] items-center gap-3 px-4 sm:h-[72px] sm:px-6">
      <Link href={home} prefetch={false} aria-label="Rivendy, retour à la boutique" className={cn("rounded-md", focusRing)}>
        <Image src="/brand/rivendy-wordmark.png" alt="Rivendy" width={90} height={32} priority className="h-7 w-auto brightness-0 invert" />
      </Link>
      <Link href={homePath} aria-label="Rivendy Jeux, accueil"
        className={cn("rvj-title rounded-md bg-[#26C6DA] px-[7px] py-[3px] text-[12px] font-extrabold tracking-[1.6px] text-[#03222B]", focusRing)}>
        JEUX
      </Link>
      <nav aria-label="Autres univers Rivendy" className="ml-4 hidden items-center gap-1 md:flex">
        <Link href={home} prefetch={false} className={cn("rounded-lg px-3 py-2 text-[14px] font-semibold text-[#B7C8DA] transition hover:bg-white/[0.06] hover:text-[#F3F8FC]", focusRing)}>Boutique</Link>
        {WORLDS.map((w) => (
          <Link key={w.href} href={w.href} prefetch={false} className={cn("rounded-lg px-3 py-2 text-[14px] font-semibold text-[#B7C8DA] transition hover:bg-white/[0.06] hover:text-[#F3F8FC]", focusRing)}>{w.label}</Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {resume ? (
          <button type="button" onClick={() => card.current?.showModal()} aria-label={`Votre carte de joueur${resume.stars === null ? "" : `, ${resume.stars} étoiles`}`}
            className={cn("flex h-11 items-center gap-2.5 rounded-full bg-[#061222]/45 pl-3.5 pr-1 transition hover:bg-[#061222]/70", focusRing)}>
            {resume.stars !== null && (
              <span className="rvj-title flex items-center gap-1.5 text-[17px] font-extrabold text-[#F3F8FC]">
                <Art src="/jeux/phare/etoile.webp" className="h-5 w-auto" eager />
                {resume.stars.toLocaleString("fr-FR")}
              </span>
            )}
            <Art src={`/jeux/phare/visage_${resume.guardian}.webp`} className="h-9 w-9 rounded-full ring-2 ring-[#FFC766]" eager />
          </button>
        ) : (
          <Link href={player.signedIn ? "/profile" : "/auth/login?next=%2Fjeux"} prefetch={false} aria-label={player.signedIn ? "Mon profil Rivendy" : "Connexion"}
            className={cn("flex h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-[#061222]/45 px-3 text-[14px] font-semibold text-[#DFF8FB] transition hover:bg-[#061222]/70", focusRing)}>
            <UserRound className="h-[18px] w-[18px]" aria-hidden />
            <span className="hidden sm:inline">{player.signedIn ? player.firstName || "Mon profil" : "Connexion"}</span>
          </Link>
        )}
      </div>
      {resume && <PlayerCard ref={card} resume={resume} signedIn={player.signedIn} />}
    </header>
  );
}

function JeuxFooter() {
  return (
    <footer className="border-t border-[#223E5C]/70">
      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-3 px-4 py-6 text-[13px] text-[#8EA4BC] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} Rivendy Jeux</p>
        <nav aria-label="Aide et informations" className="flex flex-wrap gap-x-5 gap-y-2">
          {[["/help", "Aide"], ["/legal?tab=cgu", "Conditions"], ["/legal?tab=privacy", "Confidentialité"]].map(([href, label]) => (
            <Link key={href} href={href} prefetch={false} className={cn("rounded py-1 transition hover:text-[#F3F8FC]", focusRing)}>{label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
