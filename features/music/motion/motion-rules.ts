/**
 * Mouvements de Rivendy Musique : règles pures des réactions animées validées
 * le 2026-12-23. Mêmes réglages que l'app, pour que le même geste réponde
 * pareil des deux côtés. Aucun import : essayé par `npm run check:music`.
 */

/** Raideur et amortissement d'un ressort, pour une masse de 1. */
export type Spring = readonly [stiffness: number, damping: number];

export const SPRINGS = {
  quick: [560, 34],
  bouncy: [430, 17],
  /** Les lignes du Hit qui se croisent. */
  wide: [120, 19],
  /** La pochette vers la page d'une sortie, puis au retour. */
  releaseOpen: [235, 25],
  releaseBack: [265, 30],
  /** Le mini-lecteur qui monte à la première écoute. */
  miniPlayer: [300, 24],
  /** Le triangle qui devient deux barres. */
  playIcon: [420, 24],
  /** Le mini-lecteur qui devient l'écran. */
  player: [215, 26.5],
  /** La cassette qui entre dans la platine, et qui en ressort. */
  insert: [640, 27],
  lift: [320, 30],
  /** D'une cassette à l'autre. */
  rail: [235, 28],
  /** La pochette du mini-lecteur qui laisse sa place à la suivante. */
  soft: [210, 27],
} satisfies Record<string, Spring>;

export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 avant `a`, 1 après `b`, en douceur entre les deux. */
export function ramp(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

const FRAME = 1 / 60;

/**
 * Secondes depuis l'image d'avant (`last` à 0 : c'est la première). Toutes comptent :
 * un téléphone lent montre moins d'images, mais le mouvement y dure autant qu'ailleurs.
 */
export const elapsed = (last: number, now: number) => (last ? clamp((now - last) / 1000, 0.001, 1) : FRAME);
const STEPS = 5;

export type Moving = { x: number; v: number };

/** Un ressort lâché de 0 vers 1 (ou de `from` vers `to`) : sa place à chaque image, et le temps qu'il met à se poser. */
export function springPath([stiffness, damping]: Spring, from: Moving = { x: 0, v: 0 }, to = 1): { ms: number; at: number[] } {
  const at = [from.x];
  let { x, v } = from;
  while (at.length < 180) {
    for (let i = 0; i < STEPS; i++) {
      v += (stiffness * (to - x) - damping * v) * (FRAME / STEPS);
      x += v * (FRAME / STEPS);
    }
    at.push(x);
    if (Math.abs(to - x) < 0.0009 && Math.abs(v) < 0.012) break;
  }
  at[at.length - 1] = to;
  return { ms: (at.length - 1) * FRAME * 1000, at };
}

/** Où en est ce trajet au bout de `ms`, et à quelle vitesse (par seconde). */
export function placeAt({ ms, at }: { ms: number; at: number[] }, now: number): Moving {
  const t = clamp(now / ms, 0, 1) * (at.length - 1);
  const i = Math.min(Math.floor(t), at.length - 2);
  return { x: mix(at[i], at[i + 1], t - i), v: (at[i + 1] - at[i]) / FRAME };
}

/** Le même ressort, repris en route : où il en est `dt` secondes plus tard. */
export function springStep([stiffness, damping]: Spring, { x, v }: Moving, target: number, dt: number): Moving {
  const steps = Math.max(1, Math.ceil(dt / 0.004));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    v += (stiffness * (target - x) - damping * v) * h;
    x += v * h;
  }
  return { x, v };
}

/** Il ne bouge plus à l'œil : on peut le poser sur `target`. */
export const settled = ({ x, v }: Moving, target: number) => Math.abs(target - x) < 0.0008 && Math.abs(v) < 0.0112;

// ── Ouvrir le lecteur ──────────────────────────────────────────────────────

export type PlayerPose = {
  /** 0 : la barre du mini-lecteur ; 1 : l'écran. */
  q: number;
  /** 0 : la cassette est soulevée ; 1 : elle est dans la platine. */
  seat: number;
};

