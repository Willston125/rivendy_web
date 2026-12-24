import {
  useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent, type ReactNode,
} from "react";
import { skipNextIndex, thumbUrl } from "../music-logic";
import type { PlayerContext, QueueItem } from "../player/music-player-provider";
import { buzz, reducedMotion, still } from "./motion";
import { SPRINGS, clamp, mix, placeAt, resisted, shiftCars, slideGoal, springPath, wayOf, type Car, type Way } from "./motion-rules";

/**
 * ⏭️ Réaction « Changer de titre » (validée le 2026-12-23, sur téléphone) : les
 * cassettes sont côte à côte. On fait glisser celle du titre en cours : elle part de
 * ce côté et la suivante arrive de l'autre ; les flèches suivent le même sens. Le
 * titre écrit dessous glisse avec elle.
 *
 * Les voisines n'existent que le temps d'un mouvement. La lecture n'attend rien.
 */

/** Apparence d'une cassette (ou de son titre) à la place `x` : 0 au milieu, 1 juste à droite. */
export type RailLook = (x: number) => { transform: string; opacity?: number };

/** Entre deux cassettes, en pixels. */
const GAP = 30;

export const besideLook: RailLook = (x) => ({ transform: `translateX(calc(${100 * x}% + ${GAP * x}px))` });
/** Sans vitre pour les cacher, les voisines s'effacent en s'éloignant. */
export const fadingLook: RailLook = (x) => ({ ...besideLook(x), opacity: clamp(1 - Math.abs(x), 0, 1) });
const titleLook: RailLook = (x) => ({ transform: `translateX(${56 * x}%)`, opacity: clamp(1 - 1.6 * Math.abs(x), 0, 1) });

type Host = {
  /** Le titre d'à côté ; `null` s'il n'y en a pas, ou si « Précédent » reprendrait celui-ci au début. */
  beside: (way: Way) => QueueItem | null;
  skip: (way: Way, velocity: number) => void;
};

type Place = { el: HTMLElement; key: number; look: RailLook; animation: Animation | null };
type Finger = { id: number; x: number; y: number; at: number; speed: number; sliding: boolean; pulled: number; span: number };

export class CassetteRail {
  private cars: ReadonlyArray<Car<QueueItem>>;
  private keys = 0;
  /** Place du titre en cours dans la file d'attente. */
  private index: number;
  private host: Host | null = null;
  /** Le lecteur est ouvert, tout y est à sa place : les cassettes peuvent glisser. */
  private free = false;
  private readonly watchers = new Set<() => void>();
  private readonly places = new Set<Place>();
  /** De combien toute la file est décalée : revient toujours à 0. */
  private offset = 0;
  private path: { ms: number; at: number[] } | null = null;
  private timer = 0;
  private asked: { id: string; way: Way; velocity: number } | null = null;
  private finger: Finger | null = null;
  /** Le doigt vient de glisser : ce n'était pas un toucher sur le lien qu'il a rencontré. */
  private slid = false;

  constructor(item: QueueItem, index: number) {
    this.cars = [{ key: 0, item, rank: 0 }];
    this.index = index;
  }

  join(host: Host) {
    this.host = host;
  }

  /** Le lecteur va s'ouvrir ou se fermer : chaque chose à sa place, sans voisine. */
  lock = () => {
    this.free = false;
    this.settle();
  };

  unlock = () => {
    this.free = true;
  };

  // ── Ce qui est à l'écran ─────────────────────────────────────────────────

  watch = (on: () => void) => {
    this.watchers.add(on);
    return () => { this.watchers.delete(on); };
  };

  read = () => this.cars;

  place(el: HTMLElement, key: number, look: RailLook): () => void {
    const place: Place = { el, key, look, animation: null };
    this.places.add(place);
    this.pose(place);
    return () => {
      place.animation?.cancel();
      this.places.delete(place);
    };
  }

  private change(cars: ReadonlyArray<Car<QueueItem>>) {
    this.cars = cars;
    this.watchers.forEach((on) => on());
  }

  private get current(): Car<QueueItem> {
    return this.cars.find((c) => c.rank === 0)!;
  }

  // ── Changer de titre ─────────────────────────────────────────────────────

  /** Une flèche ou le doigt vient de demander ce titre, dans ce sens. */
  ask(item: QueueItem, way: Way, velocity: number) {
    this.asked = { id: item.track.id, way, velocity };
  }

