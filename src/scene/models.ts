import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

/**
 * Architectural maquette / engineering CAD diorama models for the municipal
 * Materials Recovery Facility (MRF), weighbridges, trucks, commodity trailers,
 * residue conveyor, and forensic phantom/duplicate ghost trailers.
 */

export interface SharedMaterials {
  concrete: THREE.MeshStandardMaterial;
  siteApron: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  steelWall: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  skylightGlass: THREE.MeshPhysicalMaterial;
  ochreAccent: THREE.MeshStandardMaterial;
  forestCab: THREE.MeshStandardMaterial;
  charcoalCab: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  residueMat: THREE.MeshStandardMaterial;
  baleMaterials: THREE.MeshStandardMaterial[];
  phantomShell: THREE.MeshStandardMaterial;
  phantomWire: THREE.MeshBasicMaterial;
  duplicateShell: THREE.MeshStandardMaterial;
  edgeInk: THREE.LineBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  terrainMat: THREE.MeshStandardMaterial;
  fenceSteel: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createSharedMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): SharedMaterials {
  const concrete = new THREE.MeshStandardMaterial({
    color: 0xe6e3da,
    map: textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.028,
    roughness: 0.9,
    metalness: 0.02,
  });

  const siteApron = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sitePlanMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const asphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Architectural matte warm plaster-metal panels
  const steelWall = new THREE.MeshStandardMaterial({
    color: 0xf0ede6,
    bumpMap: textures.corrugatedBump,
    bumpScale: 0.036,
    roughness: 0.68,
    metalness: 0.14,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x222220,
    roughness: 0.5,
    metalness: 0.55,
  });

  const roofMetal = new THREE.MeshStandardMaterial({
    color: 0x5c5a54,
    bumpMap: textures.corrugatedBump,
    bumpScale: 0.025,
    roughness: 0.58,
    metalness: 0.36,
  });

  const skylightGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd6e6f0,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.5 : 0.64,
    clearcoat: 0.85,
    depthWrite: false,
  });

  const ochreAccent = new THREE.MeshStandardMaterial({
    color: 0xa65e00,
    roughness: 0.46,
    metalness: 0.14,
  });

  const forestCab = new THREE.MeshStandardMaterial({
    color: 0x1b5e3a,
    roughness: 0.38,
    metalness: 0.18,
  });

  const charcoalCab = new THREE.MeshStandardMaterial({
    color: 0x2d2c29,
    roughness: 0.42,
    metalness: 0.25,
  });

  const chrome = new THREE.MeshStandardMaterial({
    color: 0xedeae2,
    roughness: 0.22,
    metalness: 0.84,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x161614,
    roughness: 0.92,
    metalness: 0.04,
  });

  const headlight = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.08,
  });

  const residueMat = new THREE.MeshStandardMaterial({
    color: 0x615d56,
    roughness: 0.94,
    metalness: 0.02,
  });

  // Architectural commodity bales: Kraft OCC, Newsprint, Forest Glass, Cobalt PET, Aluminum
  const baleMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xa66a38, roughness: 0.88, metalness: 0.02 }),
    new THREE.MeshStandardMaterial({ color: 0x9b968d, roughness: 0.85, metalness: 0.03 }),
    new THREE.MeshStandardMaterial({ color: 0x276749, roughness: 0.45, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.46, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ color: 0xc8c5bc, roughness: 0.32, metalness: 0.72 }),
  ];

  // Editorial vermilion phantom trailers
  const phantomShell = new THREE.MeshStandardMaterial({
    color: 0xc8281f,
    emissive: 0x9b1c15,
    emissiveIntensity: 0.32,
    roughness: 0.32,
    metalness: 0.12,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });

  const phantomWire = new THREE.MeshBasicMaterial({
    color: 0xc8281f,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  });

  // Ochre duplicate-ticket ghost overlay
  const duplicateShell = new THREE.MeshStandardMaterial({
    color: 0xa65e00,
    emissive: 0x854d0e,
    emissiveIntensity: 0.3,
    roughness: 0.34,
    metalness: 0.14,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });

  // Crisp architectural ink contour edges for maquette definition
  const edgeInk = new THREE.LineBasicMaterial({
    color: 0x181816,
    transparent: true,
    opacity: 0.28,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });

  // Warm drafting-table architectural terrain
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xe4e1d7,
    roughness: 0.96,
    metalness: 0.0,
  });

  const fenceSteel = new THREE.MeshStandardMaterial({
    color: 0x57554e,
    roughness: 0.55,
    metalness: 0.5,
  });

  const all: THREE.Material[] = [
    concrete,
    siteApron,
    asphalt,
    steelWall,
    darkSteel,
    roofMetal,
    skylightGlass,
    ochreAccent,
    forestCab,
    charcoalCab,
    chrome,
    rubber,
    headlight,
    residueMat,
    ...baleMaterials,
    phantomShell,
    phantomWire,
    duplicateShell,
    edgeInk,
    contactShadow,
    terrainMat,
    fenceSteel,
  ];

  return {
    concrete,
    siteApron,
    asphalt,
    steelWall,
    darkSteel,
    roofMetal,
    skylightGlass,
    ochreAccent,
    forestCab,
    charcoalCab,
    chrome,
    rubber,
    headlight,
    residueMat,
    baleMaterials,
    phantomShell,
    phantomWire,
    duplicateShell,
    edgeInk,
    contactShadow,
    terrainMat,
    fenceSteel,
    dispose: () => all.forEach((m) => m.dispose()),
  };
}

