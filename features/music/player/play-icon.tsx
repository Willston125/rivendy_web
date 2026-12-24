"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LiveSpring, still } from "../motion/motion";
import { SPRINGS, playShape } from "../motion/motion-rules";

/**
 * 🎬 Réaction « Lecture et pause » (validée le 2026-12-23) : le triangle se fend
 * et devient deux barres, ou l'inverse. Au repos, ce sont les icônes habituelles.
 * Le son, lui, s'arrête et repart tout de suite : l'icône ne fait que le montrer.
 */
export function PlayPauseIcon({ playing, className }: { playing: boolean; className?: string }) {
  const icon = useRef<SVGSVGElement>(null);
  const shape = useRef<LiveSpring | null>(null);
  // La forme de départ seulement : ensuite, le ressort la dessine.
  const [first] = useState(() => ({ ...playShape(playing ? 1 : 0), nudge: nudge(playing ? 1 : 0) }));
  useLayoutEffect(() => {
    const svg = icon.current;
    if (!svg) return;
    const end = playing ? 1 : 0;
    const spring = (shape.current ??= new LiveSpring(end, SPRINGS.playIcon, (q) => draw(svg, q)));
    if (spring.value !== end || spring.target !== end) {
      if (still()) spring.set(end);
      else spring.to(end);
    }
    return () => spring.stop();
  }, [playing]);
  return (
    <svg ref={icon} viewBox="0 0 24 24" className={className} style={{ translate: first.nudge }} fill="currentColor" stroke="currentColor"
      strokeWidth={first.stroke} strokeLinejoin="round" aria-hidden focusable="false">
      <path d={first.halves[0]} />
      <path d={first.halves[1]} />
    </svg>
  );
}

/** Un triangle centré paraît trop à gauche : il est décalé d'un point. */
const nudge = (q: number) => `${1 - q}px`;

function draw(svg: SVGSVGElement, q: number) {
  const { halves, stroke } = playShape(q);
  svg.setAttribute("stroke-width", String(stroke));
  svg.style.translate = nudge(q);
  svg.querySelectorAll("path").forEach((half, i) => half.setAttribute("d", halves[i]));
}

/** L'anneau d'attente : il tourne autour du bouton tant que le son n'est pas là (site.css, `.rvm-wait-ring`). */
export function WaitRing({ waiting }: { waiting: boolean }) {
  const [shown, setShown] = useState(waiting);
  if (waiting && !shown) setShown(true);
  useEffect(() => {
    if (waiting) return;
    const gone = window.setTimeout(() => setShown(false), 200); // le temps de s'effacer
    return () => window.clearTimeout(gone);
  }, [waiting]);
  if (!shown) return null;
  return (
    <svg viewBox="0 0 48 48" className="rvm-wait-ring" data-leaving={waiting ? undefined : ""} aria-hidden focusable="false">
      <circle cx="24" cy="24" r="22.4" pathLength={100} />
    </svg>
  );
}
