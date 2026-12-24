import { useLayoutEffect, useRef, type RefObject } from "react";
import { after, buzz, centerOf, holdPlace, inView, pictureReady, radiusOf, still } from "./motion";
import { clamp, mix, playerPath, poseAt, pulledSeat, ramp, type PlayerPose } from "./motion-rules";

/**
 * 🎬 Réaction « Ouvrir le lecteur » (validée le 2026-12-23) : la barre du
 * mini-lecteur s'agrandit jusqu'à devenir l'écran. Sa pochette mène le vol : la
 * cassette se dessine autour d'elle, puis s'enclenche dans la platine. On referme
 * en tirant vers le bas (ou par « Réduire », ou Échap) : tout revient dans la
 * barre, à la vitesse du doigt.
 *
 * Ce sont les vrais éléments du lecteur, déjà à leur place finale : on leur prête
 * un mouvement, puis on leur rend leur style. Le trajet est calculé d'avance et
 * joué par le navigateur, sans attendre la page si elle est occupée. Sans
 * mini-lecteur à l'écran, ou si l'on réduit les animations, le lecteur s'ouvre et
 * se ferme d'un coup.
 */

/** Chemin du doigt pour refermer tout à fait, en part de la hauteur de l'écran. */
const COURSE = 0.8;
/** Vitesse du doigt qui suffit à refermer, ou à garder ouvert (en pixels par seconde). */
const FLICK = 550;

type Styled = HTMLElement | SVGSVGElement;
type Look = { transform?: string; opacity?: number; clipPath?: string };
/** Un élément qui bouge, et son apparence pour chaque pose du lecteur ; `ahead` : images d'avance à l'ouverture. */
type Part = { el: Styled; look: (pose: PlayerPose) => Look; ahead?: number };

type Scene = {
  parts: Part[];
  /** La platine, ou la grande pochette hors « Mode cassette ». */
  stage: HTMLElement;
  /** La cassette vole et a une platine où entrer. */
  deck: boolean;
};

type Run = { poses: PlayerPose[]; animations: Animation[]; timer?: number; light?: Animation };
type Pull = { x: number; y: number; at: number; pulled: number; velocity: number };

type Events = {
  /** Le doigt demande de refermer. */
  leave: () => void;
  /** Le lecteur va bouger : tout doit être à sa place, on va mesurer. */
  moving: () => void;
  opened: () => void;
};

class PlayerOpening {
  private readonly root: HTMLElement;
  private readonly events: Events;
  private pose: PlayerPose = { q: 0, seat: 0 };
  private goal: 0 | 1 = 0;
  private scene: Scene | null = null;
  private run: Run | null = null;
  /** Le style de chacun avant le mouvement, à lui rendre. */
  private readonly looks = new Map<Styled, string | null>();
  /** La pochette du mini-lecteur : elle est ici tant que le lecteur n'est pas refermé. */
  private lent: HTMLElement | null = null;
  private closed: (() => void) | null = null;
  private unlock: (() => void) | null = null;
  private pull: Pull | null = null;
  private pulling = false;
  /** Vitesse du doigt qui vient de refermer, en écrans par seconde. */
  private thrown = 0;
  private width = 0;

  constructor(root: HTMLElement, events: Events) {
    this.root = root;
    this.events = events;
    root.addEventListener("touchstart", this.touched, { passive: true });
    root.addEventListener("touchmove", this.dragged, { passive: false });
    root.addEventListener("touchend", this.released);
    root.addEventListener("touchcancel", this.released);
    window.addEventListener("resize", this.resized);
  }

  dispose() {
    const { root } = this;
    root.removeEventListener("touchstart", this.touched);
    root.removeEventListener("touchmove", this.dragged);
    root.removeEventListener("touchend", this.released);
    root.removeEventListener("touchcancel", this.released);
    window.removeEventListener("resize", this.resized);
    this.strike();
    this.unlock?.();
  }

  open() {
    this.closed = null;
    this.goal = 1;
    Object.assign(this.root.style, { visibility: "", pointerEvents: "" });
    if (still() || !this.ready()) this.rest();
    else this.play(this.hold());
  }

  close(closed: () => void) {
    this.closed = closed;
    this.goal = 0;
    this.unlock?.();
    const velocity = this.thrown;
    this.thrown = 0;
    if (still() || !this.ready()) this.gone();
    else this.play(this.hold() || velocity);
  }