function addArchitecturalEdges(mesh: THREE.Mesh, edgeMat: THREE.LineBasicMaterial): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
  const lines = new THREE.LineSegments(edges, edgeMat);
  mesh.add(lines);
}

function addContactShadow(
  parent: THREE.Group,
  mats: SharedMaterials,
  rx: number,
  rz: number
): void {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mats.contactShadow);
  disc.rotation.x = -Math.PI / 2;
  disc.scale.set(rx, rz, 1);
  disc.position.y = 0.025;
  parent.add(disc);
}

/**
 * 11-part Composite Materials Recovery Facility (MRF) Building + Weighbridges + Cyclone Tower
 */
export function createMrfFacilityGroup(mats: SharedMaterials): {
  group: THREE.Group;
  cycloneRotor: THREE.Object3D;
  residueHeap: THREE.Mesh;
} {
  const group = new THREE.Group();

  // 1. Concrete Foundation Plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.36, 9.4), mats.concrete);
  plinth.position.y = 0.18;
  plinth.receiveShadow = true;
  addArchitecturalEdges(plinth, mats.edgeInk);
  group.add(plinth);

  // 2. Main Sorting Hall Architectural Enclosure
  const hall = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.6, 8.6), mats.steelWall);
  hall.position.y = 2.66;
  hall.castShadow = true;
  hall.receiveShadow = true;
  addArchitecturalEdges(hall, mats.edgeInk);
  group.add(hall);

  // 3. Structural Vertical Steel Columns (flush under sloped eaves)
  const colGeo = new THREE.BoxGeometry(0.28, 4.45, 0.28);
  for (const x of [-5.42, -1.8, 1.8, 5.42]) {
    for (const z of [-4.32, 4.32]) {
      const col = new THREE.Mesh(colGeo, mats.darkSteel);
      col.position.set(x, 2.52, z);
      col.castShadow = true;
      group.add(col);
    }
  }

  // 4. Translucent Clerestory Skylight Band
  const skylight = new THREE.Mesh(new THREE.BoxGeometry(10.92, 0.72, 8.72), mats.skylightGlass);
  skylight.position.y = 4.55;
  skylight.renderOrder = 3;
  group.add(skylight);

  // 5. Pitched Standing-Seam Roof (2 sloped planes + ridge cap)
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.2, 4.85), mats.roofMetal);
  roofLeft.position.set(0, 5.45, -2.25);
  roofLeft.rotation.x = -0.18;
  roofLeft.castShadow = true;
  addArchitecturalEdges(roofLeft, mats.edgeInk);
  group.add(roofLeft);

  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.2, 4.85), mats.roofMetal);
  roofRight.position.set(0, 5.45, 2.25);
  roofRight.rotation.x = 0.18;
  roofRight.castShadow = true;
  addArchitecturalEdges(roofRight, mats.edgeInk);
  group.add(roofRight);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(11.7, 0.26, 0.45), mats.darkSteel);
  ridge.position.set(0, 5.9, 0);
  group.add(ridge);

  // 6. Framed Inbound & Outbound Tipping Bays
  for (const side of [-1, 1]) {
    const xFace = side * 5.42;
    const bayRecess = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 3.8), mats.rubber);
    bayRecess.position.set(xFace, 1.9, 0);
    group.add(bayRecess);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 4.3), mats.ochreAccent);
    lintel.position.set(xFace + side * 0.08, 3.55, 0);
    group.add(lintel);

    for (const zJamb of [-2.05, 2.05]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.3, 0.28), mats.darkSteel);
      jamb.position.set(xFace + side * 0.06, 1.95, zJamb);
      group.add(jamb);
    }
  }

  // 7. Side Cyclone Dust & Fiber Separator (LatheGeometry cone + exhaust stack)
  const cycloneGroup = new THREE.Group();
  cycloneGroup.position.set(-2.6, 0, -5.6);

  const lathePoints = [
    new THREE.Vector2(0.15, 0.0),
    new THREE.Vector2(0.95, 1.6),
    new THREE.Vector2(0.95, 3.1),
    new THREE.Vector2(0.45, 3.5),
    new THREE.Vector2(0.45, 4.8),
  ];
  const cycloneBody = new THREE.Mesh(
    new THREE.LatheGeometry(lathePoints, 20),
    mats.roofMetal
  );
  cycloneBody.position.y = 1.6;
  cycloneBody.castShadow = true;
  cycloneGroup.add(cycloneBody);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8), mats.darkSteel);
    leg.position.set(Math.cos(angle) * 0.78, 1.6, Math.sin(angle) * 0.78);
    cycloneGroup.add(leg);
  }

  const ductCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.2, 0.4),
    new THREE.Vector3(0, 4.6, 1.1),
    new THREE.Vector3(0, 4.0, 1.6),
  ]);
  const duct = new THREE.Mesh(
    new THREE.TubeGeometry(ductCurve, 12, 0.28, 10, false),
    mats.darkSteel
  );
  cycloneGroup.add(duct);

  const cycloneRotor = new THREE.Group();
  cycloneRotor.position.set(0, 6.42, 0);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 14), mats.ochreAccent);
  cycloneRotor.add(cap);
  for (let b = 0; b < 4; b++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.1), mats.chrome);
    fin.rotation.y = (b * Math.PI) / 4;
    fin.position.y = -0.14;
    cycloneRotor.add(fin);
  }
  cycloneGroup.add(cycloneRotor);
  group.add(cycloneGroup);

  // 8. Inbound & Outbound Weighbridge Scales + Scale House Booths
  for (const [xPos, accent] of [
    [-10.2, mats.forestCab],
    [10.2, mats.charcoalCab],
  ] as const) {
    const scaleDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 3.1), mats.darkSteel);
    scaleDeck.position.set(xPos, 0.08, 0);
    scaleDeck.receiveShadow = true;
    group.add(scaleDeck);

    for (const zCurb of [-1.52, 1.52]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 0.14), mats.ochreAccent);
      curb.position.set(xPos, 0.16, zCurb);
      group.add(curb);
    }

    const booth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 1.8), accent);
    booth.position.set(xPos, 1.1, 2.95);
    booth.castShadow = true;
    addArchitecturalEdges(booth, mats.edgeInk);
    group.add(booth);

    const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.86), mats.skylightGlass);
    boothGlass.position.set(xPos, 1.55, 2.95);
    group.add(boothGlass);

    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 2.1), mats.darkSteel);
    boothRoof.position.set(xPos, 2.26, 2.95);
    group.add(boothRoof);
  }

  // 9. Angled Residue Conveyor + Roll-Off Landfill Transfer Bin
  const convGroup = new THREE.Group();
  convGroup.position.set(0, 0, 4.3);

  const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 5.2), mats.darkSteel);
  beltFrame.position.set(0, 2.2, 2.4);
  beltFrame.rotation.x = 0.26;
  beltFrame.castShadow = true;
  convGroup.add(beltFrame);

  for (const xStrut of [-0.55, 0.55]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8), mats.ochreAccent);
    strut.position.set(xStrut, 1.3, 3.6);
    convGroup.add(strut);
  }

  const binFloor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 4.2), mats.charcoalCab);
  binFloor.position.set(0, 0.12, 5.9);
  binFloor.receiveShadow = true;
  convGroup.add(binFloor);

  for (const xWall of [-1.52, 1.52]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 4.2), mats.charcoalCab);
    sideWall.position.set(xWall, 0.8, 5.9);
    sideWall.castShadow = true;
    addArchitecturalEdges(sideWall, mats.edgeInk);
    convGroup.add(sideWall);
  }
  for (const zWall of [3.88, 7.92]) {
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 0.16), mats.charcoalCab);
    endWall.position.set(0, 0.8, zWall);
    endWall.castShadow = true;
    addArchitecturalEdges(endWall, mats.edgeInk);
    convGroup.add(endWall);
  }

  const residueHeap = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.1, 3.75), mats.residueMat);
  residueHeap.position.set(0, 0.95, 5.9);
  convGroup.add(residueHeap);

  group.add(convGroup);

  return { group, cycloneRotor, residueHeap };
}