  /** `item` est le titre en cours, à la place `index` d'une file de `length`. */
  show(item: QueueItem, index: number, length: number) {
    const { id } = item.track;
    const asked = this.asked?.id === id ? this.asked : null;
    const way = asked?.way ?? wayOf(this.index, index, length);
    this.asked = null;
    this.index = index;
    if (item === this.current.item) return;
    if (id === this.current.item.track.id || !this.free || still()) {
      this.settle();
      this.change([{ ...this.current, item }]);
      return;
    }
    // Le doigt a peut-être déjà fait venir cette cassette : c'est la même qui continue.
    const known = this.cars.find((c) => c.rank === way && c.item.track.id === id);
    const speed = this.hold();
    this.finger = null;
    this.offset = clamp(this.offset + way, -1.9, 1.9);
    this.cars = shiftCars(this.cars, { key: known?.key ?? ++this.keys, item }, way);
    this.launch(asked?.velocity || speed);
    this.change(this.cars);
  }

  /** Tout de suite à sa place. */
  private settle = () => {
    window.clearTimeout(this.timer);
    this.finger = null;
    this.path = null;
    this.offset = 0;
    this.places.forEach((place) => this.pose(place));
    if (this.cars.length > 1) this.change([this.current]);
  };

  // ── Le mouvement ─────────────────────────────────────────────────────────

  /** Lâchée : elle rejoint le milieu. */
  private launch(velocity: number) {
    if (reducedMotion()) return this.settle();
    this.path = springPath(SPRINGS.rail, { x: this.offset, v: velocity }, 0);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(this.settle, this.path.ms + 60);
    this.places.forEach((place) => this.pose(place));
  }

  /** Arrêtée là où elle en est ; dit à quelle vitesse elle allait. */
  private hold(): number {
    if (!this.path) return 0;
    window.clearTimeout(this.timer);
    const { x, v } = placeAt(this.path, Math.max(0, ...[...this.places].map((p) => Number(p.animation?.currentTime ?? 0))));
    this.path = null;
    this.offset = x;
    this.places.forEach((place) => this.pose(place));
    return v;
  }

  private pose(place: Place) {
    const { el, key, look, animation } = place;
    animation?.cancel();
    place.animation = null;
    const car = this.cars.find((c) => c.key === key);
    if (!car) return; // elle s'en va avec le prochain affichage
    const x = car.rank + this.offset;
    if (this.path) {
      const { at, ms } = this.path;
      place.animation = el.animate(at.map((offset) => look(car.rank + offset)), { duration: ms, fill: "both" });
    }
    Object.assign(el.style, x === 0 && !this.path ? { transform: "", opacity: "" } : look(x));
  }

  // ── Le doigt ─────────────────────────────────────────────────────────────

  /**
   * À poser en `ref`, avec les `handlers` et `touch-pan-y`, sur ce que l'on peut faire
   * glisser. Le glissement est retenu ici : sinon Chrome croit qu'une page continue sur
   * sa lancée, et avale le toucher suivant (« Pause » juste après ne ferait rien).
   */
  readonly grip = (zone: HTMLElement | null) => {
    const keep = (e: TouchEvent) => { if (this.slid && e.cancelable) e.preventDefault(); };
    zone?.addEventListener("touchmove", keep, { passive: false });
    return () => zone?.removeEventListener("touchmove", keep);
  };

  readonly handlers = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (this.finger?.sliding) return; // un deuxième doigt ne change rien
      this.slid = false;
      this.finger = null;
      if (e.pointerType === "mouse" || !e.isPrimary || !this.free) return;
      this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, speed: 0, sliding: false, pulled: 0, span: 1 };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const { finger } = this;
      if (finger?.id !== e.pointerId) return;
      const dx = e.clientX - finger.x;
      if (!finger.sliding) {
        const dy = Math.abs(e.clientY - finger.y);
        if (Math.max(Math.abs(dx), dy) < 7) return;
        if (Math.abs(dx) < dy) { this.finger = null; return; } // vers le haut ou le bas : ce geste n'est pas pour nous
        e.currentTarget.setPointerCapture(e.pointerId);
        this.slid = finger.sliding = true;
        this.hold();
        // Largeur d'une cassette, même si le doigt glisse sur le titre : elle le suit exactement.
        const width = [...this.places].find(({ look }) => look !== titleLook)?.el.offsetWidth ?? e.currentTarget.clientWidth;
        Object.assign(finger, { x: e.clientX, at: e.timeStamp, pulled: this.offset, span: width + GAP });
        return;
      }
      finger.speed = mix(finger.speed, (dx / Math.max(1, e.timeStamp - finger.at)) * 1000, 0.5);
      finger.pulled = clamp(finger.pulled + dx / finger.span, -1, 1);
      finger.x = e.clientX;
      finger.at = e.timeStamp;
      this.offset = this.bring(finger.pulled < 0 ? 1 : -1) ? finger.pulled : resisted(finger.pulled);
      this.places.forEach((place) => this.pose(place));
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => this.release(e),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => this.release(e),
    onClickCapture: (e: ReactMouseEvent<HTMLElement>) => {
      if (!this.slid) return;
      this.slid = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  private release(e: ReactPointerEvent<HTMLElement>) {
    const { finger } = this;
    if (finger?.id !== e.pointerId) return;
    this.finger = null;
    if (!finger.sliding) return;
    const speed = e.timeStamp - finger.at > 80 ? 0 : finger.speed; // arrêté avant de lâcher
    const way = e.type === "pointerup" ? slideGoal(finger.pulled, speed) : 0;
    const velocity = this.cars.some((c) => c.rank === way && way !== 0) ? speed / finger.span : 0;
    this.launch(velocity);
    if (way !== 0) this.host?.skip(way, velocity);
  }

  /** Fait venir la cassette de ce côté, si la file en a une. */
  private bring(way: Way): boolean {
    if (this.cars.some((c) => c.rank === way)) return true;
    const item = this.host?.beside(way);
    if (item) this.change([...this.cars, { key: ++this.keys, item, rank: way }]);
    return !!item;
  }
}

