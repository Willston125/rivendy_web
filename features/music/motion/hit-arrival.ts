import { useLayoutEffect, type RefObject } from "react";
import type { HitRow } from "../music-api";
import { spring, still } from "./motion";
import { SPRINGS, clamp, hitDeparture, hitMoved, hitStartPlaces, type HitPlace } from "./motion-rules";

/**
 * 🎬 Réaction « Le Hit du lundi » (validée le 2026-12-23) : à la première visite
 * après le nouveau classement, chaque titre part de sa vraie place de la semaine
 * passée et rejoint celle d'aujourd'hui ; les entrées arrivent par la droite. Une
 * seule fois par semaine et par classement, et seulement s'il a bougé.
 * Toucher un titre marche pendant tout ce temps.
 */
export function useHitArrival(list: RefObject<HTMLElement | null>, chart: string, rows: HitRow[]) {
  const week = rows[0]?.week_start;
  // En texte : le même classement relu (retour sur la page) ne coupe pas le mouvement.
  const ranks = rows.map((r) => `${r.rank}/${r.previous_rank ?? ""}`).join(" ");
  useLayoutEffect(() => {
    if (!list.current || !week || still() || !unseen(chart, week)) return;
    const places = ranks.split(" ").map((r): HitPlace => {
      const [rank, previous] = r.split("/");
      return { rank: Number(rank), previous: previous ? Number(previous) : null };
    });
    if (!hitMoved(places)) return;
    return playArrival(list.current, places, () => markSeen(chart, week));
  }, [chart, list, ranks, week]);
}

// ── Déjà montré ? (sur cet appareil, par classement) ───────────────────────

const SEEN_KEY = "rivendy_music_hit_seen_v1";

function seenWeeks(): Record<string, string> | null {
  try {
    return JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string> | null;
  } catch {
    return null;
  }
}

/** Dans le doute (stockage refusé), non : un mouvement ne se rejoue pas. */
function unseen(chart: string, week: string): boolean {
  const seen = seenWeeks();
  return !!seen && seen[chart] !== week;
}

function markSeen(chart: string, week: string) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify({ ...seenWeeks(), [chart]: week }));
  } catch { /* stockage refusé */ }
}

// ── Le mouvement ───────────────────────────────────────────────────────────

/** Le temps de voir le classement de la semaine passée. */
const PAUSE_MS = 450;
/** Le chiffre roule, puis la flèche se pose : après le départ de la ligne. */
const ROLL_MS = 200;
const ARROW_MS = 560;
/** Au-delà, une ligne n'est pas à l'écran au départ : elle est posée. */
const MOVING_PLACES = 20;
/** Hauteur de liste à l'écran pour que cela se voie. */
const ENOUGH_PX = 180;
/** On en voit moins, mais on en voit : l'ancien classement ne reste pas affiché plus longtemps. */
const PATIENCE_MS = 3000;

