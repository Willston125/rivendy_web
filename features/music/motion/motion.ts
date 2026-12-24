import { elapsed, settled, springPath, springStep, type Spring } from "./motion-rules";

/**
 * Mouvements de Rivendy Musique dans le navigateur (réactions animées, 2026-12-23).
 * L'action part toujours d'abord ; le mouvement la montre. Il ne laisse rien
 * derrière lui : l'état final est celui de la page, posé avant qu'il commence.
 */

/** « Réduire les animations », relu à chaque geste. */
export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Rien à montrer : animations réduites, ou page que personne ne regarde. */
export function still(): boolean {
  return reducedMotion() || document.hidden;
}

/**
 * Anime `el` le long d'un ressort. `look(q)` : son apparence quand le ressort en
 * est à q (0 au départ, 1 à l'arrivée, un peu plus s'il rebondit).
 */
export function spring(el: Element, s: Spring, look: (q: number) => Keyframe, delay = 0): Animation {
  const { ms, at } = springPath(s);
  return el.animate(at.map(look), { duration: ms, delay, fill: "backwards" });
}

/**
 * Une valeur portée par un ressort, que le doigt peut reprendre à tout moment
 * sans à-coup. `draw` la montre à chaque image ; plus rien ne tourne une fois posée.
 */
export class LiveSpring {
  value: number;
  /** Par seconde. */
  velocity = 0;
  target: number;
  private readonly rule: Spring;
  private readonly draw: (value: number) => void;
  private frame = 0;
  private last = 0;

  constructor(start: number, rule: Spring, draw: (value: number) => void) {
    this.value = this.target = start;
    this.rule = rule;
    this.draw = draw;
  }

  get moving(): boolean {
    return this.frame !== 0;
  }

  /** Posée d'un coup, ou tenue par le doigt. */
  set(value: number) {
    this.stop();
    this.velocity = 0;
    this.value = this.target = value;
    this.draw(value);
  }

  /** Lâchée vers `target`, avec la vitesse du doigt s'il y en a une. */
  to(target: number, { velocity = this.velocity, spring = this.rule }: { velocity?: number; spring?: Spring } = {}) {
    this.stop();
    this.target = target;
    this.velocity = velocity;
    this.last = 0;
    const tick = (now: number) => {
      const dt = elapsed(this.last, now);
      this.last = now;
      const next = springStep(spring, { x: this.value, v: this.velocity }, target, dt);
      const there = settled(next, target);
      this.value = there ? target : next.x;
      this.velocity = there ? 0 : next.v;
      this.frame = there ? 0 : requestAnimationFrame(tick);
      this.draw(this.value);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}

/** À la fin du mouvement (`done` vrai), ou s'il est interrompu. */
export function after(animation: Animation, then: (done: boolean) => void) {
  animation.finished.then(() => then(true), () => then(false));
}

/** Une courte vibration, là où le navigateur la permet (Android). */
export function buzz() {
  navigator.vibrate?.(10);
}

/** Une pochette déjà affichée, copiée pour voyager : `box` dans le repère de son futur parent. */
export function flyingCover(from: HTMLImageElement, box: { left: number; top: number; size: number }, className: string): HTMLImageElement {
  const img = document.createElement("img");
  img.decoding = "sync"; // déjà en mémoire : jamais une image blanche
  img.src = from.currentSrc || from.src;
  img.alt = "";
  img.className = className;
  Object.assign(img.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.size}px`, height: `${box.size}px` });
  return img;
}

/** La grande image n'est pas encore là : celle que l'on a déjà tient sa place. */
export function holdPlace(img: HTMLImageElement, shown: HTMLImageElement) {
  if (img.complete) return;
  img.style.background = `center / cover url("${shown.currentSrc}")`;
  img.addEventListener("load", () => { img.style.background = ""; }, { once: true });
}

/** Encore assez à l'écran pour qu'on la suive des yeux. */
export function inView(r: DOMRect, port: DOMRect): boolean {
  return r.bottom > port.top + 24 && r.top < port.bottom - 24 && r.right > port.left + 24 && r.left < port.right - 24;
}

/** La pochette est chargée : on peut la faire voyager. */
export function pictureReady(img: Element | null | undefined): img is HTMLImageElement {
  return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
}

export function radiusOf(el: Element): number {
  return parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
}

export const centerOf = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
