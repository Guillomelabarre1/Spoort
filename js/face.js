// Visage du mannequin : à partir d'une photo de face, on repère yeux, nez et oreilles avec le
// modèle de pose déjà embarqué (aucun envoi à un service externe), puis on recadre un carré
// centré sur le visage (256 px, JPEG). La photo d'origine ne quitte pas le téléphone.

const LM = { nose: 0, leftEye: 2, rightEye: 5, leftEar: 7, rightEar: 8, mouthL: 9, mouthR: 10 };

let landmarker = null;

async function getImageLandmarker() {
  if (landmarker) return landmarker;
  const mp = await import('../vendor/vision_bundle.mjs');
  const fileset = await mp.FilesetResolver.forVisionTasks(new URL('../vendor/wasm', import.meta.url).href);
  const create = (delegate) => mp.PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: new URL('../vendor/pose_landmarker_full.task', import.meta.url).href, delegate },
    runningMode: 'IMAGE',
    numPoses: 1,
    minPoseDetectionConfidence: 0.3,
    minPosePresenceConfidence: 0.3,
  });
  try { landmarker = await create('GPU'); } catch { landmarker = await create('CPU'); }
  return landmarker;
}

/**
 * Cadre du visage (en pixels) à partir des points de pose : { cx, cy, side }, ou null.
 * Exporté pour les tests.
 */
export function faceBox(lm, width, height) {
  const ok = (i) => lm[i] && (lm[i].visibility ?? 1) > 0.3;
  if (![LM.nose, LM.leftEye, LM.rightEye].every(ok)) return null;
  const px = (i) => ({ x: lm[i].x * width, y: lm[i].y * height });
  const le = px(LM.leftEye), re = px(LM.rightEye), nose = px(LM.nose);
  const eyeDist = Math.hypot(le.x - re.x, le.y - re.y);
  // Largeur du visage : d'une oreille à l'autre, sinon ~2,4 × l'écart des yeux.
  const earDist = ok(LM.leftEar) && ok(LM.rightEar) ? Math.hypot(px(LM.leftEar).x - px(LM.rightEar).x, px(LM.leftEar).y - px(LM.rightEar).y) : 0;
  const faceW = Math.max(earDist, eyeDist * 2.4);
  if (faceW < 20) return null; // visage minuscule sur la photo
  const eyesY = (le.y + re.y) / 2;
  const side = faceW * 1.3;
  // Les yeux sont à ~40 % du haut du cadre (front et cheveux au-dessus, menton en bas).
  return { cx: (le.x + re.x + nose.x) / 3, cy: eyesY + side * 0.1, side };
}

/** Photo choisie → { face: dataURL JPEG 256 px, detected } (detected = false : recadrage au centre). */
export async function faceFromPhoto(file, size = 256) {
  if (!file?.type.startsWith('image/')) throw new Error('Ce fichier n\'est pas une image.');
  const bitmap = await createImageBitmap(file);
  let box = null;
  try {
    // Le modèle travaille sur une image réduite (plus rapide, et suffisant pour le visage).
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const small = document.createElement('canvas');
    small.width = Math.round(bitmap.width * scale);
    small.height = Math.round(bitmap.height * scale);
    small.getContext('2d').drawImage(bitmap, 0, 0, small.width, small.height);
    const result = (await getImageLandmarker()).detect(small);
    const lm = result.landmarks?.[0];
    if (lm) box = faceBox(lm, bitmap.width, bitmap.height);
  } catch (err) {
    console.warn('Détection du visage impossible', err);
  }
  const fallbackSide = Math.min(bitmap.width, bitmap.height) * 0.6;
  const { cx, cy, side } = box ?? { cx: bitmap.width / 2, cy: bitmap.height * 0.42, side: fallbackSide };

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bitmap, cx - side / 2, cy - side / 2, side, side, 0, 0, size, size);
  bitmap.close?.();
  return { face: canvas.toDataURL('image/jpeg', 0.85), detected: !!box };
}