  /** Ouvert, tout est à sa place : la page dessous ne défile plus. */
  private rest() {
    this.strike();
    this.pose = { q: 1, seat: 1 };
    if (!this.unlock) {
      const { style } = document.body;
      const before = style.overflow;
      style.overflow = "hidden";
      this.unlock = () => { style.overflow = before; this.unlock = null; };
    }
    this.events.opened();
  }

  private gone() {
    this.strike();
    this.pose = { q: 0, seat: 0 };
    this.root.style.visibility = "hidden"; // le temps que React le retire
    this.closed?.();
  }

  // ── Le mouvement ─────────────────────────────────────────────────────────

  private play(v: number) {
    const { scene, goal } = this;
    if (!scene) return;
    const { ms, poses, clac } = playerPath({ ...this.pose, v }, goal, scene.deck);
    const last = poses.length - 1;
    const animations = scene.parts.map(({ el, look, ahead = 0 }) => {
      const lead = goal === 1 ? ahead : 0;
      return el.animate(poses.map((_, i) => look(poses[Math.min(i + lead, last)])), { duration: ms, fill: "both" });
    });
    const run: Run = { poses, animations };
    this.run = run;
    after(animations[0], (done) => {
      if (!done) return;
      run.light = undefined; // la lumière finit sa course sur la vitre
      if (goal === 1) this.rest();
      else this.gone();
    });
    if (goal === 0) {
      // La barre est de nouveau là : on peut déjà la toucher.
      const there = poses.findIndex(({ q }) => q < 0.1) / last;
      run.timer = window.setTimeout(() => { this.root.style.pointerEvents = "none"; }, there * ms);
    }
    if (clac === null) return;
    // « Clac » : la platine cède un peu, et la lumière glisse sur la vitre.
    run.timer = window.setTimeout(buzz, clac);
    animations.push(scene.stage.animate(
      [{ transform: "none" }, { transform: "translateY(3.5px)", offset: 0.3 }, { transform: "none" }],
      { duration: 260, delay: clac, easing: "ease-out" },
    ));
    const light = document.createElement("i");
    light.className = "rvm-glint";
    scene.stage.querySelector(".rvm-deck-glass")?.append(light);
    run.light = light.animate(
      [{ transform: "translateX(-140%) skewX(-18deg)" }, { transform: "translateX(420%) skewX(-18deg)" }],
      { duration: 620, delay: clac + 60, easing: "cubic-bezier(.3,.1,.3,1)", fill: "both" },
    );
    after(run.light, () => light.remove());
  }

  /** Arrête tout là où c'en est, et dit à quelle vitesse ça allait. */
  private hold(): number {
    const { run } = this;
    if (!run) return 0;
    const { v, ...pose } = poseAt(run.poses, Number(run.animations[0].currentTime ?? 0));
    this.show(pose);
    this.halt();
    return v;
  }

  private halt() {
    this.run?.animations.forEach((a) => a.cancel());
    this.run?.light?.cancel();
    window.clearTimeout(this.run?.timer);
    this.run = null;
  }

  private show(pose: PlayerPose) {
    this.pose = pose;
    this.scene?.parts.forEach(({ el, look }) => Object.assign(el.style, look(pose)));
  }

  // ── Préparer, puis rendre ────────────────────────────────────────────────

  private ready(): boolean {
    return this.scene !== null || this.prepare();
  }