function playArrival(list: HTMLElement, rows: HitPlace[], shown: () => void): (() => void) | undefined {
  const ol = list.querySelector("ol");
  const lines = [...(ol?.querySelectorAll<HTMLElement>(":scope > li") ?? [])];
  if (!ol || lines.length !== rows.length) return;

  const from = hitStartPlaces(rows);
  const tops = lines.map((li) => li.offsetTop);
  const moves: Animation[] = [];
  const undo: Array<() => void> = [];

  lines.forEach((li, i) => {
    const start = from[i];
    if (i >= MOVING_PLACES && (start === null || start >= MOVING_PLACES)) return;
    const { rank, previous } = rows[i];
    const leaves = PAUSE_MS + hitDeparture(start, i);

    if (start !== i) {
      const climbs = start === null || start > i;
      const lift = (q: number) => (climbs ? clamp(q < 0.3 ? q / 0.3 : (1 - q) / 0.7, 0, 1) : 0);
      const grow = Math.min(0.035, 14 / li.offsetWidth); // une ligne large déborderait
      const way = start === null ? (q: number) => `translateX(${(1 - q) * 106}%)`
        : (q: number) => `translateY(${(1 - q) * (tops[start] - tops[i])}px)`;
      // Celle qui monte passe PAR-DESSUS celles qu'elle double.
      li.setAttribute("data-rvm-moving", "");
      li.style.zIndex = String(climbs ? 30 : Math.max(1, 20 - i));
      undo.push(() => { li.removeAttribute("data-rvm-moving"); li.style.zIndex = ""; });
      moves.push(spring(li, SPRINGS.wide, (q) => ({ transform: `${way(q)} scale(${1 + grow * lift(q)})` }), leaves));
      if (climbs) {
        const card = li.appendChild(document.createElement("span"));
        card.className = "rvm-hit-lift";
        undo.push(() => card.remove());
        moves.push(spring(card, SPRINGS.wide, (q) => ({ opacity: Math.min(1, lift(q) * 3) }), leaves));
      }
    }

    const number = li.querySelector<HTMLElement>("[data-rvm-rank]");
    if (number && previous !== null && previous !== rank) moves.push(...roll(number, previous, previous > rank, leaves + ROLL_MS, undo));
    const arrow = li.querySelector("[data-rvm-move]");
    if (arrow) {
      const y = previous === null || previous === rank ? 0 : previous > rank ? 7 : -7;
      moves.push(spring(arrow, SPRINGS.bouncy, (q) => ({
        opacity: clamp(q, 0, 1), transform: `translateY(${y * (1 - q)}px) scale(${0.7 + 0.3 * q})`,
      }), leaves + ARROW_MS));
    }
  });

  ol.setAttribute("data-rvm-arriving", "");
  undo.push(() => ol.removeAttribute("data-rvm-arriving"));

  // Tout attend, aux places de la semaine passée, que la liste soit à l'écran.
  moves.forEach((m) => m.pause());
  let patience = 0;
  const stopWaiting = () => {
    eye.disconnect();
    window.clearTimeout(patience);
  };
  const start = () => {
    stopWaiting();
    moves.forEach((m) => m.play());
  };
  const enough = Math.min(1, ENOUGH_PX / ol.offsetHeight);
  const eye = new IntersectionObserver((seen) => {
    const { intersectionRatio, isIntersecting } = seen[seen.length - 1];
    if (intersectionRatio >= enough) start();
    else if (isIntersecting) patience ||= window.setTimeout(start, PATIENCE_MS);
  }, { root: list.closest("#rvm-center"), threshold: [0, enough] });
  eye.observe(ol);

  const tidy = () => undo.splice(0).forEach((f) => f());
  Promise.all(moves.map((m) => m.finished)).then(() => { tidy(); shown(); }, () => { /* page quittée avant la fin */ });
  return () => {
    stopWaiting();
    moves.forEach((m) => m.cancel());
    tidy();
  };
}

/** L'ancien rang s'en va, le nouveau arrive, comme un compteur. Le vrai rang reste dessous, pour les lecteurs d'écran. */
function roll(number: HTMLElement, previous: number, climbs: boolean, delay: number, undo: Array<() => void>): Animation[] {
  const digit = (n: string, top: boolean) => {
    const el = document.createElement("span");
    el.textContent = n;
    el.style.color = `var(${top ? "--rvm-ink-accent" : "--rvm-text"})`;
    return el;
  };
  const rank = number.textContent ?? "";
  const leaving = digit(String(previous), previous <= 3);
  const coming = digit(rank, Number(rank) <= 3);
  const wheel = document.createElement("span");
  wheel.className = "rvm-roll";
  wheel.setAttribute("aria-hidden", "true");
  wheel.append(leaving, coming);
  number.style.color = "transparent";
  number.append(wheel);
  undo.push(() => { number.style.color = ""; wheel.remove(); });
  const side = climbs ? -105 : 105;
  return [
    leaving.animate([{ transform: "none" }, { transform: `translateY(${-side}%)` }],
      { duration: 230, delay, easing: "cubic-bezier(.22,.8,.3,1)", fill: "both" }),
    spring(coming, SPRINGS.quick, (q) => ({ transform: `translateY(${side * (1 - q)}%)` }), delay),
  ];
}
