import { after, buzz, spring, still } from "./motion";
import { SPRINGS } from "./motion-rules";

/**
 * 🎬 Réaction « J'aime » (validée le 2026-12-23) : le cœur bondit, se remplit et
 * laisse partir quelques notes, avec une courte vibration là où le téléphone le
 * permet. Retiré des favoris, il se vide sans fête.
 */

/** Où va chaque note (en points), sa rotation (en degrés), sa taille et sa couleur. */
const NOTES = [
  [-34, -70, -22, 17, "--rvm-ink-accent"],
  [6, -92, 12, 22, "--rvm-sun"],
  [40, -64, 26, 15, "--rvm-deep-2"],
  [-14, -52, -8, 13, "--rvm-sun"],
  [26, -38, 18, 12, "--rvm-ink-accent"],
] as const;
/** Le liseré citron la garde lisible sur le lecteur vert ; il ne se voit pas sur le fond clair. */
const NOTE = `<path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"
  stroke="var(--rvm-accent)" stroke-width="1.5" paint-order="stroke"/>`;

export function beatHeart(button: HTMLElement, liked: boolean) {
  if (liked) buzz();
  const heart = button.querySelector("svg");
  if (!heart || still()) return;
  // Lecteur agrandi : le rond vert bondit avec le cœur.
  const face = button.parentElement?.classList.contains("rvm-deep") ? button.parentElement : button;

  const box = heart.getBoundingClientRect();
  const size = Math.max(0.85, box.width / 26); // réglé sur le cœur de 26 px de l'app
  const stage = document.createElement("div");
  stage.className = "rvm-burst";
  stage.setAttribute("aria-hidden", "true");
  Object.assign(stage.style, {
    left: `${box.left + box.width / 2}px`, top: `${box.top + box.height / 2}px`, scale: String(size), color: getComputedStyle(button).color,
  });
  // Le cœur d'avant s'efface pendant que l'autre arrive.
  const old = heart.cloneNode(true) as SVGElement;
  old.style.scale = String(1 / size);
  stage.append(old);
  document.body.append(stage);

  if (!liked) {
    spring(face, SPRINGS.quick, (q) => ({ transform: `scale(${0.9 + 0.1 * q})` }));
    heart.animate([{ opacity: 0 }, { opacity: 1 }], 160);
    after(old.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.4)" }], { duration: 160, easing: "ease-out" }), () => stage.remove());
    return;
  }

  old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: "forwards" });
  spring(face, SPRINGS.bouncy, (q) => ({ transform: `scale(${0.8 + 0.2 * q})` }));
  spring(heart, SPRINGS.bouncy, (q) => ({ transform: `scale(${0.1 + 0.9 * q})` }));
  // Sa couleur tout de suite, sans le fondu de survol du bouton.
  spring(heart, SPRINGS.bouncy, () => ({ color: "var(--rvm-ink-accent)" }));

  const ring = stage.appendChild(document.createElement("i"));
  ring.style.color = getComputedStyle(face.parentElement ?? face).getPropertyValue("--rvm-ink-accent"); // citron sur le lecteur vert
  ring.animate([{ transform: `scale(${44 / 92})`, opacity: 0.9 }, { transform: "none", opacity: 0 }],
    { duration: 460, easing: "cubic-bezier(.1,.7,.3,1)", fill: "forwards" });

  NOTES.forEach(([x, y, turn, px, color], i) => {
    stage.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" width="${px}" height="${px}" fill="var(${color})">${NOTE}</svg>`);
    const flight = (stage.lastElementChild as SVGElement).animate([
      { opacity: 0, transform: "translateY(-8px) scale(0.2)" },
      { opacity: 1, transform: `translate(${x * 0.55}px, ${y * 0.6}px) rotate(${-0.6 * turn}deg) scale(1.08)`, offset: 0.38 },
      { opacity: 0, transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(0.86)` },
    ], { duration: 620 + 45 * i, delay: 40 + 28 * i, easing: "cubic-bezier(.16,.7,.4,1)", fill: "both" });
    if (i === NOTES.length - 1) after(flight, () => stage.remove());
  });
}