/** Quand on tire le lecteur vers le bas, la cassette sort de la platine dès le début. */
export const pulledSeat = (q: number) => ramp(0.88, 0.97, q);

/**
 * Le lecteur qui s'ouvre (vers 1) ou se referme (vers 0), repris d'où il en est :
 * une pose par image, et l'instant (en ms) où la cassette s'enclenche. `deck` :
 * il y a une platine où entrer.
 */
export function playerPath(from: PlayerPose & { v: number }, goal: 0 | 1, deck: boolean): { ms: number; poses: PlayerPose[]; clac: number | null } {
  const poses: PlayerPose[] = [{ q: from.q, seat: from.seat }];
  let screen: Moving = { x: from.q, v: from.v };
  let tape: Moving = { x: from.seat, v: 0 };
  let inside = !deck || from.seat > 0.5;
  let clac: number | null = null;
  while (poses.length < 120) {
    screen = springStep(SPRINGS.player, screen, goal, FRAME);
    if (goal === 1 && !inside && screen.x > 0.94) { inside = true; clac = poses.length * FRAME * 1000; }
    if (goal === 0 && deck && screen.x < 0.9) inside = false;
    tape = springStep(inside ? SPRINGS.insert : SPRINGS.lift, tape, inside ? 1 : 0, FRAME);
    poses.push({ q: screen.x, seat: tape.x });
    if (settled(screen, goal) && (goal === 0 || settled(tape, 1))) break;
  }
  poses[poses.length - 1] = { q: goal, seat: goal };
  return { ms: (poses.length - 1) * FRAME * 1000, poses, clac };
}

/** Où en était ce trajet au bout de `ms`, pour repartir de là sans à-coup. */
export function poseAt(poses: PlayerPose[], ms: number): PlayerPose & { v: number } {
  const i = clamp(Math.round(ms / 1000 / FRAME), 0, poses.length - 1);
  const next = poses[Math.min(i + 1, poses.length - 1)];
  return { ...poses[i], v: (next.q - poses[i].q) / FRAME };
}

// ── Changer de titre ───────────────────────────────────────────────────────

/** Vers la suite de la file (1), ou en arrière (−1). */
export type Way = 1 | -1;

/** Sens d'un changement de titre. Du dernier au premier, la file recommence : c'est encore la suite. */
export const wayOf = (from: number, to: number, length: number): Way =>
  (to >= from || (from === length - 1 && to === 0 && length > 2) ? 1 : -1);

/** Une cassette de la file à l'écran : 0 au milieu, 1 juste à droite, −1 juste à gauche. */
export type Car<T> = { key: number; item: T; rank: number };

/** `next` prend la place du milieu en venant du côté `way` ; les autres se décalent, les plus loin s'en vont. */
export function shiftCars<T>(cars: ReadonlyArray<Car<T>>, next: { key: number; item: T }, way: Way): Car<T>[] {
  return cars
    .map((c) => ({ ...c, rank: c.rank - way }))
    .filter((c) => c.rank !== 0 && Math.abs(c.rank) <= 2)
    .concat({ ...next, rank: 0 })
    .sort((a, b) => a.key - b.key); // toujours le même ordre dans la page : aucune n'y est déplacée
}

/** Rien de ce côté : la cassette suit de moins en moins le doigt. */
export const resisted = (x: number) => Math.sign(x) * 0.3 * (1 - 1 / (Math.abs(x) * 1.8 + 1));

/** Vitesse du doigt (pixels par seconde) qui suffit, même sur un petit chemin. */
const FLICK = 450;

/** Ce que demande le doigt en lâchant la cassette : le suivant (1), le précédent (−1) ou rien (0). */
export function slideGoal(pulled: number, speed: number): Way | 0 {
  const far = Math.abs(pulled) > 0.3 || Math.abs(speed) > FLICK;
  const same = Math.sign(speed) === Math.sign(pulled) || Math.abs(speed) < FLICK / 4;
  return far && same && pulled !== 0 ? (pulled < 0 ? 1 : -1) : 0;
}

// ── Lecture et pause ───────────────────────────────────────────────────────

