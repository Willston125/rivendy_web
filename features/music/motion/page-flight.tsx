"use client";

import { Component, type RefObject } from "react";
import { markReturning } from "../music-return";
import { after, centerOf, flyingCover, holdPlace, inView, pictureReady, radiusOf, spring, still } from "./motion";
import { SPRINGS, mix, ramp, springPath, type Spring } from "./motion-rules";

/**
 * 🎬 Réaction « Ouvrir une sortie » (validée le 2026-12-23) : la pochette touchée
 * grandit jusqu'à sa place en haut de la page de la sortie, le texte la suit ;
 * au retour, elle refait le chemin à l'envers, et la page d'avant se rouvre à
 * l'endroit où on l'avait laissée.
 *
 * Les pages se signalent seulement : `data-rvm-cover` (id de la sortie) sur la
 * pochette d'une carte, `data-rvm-landing` sur la page de la sortie,
 * `data-rvm-follow` sur ce qui suit la pochette (textes, boutons, liste).
 *
 * Une classe, car il faut lire la page JUSTE AVANT que React la remplace
 * (`getSnapshotBeforeUpdate`) : aucun hook ne le fait.
 */

type Props = {
  /** Adresse de la page affichée. */
  page: string;
  /** Le panneau qui défile. */
  center: RefObject<HTMLElement | null>;
};

type Picture = { img: HTMLImageElement; rect: DOMRect; radius: number };

/** Ce que l'on quitte. */
type Leaving = {
  nodes: Element[];
  top: number;
  /** Rangées que l'on avait fait défiler. */
  rows: Array<[HTMLElement, number]>;
  /** Carte → page (« open »), ou page → carte (« back »). */
  flight: { way: "open" | "back"; id: string; picture: Picture } | null;
};

const GIVE_UP_MS = 12_000;

export class PageFlight extends Component<Props, object, Leaving | null> {
  private touched: { id: string; cover: HTMLImageElement; press: Animation | null } | null = null;
  private giveUp = 0;
  private back = false;
  /** Revenu en glissant depuis le bord : le navigateur a déjà montré la page d'avant, on ne rejoue rien. */
  private seen = false;
  private stop: (() => void) | null = null;
  private readonly places = new Map<string, { top: number; rows: Array<[string, number]> }>();

  componentDidMount() {
    this.props.center.current?.addEventListener("click", this.onClick, true);
    window.addEventListener("popstate", this.onPopState);
  }

  componentWillUnmount() {
    this.props.center.current?.removeEventListener("click", this.onClick, true);
    window.removeEventListener("popstate", this.onPopState);
    this.release();
    this.stop?.();
    markReturning(false);
  }

