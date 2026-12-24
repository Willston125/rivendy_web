import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { reducedMotion } from "./motion";
import { coast, elapsed, reelPace, tapeRadii } from "./motion-rules";

/**
 * 📼 La bande de la cassette (réactions « Lecture et pause » et « Avancer »,
 * validées le 2026-12-23) : ce qu'il en reste sur chaque bobine, et leur élan.
 * En lecture, les bobines prennent leur vitesse en une fraction de seconde ; en
 * pause, elles freinent. Le son, lui, s'arrête et repart tout de suite.
 *
 * Leur mouvement régulier reste une animation CSS (site.css, `.rvm-reel`) : ici,
 * on ne travaille que le temps de la lancer, de la freiner ou de l'enrouler.
 */

/** Un tour d'une bobine à moitié pleine, comme dans site.css. */
const TURN_MS = 2400;
/** Degrés pour dérouler tout le titre d'un seul geste. */
const LENGTH = 1560;
/** La bande rattrape le doigt, ou un saut dans le titre, avec ce retard (en secondes). */
const WINDING = 0.06;

/** La bande du titre en cours, s'il y a une cassette à l'écran : celle que tient la barre d'avancement. */
let current: Tape | null = null;

/** Le doigt tient la barre à `part` (de 0 à 1) : la bande le suit, dans les deux sens. `null` : il la lâche. */
export function holdTape(part: number | null) {
  current?.hold(part);
}

class Tape {
  private readonly svg: SVGSVGElement;
  private turning = false;
  /** 0 : arrêtées ; 1 : lancées. */
  private speed: number | null = null;
  /** Part du titre déjà passée sur la bobine de droite. */
  private part = 0;
  /** Où la bande doit être ; `null` tant que le titre n'a pas dit où il en est. */
  private aim: number | null = null;
  private held = false;
  private turns: Animation[] = [];
  private frame = 0;
  private last = 0;

  constructor(svg: SVGSVGElement) {
    this.svg = svg;
  }

  play(on: boolean) {
    this.turning = on;
    if (this.speed !== null && !reducedMotion()) return this.wake();
    this.speed = on ? 1 : 0; // déjà lancées quand la cassette apparaît
    this.show();
  }

  /** La musique en est à `part`. La bande y file si elle en est loin (on a sauté dans le titre). */
  at(part: number) {
    if (this.held || part === this.aim) return;
    const far = this.aim !== null && Math.abs(part - this.part) > 0.01 && !reducedMotion();
    this.aim = part;
    if (far) return this.wake();
    this.part = part;
    this.show();
  }

  hold(part: number | null) {
    this.held = part !== null;
    if (part !== null) {
      this.speed = 0;
      this.aim = part;
    }
    if (!reducedMotion()) return this.wake();
    this.part = this.aim ?? this.part;
    this.show();
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private wake() {
    if (this.frame) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = elapsed(this.last, now);
    this.last = now;
    const turning = this.turning && !this.held;
    this.speed = coast(this.speed ?? 0, turning, dt);
    const gap = (this.aim ?? this.part) - this.part;
    const step = Math.abs(gap) < 0.0005 ? gap : gap * (1 - Math.exp(-dt / WINDING));
    this.part += step;
    this.show();
    this.wind(step * LENGTH);
    const done = this.speed === (turning ? 1 : 0) && step === gap;
    this.frame = done ? 0 : requestAnimationFrame(this.tick);
  };

  /**
   * Bobine de gauche, puis de droite ; aucune si l'on réduit les animations. Demandées
   * une seule fois : le navigateur recalcule les styles de la page à chaque demande.
   */
  private reels(): Animation[] {
    if (this.turns.length === 0) {
      this.turns = [...this.svg.querySelectorAll(".rvm-reel")].flatMap((reel) => reel.getAnimations());
      // « Réduire les animations » allumé puis éteint : le navigateur en refait d'autres.
      this.turns.forEach((turn) => { turn.oncancel = () => { this.turns = []; }; });
    }
    return this.turns;
  }

  private show() {
    const { left, right } = tapeRadii(this.part);
    const [full, empty] = this.svg.querySelectorAll("circle[data-tape]");
    full.setAttribute("r", left.toFixed(2));
    empty.setAttribute("r", right.toFixed(2));
    this.svg.toggleAttribute("data-turning", !!this.speed);
    this.reels().forEach((reel, i) => { reel.playbackRate = (this.speed ?? 0) * reelPace(i ? right : left); });
  }

  private wind(degrees: number) {
    if (!degrees) return;
    const { left, right } = tapeRadii(this.part);
    this.reels().forEach((reel, i) => {
      const at = Number(reel.currentTime ?? 0) + (degrees * reelPace(i ? right : left) / 360) * TURN_MS;
      reel.currentTime = at < 0 ? at + 1000 * TURN_MS : at; // en arrière, sans passer sous zéro
    });
  }
}

/** `part` : où en est le titre (de 0 à 1), ou `null` pour la cassette d'un autre titre, qui garde sa bande. */
export function useTape(svg: RefObject<SVGSVGElement | null>, turning: boolean, part: number | null) {
  const tape = useRef<Tape | null>(null);
  useLayoutEffect(() => {
    if (svg.current) (tape.current ??= new Tape(svg.current)).play(turning);
  }, [svg, turning]);
  useLayoutEffect(() => {
    if (part === null) return;
    current = tape.current;
    current?.at(part);
  }, [part]);
  useEffect(() => () => {
    tape.current?.stop();
    if (current === tape.current) current = null;
  }, []);
}
