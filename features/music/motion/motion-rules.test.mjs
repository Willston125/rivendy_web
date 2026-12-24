// Mouvements de Rivendy Musique — règles pures (réactions animées, 2026-12-23).
// node --test features/music/motion/motion-rules.test.mjs  (npm run check:music)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SPRINGS, coast, elapsed, hitDeparture, hitMoved, hitStartPlaces, jumpPath, mix, placeAt, playShape, playerPath, poseAt, pulledSeat, ramp, reelPace,
  resisted, settled, shiftCars, slideGoal, springPath, springStep, tapeRadii, wayOf,
} from "./motion-rules.ts";

test("ressort : part de 0, finit exactement à 1, en moins d'une seconde et demie", () => {
  for (const [name, spring] of Object.entries(SPRINGS)) {
    const { ms, at } = springPath(spring);
    assert.equal(at[0], 0, name);
    assert.equal(at.at(-1), 1, name);
    assert.ok(ms > 200 && ms < 1500, `${name} : ${ms} ms`);
    assert.ok(at.every((x) => x > -0.01 && x < 1.5), name);
  }
});

test("ressort : le rebond dépasse, la pochette d'une sortie à peine", () => {
  assert.ok(Math.max(...springPath(SPRINGS.bouncy).at) > 1.2);
  assert.ok(Math.max(...springPath(SPRINGS.releaseOpen).at) < 1.03);
});

test("ressort repris en route : il se pose, même avec des images perdues ou un doigt pressé", () => {
  for (const dt of [1 / 120, 1 / 60, 0.05, 0.2]) {
    for (const v of [0, -4, 6]) {
      let now = { x: 0.3, v };
      let n = 0;
      while (!settled(now, 1) && n < 400) { now = springStep(SPRINGS.player, now, 1, dt); n += 1; }
      assert.ok(n * dt < 1.2, `${dt} s par image, vitesse ${v} : ${n * dt} s`);
    }
  }
});

test("ressort lâché par le doigt : il part de là, à cette vitesse, et s'arrête en route sans à-coup", () => {
  const path = springPath(SPRINGS.rail, { x: 0.6, v: -4 }, 0);
  assert.equal(path.at[0], 0.6);
  assert.equal(path.at.at(-1), 0);
  assert.ok(path.ms < springPath(SPRINGS.rail, { x: 0.6, v: 4 }, 0).ms, "lancé vers l'arrivée, il y est plus tôt");
  assert.equal(placeAt(path, 0).x, 0.6);
  const { x, v } = placeAt(path, 100);
  assert.ok(Math.abs(x - path.at[6]) < 1e-9 && v < -1, `${x}, ${v} par seconde`);
  assert.equal(placeAt(path, 99999).x, 0);
});

test("mélange et rampe", () => {
  assert.equal(mix(10, 20, 0.5), 15);
  assert.equal(ramp(0.2, 0.6, 0.1), 0);
  assert.ok(Math.abs(ramp(0.2, 0.6, 0.4) - 0.5) < 1e-9);
  assert.equal(ramp(0.2, 0.6, 0.9), 1);
});

test("lecteur : la cassette s'enclenche une fois l'écran presque ouvert, et tout finit en place", () => {
  const { ms, poses, clac } = playerPath({ q: 0, seat: 0, v: 0 }, 1, true);
  assert.deepEqual([poses[0], poses.at(-1)], [{ q: 0, seat: 0 }, { q: 1, seat: 1 }]);
  assert.ok(ms > 400 && ms < 1000, `${ms} ms`);
  assert.ok(clac > 200 && clac < ms, `clac à ${clac} ms`);
  assert.ok(poses.every(({ q, seat }) => seat === 0 || q > 0.94));
});

test("lecteur : sans platine, rien ne s'enclenche ; refermé, tout revient à la barre", () => {
  const bare = playerPath({ q: 0, seat: 1, v: 0 }, 1, false);
  assert.ok(bare.clac === null && bare.poses.every(({ seat }) => seat === 1));
  const closing = playerPath({ q: 1, seat: 1, v: 0 }, 0, true);
  assert.deepEqual(closing.poses.at(-1), { q: 0, seat: 0 });
  assert.equal(closing.clac, null);
  assert.ok(playerPath({ q: 0.6, seat: 0, v: -4 }, 0, true).ms < playerPath({ q: 0.6, seat: 0, v: 0 }, 0, true).ms, "un doigt pressé referme plus vite");
});

test("lecteur repris en route : même place, même élan ; tiré, la cassette sort aussitôt", () => {
  const { ms, poses } = playerPath({ q: 0, seat: 0, v: 0 }, 1, true);
  const { q, seat, v } = poseAt(poses, 150);
  assert.deepEqual({ q, seat }, poses[9]);
  assert.ok(v > 0);
  assert.deepEqual(poseAt(poses, ms + 500), { q: 1, seat: 1, v: 0 });
  assert.deepEqual([pulledSeat(1), pulledSeat(0.88), pulledSeat(0.4)], [1, 0, 0]);
});

test("changer de titre : le sens suit la file, même quand elle recommence", () => {
  assert.deepEqual([wayOf(1, 2, 5), wayOf(1, 4, 5), wayOf(3, 2, 5)], [1, 1, -1]);
  assert.equal(wayOf(4, 0, 5), 1);
  assert.equal(wayOf(1, 0, 2), -1); // à deux titres, on ne peut pas savoir : en arrière
});