/** Les deux moitiés du triangle, puis les deux barres (repère de 24, sans leur contour). */
const TRIANGLE = [[7, 5, 13, 8.5, 13, 15.5, 7, 19], [13, 8.5, 19, 12, 19, 12, 13, 15.5]];
const BARS = [[6, 4, 9, 4, 9, 20, 6, 20], [15, 4, 18, 4, 18, 20, 15, 20]];

/**
 * L'icône entre le triangle (0) et les deux barres (1) : chaque moitié du
 * triangle devient une barre. Aux deux bouts, avec ce contour arrondi, c'est
 * exactement le dessin des icônes Play et Pause du site.
 */
export function playShape(q: number): { halves: string[]; stroke: number } {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const halves = TRIANGLE.map((half, h) => {
    const at = half.map((n, i) => round(mix(n, BARS[h][i], q)));
    return `M${at[0]} ${at[1]}L${at[2]} ${at[3]} ${at[4]} ${at[5]} ${at[6]} ${at[7]}Z`;
  });
  return { halves, stroke: round(6 - 2 * q) };
}

// ── Les bobines ────────────────────────────────────────────────────────────

/** Rayons de la bande enroulée (repère du dessin) quand le titre en est à `part`. */
export const tapeRadii = (part: number) => ({ left: 13 + 12 * (1 - part), right: 13 + 12 * part });

/** Une bobine pleine tourne moins vite, comme une vraie : 1 à moitié pleine. */
export const reelPace = (radius: number) => 19 / radius;

/** L'élan des bobines (0 arrêtées, 1 lancées), `dt` secondes plus tard : elles partent un peu plus vite qu'elles ne freinent. */
export function coast(speed: number, turning: boolean, dt: number): number {
  const goal = turning ? 1 : 0;
  const next = goal + (speed - goal) * Math.exp(-dt / (turning ? 0.2 : 0.27));
  return Math.abs(goal - next) < 0.01 ? goal : next;
}

// ── Toucher un titre ───────────────────────────────────────────────────────

export const JUMP_MS = 500;

/**
 * La pochette saute en arc jusqu'au mini-lecteur. `dx`, `dy` : son départ, mesuré
 * depuis l'arrivée ; `start` : sa taille au départ (1 à l'arrivée).
 */
export function jumpPath({ dx, dy, start, radius: [from, to] }: { dx: number; dy: number; start: number; radius: [number, number] }) {
  const height = 34 + Math.abs(dy) * 0.07;
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
    const scale = mix(start, 1, Math.min(1, e * 1.06));
    return { x: dx * (1 - e), y: dy * (1 - e) - height * 4 * t * (1 - t), scale, corner: mix(from, to, e) / scale };
  });
}

// ── Le Hit du lundi ────────────────────────────────────────────────────────

export type HitPlace = { rank: number; previous: number | null };

/**
 * Le classement a bougé depuis la semaine passée. La toute première semaine
 * (que des entrées) n'a rien à raconter.
 */
export function hitMoved(rows: HitPlace[]): boolean {
  return rows.some((r) => r.previous !== null) && rows.some((r) => r.previous !== r.rank);
}

/**
 * Place de chaque ligne la semaine passée, PARMI les titres affichés (ceux qui
 * sont sortis du classement ne laissent pas de trou) ; null pour une entrée.
 */
export function hitStartPlaces(rows: HitPlace[]): Array<number | null> {
  const places = rows.map((): number | null => null);
  rows.map((r, i) => ({ i, previous: r.previous }))
    .filter((r): r is { i: number; previous: number } => r.previous !== null)
    .sort((a, b) => a.previous - b.previous || a.i - b.i)
    .forEach((r, place) => { places[r.i] = place; });
  return places;
}

/**
 * Départ d'une ligne, en millisecondes : ceux qui montent d'abord, puis ceux
 * qui cèdent leur place, puis les entrées.
 */
export function hitDeparture(from: number | null, place: number): number {
  const step = Math.min(place, 10);
  if (from === null) return 330 + 14 * step;
  return from > place ? 60 + 22 * step : 130 + 26 * step;
}