  private onClick = (e: MouseEvent) => {
    this.release();
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || still()) return;
    const link = e.target instanceof Element ? e.target.closest("a") : null;
    const id = link && link.pathname !== this.props.page ? releaseIdOf(link.pathname) : null;
    const cover = link && id ? coverNear(link, id) : null;
    if (!id || !cover) return;
    // La page vient du serveur : la carte s'enfonce tout de suite, et attend.
    const press = cover.parentElement?.animate([{ transform: "none" }, { transform: "scale(0.96)" }],
      { duration: 140, easing: "ease-out", fill: "forwards" }) ?? null;
    this.touched = { id, cover, press };
    this.giveUp = window.setTimeout(this.release, GIVE_UP_MS);
  };

  private onPopState = (e: PopStateEvent) => {
    const target = window.location.pathname;
    if (target === this.props.page) return; // un filtre ou une recherche : même page
    this.release();
    this.back = true;
    this.seen = e.hasUAVisualTransition ?? "GestureEvent" in window; // un Safari qui ne le dit pas : dans le doute, rien
    markReturning(true);
  };

  /** La page n'est pas venue, ou l'on a touché autre chose : la carte remonte. */
  private release = () => {
    window.clearTimeout(this.giveUp);
    const press = this.touched?.press;
    this.touched = null;
    if (!press) return;
    press.reverse();
    after(press, () => press.cancel());
  };

  getSnapshotBeforeUpdate(prev: Props): Leaving | null {
    const center = this.props.center.current;
    if (prev.page === this.props.page || !center) return null;
    this.stop?.();
    const top = center.scrollTop;
    const rows = [...center.querySelectorAll<HTMLElement>(".no-scrollbar[aria-label]")]
      .filter((row) => row.scrollLeft > 0).map((row): [HTMLElement, number] => [row, row.scrollLeft]);
    this.places.set(prev.page, { top, rows: rows.map(([row, left]) => [row.getAttribute("aria-label") ?? "", left]) });
    return {
      nodes: [...center.children].filter((n) => n.tagName !== "FOOTER"), top, rows,
      flight: still() || this.seen ? null : this.flightFrom(center),
    };
  }

  private flightFrom(center: HTMLElement): Leaving["flight"] {
    const port = center.getBoundingClientRect();
    const picture = (img: Element | null | undefined): Picture | null => {
      if (!pictureReady(img)) return null;
      const rect = img.getBoundingClientRect();
      return inView(rect, port) ? { img, rect, radius: radiusOf(img) } : null;
    };
    if (!this.back) {
      const open = picture(this.touched?.cover);
      return open && this.touched ? { way: "open", id: this.touched.id, picture: open } : null;
    }
    const landing = center.querySelector("[data-rvm-landing]");
    const leaving = picture(landing?.querySelector("header img"));
    if (landing && leaving) return { way: "back", id: landing.getAttribute("data-rvm-landing") ?? "", picture: leaving };
    // « Suivant » du navigateur : comme si l'on touchait la carte.
    const id = releaseIdOf(this.props.page);
    const open = id ? coversOf(center, id).map(picture).find((p) => p !== null) : null;
    return id && open ? { way: "open", id, picture: open } : null;
  }

  componentDidUpdate(prev: Props, _state: object, leaving: Leaving | null) {
    const center = this.props.center.current;
    if (prev.page === this.props.page || !center) return;
    window.clearTimeout(this.giveUp);
    const place = this.back ? this.places.get(this.props.page) : undefined;
    this.touched = null;
    this.back = this.seen = false;
    markReturning(false);

    // Chaque page s'ouvre en haut du panneau (la fenêtre, elle, ne bouge pas) ; au
    // retour, là où on l'avait laissée.
    for (const [label, left] of place?.rows ?? []) {
      const row = center.querySelector(`.no-scrollbar[aria-label="${CSS.escape(label)}"]`);
      if (row) row.scrollLeft = left;
    }
    center.scrollTop = place?.top ?? 0;

    if (!leaving?.flight) return;
    const { way, id, picture } = leaving.flight;
    this.stop = way === "open" ? openRelease(center, leaving, id, picture) : closeRelease(center, leaving, id, picture);
  }

  render() {
    return null;
  }
}

const releaseIdOf = (path: string) => /^\/music\/album\/([^/]+)$/.exec(path)?.[1] ?? null;

const coversOf = (root: Element, id: string) => [...root.querySelectorAll(`[data-rvm-cover="${CSS.escape(id)}"]`)];

/** La pochette de la carte : dans le lien touché, ou juste à côté (tuile : le lien est sur le titre). */
function coverNear(link: Element, id: string): HTMLImageElement | null {
  let near: Element | null = link;
  for (let i = 0; near && i < 3; i++, near = near.parentElement) {
    const cover = coversOf(near, id)[0];
    if (cover) return pictureReady(cover) ? cover : null;
  }
  return null;
}

/**
 * De `from` à sa place naturelle `to`, en gardant l'arrondi juste malgré l'échelle. Deux
 * animations : le vol, que le navigateur joue seul même quand la page est occupée (celle
 * qui arrive l'est), et les coins, qui l'en empêcheraient.
 */
function travel(el: Element, s: Spring, from: Picture, to: DOMRect, radius: number): [flight: Animation, corners: Animation] {
  const a = centerOf(from.rect);
  const b = centerOf(to);
  const scale = (q: number) => mix(from.rect.width / to.width, 1, q);
  return [
    spring(el, s, (q) => ({ transform: `translate(${mix(a.x - b.x, 0, q)}px, ${mix(a.y - b.y, 0, q)}px) scale(${scale(q)})` })),
    spring(el, s, (q) => ({ borderRadius: `${Math.max(0, mix(from.radius, radius, q)) / scale(q)}px` })),
  ];
}