  private prepare(): boolean {
    const { root } = this;
    const all = <T extends Styled = HTMLElement>(mark: string) => [...root.querySelectorAll<T>(`[data-rvm-${mark}]`)];
    const bar = [...document.querySelectorAll<HTMLElement>("[data-rvm-mini]")].find((el) => el.offsetWidth > 0);
    const [[sky], [veil], [stage]] = [all("sky"), all("veil"), all("stage")];
    if (!bar || !sky || !veil || !stage) return false;
    this.events.moving();
    this.width = window.innerWidth;
    const screen = root.getBoundingClientRect();
    const flight = this.measureFlight(bar, screen);
    const middle = centerOf(stage.getBoundingClientRect());
    const decor = all<Styled>("decor").map((el) => {
      const box = el.getBoundingClientRect();
      return { el, opacity: Number(getComputedStyle(el).opacity), origin: `${middle.x - box.left}px ${middle.y - box.top}px` };
    });

    const parts: Part[] = [
      this.measureWindow(bar, screen),
      // D'abord verte comme la barre, puis claire.
      { el: sky, look: ({ q }) => ({ opacity: ramp(0, 0.1, q) }) },
      { el: veil, look: ({ q }) => ({ opacity: ramp(0, 0.1, q) * (1 - ramp(0.12, 0.6, q)) }) },
      ...decor.map(({ el, opacity }): Part => ({
        el,
        look: ({ q }) => {
          const t = ramp(0.3, 0.86, q);
          return { opacity: opacity * t, transform: `scale(${mix(0.93, 1, t)})` };
        },
      })),
      // Les textes et les commandes, l'un après l'autre.
      ...all("rise").map((el, i): Part => ({
        el,
        look: ({ q }) => {
          const t = ramp(0.36 + 0.045 * i, 0.78 + 0.03 * i, q);
          return { opacity: t, transform: `translateY(${26 * (1 - t)}px)` };
        },
      })),
    ];
    if (flight) {
      parts.push({ el: flight.el, look: flight.look });
      for (const el of all<Styled>("drawn")) parts.push({ el, look: ({ q }) => ({ opacity: ramp(0.06, 0.4, q) }) });
      for (const el of all("lift")) parts.push({ el, look: (pose) => ({ opacity: clamp(lifted(pose), 0, 1) }) });
    }

    // Tout est mesuré : on peut habiller.
    this.dress(root, { background: "none" });
    for (const { el } of parts) if (el !== root) this.dress(el, { willChange: "transform, opacity", backdropFilter: "none" });
    this.dress(stage, { position: "relative", zIndex: "3" }); // la cassette passe devant les textes
    for (const { el, origin } of decor) this.dress(el, { transformOrigin: origin });
    if (flight) {
      this.dress(flight.el, { transformOrigin: flight.origin });
      const slot = flight.el.closest<HTMLElement>("[data-rvm-slot]");
      if (slot) this.dress(slot, { overflow: "visible" });
      this.lent = flight.face;
      this.lent.style.visibility = "hidden";
    }
    const deck = flight !== null && decor.length > 0;
    if (!deck) this.pose = { ...this.pose, seat: 1 };
    this.scene = { parts, stage, deck };
    return true;
  }

  /**
   * La barre s'agrandit ; ses coins restent ronds en route et finissent droits comme
   * l'écran. Le navigateur montre cette découpe un peu après le reste : sans avance,
   * elle rognerait le haut de la cassette qui monte.
   */
  private measureWindow(bar: HTMLElement, screen: DOMRect): Part {
    const box = bar.getBoundingClientRect();
    const sides = [box.top - screen.top, screen.right - box.right, screen.bottom - box.bottom, box.left - screen.left];
    const radius = radiusOf(bar);
    return {
      el: this.root,
      ahead: 2,
      look: ({ q }) => {
        const inset = sides.map((side) => `${side * (1 - clamp(q, 0, 1))}px`).join(" ");
        return { clipPath: `inset(${inset} round ${mix(radius, 30, clamp(q, 0, 1)) * (1 - clamp((q - 0.8) / 0.2, 0, 1))}px)` };
      },
    };
  }

  /** De la pochette du mini-lecteur à celle de la cassette (ou à la grande) ; rien si elle n'est pas à l'écran. */
  private measureFlight(bar: HTMLElement, screen: DOMRect) {
    const face = bar.querySelector<HTMLElement>(".rvm-face");
    const el = this.root.querySelector<HTMLElement>("[data-rvm-flight]");
    const cover = [...(el?.querySelectorAll<HTMLElement>(".rvm-face") ?? [])].find((it) => !it.closest("[data-rvm-beside]"));
    if (!face || !el || !cover) return null;
    const to = cover.getBoundingClientRect();
    if (!inView(to, screen)) return null;
    if (pictureReady(face) && cover instanceof HTMLImageElement) holdPlace(cover, face);
    const start = face.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const [a, b] = [centerOf(start), centerOf(to)];
    const size = start.width / to.width;
    const look = (pose: PlayerPose): Look => {
      const q = clamp(pose.q, 0, 1);
      const move = `translate(${(a.x - b.x) * (1 - q)}px, ${(a.y - b.y) * (1 - q)}px)`;
      return { transform: `${move} scale(${mix(size, 1, q) * (1 + 0.085 * lifted(pose))})` };
    };
    return { el, face, look, origin: `${b.x - box.left}px ${b.y - box.top}px` };
  }

