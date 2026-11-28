import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FormCoach, bodyLine, kneeRatio } from '../js/form.js';
import { RepCounter, LM } from '../js/counter.js';
import { CATALOG } from '../js/exercises.js';

const rep = (low, high, ms, extra = {}) => ({ low, high, ms, downMs: ms * 0.6, partial: false, ...extra });
const feed = (coach, reps) => { for (const r of reps) coach.frame([], 1, { valid: false, angle: null, rep: r }); };

test('bilan : amplitude complète et rythme contrôlé → rien à corriger', () => {
  const c = new FormCoach(CATALOG.squat);
  feed(c, Array.from({ length: 6 }, () => rep(80, 172, 2600)));
  const r = c.report();
  assert.equal(r.verdict, 'good');
  assert.ok(r.items.every((i) => i.kind !== 'tip'));
});

test('bilan : squats trop hauts et trop rapides → conseils de profondeur et de rythme', () => {
  const c = new FormCoach(CATALOG.squat);
  feed(c, Array.from({ length: 6 }, () => rep(98, 172, 900)));
  const r = c.report();
  assert.equal(r.verdict, 'work');
  const text = r.items.filter((i) => i.kind === 'tip').map((i) => i.text).join(' ');
  assert.match(text, /parallèles/);
  assert.match(text, /Ralentis/);
});

test('bilan : répétitions incomplètes et fatigue en fin de série', () => {
  const c = new FormCoach(CATALOG.pushup);
  feed(c, [...Array.from({ length: 6 }, () => rep(20, 100, 2200)), ...Array.from({ length: 4 }, () => rep(48, 100, 2200)), rep(65, 100, 2000, { partial: true }), rep(66, 100, 2000, { partial: true }), rep(64, 100, 2000, { partial: true })]);
  const text = c.report().items.map((i) => i.text).join(' ');
  assert.match(text, /3 répétitions sur 13 incomplètes/);
  assert.match(text, /fin de série/);
});

test('bilan : moins de 3 répétitions → pas de jugement', () => {
  const c = new FormCoach(CATALOG.pushup);
  feed(c, [rep(20, 100, 2000)]);
  assert.equal(c.report().verdict, 'none');
});

test('mesures : corps de profil (hanches basses) et genoux qui rentrent de face', () => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const put = (i, x, y) => { lm[i] = { x, y, visibility: 0.9 }; };
  put(LM.leftShoulder, 0.2, 0.5); put(LM.leftHip, 0.5, 0.6); put(LM.leftAnkle, 0.85, 0.55);
  for (const i of [LM.rightShoulder, LM.rightHip, LM.rightAnkle]) lm[i] = { x: 0, y: 0, visibility: 0.1 };
  const line = bodyLine(lm);
  assert.ok(line.sag && line.angle < 165, JSON.stringify(line));

  const f = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const both = (l, r, dx, y) => { f[l] = { x: 0.5 - dx, y, visibility: 0.9 }; f[r] = { x: 0.5 + dx, y, visibility: 0.9 }; };
  both(LM.leftHip, LM.rightHip, 0.08, 0.5); both(LM.leftKnee, LM.rightKnee, 0.04, 0.65); both(LM.leftAnkle, LM.rightAnkle, 0.08, 0.8);
  assert.ok(kneeRatio(f) < 0.75);
});

test('bilan sur une vraie séance (pompes sur poignées, de face) : 5 bonnes répétitions', () => {
  const d = JSON.parse(readFileSync(new URL('./fixtures/pushup-poignees.json', import.meta.url)));
  const counter = new RepCounter('pushup');
  const coach = new FormCoach(CATALOG.pushup);
  const aspect = d.video.width / d.video.height;
  for (const f of d.frames) {
    const lm = f.lm && Array.from({ length: 33 }, (_, i) => (f.lm[i] ? { x: f.lm[i][0], y: f.lm[i][1], visibility: f.lm[i][2] } : { x: 0, y: 0, visibility: 0 }));
    coach.frame(lm, aspect, counter.update(lm, f.t, aspect));
  }
  const r = coach.report();
  assert.equal(r.detail, '5 bonnes répétitions sur 5');
  assert.notEqual(r.verdict, 'work');
});

test('bilan haltère : curl avec élan du buste → conseil de baisser la charge', () => {
  const c = new FormCoach(CATALOG.db_curl);
  c.startSet({ weight: 10 });
  feed(c, Array.from({ length: 6 }, () => rep(55, 165, 2400, { sway: 20, side: 'left' })));
  const r = c.report();
  assert.match(r.items.map((i) => i.text).join(' '), /élan/);
  const load = r.items.find((i) => i.kind === 'load');
  assert.equal(load.dir, 'down');
  assert.match(load.text, /~9 kg \(au lieu de 10 kg\)/);
});

const set = (msList, extra = {}) => msList.map((ms) => rep(80, 172, ms, extra));
const loadOf = (ex, reps, ctx) => {
  const c = new FormCoach(CATALOG[ex]);
  c.startSet(ctx);
  feed(c, reps);
  return c.report().items.find((i) => i.kind === 'load');
};

test('charge : longue série sans ralentissement → augmenter', () => {
  const l = loadOf('db_goblet', set(Array(16).fill(2600)), { weight: 12 });
  assert.equal(l.dir, 'up');
  assert.match(l.text, /~14,5 kg/);
});

test('charge : ralentissement net mais technique propre → bon poids', () => {
  const ms = Array.from({ length: 12 }, (_, i) => 2200 + i * 120); // dernières ~50 % plus lentes
  const l = loadOf('db_goblet', set(ms), { weight: 12 });
  assert.equal(l.dir, 'keep');
  assert.match(l.text, /Bon poids/);
});

test('charge : calé tôt, répétitions qui s\'effondrent → baisser', () => {
  const l = loadOf('db_goblet', set([2000, 2100, 3200, 4200, 4600]), { weight: 16, target: 12 });
  assert.equal(l.dir, 'down');
});

test('charge : une haltère, chaque bras jugé séparément', () => {
  const arm = (side, ms) => ms.map((m) => rep(55, 165, m, { side }));
  // 12 par bras, aucun ralentissement → augmenter de 1 kg (petit muscle).
  const l = loadOf('db_curl', [...arm('left', Array(12).fill(2400)), ...arm('right', Array(12).fill(2400))], { weight: 8, target: 24 });
  assert.equal(l.dir, 'up');
  assert.match(l.text, /12 répétitions par bras/);
  assert.match(l.text, /~9 kg/);
});
