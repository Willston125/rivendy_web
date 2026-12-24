import { useLayoutEffect, useRef, type RefObject } from "react";
import type { PlayerContext, QueueItem } from "../player/music-player-provider";
import { after, centerOf, flyingCover, holdPlace, inView, pictureReady, radiusOf, spring, still } from "./motion";
import { JUMP_MS, SPRINGS, jumpPath, wayOf, type Way } from "./motion-rules";

/**
 * 🎬 Réaction « Toucher un titre » (validée le 2026-12-23) : la pochette de la
 * ligne ou de la carte touchée saute dans le mini-lecteur pendant que le son se
 * prépare. L'écoute part d'abord (`playQueue`) ; le saut suit, quand le
 * mini-lecteur affiche ce titre. Pas de pochette à l'écran, pas de saut.
 */

let leaving: { trackId: string; img: HTMLImageElement; rect: DOMRect; at: number } | null = null;
let stop: (() => void) | null = null;

const portOf = (img: Element) => (img.closest("#rvm-center") ?? document.documentElement).getBoundingClientRect();

/** L'écoute de `item` vient d'être lancée en touchant `from` (mesuré ici : le mini-lecteur, en arrivant, poussera la page). */
export function coverLeaves(from: Element, item: QueueItem) {
  leaving = null;
  const img = still() ? null : coverTouched(from, item.release.id);
  if (!pictureReady(img)) return;
  const rect = img.getBoundingClientRect();
  if (inView(rect, portOf(img))) leaving = { trackId: item.track.id, img, rect, at: performance.now() };
}

/** La pochette de la carte ou de la ligne ; sur la page d'une sortie, la grande. */
function coverTouched(from: Element, releaseId: string): Element | null {
  const id = CSS.escape(releaseId);
  let near: Element | null = from;
  for (let i = 0; near && i < 4; i++, near = near.parentElement) {
    const card = near.querySelector(`[data-rvm-cover="${id}"]`);
    if (card) return card;
    if (near.matches("li")) break;
  }
  return from.closest("li")?.querySelector("img")
    ?? document.querySelector(`[data-rvm-landing="${id}"] header img`);
}

type Shown = { id: string | undefined; img: HTMLImageElement | null; index: number };

/**
 * À poser sur un mini-lecteur. La pochette touchée y saute (`rises` : à la première
 * écoute, il monte à sa rencontre) ; quand le titre change autrement, la suivante
 * pousse celle d'avant (réaction « Changer de titre », sur téléphone).
 */
export function useMiniPlayerMotion(
  slot: RefObject<HTMLElement | null>,
  { current, expanded, index, queue: { length } }: Pick<PlayerContext, "current" | "expanded" | "index" | "queue">,
  { rises = false }: { rises?: boolean } = {},
) {
  const id = current?.track.id;
  const shown = useRef<Shown>({ id: undefined, img: null, index: 0 });
  useLayoutEffect(() => {
    const el = slot.current;
    const img = el?.querySelector<HTMLImageElement>("img.rvm-face") ?? null;
    const before = shown.current;
    shown.current = { id, img, index };
    if (!el || !id || id === before.id || el.offsetWidth === 0) return; // téléphone et grand écran ont chacun le leur : celui que l'on voit répond
    const jumps = img !== null && land(img, id, before.img, rises ? el : null);
    const phone = window.innerWidth < 768;
    if (before.id && phone && !expanded && !still()) turn(el, wayOf(before.index, index, length), jumps ? null : before.img, img);
  }, [expanded, id, index, length, rises, slot]);
}

/** Le titre arrive du côté où l'on va ; sa pochette pousse celle d'avant (`old`) hors de son cadre. */
function turn(el: HTMLElement, way: Way, old: HTMLImageElement | null, img: HTMLImageElement | null) {
  el.querySelector("[data-rvm-words]")?.animate(
    [{ opacity: 0, transform: `translateX(${18 * way}px)` }, { opacity: 1, transform: "none" }],
    { duration: 260, easing: "cubic-bezier(.22,.8,.3,1)" },
  );
  if (!img || !pictureReady(old)) return;
  const { left, top, width: size } = img.getBoundingClientRect();
  const leaver = flyingCover(old, { left, top, size }, "rvm-flying fixed z-[49]");
  leaver.style.borderRadius = `${radiusOf(img)}px`;
  document.body.append(leaver);
  // L'image glisse dans son cadre, qui ne bouge pas : le lecteur peut s'ouvrir à tout moment.
  const at = (x: number) => ({ objectPosition: `calc(50% + ${x * (size + 2)}px) 50%` });
  spring(img, SPRINGS.soft, (q) => at(way * (1 - q)));
  after(spring(leaver, SPRINGS.soft, (q) => at(-way * q)), () => leaver.remove());
}

/**
 * La pochette touchée saute dans le mini-lecteur. Renvoie faux s'il n'y en a pas.
 * Une radio ne laisse sa place qu'une fois le son du titre arrivé : si la connexion
 * est lente, on a pu faire défiler la page entre-temps.
 */
function land(img: HTMLImageElement, trackId: string, before: HTMLImageElement | null, player: HTMLElement | null): boolean {
  stop?.();
  const from = leaving;
  leaving = null;
  if (!from || from.trackId !== trackId) return false;
  const waited = performance.now() - from.at;
  const start = waited < 1000 ? from.rect : from.img.getBoundingClientRect();
  if (waited > 6000 || !inView(start, portOf(from.img))) return false;

  const to = img.getBoundingClientRect();
  const place = { left: to.left, top: to.top, size: to.width };
  const bird = flyingCover(from.img, place, "rvm-flying fixed z-50 shadow-xl shadow-rvm-deep/40");
  // L'ancienne pochette reste dans le lecteur jusqu'à l'arrivée de la nouvelle.
  const old = before ? flyingCover(before, place, "rvm-flying fixed z-[49]") : null;
  const radius = radiusOf(img);
  if (old) old.style.borderRadius = `${radius}px`;
  document.body.append(...(old ? [old, bird] : [bird]));
  holdPlace(img, from.img);
  img.style.visibility = "hidden";
  // Première écoute sur téléphone : le mini-lecteur monte à sa rencontre, de derrière la barre du bas (site.css).
  if (player && !before) {
    player.setAttribute("data-rvm-rising", "");
    after(spring(player, SPRINGS.miniPlayer, (q) => ({ transform: `translateY(${(1 - q) * 120}%)` })), () => player.removeAttribute("data-rvm-rising"));
  }

  const a = centerOf(start);
  const b = centerOf(to);
  const path = jumpPath({ dx: a.x - b.x, dy: a.y - b.y, start: start.width / to.width, radius: [radiusOf(from.img), radius] });
  // Les coins à part : le navigateur joue alors le vol tout seul, même quand la page est occupée (le son arrive pendant ce temps).
  bird.animate(path.map(({ corner }) => ({ borderRadius: `${corner}px` })), JUMP_MS);
  const flight = bird.animate(path.map(({ x, y, scale }) => ({ transform: `translate(${x}px, ${y}px) scale(${scale})` })), JUMP_MS);
  const tidy = () => {
    bird.remove();
    old?.remove();
    img.style.visibility = "";
  };
  flight.onfinish = () => {
    tidy();
    spring(img, SPRINGS.bouncy, (q) => ({ transform: `scale(${1.16 - 0.16 * q})` }));
  };
  stop = () => { flight.cancel(); tidy(); };
  return true;
}
