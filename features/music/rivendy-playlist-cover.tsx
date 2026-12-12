import { cn } from "@/lib/utils/cn";
import { toneOf } from "./music-rivendy";
import { Cover } from "./music-ui";

/**
 * Pochette d'une playlist Rivendy (audit 23, lot M3, « Pochette 1 », 2026-12-12) : la couleur choisie
 * au dashboard, trois ondes centrées sur le coin haut droit (112 %, 72 % et 40 % du côté), « RIVENDY »
 * et le nom en bas à gauche — ou l'image toute faite téléversée par l'équipe, qui passe devant.
 * Fluide : elle prend la largeur de son conteneur (requête de conteneur, unités cqw) ; sous 120 px le
 * mot « RIVENDY » s'efface, sous 80 px le nom aussi (il reste les ondes). Mêmes proportions que le
 * dashboard (components/rivendy-playlist-cover.tsx) et l'app.
 */
export function RivendyPlaylistCover({ name, tone, imageUrl, className, rounded = "rounded-md", size = 320, priority }: {
  name: string;
  tone: number | null | undefined;
  imageUrl?: string | null;
  className?: string;
  rounded?: string;
  /** Taille de l'image demandée au stockage (pochette téléversée). */
  size?: 160 | 320 | 480;
  priority?: boolean;
}) {
  if (imageUrl) {
    return <Cover url={imageUrl} size={size} alt={`Pochette de ${name}`} rounded={rounded} className={className} priority={priority} />;
  }
  const t = toneOf(tone);
  const ring = "absolute aspect-square rounded-full border-solid border-[length:3cqw]";
  return (
    <span role="img" aria-label={`Pochette de ${name}`} style={{ backgroundColor: t.bg }}
      className={cn("@container relative block aspect-square w-full overflow-hidden", rounded, className)}>
      <span aria-hidden style={{ borderColor: t.ring }} className={cn(ring, "-right-[56%] -top-[56%] w-[112%] opacity-50")} />
      <span aria-hidden style={{ borderColor: t.ring }} className={cn(ring, "-right-[36%] -top-[36%] w-[72%] opacity-80")} />
      <span aria-hidden style={{ backgroundColor: t.ring }} className="absolute -right-[20%] -top-[20%] aspect-square w-[40%] rounded-full" />
      <span aria-hidden className="absolute inset-x-[8%] bottom-[7.5%] flex flex-col gap-[2cqw] @max-[80px]:hidden">
        <span className="text-[5cqw] font-extrabold tracking-[0.24em] text-white @max-[120px]:hidden">RIVENDY</span>
        <span className="line-clamp-3 break-words font-rvm-display text-[13.5cqw] font-black leading-[1.02] text-white">{name}</span>
      </span>
    </span>
  );
}