/**
 * 9-part Composite Inbound Municipal Collection Truck (pivoted at y=0)
 */
export function createInboundTruckGroup(mats: SharedMaterials): THREE.Group {
  const truck = new THREE.Group();

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 1.5), mats.darkSteel);
  chassis.position.set(0, 0.52, 0);
  chassis.castShadow = true;
  truck.add(chassis);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.45, 1.62), mats.forestCab);
  cab.position.set(1.52, 1.32, 0);
  cab.castShadow = true;
  addArchitecturalEdges(cab, mats.edgeInk);
  truck.add(cab);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 1.44), mats.skylightGlass);
  glass.position.set(2.16, 1.55, 0);
  truck.add(glass);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 1.68), mats.chrome);
  bumper.position.set(2.24, 0.62, 0);
  truck.add(bumper);

  for (const zLight of [-0.56, 0.56]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.24), mats.headlight);
    hl.position.set(2.22, 0.95, zLight);
    truck.add(hl);
  }

  const hopper = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.72, 1.72), mats.steelWall);
  hopper.position.set(-0.68, 1.48, 0);
  hopper.castShadow = true;
  addArchitecturalEdges(hopper, mats.edgeInk);
  truck.add(hopper);

  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 1.64), mats.ochreAccent);
  tailgate.position.set(-2.18, 1.34, 0);
  tailgate.rotation.z = -0.22;
  tailgate.castShadow = true;
  truck.add(tailgate);

  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14);
  tireGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10);
  hubGeo.rotateX(Math.PI / 2);

  for (const wx of [1.45, -0.85, -1.75]) {
    for (const wz of [-0.82, 0.82]) {
      const tire = new THREE.Mesh(tireGeo, mats.rubber);
      tire.position.set(wx, 0.42, wz);
      truck.add(tire);
      const hub = new THREE.Mesh(hubGeo, mats.chrome);
      hub.position.set(wx, 0.42, wz);
      truck.add(hub);
    }
  }

  addContactShadow(truck, mats, 2.75, 1.25);
  return truck;
}