test("changer de titre : les cassettes se décalent, aucune n'est en double, les plus loin s'en vont", () => {
  const places = (cars) => cars.map(({ key, item, rank }) => `${key}${item}${rank}`).join(" ");
  let cars = [{ key: 0, item: "A", rank: 0 }, { key: 1, item: "B", rank: 1 }]; // B : amenée par le doigt
  cars = shiftCars(cars, { key: 1, item: "B" }, 1);
  assert.equal(places(cars), "0A-1 1B0");
  cars = shiftCars(shiftCars(cars, { key: 2, item: "C" }, 1), { key: 3, item: "D" }, 1);
  assert.equal(places(cars), "1B-2 2C-1 3D0");
  assert.equal(places(shiftCars(cars, { key: 4, item: "C" }, -1)), "1B-1 3D1 4C0");
});

test("changer de titre : ce que demande le doigt en lâchant", () => {
  assert.deepEqual([slideGoal(-0.35, 0), slideGoal(0.35, 0), slideGoal(-0.2, 0)], [1, -1, 0]);
  assert.equal(slideGoal(-0.08, -900), 1, "un coup de doigt suffit");
  assert.equal(slideGoal(-0.4, 900), 0, "il est revenu sur ses pas");
  assert.equal(slideGoal(0, 2000), 0);
});

test("au bout de la file, la cassette résiste : elle suit, de moins en moins, dans les deux sens", () => {
  const steps = [0, 0.1, 0.3, 0.6, 1].map(resisted);
  assert.ok(steps.every((x, i) => i === 0 || x > steps[i - 1]) && steps[4] < 0.2);
  assert.ok(steps[1] - steps[0] > (steps[4] - steps[3]) / 4 + 0.02);
  assert.equal(resisted(-0.5), -resisted(0.5));
});

test("lecture et pause : aux deux bouts, exactement les icônes du site", () => {
  assert.deepEqual(playShape(0), { halves: ["M7 5L13 8.5 13 15.5 7 19Z", "M13 8.5L19 12 19 12 13 15.5Z"], stroke: 6 });
  assert.deepEqual(playShape(1), { halves: ["M6 4L9 4 9 20 6 20Z", "M15 4L18 4 18 20 15 20Z"], stroke: 4 });
});

test("bobines : l'élan va jusqu'au bout, dans les deux sens, aussi vite sur un téléphone lent", () => {
  for (const [from, turning] of [[0, true], [1, false]]) {
    for (const images of [60, 15, 5]) {
      let speed = from;
      let ms = 0;
      while (speed !== (turning ? 1 : 0) && ms < 3000) { speed = coast(speed, turning, 1 / images); ms += 1000 / images; }
      assert.ok(ms > 600 && ms < 1500, `${images} images par seconde : ${ms} ms`);
    }
  }
});

test("temps entre deux images : compté en entier, et le début n'est jamais sauté", () => {
  assert.equal(elapsed(1000, 1070), 0.07);
  assert.equal(elapsed(0, 5000), 1 / 60); // première image, même si la page était occupée
  assert.equal(elapsed(1000, 999), 0.001);
  assert.equal(elapsed(1000, 600000), 1); // onglet caché, puis revu
});

test("bobines : la bande passe de gauche à droite, la plus pleine tourne moins vite", () => {
  assert.deepEqual(tapeRadii(0), { left: 25, right: 13 });
  assert.deepEqual(tapeRadii(1), { left: 13, right: 25 });
  assert.equal(reelPace(tapeRadii(0.5).left), 1);
  assert.ok(reelPace(25) < 1 && reelPace(13) > 1);
});

test("saut vers le mini-lecteur : du bon endroit, au bon endroit, par-dessus la ligne droite", () => {
  const path = jumpPath({ dx: 120, dy: -400, start: 2, radius: [12, 4] });
  assert.deepEqual(path[0], { x: 120, y: -400, scale: 2, corner: 6 });
  const { x, y, scale, corner } = path.at(-1);
  assert.ok(x === 0 && y === 0 && scale === 1 && corner === 4);
  assert.ok(path[12].y < -200 - 34);
});

const chart = (...previous) => previous.map((p, i) => ({ rank: i + 1, previous: p }));

test("Hit : un classement qui n'a pas bougé, ou tout neuf, ne joue rien", () => {
  assert.ok(!hitMoved(chart(1, 2, 3)));
  assert.ok(!hitMoved(chart(null, null)));
  assert.ok(!hitMoved([]));
  assert.ok(hitMoved(chart(2, 1)));
  assert.ok(hitMoved(chart(1, null)));
});

test("Hit : chaque titre part de sa place d'avant PARMI ceux affichés", () => {
  assert.deepEqual(hitStartPlaces(chart(4, 1, null, 2)), [2, 0, null, 1]);
  // Le 3e et le 7e de la semaine passée sont sortis : pas de trou.
  assert.deepEqual(hitStartPlaces(chart(8, 2, 5)), [2, 0, 1]);
  assert.deepEqual(hitStartPlaces(chart(null, null)), [null, null]);
});

test("Hit : ceux qui montent partent d'abord, les entrées en dernier", () => {
  const climbs = hitDeparture(3, 0);
  const yields = hitDeparture(0, 1);
  const enters = hitDeparture(null, 2);
  assert.ok(climbs < yields && yields < enters);
  assert.equal(hitDeparture(40, 30), hitDeparture(20, 10)); // un long classement n'attend pas
});
