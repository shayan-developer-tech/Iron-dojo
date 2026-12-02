import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArenaId } from './types';

const TORII_FOREST_BG = '/assets/aistudio/Gemini_Generated_Image_12c7lv12c7lv12c7_70c13835.jpg';
const HELIPAD_BG = '/assets/aistudio/Gemini_Generated_Image_m33rvrm33rvrm33r_2ec7c14f.jpg';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface BattleArena {
  arenaId: ArenaId;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  bgPlane: THREE.Mesh;
  update: (dt: number, elapsed: number, camX: number) => void;
  dispose: () => void;
}

function makeRadialGlowTexture(innerHex: string, outerRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.35, outerRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStadiumFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Mowed emerald football pitch stripes
  const stripes = 12;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
    ctx.fillRect(i * sw, 0, sw + 1, h);
  }

  // Subtle turf grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
  }

  // Crisp pitch lines
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 36, w - 48, h - 72);
  ctx.beginPath();
  ctx.moveTo(w / 2, 36);
  ctx.lineTo(w / 2, h - 36);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeLedBoardTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.25, '#1e3a8a');
  grad.addColorStop(0.5, '#ca8a04');
  grad.addColorStop(0.75, '#1e3a8a');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AL-AWWAL PARK  ★  RIYADH  ★  STRIKER ARENA  ★  #7', 512, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeStadiumBackdropTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 576);
  sky.addColorStop(0, '#020617');
  sky.addColorStop(0.55, '#0f172a');
  sky.addColorStop(1, '#1e293b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 576);

  // Night stars
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 80; i++) {
    const x = (i * 97) % 1024;
    const y = (i * 53) % 240;
    ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
  }

  // Distant stadium bowl silhouette
  ctx.fillStyle = '#0b1222';
  ctx.beginPath();
  ctx.moveTo(0, 440);
  ctx.quadraticCurveTo(512, 270, 1024, 440);
  ctx.lineTo(1024, 576);
  ctx.lineTo(0, 576);
  ctx.closePath();
  ctx.fill();

  // Crowd lights shimmer dots in stands
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = i % 5 === 0 ? '#facc15' : i % 3 === 0 ? '#60a5fa' : '#94a3b8';
    const x = (i * 41) % 1024;
    const y = 370 + ((i * 29) % 150);
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeGreenHillFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Vibrant emerald grass surface
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle checkerboard grass tone stripes
  const cols = 16;
  const rows = 8;
  const cw = 1024 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(c * cw, r * ch, cw, ch);
      }
    }
  }

  // Front grass edge trim
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, 476, 1024, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeGreenHillCliffTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#b45309' : '#78350f';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  // Lush grass lip on top
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, 0, 512, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeGreenHillBackdropTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 576);
  sky.addColorStop(0, '#0284c7');
  sky.addColorStop(0.55, '#38bdf8');
  sky.addColorStop(1, '#bae6fd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 576);

  // Fluffy arcade clouds
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  const drawCloud = (cx: number, cy: number, scale: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 34 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 32 * scale, cy - 10 * scale, 40 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 68 * scale, cy, 30 * scale, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCloud(140, 110, 1.0);
  drawCloud(480, 82, 0.85);
  drawCloud(810, 120, 1.15);

  // Distant ocean & emerald mesas
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 420, 1024, 156);
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(210, 440, 150, Math.PI, 0);
  ctx.arc(540, 445, 190, Math.PI, 0);
  ctx.arc(870, 440, 140, Math.PI, 0);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeRuinsFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d6d3d1';
  ctx.fillRect(0, 0, 1024, 512);

  const cols = 8;
  const rows = 4;
  const cw = 1024 / cols;
  const ch = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 205 + (((r * 11 + c * 19) % 24) - 12);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(c * cw + offset + 3, r * ch + 3, cw - 6, ch - 6);
    }
  }

  // Carved bronze trim center line
  ctx.fillStyle = 'rgba(217, 119, 6, 0.42)';
  ctx.fillRect(0, 248, 1024, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeRuinsBackdropTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 576);
  sky.addColorStop(0, '#1e1b4b');
  sky.addColorStop(0.45, '#9a3412');
  sky.addColorStop(0.8, '#f59e0b');
  sky.addColorStop(1, '#78350f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 576);

  // Glowing sunset sun orb
  const sun = ctx.createRadialGradient(512, 310, 12, 512, 310, 160);
  sun.addColorStop(0, '#fef3c7');
  sun.addColorStop(0.35, 'rgba(251, 191, 36, 0.65)');
  sun.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(320, 140, 384, 340);

  // Distant ruined aqueduct silhouettes
  ctx.fillStyle = '#291512';
  ctx.fillRect(0, 415, 1024, 161);
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(45 + i * 84, 290 + (i % 3) * 28, 22, 130);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeForestFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e2923';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#2dd4bf' : i % 2 === 0 ? '#365314' : '#334155';
    ctx.globalAlpha = i % 3 === 0 ? 0.14 : 0.35;
    ctx.beginPath();
    ctx.arc((i * 67) % 512, (i * 43) % 256, 8 + (i % 16), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeHelipadFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#27272a';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle concrete tiles
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 1024; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Yellow helipad markings
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 10;
  ctx.strokeRect(120, 48, 784, 416);
  ctx.beginPath();
  ctx.arc(512, 256, 130, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#eab308';
  ctx.fillRect(450, 176, 24, 160);
  ctx.fillRect(550, 176, 24, 160);
  ctx.fillRect(450, 244, 124, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBattleArena(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  aspect: number,
  arenaId: ArenaId,
): BattleArena {
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = track(pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture);
  scene.environment = envTex;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(28, aspect, 0.5, 90);
  camera.position.set(0, 2.2, 13.6);
  camera.lookAt(0, 1.25, 0);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Animated hooks
  const spinningRings: THREE.Mesh[] = [];
  const flareMeshes: THREE.Mesh[] = [];
  const beaconMats: THREE.MeshBasicMaterial[] = [];
  let ledTexture: THREE.CanvasTexture | null = null;
  let dustPoints: THREE.Points | null = null;

  // Stage-specific atmosphere & lighting
  let bgTex: THREE.Texture;
  let floorTex: THREE.CanvasTexture;
  let apronColor = 0x1e293b;
  let floorRoughness = 0.65;
  let floorMetalness = 0.08;

  if (arenaId === 'stadium') {
    scene.background = new THREE.Color(0x040711);
    scene.fog = new THREE.FogExp2(0x070d1f, 0.015);
    bgTex = track(makeStadiumBackdropTexture(maxAniso));
    floorTex = track(makeStadiumFloorTexture(maxAniso));
    apronColor = 0x0f172a;
    floorRoughness = 0.78;
  } else if (arenaId === 'greenhill') {
    scene.background = new THREE.Color(0x1d9bf0);
    scene.fog = new THREE.FogExp2(0x7dd3fc, 0.008);
    bgTex = track(makeGreenHillBackdropTexture(maxAniso));
    floorTex = track(makeGreenHillFloorTexture(maxAniso));
    apronColor = 0x78350f;
    floorRoughness = 0.72;
  } else if (arenaId === 'ruins') {
    scene.background = new THREE.Color(0x2a1410);
    scene.fog = new THREE.FogExp2(0x3b1a14, 0.016);
    bgTex = track(makeRuinsBackdropTexture(maxAniso));
    floorTex = track(makeRuinsFloorTexture(maxAniso));
    apronColor = 0x57534e;
    floorRoughness = 0.56;
  } else if (arenaId === 'torii_forest') {
    scene.background = new THREE.Color(0x0c1719);
    scene.fog = new THREE.FogExp2(0x102226, 0.018);
    bgTex = track(makeForestFloorTexture(maxAniso));
    floorTex = track(makeForestFloorTexture(maxAniso));
    apronColor = 0x1e2923;
    floorRoughness = 0.82;
  } else {
    scene.background = new THREE.Color(0x18131d);
    scene.fog = new THREE.FogExp2(0x261a24, 0.014);
    bgTex = track(makeRuinsBackdropTexture(maxAniso));
    floorTex = track(makeHelipadFloorTexture(maxAniso));
    apronColor = 0x18181b;
    floorRoughness = 0.68;
    floorMetalness = 0.16;
  }

  // Lighting rig (<= 3 shadow casters: only keyLight casts shadows)
  const hemiSky =
    arenaId === 'greenhill'
      ? 0xbae6fd
      : arenaId === 'stadium'
        ? 0x93c5fd
        : arenaId === 'torii_forest'
          ? 0x5eead4
          : 0xfed7aa;
  const hemiGround =
    arenaId === 'greenhill' ? 0x166534 : arenaId === 'stadium' ? 0x14532d : 0x44403c;
  const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, arenaId === 'greenhill' ? 1.05 : 0.78);
  hemi.position.set(0, 14, 0);
  scene.add(hemi);

  const keyColor =
    arenaId === 'stadium'
      ? 0xeef6ff
      : arenaId === 'greenhill'
        ? 0xfffbeb
        : arenaId === 'torii_forest'
          ? 0xa7f3d0
          : 0xffcf99;
  const keyLight = new THREE.DirectionalLight(keyColor, arenaId === 'greenhill' ? 2.6 : 2.35);
  keyLight.position.set(arenaId === 'ruins' ? 7.5 : 4.5, arenaId === 'ruins' ? 6.5 : 10, 6.5);
  keyLight.target.position.set(0, 0.5, 0);
  scene.add(keyLight.target);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    const d = 11.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimColor =
    arenaId === 'stadium'
      ? 0xfacc15
      : arenaId === 'greenhill'
        ? 0x38bdf8
        : arenaId === 'torii_forest'
          ? 0x2dd4bf
          : 0x818cf8;
  const rimLight = new THREE.DirectionalLight(rimColor, 1.05);
  rimLight.position.set(-5.5, 6, -4.5);
  scene.add(rimLight);

  // Parallax Background Plane
  const bgMat = track(
    new THREE.MeshBasicMaterial({
      map: bgTex,
      fog: false,
    }),
  );
  const bgHeight = 13.4;
  const bgWidth = bgHeight * (16 / 9);
  const bgGeom = track(new THREE.PlaneGeometry(bgWidth, bgHeight));
  const bgPlane = new THREE.Mesh(bgGeom, bgMat);
  bgPlane.position.set(0, 4.3, -6.4);
  scene.add(bgPlane);

  // Optional async load for bonus arenas using uploaded artwork
  if (arenaId === 'torii_forest' || arenaId === 'helipad') {
    const loader = new THREE.TextureLoader();
    const imgUrl = arenaId === 'torii_forest' ? TORII_FOREST_BG : HELIPAD_BG;
    loader.load(
      imgUrl,
      (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = maxAniso;
        track(loaded);
        bgMat.map = loaded;
        bgMat.needsUpdate = true;
      },
      undefined,
      () => {},
    );
  }

  // Main Combat Floor along Y = 0
  const floorGeom = track(new THREE.PlaneGeometry(34, 7.6));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: floorRoughness,
      metalness: floorMetalness,
    }),
  );
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, -1.2);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Stage Front Apron
  const apronGeom = track(new THREE.BoxGeometry(34, 0.5, 0.25));
  const apronMat = track(
    arenaId === 'greenhill'
      ? new THREE.MeshStandardMaterial({
          map: track(makeGreenHillCliffTexture(maxAniso)),
          roughness: 0.85,
          metalness: 0.04,
        })
      : new THREE.MeshStandardMaterial({
          color: apronColor,
          roughness: 0.72,
          metalness: 0.1,
        }),
  );
  const apronMesh = new THREE.Mesh(apronGeom, apronMat);
  apronMesh.position.set(0, -0.25, 2.55);
  scene.add(apronMesh);

  // Arena-specific 3D Props & Landmarks
  if (arenaId === 'stadium') {
    // Glowing Perimeter LED Boards behind pitch
    ledTexture = track(makeLedBoardTexture(maxAniso));
    const ledGeom = track(new THREE.BoxGeometry(22, 0.72, 0.15));
    const ledMat = track(
      new THREE.MeshStandardMaterial({
        map: ledTexture,
        emissiveMap: ledTexture,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.85,
        roughness: 0.3,
      }),
    );
    const ledBoard = new THREE.Mesh(ledGeom, ledMat);
    ledBoard.position.set(0, 0.38, -3.5);
    scene.add(ledBoard);

    // Tiered Stadium Stands Silhouette
    const standGeom = track(new THREE.BoxGeometry(26, 2.6, 1.4));
    const standMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    const stands = new THREE.Mesh(standGeom, standMat);
    stands.position.set(0, 1.4, -4.6);
    scene.add(stands);

    // 4 Floodlight Towers + Dynamic Lens Flare Halos
    const towerGeom = track(new THREE.CylinderGeometry(0.14, 0.2, 6.2, 8));
    const towerMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 }));
    const headGeom = track(new THREE.BoxGeometry(1.15, 0.52, 0.25));
    const headMat = track(
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    );
    const flareTex = track(makeRadialGlowTexture('#ffffff', 'rgba(186, 230, 253, 0.55)'));
    const flareGeom = track(new THREE.PlaneGeometry(3.8, 3.8));
    const flareMat = track(
      new THREE.MeshBasicMaterial({
        map: flareTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.78,
      }),
    );

    [-8.8, -3.6, 3.6, 8.8].forEach((tx) => {
      const tower = new THREE.Mesh(towerGeom, towerMat);
      tower.position.set(tx, 3.1, -4.4);
      scene.add(tower);

      const head = new THREE.Mesh(headGeom, headMat);
      head.position.set(tx, 6.0, -4.2);
      scene.add(head);

      const flare = new THREE.Mesh(flareGeom, flareMat);
      flare.position.set(tx, 6.0, -4.05);
      scene.add(flare);
      flareMeshes.push(flare);
    });
  } else if (arenaId === 'greenhill') {
    // Iconic Giant 3D Loop-de-Loop in midground
    const loopGeom = track(new THREE.TorusGeometry(2.65, 0.42, 12, 32));
    const loopMat = track(
      new THREE.MeshStandardMaterial({
        map: track(makeGreenHillCliffTexture(maxAniso)),
        roughness: 0.75,
      }),
    );
    const loop = new THREE.Mesh(loopGeom, loopMat);
    loop.position.set(0, 2.55, -4.1);
    scene.add(loop);

    // Tropical Palm Trees
    const trunkGeom = track(new THREE.CylinderGeometry(0.14, 0.22, 3.4, 8));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 }));
    const frondGeom = track(new THREE.ConeGeometry(0.95, 0.45, 6));
    const frondMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 }));

    [-7.8, -4.5, 4.8, 7.9].forEach((px, idx) => {
      const palm = new THREE.Group();
      palm.position.set(px, 0, -3.4 - (idx % 2) * 0.6);
      const trunk = new THREE.Mesh(trunkGeom, trunkMat);
      trunk.position.y = 1.7;
      trunk.rotation.z = idx % 2 === 0 ? 0.08 : -0.08;
      palm.add(trunk);

      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(frondGeom, frondMat);
        const angle = (f / 5) * Math.PI * 2;
        frond.position.set(Math.cos(angle) * 0.55, 3.4, Math.sin(angle) * 0.55);
        frond.rotation.z = -Math.cos(angle) * 0.55;
        frond.rotation.x = Math.sin(angle) * 0.55;
        palm.add(frond);
      }
      scene.add(palm);
    });

    // Spinning Golden Rings!
    const ringGeom = track(new THREE.TorusGeometry(0.32, 0.075, 10, 20));
    const ringMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.35,
        metalness: 0.88,
        roughness: 0.18,
      }),
    );
    [-6.2, -3.1, 0, 3.1, 6.2].forEach((rx, idx) => {
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.position.set(rx, 2.15 + (idx % 2) * 0.55, -2.1);
      scene.add(ring);
      spinningRings.push(ring);
    });
  } else if (arenaId === 'ruins') {
    // Crumbling Greco-Roman Pillars & Broken Lintels
    const pillarMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe7e5e4,
        roughness: 0.62,
        metalness: 0.04,
      }),
    );
    const colSpecs = [
      { x: -8.6, h: 4.8, z: -2.4 },
      { x: -5.4, h: 3.1, z: -3.5 },
      { x: -2.1, h: 5.2, z: -4.1 },
      { x: 2.2, h: 4.5, z: -4.1 },
      { x: 5.5, h: 2.4, z: -3.4 },
      { x: 8.6, h: 4.9, z: -2.4 },
    ];
    colSpecs.forEach((c) => {
      const shaftGeom = track(new THREE.CylinderGeometry(0.34, 0.38, c.h, 12));
      const shaft = new THREE.Mesh(shaftGeom, pillarMat);
      shaft.position.set(c.x, c.h * 0.5, c.z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      scene.add(shaft);

      const baseGeom = track(new THREE.BoxGeometry(0.95, 0.28, 0.95));
      const base = new THREE.Mesh(baseGeom, pillarMat);
      base.position.set(c.x, 0.14, c.z);
      base.receiveShadow = true;
      scene.add(base);
    });

    // Broken lintel atop center columns
    const lintelGeom = track(new THREE.BoxGeometry(5.2, 0.45, 0.9));
    const lintel = new THREE.Mesh(lintelGeom, pillarMat);
    lintel.position.set(0.05, 4.9, -4.1);
    lintel.rotation.z = -0.05;
    scene.add(lintel);

    // Floating Golden Dust Motes
    const moteCount = 90;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = 0.2 + Math.random() * 4.2;
      positions[i * 3 + 2] = -3.5 + Math.random() * 4.5;
    }
    const moteGeom = track(new THREE.BufferGeometry());
    moteGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteTex = track(makeRadialGlowTexture('#fef08a', 'rgba(245, 158, 11, 0.45)'));
    const moteMat = track(
      new THREE.PointsMaterial({
        map: moteTex,
        size: 0.18,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    dustPoints = new THREE.Points(moteGeom, moteMat);
    scene.add(dustPoints);
  } else if (arenaId === 'torii_forest') {
    // Glowing cyan spirit motes & boundary rune stones
    const stoneGeom = track(new THREE.BoxGeometry(0.45, 1.8, 0.45));
    const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const runeGeom = track(new THREE.SphereGeometry(0.12, 8, 8));
    const runeMat = track(new THREE.MeshBasicMaterial({ color: 0x2dd4bf }));
    [-9.35, 9.35].forEach((bx) => {
      const stone = new THREE.Mesh(stoneGeom, stoneMat);
      stone.position.set(bx, 0.9, -1.5);
      scene.add(stone);
      const orb = new THREE.Mesh(runeGeom, runeMat);
      orb.position.set(bx, 1.95, -1.5);
      scene.add(orb);
    });

    const moteCount = 70;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = 0.3 + Math.random() * 4.0;
      positions[i * 3 + 2] = -3.0 + Math.random() * 4.0;
    }
    const moteGeom = track(new THREE.BufferGeometry());
    moteGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteTex = track(makeRadialGlowTexture('#99f6e4', 'rgba(45, 212, 191, 0.55)'));
    const moteMat = track(
      new THREE.PointsMaterial({
        map: moteTex,
        size: 0.16,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    dustPoints = new THREE.Points(moteGeom, moteMat);
    scene.add(dustPoints);
  } else {
    // Helipad safety boundary beacons
    const postGeom = track(new THREE.CylinderGeometry(0.08, 0.1, 0.35, 8));
    const postMat = track(new THREE.MeshStandardMaterial({ color: 0x3f3f46, metalness: 0.7, roughness: 0.3 }));
    const lampGeom = track(new THREE.SphereGeometry(0.11, 8, 8));
    [-9.35, -4.5, 4.5, 9.35].forEach((bx) => {
      const p = new THREE.Mesh(postGeom, postMat);
      p.position.set(bx, 0.18, -2.5);
      scene.add(p);
      const bMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      beaconMats.push(bMat);
      const lamp = new THREE.Mesh(lampGeom, bMat);
      lamp.position.set(bx, 0.38, -2.5);
      scene.add(lamp);
    });
  }

  // Subtle boundary markers at +/- 9.35m for every stage so corner wall-bounces read clearly
  const boundGeom = track(new THREE.BoxGeometry(0.14, 2.2, 0.14));
  const boundMat = track(
    new THREE.MeshBasicMaterial({
      color:
        arenaId === 'stadium'
          ? 0xfacc15
          : arenaId === 'greenhill'
            ? 0x38bdf8
            : arenaId === 'ruins'
              ? 0xf97316
              : arenaId === 'torii_forest'
                ? 0x2dd4bf
                : 0xf43f5e,
      transparent: true,
      opacity: 0.45,
    }),
  );
  [-9.35, 9.35].forEach((bx) => {
    const marker = new THREE.Mesh(boundGeom, boundMat);
    marker.position.set(bx, 1.1, -2.1);
    scene.add(marker);
  });

  return {
    arenaId,
    scene,
    camera,
    bgPlane,
    update: (dt: number, elapsed: number, camX: number) => {
      bgPlane.position.x = camX * 0.42;

      for (let i = 0; i < spinningRings.length; i++) {
        spinningRings[i].rotation.y += dt * 2.8;
        spinningRings[i].position.y += Math.sin(elapsed * 2.5 + i) * dt * 0.18;
      }

      for (let i = 0; i < flareMeshes.length; i++) {
        const s = 0.92 + Math.sin(elapsed * 3.5 + i * 1.3) * 0.14;
        flareMeshes[i].scale.setScalar(s);
      }

      if (ledTexture) {
        ledTexture.offset.x = (elapsed * 0.08) % 1;
      }

      if (dustPoints) {
        const attr = dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) + dt * 0.24;
          if (y > 4.4) y = 0.2;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }

      if (beaconMats.length > 0) {
        const pulse = Math.sin(elapsed * 4.5) > 0 ? 0xff4444 : 0x551111;
        for (let i = 0; i < beaconMats.length; i++) {
          beaconMats[i].color.setHex(pulse);
        }
      }
    },
    dispose: () => {
      for (let i = disposables.length - 1; i >= 0; i--) {
        disposables[i].dispose();
      }
    },
  };
}
