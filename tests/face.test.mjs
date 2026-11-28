import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceBox } from '../js/face.js';

const pts = (map) => Array.from({ length: 33 }, (_, i) => (map[i] ? { x: map[i][0], y: map[i][1], visibility: 0.9 } : { x: 0, y: 0, visibility: 0 }));

test('visage : cadre centré sur les yeux, largeur d\'une oreille à l\'autre', () => {
  // Photo 1000 × 1000, yeux à y = 0,4, oreilles écartées de 260 px.
  const lm = pts({ 0: [0.5, 0.45], 2: [0.45, 0.4], 5: [0.55, 0.4], 7: [0.37, 0.42], 8: [0.63, 0.42] });
  const b = faceBox(lm, 1000, 1000);
  assert.equal(Math.round(b.side), 338);
  assert.ok(Math.abs(b.cx - 500) < 1);
  assert.equal(Math.round(b.cy), 434); // yeux à 40 % du haut du cadre
});

test('visage : sans oreilles visibles, on se base sur l\'écart des yeux ; rien si le visage manque', () => {
  const b = faceBox(pts({ 0: [0.5, 0.45], 2: [0.45, 0.4], 5: [0.55, 0.4] }), 1000, 1000);
  assert.equal(Math.round(b.side), 312); // 100 px × 2,4 × 1,3
  assert.equal(faceBox(pts({ 0: [0.5, 0.45] }), 1000, 1000), null);
});