/**
 * 9-part Composite Outbound Commodity Semi-Trailer (Honest, Phantom Ghost, or Duplicate Ghost)
 */
export function createOutboundTrailerGroup(
  mats: SharedMaterials,
  mode: 'honest' | 'phantom' | 'duplicate',
  baleVariant = 0
): THREE.Group {
  const rig = new THREE.Group();
  const isGhost = mode !== 'honest';
  const bodyMat =
    mode === 'phantom'
      ? mats.phantomShell
      : mode === 'duplicate'
      ? mats.duplicateShell
      : mats.charcoalCab;
  const bedMat = isGhost ? bodyMat : mats.darkSteel;

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.65, 1.68), bodyMat);
  cab.position.set(2.15, 1.38, 0);
  cab.castShadow = !isGhost;
  if (!isGhost) addArchitecturalEdges(cab, mats.edgeInk);
  rig.add(cab);

  if (mode === 'phantom') {
    const wireCab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.68, 1.71), mats.phantomWire);
    wireCab.position.copy(cab.position);
    rig.add(wireCab);
  }

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.56, 1.46),
    isGhost ? bodyMat : mats.skylightGlass
  );
  windshield.position.set(2.84, 1.62, 0);
  rig.add(windshield);

  const flatbed = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.24, 1.76), bedMat);
  flatbed.position.set(-0.78, 0.72, 0);
  flatbed.castShadow = !isGhost;
  rig.add(flatbed);

  const baleMat = isGhost
    ? bodyMat
    : mats.baleMaterials[baleVariant % mats.baleMaterials.length];
  const baleGeo = new THREE.BoxGeometry(1.12, 0.76, 1.56);
  for (let b = 0; b < 3; b++) {
    const baleBottom = new THREE.Mesh(baleGeo, baleMat);
    baleBottom.position.set(-2.05 + b * 1.24, 1.24, 0);
    baleBottom.castShadow = !isGhost;
    rig.add(baleBottom);

    const baleTop = new THREE.Mesh(baleGeo, baleMat);
    baleTop.position.set(-2.05 + b * 1.24, 2.02, 0);
    baleTop.castShadow = !isGhost;
    rig.add(baleTop);

    if (mode === 'phantom') {
      const wireBale = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.56, 1.59), mats.phantomWire);
      wireBale.position.set(-2.05 + b * 1.24, 1.63, 0);
      rig.add(wireBale);
    }
  }

  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12);
  tireGeo.rotateX(Math.PI / 2);
  const wheelMat = isGhost ? bodyMat : mats.rubber;
  for (const wx of [2.2, 1.2, -1.7, -2.5]) {
    for (const wz of [-0.84, 0.84]) {
      const tire = new THREE.Mesh(tireGeo, wheelMat);
      tire.position.set(wx, 0.42, wz);
      rig.add(tire);
    }
  }

  if (!isGhost) {
    addContactShadow(rig, mats, 3.2, 1.3);
  }
  return rig;
}

