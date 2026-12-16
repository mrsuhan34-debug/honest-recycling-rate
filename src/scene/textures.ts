import * as THREE from 'three';

/**
 * 100% procedural CanvasTexture generators for the architectural maquette
 * Materials Recovery Facility (MRF) scene. Zero external URLs.
 */

export interface ProceduralTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  sitePlanMap: THREE.CanvasTexture;
  corrugatedBump: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeConcreteTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Warm archival plaster-concrete base
  ctx.fillStyle = '#E4E1D8';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 2200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 2.2;
    const v = 216 + Math.floor((rand() - 0.5) * 24);
    ctx.fillStyle = `rgb(${v},${v - 2},${v - 9})`;
    ctx.fillRect(x, y, w, w);

    const bv = 128 + Math.floor((rand() - 0.5) * 44);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, w, w);
  }

  // Fine architectural expansion seams
  ctx.strokeStyle = 'rgba(28, 28, 26, 0.16)';
  ctx.lineWidth = 1.5;
  bCtx.strokeStyle = 'rgb(60, 60, 60)';
  bCtx.lineWidth = 1.5;
  for (const pos of [0, size / 2]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(pos, 0);
    bCtx.lineTo(pos, size);
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 6);
  bump.anisotropy = maxAnisotropy;

  return { map, bump };
}

/**
 * High-contrast architectural site-plan apron texture (44 x 28 world units)
 * with drafting grid ticks and crisp painted zone stencils.
 */
function makeSitePlanApronTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 652;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm drafting board concrete slab
  ctx.fillStyle = '#DFDCD3';
  ctx.fillRect(0, 0, w, h);

  // Subtle paper grain
  let seed = 7011;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 212 + Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Architectural drafting grid (every 2 world units)
  const pxPerUnitX = w / 44;
  const pxPerUnitZ = h / 28;
  ctx.strokeStyle = 'rgba(20, 20, 18, 0.08)';
  ctx.lineWidth = 1;
  for (let x = -22; x <= 22; x += 2) {
    const px = (x + 22) * pxPerUnitX;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }
  for (let z = -14; z <= 14; z += 2) {
    const pz = (z + 14) * pxPerUnitZ;
    ctx.beginPath();
    ctx.moveTo(0, pz);
    ctx.lineTo(w, pz);
    ctx.stroke();
  }

  // Crisp perimeter border line
  ctx.strokeStyle = 'rgba(20, 20, 18, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Helper to convert world (x, z) to canvas (px, py)
  const toCanvas = (wx: number, wz: number): [number, number] => [
    (wx + 22) * pxPerUnitX,
    (wz + 14) * pxPerUnitZ,
  ];

  // Phantom spur hatched danger zone
  const [spurX0, spurZ0] = toCanvas(5.5, -6.5);
  const [spurX1, spurZ1] = toCanvas(21.5, -2.7);
  ctx.save();
  ctx.strokeStyle = 'rgba(200, 40, 31, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(spurX0, spurZ0, spurX1 - spurX0, spurZ1 - spurZ0);
  ctx.restore();

  // Painted architectural floor stencils
  ctx.font = '700 17px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawLabel = (text: string, wx: number, wz: number, color: string) => {
    const [cx, cy] = toCanvas(wx, wz);
    ctx.fillStyle = color;
    ctx.fillText(text, cx, cy);
  };

  drawLabel('INBOUND SCALE ->', -12.5, 5.2, '#1B5E3A');
  drawLabel('OUTBOUND SCALE ->', 12.5, 5.2, '#222220');
  drawLabel('PHANTOM AUDIT SPUR ->', 13.8, -7.8, '#C8281F');
  drawLabel('RESIDUE / CONTAMINATION BAY', 0, 13.1, '#52524E');
  drawLabel('SITE PLAN · SCALE 1:250', -15.2, -12.2, 'rgba(17, 17, 17, 0.55)');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeCorrugatedBump(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  for (let x = 0; x < size; x++) {
    const rib = Math.sin((x / size) * Math.PI * 16) * 0.5 + 0.5;
    const v = Math.floor(90 + rib * 120);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte architectural charcoal graphite road surface
  ctx.fillStyle = '#3B3B38';
  ctx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 2800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 52 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgb(${v},${v},${v - 2})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp paper-white dashed centerline
  ctx.fillStyle = 'rgba(250, 249, 246, 0.72)';
  ctx.fillRect(0, size / 2 - 2.5, size * 0.42, 5);

  // Subtle curb edges
  ctx.fillStyle = 'rgba(250, 249, 246, 0.28)';
  ctx.fillRect(0, 6, size, 3);
  ctx.fillRect(0, size - 9, size, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(17, 17, 17, 0.46)');
  grad.addColorStop(0.55, 'rgba(17, 17, 17, 0.18)');
  grad.addColorStop(1, 'rgba(17, 17, 17, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const concrete = makeConcreteTextures(maxAnisotropy);
  const sitePlanMap = makeSitePlanApronTexture(maxAnisotropy);
  const corrugatedBump = makeCorrugatedBump(maxAnisotropy);
  const asphaltMap = makeAsphaltTexture(maxAnisotropy);
  const contactShadowMap = makeContactShadowTexture();

  return {
    concreteMap: concrete.map,
    concreteBump: concrete.bump,
    sitePlanMap,
    corrugatedBump,
    asphaltMap,
    contactShadowMap,
    dispose: () => {
      concrete.map.dispose();
      concrete.bump.dispose();
      sitePlanMap.dispose();
      corrugatedBump.dispose();
      asphaltMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
