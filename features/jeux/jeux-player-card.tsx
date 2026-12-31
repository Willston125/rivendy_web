import { forwardRef } from "react";
import Link from "next/link";
import { Smartphone, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { LAST_STEP, streakOf, type Resume } from "./jeux-logic";
import { Art, focusRing } from "./jeux-ui";

/** La carte du joueur : ce qu'il a gagné, et rien que le jeu n'ait dit. */
export const PlayerCard = forwardRef<HTMLDialogElement, { resume: Resume; signedIn: boolean }>(function PlayerCard({ resume: r, signedIn }, ref) {
  const houses = r.isles.reduce((n, i) => n + i.done, 0);
  const streak = streakOf(r, new Date());
  const records: [string, string][] = [
    ...(r.storm ? [["La tempête", `${r.storm} ${r.storm === 1 ? "pirogue" : "pirogues"}`] as [string, string]] : []),
    ...(r.search ? [["La grande fouille", `${r.search} ${r.search === 1 ? "image" : "images"}`] as [string, string]] : []),
    ...(r.pagesTotal ? [["Le carnet", `${r.pages} pages sur ${r.pagesTotal}`] as [string, string]] : []),
    ...(r.finds !== null ? [["Objets des anciens gardiens", `${r.finds} sur 8`] as [string, string]] : []),
  ];
  const close = (e: { currentTarget: Element }) => e.currentTarget.closest("dialog")?.close();
  return (
    <dialog ref={ref} aria-label="Votre carte de joueur" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="rvj-sheet m-auto w-[min(480px,calc(100vw-2rem))] overflow-hidden rounded-[28px] bg-[#10263F] p-0 text-[#F3F8FC] backdrop:bg-[#040B14]/75">
      <div className="relative h-52 overflow-hidden bg-[#071526]">
        <Art src="/jeux/phare/joueur_fond.webp" className="absolute inset-0 h-full w-full object-cover" />
        <Art src={`/jeux/phare/${r.guardian}_joie.webp`} className="absolute -bottom-3 right-1 h-48 w-auto" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#10263F] to-transparent" />
        <div className="absolute bottom-4 left-5 right-44">
          <p className="rvj-title truncate text-[28px] font-extrabold leading-tight">{r.name || "Votre lampe"}</p>
          <p className="text-[14px] text-[#D5E4EE]">{r.guardian === "naima" ? "Gardienne du phare" : "Gardien du phare"}</p>
          {!r.fresh && (
            <>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-[#FFC766]" style={{ width: `${r.finished ? 100 : Math.max(3, (r.step / LAST_STEP) * 100)}%` }} />
              </div>
              <p className="mt-1.5 text-[13px] text-[#D5E4EE]">{r.finished ? `Les ${LAST_STEP} marches` : `Marche ${r.step} sur ${LAST_STEP}`}</p>
            </>
          )}
        </div>
        <button type="button" onClick={close} aria-label="Fermer" className={cn("absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-[#061222]/75 text-white", focusRing)}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="space-y-5 px-5 pb-6 pt-4">
        <ul className="grid grid-cols-3 gap-2.5 text-center">
          {[[(r.stars ?? 0).toLocaleString("fr-FR"), "étoiles"], [String(houses), houses === 1 ? "maison" : "maisons"], [String(streak.days), streak.days === 1 ? "soir" : "soirs de suite"]].map(([n, label]) => (
            <li key={label} className="rounded-2xl bg-[#17324F] px-2 py-3">
              <span className="rvj-title block text-[21px] font-extrabold">{n}</span>
              <span className="text-[12.5px] text-[#B7C8DA]">{label}</span>
            </li>
          ))}
        </ul>
        {records.length > 0 && (
          <dl className="divide-y divide-[#223E5C]">
            {records.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-2.5 text-[14.5px]">
                <dt className="text-[#B7C8DA]">{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="flex items-center gap-2.5 text-[13.5px] text-[#B7C8DA]">
          <Smartphone className="h-[18px] w-[18px] shrink-0 text-[#26C6DA]" aria-hidden />
          Votre partie est gardée sur cet appareil.
        </p>
        {signedIn && <Link href="/profile" prefetch={false} className={cn("block rounded-[14px] border border-[#26C6DA]/50 py-3 text-center text-[15px] font-bold text-[#DFF8FB] transition hover:bg-white/[0.04]", focusRing)}>Mon profil Rivendy</Link>}
      </div>
    </dialog>
  );
});