/**
 * Architectural drafting-board yard, site-plan concrete slab, perimeter fence,
 * and muted architectural scale-model trees.
 */
export function createOutdoorYardEnvironment(mats: SharedMaterials): THREE.Group {
  const env = new THREE.Group();

  // Warm matte drafting table horizon
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mats.terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = -0.02;
  terrain.receiveShadow = true;
  env.add(terrain);

  // Architectural site-plan concrete apron (44 x 28)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(44, 0.04, 28), mats.siteApron);
  apron.position.y = 0.0;
  apron.receiveShadow = true;
  env.add(apron);

  // Main horizontal haul road (inbound west -> MRF -> outbound east)
  const road = new THREE.Mesh(new THREE.BoxGeometry(68, 0.04, 5.2), mats.asphalt);
  road.position.set(0, 0.024, 0);
  road.receiveShadow = true;
  env.add(road);

  // Secondary parallel phantom audit spur lane
  const spurRoad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.03, 3.2), mats.asphalt);
  spurRoad.position.set(16, 0.022, -4.6);
  spurRoad.receiveShadow = true;
  env.add(spurRoad);

  // Perimeter fence posts (InstancedMesh)
  const postGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.75, 6);
  const postPositions: [number, number][] = [];
  for (let x = -22; x <= 22; x += 4) {
    postPositions.push([x, -14]);
    postPositions.push([x, 14]);
  }
  for (let z = -10; z <= 10; z += 4) {
    if (Math.abs(z) > 3.5) {
      postPositions.push([-22, z]);
      postPositions.push([22, z]);
    }
  }
  const postsMesh = new THREE.InstancedMesh(postGeo, mats.fenceSteel, postPositions.length);
  const dummy = new THREE.Object3D();
  postPositions.forEach(([x, z], idx) => {
    dummy.position.set(x, 0.88, z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postsMesh.setMatrixAt(idx, dummy.matrix);
  });
  postsMesh.instanceMatrix.needsUpdate = true;
  postsMesh.computeBoundingSphere();
  env.add(postsMesh);

  // Architectural scale-model perimeter trees (matte muted sage-olive)
  const treeCoords: [number, number, number][] = [];
  let s = 9001;
  const r = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 38; i++) {
    const angle = (i / 38) * Math.PI * 2 + (r() - 0.5) * 0.14;
    const radius = 26 + r() * 19;
    const x = Math.cos(angle) * radius * 1.25;
    const z = Math.sin(angle) * radius * 0.85;
    if (Math.abs(z) < 5.6) continue;
    treeCoords.push([x, z, 0.82 + r() * 0.34]);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f6559, roughness: 0.94, metalness: 0.0 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.4, 7);
  const coneGeo = new THREE.ConeGeometry(1.25, 3.4, 8);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(coneGeo, foliageMat, treeCoords.length);
  const color = new THREE.Color();

  treeCoords.forEach(([x, z, sc], idx) => {
    dummy.position.set(x, 0.7 * sc, z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, 2.65 * sc, z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowns.setMatrixAt(idx, dummy.matrix);

    // Subtle matte botanical olive-sage matching architectural model paper
    color.setHSL(0.31 + (r() - 0.5) * 0.04, 0.18 + r() * 0.08, 0.44 + r() * 0.09);
    crowns.setColorAt(idx, color);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  env.add(trunks);
  env.add(crowns);

  return env;
}
