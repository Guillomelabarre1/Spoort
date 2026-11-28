import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RepCounter, LM } from '../js/counter.js';
import { CATALOG } from '../js/exercises.js';

const rad = (d) => d * Math.PI / 180;

/**
 * Debout, buste vertical. Pour chaque bras : angle du coude (180 = tendu) et position du bras
 * ('down' : coude sous l'épaule, 'up' : coude à hauteur d'épaule, avant-bras vers le haut pour le développé).
 */
function standing(arms) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const set = (i, x, y) => { lm[i] = { x, y, visibility: 0.9 }; };
  set(LM.nose, 0.5, 0.15);
  for (const [side, sx] of [['left', 0.42], ['right', 0.58]]) {
    const dir = side === 'left' ? -1 : 1;
    const S = side === 'left' ? { sh: LM.leftShoulder, el: LM.leftElbow, wr: LM.leftWrist, hip: LM.leftHip, knee: LM.leftKnee, ank: LM.leftAnkle }
      : { sh: LM.rightShoulder, el: LM.rightElbow, wr: LM.rightWrist, hip: LM.rightHip, knee: LM.rightKnee, ank: LM.rightAnkle };
    set(S.sh, sx, 0.3); set(S.hip, sx, 0.55); set(S.knee, sx, 0.72); set(S.ank, sx, 0.9);
    const { angle, pose } = arms[side];
    if (pose === 'press') {
      // Coude sur le côté à hauteur d'épaule ; angle du coude mesuré entre l'épaule (vers l'intérieur)
      // et le poignet, qui tourne vers le haut : 90° = avant-bras vertical, 170° = bras presque tendu.
      const ex = sx + dir * 0.12, ey = 0.32;
      set(S.el, ex, ey);
      const t = rad(angle);
      set(S.wr, ex - dir * 0.12 * Math.cos(t), ey - 0.12 * Math.sin(t));
    } else {
      // Bras le long du corps, coude sous l'épaule ; avant-bras qui remonte vers l'avant (curl).
      set(S.el, sx, 0.45);
      const t = rad(180 - angle);
      set(S.wr, sx + 0.12 * Math.sin(t), 0.45 + 0.12 * Math.cos(t));
    }
  }
  return lm;
}

const play = (counter, frames) => {
  frames.forEach((lm, i) => counter.update(lm, i * 50));
  return counter;
};
const hold = (n, f) => Array.from({ length: n }, f);
const sweep = (from, to, n) => Array.from({ length: n }, (_, i) => from + (to - from) * (i / (n - 1)));

test('curl : un bras travaille, l\'autre reste tendu → seules ses répétitions comptent', () => {
  const c = new RepCounter('db_curl', { smoothing: 0 });
  const frames = [];
  const at = (a) => standing({ left: { angle: a }, right: { angle: 175 } });
  frames.push(...hold(10, () => at(170)));
  for (let r = 0; r < 4; r++) for (const a of [...sweep(170, 45, 12), ...sweep(45, 170, 12)]) frames.push(at(a));
  frames.push(...hold(10, () => at(170)));
  play(c, frames);
  assert.equal(c.reps, 4);
  assert.equal(c.partials, 0);
});

test('curl : demi-répétitions comptées comme incomplètes', () => {
  const c = new RepCounter('db_curl', { smoothing: 0 });
  const at = (a) => standing({ left: { angle: a }, right: { angle: 175 } });
  const frames = [...hold(10, () => at(170))];
  for (let r = 0; r < 3; r++) for (const a of [...sweep(170, 95, 10), ...sweep(95, 170, 10)]) frames.push(at(a));
  play(c, frames);
  assert.equal(c.reps, 0);
  assert.equal(c.partials, 3);
});

test('développé épaules : un bras pousse ; le bras qui pend le long du corps n\'arme rien', () => {
  const c = new RepCounter('db_press', { smoothing: 0 });
  const at = (a, rest = 175) => standing({ left: { angle: a, pose: 'press' }, right: { angle: rest } });
  const frames = [...hold(10, () => at(70))];
  for (let r = 0; r < 3; r++) for (const a of [...sweep(70, 170, 12), ...sweep(170, 70, 12)]) frames.push(at(a));
  // L'autre bras fait un curl (haltère qui remonte vers l'épaule) : pas un développé.
  for (const a of [...sweep(175, 50, 12), ...sweep(50, 175, 12)]) frames.push(at(70, a));
  play(c, frames);
  assert.equal(c.reps, 3);
});

test('catalogue haltère : catégorie, charge et détecteurs valides', () => {
  const list = Object.values(CATALOG).filter((e) => e.category === 'dumbbell');
  assert.ok(list.length >= 10);
  for (const ex of list) {
    assert.ok(ex.weighted, ex.id);
    const d = ex.detector;
    if (d.type === 'angle') assert.ok(d.extended > d.partial && d.partial > d.flexed, ex.id);
  }
});