/** La pochette quitte sa carte et devient celle de la page. */
function openRelease(center: HTMLElement, leaving: Leaving, id: string, from: Picture): (() => void) | null {
  const landing = center.querySelector<HTMLElement>("[data-rvm-landing]");
  const cover = landing?.querySelector<HTMLImageElement>("header img");
  if (!landing || !cover || landing.getAttribute("data-rvm-landing") !== id) return null;

  holdPlace(cover, from.img);
  from.img.style.visibility = "hidden"; // dans la page qui s'efface

  const s = SPRINGS.releaseOpen;
  const to = cover.getBoundingClientRect();
  const [flight, corners] = travel(cover, s, from, to, radiusOf(cover));
  cover.setAttribute("data-rvm-above", "");
  const groups = followers(landing, center.getBoundingClientRect().bottom);
  // Grand écran : le titre est À CÔTÉ de la pochette, qui passe dessus en arrivant ; il attend.
  const first = groups[0]?.[0].getBoundingClientRect().left >= to.right ? 0.5 : 0.26;
  const others = [
    corners,
    dissolve(center, leaving, s, (q) => 1 - ramp(0.02, 0.46, q)),
    ...groups.flatMap((group, i) => {
      const start = Math.min(first + 0.04 * i, 0.62);
      return group.map((el) => {
        const full = Number(getComputedStyle(el).opacity);
        return spring(el, s, (q) => {
          const t = ramp(start, start + 0.37, q);
          return { opacity: t * full, transform: `translateY(${(1 - t) * 20}px)` };
        });
      });
    }),
  ];
  return ending(flight, others, () => cover.removeAttribute("data-rvm-above"));
}

/** Ce qui suit la pochette, dans l'ordre : les textes, les boutons (ensemble), puis les lignes à l'écran. */
function followers(landing: HTMLElement, bottom: number): Element[][] {
  const [texts, buttons, content] = [...landing.querySelectorAll("[data-rvm-follow]")].map((el) => [...el.children]);
  const rows = (content ?? []).flatMap((el) => (el.querySelector("ol") ? [...el.querySelectorAll(":scope > div, ol > li")] : [el]));
  return [...(texts ?? []).map((el) => [el]), buttons ?? [], ...rows.map((el) => [el])]
    .filter((group) => group.length > 0 && group[0].getBoundingClientRect().top < bottom);
}

/** Retour : la pochette quitte la page et reprend sa place dans la carte, si elle est à l'écran. */
function closeRelease(center: HTMLElement, leaving: Leaving, id: string, from: Picture): (() => void) | null {
  const port = center.getBoundingClientRect();
  const card = coversOf(center, id).find((el): el is HTMLImageElement =>
    el instanceof HTMLImageElement && inView(el.getBoundingClientRect(), port));
  if (!card) return null;

  const to = card.getBoundingClientRect();
  const bird = flyingCover(from.img, { left: to.left - port.left, top: to.top - port.top + center.scrollTop, size: to.width },
    "rvm-flying shadow-2xl shadow-rvm-deep/40");
  center.append(bird);
  card.style.visibility = "hidden";
  from.img.style.visibility = "hidden";

  const s = SPRINGS.releaseBack;
  const [flight, corners] = travel(bird, s, from, to, radiusOf(card));
  return ending(flight, [corners, dissolve(center, leaving, s, (q) => 1 - ramp(0.03, 0.65, q))], () => {
    bird.remove();
    card.style.visibility = "";
  });
}

/** La page que l'on quitte reste dessous le temps de s'effacer : React l'a retirée, on la remontre inerte. */
function dissolve(center: HTMLElement, leaving: Leaving, s: Spring, shown: (q: number) => number): Animation {
  const sheet = document.createElement("div");
  sheet.style.top = `${-leaving.top}px`;
  sheet.append(...leaving.nodes.filter((n) => !n.isConnected));
  const ghost = document.createElement("div");
  ghost.className = "rvm-leaving";
  ghost.inert = true;
  Object.assign(ghost.style, { top: `${center.scrollTop}px`, height: `${center.clientHeight}px` });
  ghost.append(sheet);
  center.append(ghost);
  for (const [row, left] of leaving.rows) row.scrollLeft = left;

  const { at, ms } = springPath(s);
  const last = at.findIndex((q) => shown(q) <= 0);
  const fade = ghost.animate(at.slice(0, last + 1).map((q) => ({ opacity: shown(q) })), (ms * last) / (at.length - 1));
  after(fade, () => ghost.remove());
  return fade;
}

/** Fin du vol, ou page suivante demandée avant : tout est à sa place. */
function ending(flight: Animation, others: Animation[], tidy: () => void): () => void {
  after(flight, tidy);
  return () => [flight, ...others].forEach((a) => a.cancel());
}