  private dress(el: Styled, style: Partial<CSSStyleDeclaration>) {
    if (!this.looks.has(el)) this.looks.set(el, el.getAttribute("style"));
    Object.assign(el.style, style);
  }

  private strike() {
    this.looks.forEach((style, el) => {
      if (style === null) el.removeAttribute("style");
      else el.setAttribute("style", style);
    });
    this.looks.clear();
    this.halt();
    if (this.lent) this.lent.style.visibility = "";
    this.lent = null;
    this.scene = null;
  }

  // ── Tirer vers le bas ────────────────────────────────────────────────────

  private get course(): number {
    return this.root.clientHeight * COURSE;
  }

  private touched = (e: TouchEvent) => {
    if (this.pulling) return;
    this.pull = null;
    if (e.touches.length !== 1 || this.goal !== 1 || still()) return;
    // Un réglage que l'on tient, ou une page défilée : ce geste n'est pas pour nous.
    for (let el = e.target as Element | null; el; el = el.parentElement) {
      if (el.matches("input") || el.scrollTop > 0) return;
      if (el === this.root) break;
    }
    const { clientX: x, clientY: y } = e.touches[0];
    this.pull = { x, y, at: e.timeStamp, pulled: 0, velocity: 0 };
  };

  private dragged = (e: TouchEvent) => {
    const { pull } = this;
    if (!pull) return;
    const { clientX: x, clientY: y } = e.touches[0];
    if (!this.pulling) {
      const down = y - pull.y;
      const aside = Math.abs(x - pull.x);
      if (Math.max(Math.abs(down), aside) < 7) return;
      if (down <= aside || !e.cancelable || !this.ready()) { this.pull = null; return; }
      this.pulling = true;
      this.hold();
      Object.assign(pull, { y, at: e.timeStamp, pulled: (1 - this.pose.q) * this.course });
    }
    e.preventDefault();
    const ms = Math.max(1, e.timeStamp - pull.at);
    pull.velocity = mix(pull.velocity, ((y - pull.y) / ms) * 1000, 0.5);
    pull.pulled = clamp(pull.pulled + y - pull.y, 0, this.course);
    pull.y = y;
    pull.at = e.timeStamp;
    const q = 1 - pull.pulled / this.course;
    this.show({ q, seat: this.scene?.deck ? pulledSeat(q) : 1 });
  };

  private released = (e: TouchEvent) => {
    const { pull } = this;
    this.pull = null;
    if (!pull || !this.pulling) return;
    this.pulling = false;
    const speed = e.timeStamp - pull.at > 80 ? 0 : pull.velocity; // arrêté avant de lâcher
    const v = -speed / this.course;
    if (e.type === "touchend" && (speed > FLICK || (this.pose.q < 0.74 && speed > -FLICK))) {
      this.thrown = v;
      this.events.leave();
    } else {
      this.play(v);
    }
  };

  /** Écran tourné ou fenêtre redimensionnée : les mesures ne valent plus rien. */
  private resized = () => {
    if (!this.scene || window.innerWidth === this.width) return;
    this.pull = null;
    this.pulling = false;
    if (this.goal === 1) this.rest();
    else this.gone();
  };
}

/** De combien la cassette est soulevée ; un peu moins que rien quand elle s'enfonce. */
const lifted = ({ q, seat }: PlayerPose) => (1 - seat) * ramp(0.2, 0.8, q);

/** À poser sur le lecteur agrandi ; `opened` et `closed` disent que c'est fait. */
export function usePlayerOpening(
  root: RefObject<HTMLElement | null>,
  { open, leave, moving, opened, closed }: Events & { open: boolean; closed: () => void },
) {
  const opening = useRef<PlayerOpening | null>(null);
  const opener = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!root.current) return;
    const it = new PlayerOpening(root.current, { leave, moving, opened });
    opening.current = it;
    return () => it.dispose();
  }, [leave, moving, opened, root]);
  useLayoutEffect(() => {
    const inside = !!root.current?.contains(document.activeElement);
    if (open) {
      if (!inside) opener.current = document.activeElement;
      opening.current?.open();
      return;
    }
    // Au clavier, la main revient au bouton qui l'avait ouvert.
    if (inside && opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
    opening.current?.close(closed);
  }, [closed, open, root]);
}