/** La file à l'écran : chaque cassette garde son état d'un bout à l'autre du mouvement. À poser dans un cadre `relative`. */
export function RailView({ rail, look, children }: {
  rail: CassetteRail; look: RailLook; children: (item: QueueItem, current: boolean) => ReactNode;
}) {
  const cars = useSyncExternalStore(rail.watch, rail.read, rail.read);
  return cars.map((car) => (
    <RailPlace key={car.key} rail={rail} car={car} look={look}>{children(car.item, car.rank === 0)}</RailPlace>
  ));
}

function RailPlace({ rail, car, look, children }: { rail: CassetteRail; car: Car<QueueItem>; look: RailLook; children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (place.current ? rail.place(place.current, car.key, look) : undefined), [car.key, look, rail]);
  const beside = car.rank !== 0;
  return (
    <div ref={place} inert={beside} data-rvm-beside={beside ? "" : undefined} className={beside ? "absolute inset-x-0 top-0" : undefined}>
      {children}
    </div>
  );
}

/** Le titre écrit sous la cassette, qui glisse avec elle. S'il passe d'une ligne à deux, il pousse le reste sans à-coup. */
export function RailTitles({ rail, className, children }: { rail: CassetteRail; className?: string; children: (item: QueueItem) => ReactNode }) {
  const zone = useRef<HTMLDivElement>(null);
  const before = useRef(0);
  const cars = useSyncExternalStore(rail.watch, rail.read, rail.read);
  const current = cars.find((c) => c.rank === 0)?.key;
  useLayoutEffect(() => rail.grip(zone.current), [rail]);
  useLayoutEffect(() => rail.watch(() => { before.current = zone.current?.offsetHeight ?? 0; }), [rail]);
  useLayoutEffect(() => {
    const el = zone.current;
    if (!el || !before.current || still()) return;
    el.getAnimations().forEach((a) => a.cancel());
    const [from, to] = [before.current, el.offsetHeight];
    if (from !== to) el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 240, easing: "cubic-bezier(.22,.61,.36,1)" });
  }, [current]);
  return (
    <div ref={zone} className={className} {...rail.handlers}>
      <RailView rail={rail} look={titleLook}>{children}</RailView>
    </div>
  );
}

/**
 * À poser dans le lecteur agrandi : la file à montrer, et `skip` pour les flèches.
 * `cover` : taille des pochettes sur téléphone, pour préparer celles d'à côté.
 */
export function useCassetteRail(item: QueueItem, player: PlayerContext, cover: 320 | 720 | null) {
  const { beside, index, loading, next, previous, queue, repeat } = player;
  const [rail] = useState(() => new CassetteRail(item, index));
  useLayoutEffect(() => rail.show(item, index, queue.length), [index, item, queue.length, rail]);

  const after = skipNextIndex(index, queue.length, repeat);
  const skip = useCallback((way: Way, velocity = 0) => {
    if (way === 1 && after === null) return;
    const to = beside(way);
    if (to) rail.ask(to, way, velocity);
    buzz();
    if (way === 1) next();
    else previous();
  }, [after, beside, next, previous, rail]);
  useLayoutEffect(() => rail.join({ beside, skip }), [beside, rail, skip]);

  // Les pochettes d'à côté, prêtes avant que le doigt les fasse venir. Le son du titre en cours passe d'abord.
  const ready = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    if (!cover || loading) return;
    ready.current = [queue[index - 1], after === null ? undefined : queue[after]].flatMap((near) => {
      const src = thumbUrl(near?.release.cover_url, cover);
      if (!src) return [];
      const img = new Image();
      img.src = src;
      return [img];
    });
  }, [after, cover, index, loading, queue]);

  return { rail, skip };
}
