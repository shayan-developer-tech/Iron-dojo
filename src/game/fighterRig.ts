import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  CHARACTER_ATTACKS,
  CHARACTER_PROFILES,
  CharacterId,
  FighterRuntime,
} from './types';

interface MappedBone {
  bone: THREE.Bone;
  restQuat: THREE.Quaternion;
  restModelQuat: THREE.Quaternion;
  restModelDir?: THREE.Vector3;
  hingeModelAxis?: THREE.Vector3;
}

interface GlbSkeletonMap {
  model: THREE.Object3D;
  pelvis?: MappedBone;
  torso?: MappedBone;
  head?: MappedBone;
  leftShoulder?: MappedBone;
  leftElbow?: MappedBone;
  rightShoulder?: MappedBone;
  rightElbow?: MappedBone;
  leftHip?: MappedBone;
  leftKnee?: MappedBone;
  rightHip?: MappedBone;
  rightKnee?: MappedBone;
}

export interface FighterJoints {
  characterId: CharacterId;
  disposed: boolean;
  glbLoadVersion: number;
  root: THREE.Group;
  bodyRoot: THREE.Group;
  proceduralRoot: THREE.Group;
  glbContainer: THREE.Group;
  glbSkeleton: GlbSkeletonMap | null;
  glbMixer: THREE.AnimationMixer | null;
  glbActions: Record<string, THREE.AnimationAction>;
  activeGlbClip: string | null;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  spinBall: THREE.Group | null;
  superAura: THREE.Mesh | null;
  blueParts: THREE.MeshStandardMaterial[];
  contactShadow: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  baseEmissives: THREE.Color[];
  baseEmissiveIntensities: number[];
}

interface PoseTargets {
  bodyY: number;
  bodyRotX: number;
  bodyRotY: number;
  pelvisTiltX: number;
  pelvisTiltZ: number;
  torsoTwistY: number;
  torsoLeanX: number;
  headTiltX: number;
  headTiltY: number;
  lShoulderX: number;
  lShoulderY: number;
  lShoulderZ: number;
  lElbowX: number;
  rShoulderX: number;
  rShoulderY: number;
  rShoulderZ: number;
  rElbowX: number;
  lHipX: number;
  lHipZ: number;
  lKneeX: number;
  rHipX: number;
  rHipZ: number;
  rKneeX: number;
}

const DEFAULT_POSE: PoseTargets = {
  bodyY: 0,
  bodyRotX: 0,
  bodyRotY: 0,
  pelvisTiltX: 0,
  pelvisTiltZ: 0,
  torsoTwistY: 0,
  torsoLeanX: 0,
  headTiltX: 0,
  headTiltY: 0,
  lShoulderX: 0,
  lShoulderY: 0,
  lShoulderZ: 0.25,
  lElbowX: -1.1,
  rShoulderX: 0,
  rShoulderY: 0,
  rShoulderZ: -0.25,
  rElbowX: -1.1,
  lHipX: 0,
  lHipZ: 0.08,
  lKneeX: 0.12,
  rHipX: 0,
  rHipZ: -0.08,
  rKneeX: 0.12,
};

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedMarbleTex: THREE.CanvasTexture | null = null;
let sharedJerseyTex: THREE.CanvasTexture | null = null;
let sharedGltfLoader: GLTFLoader | null = null;
const glbCache = new Map<string, Promise<GLTF>>();

function getGltfLoader(): GLTFLoader {
  if (sharedGltfLoader) return sharedGltfLoader;
  const loader = new GLTFLoader();

  // Compatibility bridge for GLB models authored with KHR_materials_pbrSpecularGlossiness
  // (e.g. Cristiano Ronaldo, Muay Thai, Spider-Man) so diffuseTexture maps render properly.
  loader.register((parser) => ({
    name: 'KHR_materials_pbrSpecularGlossiness',
    getMaterialType: () => THREE.MeshStandardMaterial,
    extendMaterialParams(
      materialIndex: number,
      materialParams: Record<string, unknown>,
    ) {
      const materialDef = parser.json.materials?.[materialIndex];
      const ext = materialDef?.extensions?.KHR_materials_pbrSpecularGlossiness;
      if (!ext) return Promise.resolve();

      materialParams.metalness = 0.08;
      materialParams.roughness =
        ext.glossinessFactor !== undefined
          ? Math.max(0.18, 1.0 - Number(ext.glossinessFactor))
          : 0.62;

      if (Array.isArray(ext.diffuseFactor)) {
        const df = ext.diffuseFactor;
        const col = materialParams.color as THREE.Color | undefined;
        if (col) {
          col.setRGB(df[0], df[1], df[2], THREE.LinearSRGBColorSpace);
        } else {
          materialParams.color = new THREE.Color().setRGB(
            df[0],
            df[1],
            df[2],
            THREE.LinearSRGBColorSpace,
          );
        }
        if (df[3] !== undefined) {
          materialParams.opacity = df[3];
        }
      }

      if (ext.diffuseTexture !== undefined) {
        return parser.assignTexture(
          materialParams,
          'map',
          ext.diffuseTexture,
          THREE.SRGBColorSpace,
        );
      }
      return Promise.resolve();
    },
  }));

  sharedGltfLoader = loader;
  return loader;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7e5e4';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 28; i++) {
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(120, 113, 108, 0.28)' : 'rgba(168, 162, 158, 0.22)';
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    let x = (i * 47) % 512;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < 512) {
      y += 32;
      x += Math.sin(y * 0.03 + i) * 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeRonaldoJerseyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillRect(0, 0, 22, 256);
  ctx.fillRect(234, 0, 22, 256);

  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 118px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('7', 128, 148);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFighterRig(characterId: CharacterId): FighterJoints {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const proceduralRoot = new THREE.Group();
  bodyRoot.add(proceduralRoot);

  const glbContainer = new THREE.Group();
  glbContainer.visible = false;
  bodyRoot.add(glbContainer);

  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseColors: THREE.Color[] = [];
  const baseEmissives: THREE.Color[] = [];
  const baseEmissiveIntensities: number[] = [];
  const blueParts: THREE.MeshStandardMaterial[] = [];

  const reg = (mat: THREE.MeshStandardMaterial, trackBlue = false) => {
    flashMaterials.push(mat);
    baseColors.push(mat.color.clone());
    baseEmissives.push(mat.emissive.clone());
    baseEmissiveIntensities.push(mat.emissiveIntensity);
    if (trackBlue) blueParts.push(mat);
    return mat;
  };

  const addShadows = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const pelvis = new THREE.Group();
  const torso = new THREE.Group();
  const head = new THREE.Group();
  const leftShoulder = new THREE.Group();
  const leftElbow = new THREE.Group();
  const rightShoulder = new THREE.Group();
  const rightElbow = new THREE.Group();
  const leftHip = new THREE.Group();
  const leftKnee = new THREE.Group();
  const rightHip = new THREE.Group();
  const rightKnee = new THREE.Group();

  let spinBall: THREE.Group | null = null;
  let superAura: THREE.Mesh | null = null;

  if (characterId === 'ronaldo') {
    if (!sharedJerseyTex) sharedJerseyTex = makeRonaldoJerseyTexture();
    const jerseyMat = reg(
      new THREE.MeshStandardMaterial({
        map: sharedJerseyTex,
        roughness: 0.82,
        metalness: 0.04,
      }),
    );
    const blueTrimMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.78,
        metalness: 0.06,
      }),
    );
    const skinMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xd9a07b,
        roughness: 0.54,
        metalness: 0.02,
      }),
    );
    const hairMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.45,
        metalness: 0.08,
      }),
    );
    const cleatMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.34,
        metalness: 0.25,
      }),
    );

    pelvis.position.set(0, 0.94, 0);
    proceduralRoot.add(pelvis);

    const shorts = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.27), blueTrimMat));
    pelvis.add(shorts);

    torso.position.set(0, 0.12, 0);
    pelvis.add(torso);

    const chest = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 0.27), jerseyMat));
    chest.position.set(0, 0.24, 0);
    torso.add(chest);

    head.position.set(0, 0.53, 0);
    torso.add(head);

    const neck = addShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.1, 10), skinMat),
    );
    neck.position.set(0, 0.02, 0);
    head.add(neck);

    const cranium = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.23), skinMat));
    cranium.position.set(0, 0.18, 0);
    head.add(cranium);

    const hair = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.11, 0.25), hairMat));
    hair.position.set(0, 0.3, -0.01);
    head.add(hair);

    const buildArm = (side: -1 | 1, shoulder: THREE.Group, elbow: THREE.Group) => {
      shoulder.position.set(side * 0.29, 0.43, 0);
      torso.add(shoulder);
      const sleeve = addShadows(
        new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.17), blueTrimMat),
      );
      sleeve.position.set(side * 0.01, -0.03, 0);
      shoulder.add(sleeve);

      const upper = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.27, 10), skinMat),
      );
      upper.position.set(0, -0.15, 0);
      shoulder.add(upper);

      elbow.position.set(0, -0.29, 0);
      shoulder.add(elbow);
      const forearm = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.25, 10), skinMat),
      );
      forearm.position.set(0, -0.13, 0);
      elbow.add(forearm);

      const hand = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.1, 0.1), skinMat));
      hand.position.set(0, -0.28, 0.01);
      elbow.add(hand);
    };
    buildArm(-1, leftShoulder, leftElbow);
    buildArm(1, rightShoulder, rightElbow);

    const buildLeg = (side: -1 | 1, hip: THREE.Group, knee: THREE.Group) => {
      hip.position.set(side * 0.13, -0.06, 0);
      pelvis.add(hip);
      const thigh = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.074, 0.42, 10), skinMat),
      );
      thigh.position.set(0, -0.21, 0);
      hip.add(thigh);

      knee.position.set(0, -0.42, 0);
      hip.add(knee);
      const sock = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.4, 10), blueTrimMat),
      );
      sock.position.set(0, -0.2, 0);
      knee.add(sock);

      const cleat = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.085, 0.27), cleatMat));
      cleat.position.set(0, -0.42, 0.055);
      knee.add(cleat);
    };
    buildLeg(-1, leftHip, leftKnee);
    buildLeg(1, rightHip, rightKnee);
  } else if (characterId === 'sonic') {
    const sonicBlue = reg(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.42,
        metalness: 0.08,
      }),
      true,
    );
    const peachMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xfdba74,
        roughness: 0.68,
        metalness: 0.02,
      }),
    );
    const gloveMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.72,
        metalness: 0.02,
      }),
    );
    const shoeMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.35,
        metalness: 0.18,
      }),
    );
    const buckleMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.25,
        metalness: 0.82,
      }),
    );
    const eyeWhiteMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0 }),
    );
    const pupilMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0 }),
    );

    pelvis.position.set(0, 0.66, 0);
    proceduralRoot.add(pelvis);

    const hipCore = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), sonicBlue));
    pelvis.add(hipCore);

    torso.position.set(0, 0.1, 0);
    pelvis.add(torso);

    const belly = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), sonicBlue));
    belly.scale.set(0.95, 1.15, 0.9);
    belly.position.set(0, 0.16, 0);
    torso.add(belly);

    const bellyPatch = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), peachMat));
    bellyPatch.scale.set(0.95, 1.15, 0.65);
    bellyPatch.position.set(0, 0.16, 0.1);
    torso.add(bellyPatch);

    const backQuill = addShadows(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 8), sonicBlue));
    backQuill.rotation.x = -1.95;
    backQuill.position.set(0, 0.2, -0.24);
    torso.add(backQuill);

    head.position.set(0, 0.42, 0);
    torso.add(head);

    const headSphere = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 16), sonicBlue));
    headSphere.position.set(0, 0.22, 0);
    head.add(headSphere);

    for (let q = 0; q < 3; q++) {
      const quill = addShadows(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 8), sonicBlue));
      quill.rotation.x = -1.45 - q * 0.28;
      quill.position.set(0, 0.32 - q * 0.1, -0.24);
      head.add(quill);
    }

    [-1, 1].forEach((side) => {
      const ear = addShadows(new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 6), sonicBlue));
      ear.position.set(side * 0.15, 0.44, 0.02);
      ear.rotation.z = -side * 0.32;
      head.add(ear);
    });

    const muzzle = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), peachMat));
    muzzle.scale.set(1.25, 0.72, 0.85);
    muzzle.position.set(0, 0.15, 0.21);
    head.add(muzzle);

    const nose = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), pupilMat));
    nose.position.set(0, 0.19, 0.33);
    head.add(nose);

    const eyeMask = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), eyeWhiteMat);
    eyeMask.position.set(0, 0.26, 0.22);
    head.add(eyeMask);

    [-0.065, 0.065].forEach((ex) => {
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.04), pupilMat);
      pupil.position.set(ex, 0.26, 0.255);
      head.add(pupil);
    });

    const buildSonicArm = (side: -1 | 1, shoulder: THREE.Group, elbow: THREE.Group) => {
      shoulder.position.set(side * 0.23, 0.3, 0);
      torso.add(shoulder);
      const upper = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.2, 8), sonicBlue),
      );
      upper.position.set(0, -0.1, 0);
      shoulder.add(upper);

      elbow.position.set(0, -0.2, 0);
      shoulder.add(elbow);
      const forearm = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.18, 8), sonicBlue),
      );
      forearm.position.set(0, -0.09, 0);
      elbow.add(forearm);

      const cuff = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 10), gloveMat),
      );
      cuff.position.set(0, -0.17, 0);
      elbow.add(cuff);

      const glove = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), gloveMat));
      glove.position.set(0, -0.23, 0.02);
      elbow.add(glove);
    };
    buildSonicArm(-1, leftShoulder, leftElbow);
    buildSonicArm(1, rightShoulder, rightElbow);

    const buildSonicLeg = (side: -1 | 1, hip: THREE.Group, knee: THREE.Group) => {
      hip.position.set(side * 0.11, -0.05, 0);
      pelvis.add(hip);
      const thigh = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.28, 8), sonicBlue),
      );
      thigh.position.set(0, -0.14, 0);
      hip.add(thigh);

      knee.position.set(0, -0.28, 0);
      hip.add(knee);
      const shin = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.22, 8), sonicBlue),
      );
      shin.position.set(0, -0.11, 0);
      knee.add(shin);

      const shoe = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.3), shoeMat));
      shoe.position.set(0, -0.26, 0.06);
      knee.add(shoe);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.04, 0.12), eyeWhiteMat);
      stripe.position.set(0, -0.26, 0.06);
      knee.add(stripe);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.04), buckleMat);
      buckle.position.set(side * 0.075, -0.25, 0.06);
      knee.add(buckle);
    };
    buildSonicLeg(-1, leftHip, leftKnee);
    buildSonicLeg(1, rightHip, rightKnee);

    spinBall = new THREE.Group();
    spinBall.visible = false;
    spinBall.position.set(0, 0.55, 0);
    const ballCore = addShadows(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), sonicBlue));
    spinBall.add(ballCore);
    for (let s = 0; s < 6; s++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), sonicBlue);
      const a = (s / 6) * Math.PI * 2;
      spike.position.set(0, Math.sin(a) * 0.38, Math.cos(a) * 0.38);
      spike.rotation.x = a + Math.PI * 0.5;
      spinBall.add(spike);
    }
    bodyRoot.add(spinBall);

    superAura = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    superAura.position.set(0, 0.72, 0);
    superAura.visible = false;
    bodyRoot.add(superAura);
  } else if (characterId === 'gladiator') {
    const bronzeMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.32, metalness: 0.8 }),
    );
    const crimsonMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72, metalness: 0.06 }),
    );
    const skinMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xc98f6b, roughness: 0.58, metalness: 0.02 }),
    );
    const steelMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.22, metalness: 0.88 }),
    );

    pelvis.position.set(0, 0.96, 0);
    proceduralRoot.add(pelvis);

    const pteruges = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.26, 0.3), crimsonMat));
    pelvis.add(pteruges);

    torso.position.set(0, 0.14, 0);
    pelvis.add(torso);

    const cuirass = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.32), bronzeMat));
    cuirass.position.set(0, 0.26, 0);
    torso.add(cuirass);

    head.position.set(0, 0.55, 0);
    torso.add(head);

    const helm = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.26), bronzeMat));
    helm.position.set(0, 0.18, 0);
    head.add(helm);

    const crest = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.32), crimsonMat));
    crest.position.set(0, 0.37, -0.02);
    head.add(crest);

    const buildGladArm = (side: -1 | 1, shoulder: THREE.Group, elbow: THREE.Group) => {
      shoulder.position.set(side * 0.33, 0.45, 0);
      torso.add(shoulder);
      const pauldron = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bronzeMat));
      shoulder.add(pauldron);

      const upper = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.28, 10), skinMat),
      );
      upper.position.set(0, -0.15, 0);
      shoulder.add(upper);

      elbow.position.set(0, -0.3, 0);
      shoulder.add(elbow);
      const forearm = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.26, 10), bronzeMat),
      );
      forearm.position.set(0, -0.13, 0);
      elbow.add(forearm);

      if (side === 1) {
        // Gladius
        const blade = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.02), steelMat));
        blade.position.set(0, -0.45, 0.15);
        blade.rotation.x = Math.PI * 0.35;
        elbow.add(blade);
      } else {
        // Shield
        const shield = addShadows(
          new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16), bronzeMat),
        );
        shield.rotation.z = Math.PI * 0.5;
        shield.position.set(-0.08, -0.18, 0.08);
        elbow.add(shield);
      }
    };
    buildGladArm(-1, leftShoulder, leftElbow);
    buildGladArm(1, rightShoulder, rightElbow);

    const buildGladLeg = (side: -1 | 1, hip: THREE.Group, knee: THREE.Group) => {
      hip.position.set(side * 0.14, -0.06, 0);
      pelvis.add(hip);
      const thigh = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.082, 0.43, 10), skinMat),
      );
      thigh.position.set(0, -0.21, 0);
      hip.add(thigh);
      knee.position.set(0, -0.43, 0);
      hip.add(knee);
      const greave = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.066, 0.4, 10), bronzeMat),
      );
      greave.position.set(0, -0.2, 0);
      knee.add(greave);
    };
    buildGladLeg(-1, leftHip, leftKnee);
    buildGladLeg(1, rightHip, rightKnee);
  } else if (characterId === 'muay_thai') {
    const skinMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xc98a63, roughness: 0.54, metalness: 0.02 }),
    );
    const trunksMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.68, metalness: 0.08 }),
    );
    const goldMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.65 }),
    );
    const wrapMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.85, metalness: 0 }),
    );
    const hairMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.5, metalness: 0.05 }),
    );

    pelvis.position.set(0, 0.94, 0);
    proceduralRoot.add(pelvis);

    const trunks = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.28), trunksMat));
    pelvis.add(trunks);
    const belt = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.3), goldMat));
    belt.position.set(0, 0.09, 0);
    pelvis.add(belt);

    torso.position.set(0, 0.12, 0);
    pelvis.add(torso);
    const chest = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 0.27), skinMat));
    chest.position.set(0, 0.24, 0);
    torso.add(chest);

    head.position.set(0, 0.53, 0);
    torso.add(head);
    const cranium = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.23), skinMat));
    cranium.position.set(0, 0.18, 0);
    head.add(cranium);
    const hair = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.1, 0.24), hairMat));
    hair.position.set(0, 0.29, 0);
    head.add(hair);
    // Traditional Mongkhon headband
    const mongkhon = addShadows(
      new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 14), goldMat),
    );
    mongkhon.rotation.x = Math.PI * 0.48;
    mongkhon.position.set(0, 0.26, 0);
    head.add(mongkhon);

    const buildMtArm = (side: -1 | 1, shoulder: THREE.Group, elbow: THREE.Group) => {
      shoulder.position.set(side * 0.29, 0.43, 0);
      torso.add(shoulder);
      const upper = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.27, 10), skinMat),
      );
      upper.position.set(0, -0.14, 0);
      shoulder.add(upper);

      elbow.position.set(0, -0.28, 0);
      shoulder.add(elbow);
      const forearm = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.25, 10), wrapMat),
      );
      forearm.position.set(0, -0.13, 0);
      elbow.add(forearm);
      const fist = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), wrapMat));
      fist.position.set(0, -0.27, 0.01);
      elbow.add(fist);
    };
    buildMtArm(-1, leftShoulder, leftElbow);
    buildMtArm(1, rightShoulder, rightElbow);

    const buildMtLeg = (side: -1 | 1, hip: THREE.Group, knee: THREE.Group) => {
      hip.position.set(side * 0.13, -0.06, 0);
      pelvis.add(hip);
      const thigh = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.42, 10), skinMat),
      );
      thigh.position.set(0, -0.21, 0);
      hip.add(thigh);
      knee.position.set(0, -0.42, 0);
      hip.add(knee);
      const shin = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.4, 10), wrapMat),
      );
      shin.position.set(0, -0.2, 0);
      knee.add(shin);
    };
    buildMtLeg(-1, leftHip, leftKnee);
    buildMtLeg(1, rightHip, rightKnee);
  } else if (characterId === 'spiderman') {
    const crimsonMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.48, metalness: 0.06 }),
    );
    const navyMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.56, metalness: 0.08 }),
    );
    const lensMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.1 }),
    );

    pelvis.position.set(0, 0.94, 0);
    proceduralRoot.add(pelvis);
    const hipMesh = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.24), navyMat));
    pelvis.add(hipMesh);

    torso.position.set(0, 0.12, 0);
    pelvis.add(torso);
    const chest = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.47, 0.25), crimsonMat));
    chest.position.set(0, 0.24, 0);
    torso.add(chest);

    head.position.set(0, 0.52, 0);
    torso.add(head);
    const mask = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), crimsonMat));
    mask.scale.set(0.92, 1.1, 1.0);
    mask.position.set(0, 0.18, 0);
    head.add(mask);

    [-0.055, 0.055].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.04), lensMat);
      eye.position.set(ex, 0.2, 0.13);
      eye.rotation.z = ex > 0 ? 0.25 : -0.25;
      head.add(eye);
    });

    const buildSpideyArm = (side: -1 | 1, shoulder: THREE.Group, elbow: THREE.Group) => {
      shoulder.position.set(side * 0.26, 0.42, 0);
      torso.add(shoulder);
      const upper = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.26, 10), navyMat),
      );
      upper.position.set(0, -0.13, 0);
      shoulder.add(upper);

      elbow.position.set(0, -0.26, 0);
      shoulder.add(elbow);
      const forearm = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.25, 10), crimsonMat),
      );
      forearm.position.set(0, -0.13, 0);
      elbow.add(forearm);
      const hand = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.09), crimsonMat));
      hand.position.set(0, -0.27, 0.01);
      elbow.add(hand);
    };
    buildSpideyArm(-1, leftShoulder, leftElbow);
    buildSpideyArm(1, rightShoulder, rightElbow);

    const buildSpideyLeg = (side: -1 | 1, hip: THREE.Group, knee: THREE.Group) => {
      hip.position.set(side * 0.12, -0.05, 0);
      pelvis.add(hip);
      const thigh = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.064, 0.42, 10), navyMat),
      );
      thigh.position.set(0, -0.21, 0);
      hip.add(thigh);
      knee.position.set(0, -0.42, 0);
      hip.add(knee);
      const boot = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.05, 0.41, 10), crimsonMat),
      );
      boot.position.set(0, -0.2, 0);
      knee.add(boot);
    };
    buildSpideyLeg(-1, leftHip, leftKnee);
    buildSpideyLeg(1, rightHip, rightKnee);
  } else {
    // Fighter Sculpt: Classical Greco-Roman Marble Colossus
    if (!sharedMarbleTex) sharedMarbleTex = makeMarbleTexture();
    const marbleMat = reg(
      new THREE.MeshStandardMaterial({
        map: sharedMarbleTex,
        color: 0xf5f5f4,
        roughness: 0.48,
        metalness: 0.08,
      }),
    );
    const darkStoneMat = reg(
      new THREE.MeshStandardMaterial({
        map: sharedMarbleTex,
        color: 0xa8a29e,
        roughness: 0.68,
        metalness: 0.05,
      }),
    );
    const bronzeMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.24,
        metalness: 0.86,
      }),
    );

    proceduralRoot.scale.setScalar(1.12);

    pelvis.position.set(0, 0.96, 0);
    proceduralRoot.add(pelvis);

    const waist = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.3), darkStoneMat));
    pelvis.add(waist);

    const bronzeBelt = addShadows(
      new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.09, 0.33), bronzeMat),
    );
    bronzeBelt.position.set(0, 0.08, 0);
    pelvis.add(bronzeBelt);

    torso.position.set(0, 0.12, 0);
    pelvis.add(torso);

    const chest = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.34), marbleMat));
    chest.position.set(0, 0.27, 0);
    torso.add(chest);

    [-0.14, 0.14].forEach((px) => {
      const pec = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), marbleMat));
      pec.position.set(px, 0.38, 0.17);
      torso.add(pec);
    });

    head.position.set(0, 0.56, 0);
    torso.add(head);

    const neck = addShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.1, 10), marbleMat),
    );
    neck.position.set(0, 0.02, 0);
    head.add(neck);

    const cranium = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.26), marbleMat));
    cranium.position.set(0, 0.19, 0);
    head.add(cranium);

    const beard = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.11, 0.12), darkStoneMat));
    beard.position.set(0, 0.1, 0.09);
    head.add(beard);

    const laurel = addShadows(
      new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.025, 6, 14), bronzeMat),
    );
    laurel.rotation.x = Math.PI * 0.45;
    laurel.position.set(0, 0.29, 0);
    head.add(laurel);

    const buildSculptArm = (side: -1 | 1, shoulder: THREE.Group, elbow: THREE.Group) => {
      shoulder.position.set(side * 0.36, 0.46, 0);
      torso.add(shoulder);

      const deltoid = addShadows(new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), marbleMat));
      shoulder.add(deltoid);

      const upper = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.3, 10), marbleMat),
      );
      upper.position.set(0, -0.16, 0);
      shoulder.add(upper);

      elbow.position.set(0, -0.32, 0);
      shoulder.add(elbow);
      const forearm = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.28, 10), marbleMat),
      );
      forearm.position.set(0, -0.14, 0);
      elbow.add(forearm);

      const bracer = addShadows(
        new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.15), bronzeMat),
      );
      bracer.position.set(0, -0.22, 0);
      elbow.add(bracer);

      const fist = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), marbleMat));
      fist.position.set(0, -0.32, 0.01);
      elbow.add(fist);
    };
    buildSculptArm(-1, leftShoulder, leftElbow);
    buildSculptArm(1, rightShoulder, rightElbow);

    const buildSculptLeg = (side: -1 | 1, hip: THREE.Group, knee: THREE.Group) => {
      hip.position.set(side * 0.15, -0.06, 0);
      pelvis.add(hip);
      const thigh = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.43, 10), marbleMat),
      );
      thigh.position.set(0, -0.21, 0);
      hip.add(thigh);

      knee.position.set(0, -0.43, 0);
      hip.add(knee);
      const shin = addShadows(
        new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.41, 10), marbleMat),
      );
      shin.position.set(0, -0.2, 0);
      knee.add(shin);

      const greave = addShadows(
        new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.17), bronzeMat),
      );
      greave.position.set(0, -0.2, 0.01);
      knee.add(greave);

      const foot = addShadows(
        new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.28), darkStoneMat),
      );
      foot.position.set(0, -0.43, 0.055);
      knee.add(foot);
    };
    buildSculptLeg(-1, leftHip, leftKnee);
    buildSculptLeg(1, rightHip, rightKnee);
  }

  if (!sharedShadowTex) {
    sharedShadowTex = makeContactShadowTexture();
  }
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 0.9),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.015, 0);
  root.add(contactShadow);

  return {
    characterId,
    disposed: false,
    glbLoadVersion: 0,
    root,
    bodyRoot,
    proceduralRoot,
    glbContainer,
    glbSkeleton: null,
    glbMixer: null,
    glbActions: {},
    activeGlbClip: null,
    pelvis,
    torso,
    head,
    leftShoulder,
    leftElbow,
    rightShoulder,
    rightElbow,
    leftHip,
    leftKnee,
    rightHip,
    rightKnee,
    spinBall,
    superAura,
    blueParts,
    contactShadow,
    flashMaterials,
    baseColors,
    baseEmissives,
    baseEmissiveIntensities,
  };
}

function computeMeshBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      (mesh as THREE.SkinnedMesh).skeleton?.update();
    }
    mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) {
      meshBox.copy(mesh.geometry.boundingBox);
      meshBox.applyMatrix4(mesh.matrixWorld);
      box.union(meshBox);
    }
  });
  if (box.isEmpty()) {
    box.setFromObject(root);
  }
  return box;
}

function buildGlbSkeletonMap(model: THREE.Object3D): GlbSkeletonMap | null {
  const bones: THREE.Bone[] = [];
  model.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones.push(obj as THREE.Bone);
    }
  });
  if (bones.length < 6) return null;

  const findBone = (patterns: string[]): THREE.Bone | undefined => {
    for (const pat of patterns) {
      const found = bones.find((b) => {
        const lower = b.name.toLowerCase();
        return (
          lower.includes(pat) &&
          !lower.includes('end') &&
          !lower.includes('nub') &&
          !lower.includes('leaf')
        );
      });
      if (found) return found;
    }
    return undefined;
  };

  const modelWorldQuat = new THREE.Quaternion();
  model.updateMatrixWorld(true);
  model.getWorldQuaternion(modelWorldQuat);
  const invModelWorldQuat = modelWorldQuat.clone().invert();

  const wrapBone = (
    bone: THREE.Bone | undefined,
    childBone?: THREE.Bone,
  ): MappedBone | undefined => {
    if (!bone) return undefined;
    const boneWorldQuat = new THREE.Quaternion();
    bone.getWorldQuaternion(boneWorldQuat);
    const restModelQuat = invModelWorldQuat.clone().multiply(boneWorldQuat);

    let restModelDir: THREE.Vector3 | undefined;
    let hingeModelAxis: THREE.Vector3 | undefined;
    if (childBone) {
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      bone.getWorldPosition(p0);
      childBone.getWorldPosition(p1);
      const diff = p1.sub(p0).applyQuaternion(invModelWorldQuat);
      if (diff.lengthSq() > 1e-6) {
        restModelDir = diff.normalize();
        const cross = new THREE.Vector3().crossVectors(
          restModelDir,
          new THREE.Vector3(0, 0, 1),
        );
        hingeModelAxis =
          cross.lengthSq() > 1e-4 ? cross.normalize() : new THREE.Vector3(-1, 0, 0);
      }
    }

    return {
      bone,
      restQuat: bone.quaternion.clone(),
      restModelQuat,
      restModelDir,
      hingeModelAxis,
    };
  };

  const pelvisB = findBone(['pelvis', 'hips']);
  const torsoB = findBone(['spine1', 'spine2', 'spine']);
  const headB = findBone(['head1', 'head']);
  const lShoulderB = findBone(['l_upperarm', 'leftarm', 'upperarm_l']);
  const lElbowB = findBone(['l_forearm', 'leftforearm', 'forearm_l']);
  const rShoulderB = findBone(['r_upperarm', 'rightarm', 'upperarm_r']);
  const rElbowB = findBone(['r_forearm', 'rightforearm', 'forearm_r']);
  const lHipB = findBone(['l_thigh', 'leftupleg', 'thigh_l']);
  const lKneeB = findBone(['l_calf', 'leftleg', 'calf_l']);
  const rHipB = findBone(['r_thigh', 'rightupleg', 'thigh_r']);
  const rKneeB = findBone(['r_calf', 'rightleg', 'calf_r']);

  if (!pelvisB && !torsoB) return null;

  return {
    model,
    pelvis: wrapBone(pelvisB),
    torso: wrapBone(torsoB),
    head: wrapBone(headB),
    leftShoulder: wrapBone(lShoulderB, lElbowB),
    leftElbow: wrapBone(lElbowB, lShoulderB),
    rightShoulder: wrapBone(rShoulderB, rElbowB),
    rightElbow: wrapBone(rElbowB, rShoulderB),
    leftHip: wrapBone(lHipB, lKneeB),
    leftKnee: wrapBone(lKneeB, lHipB),
    rightHip: wrapBone(rHipB, rKneeB),
    rightKnee: wrapBone(rKneeB, rHipB),
  };
}

function mountGlbScene(
  joints: FighterJoints,
  sceneRoot: THREE.Object3D,
  animations: THREE.AnimationClip[],
): void {
  // Dispose previous GLB container meshes cleanly
  while (joints.glbContainer.children.length > 0) {
    joints.glbContainer.remove(joints.glbContainer.children[0]);
  }
  joints.glbMixer?.stopAllAction();
  joints.glbMixer = null;
  joints.glbActions = {};
  joints.activeGlbClip = null;
  joints.glbSkeleton = null;

  const model = SkeletonUtils.clone(sceneRoot);

  // Temporarily mount at identity to measure true mesh bounds
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);

  const box = computeMeshBounds(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const targetHeight =
    joints.characterId === 'sonic'
      ? 1.36
      : joints.characterId === 'sculpt'
        ? 1.98
        : joints.characterId === 'gladiator'
          ? 1.9
          : 1.82;
  const scale = size.y > 0.001 ? targetHeight / size.y : 1;

  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  if (!sharedMarbleTex) sharedMarbleTex = makeMarbleTexture();

  model.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      if (mesh.geometry && !mesh.geometry.attributes.normal) {
        mesh.geometry.computeVertexNormals();
      }

      if (joints.characterId === 'sculpt') {
        mesh.material = new THREE.MeshStandardMaterial({
          map: sharedMarbleTex,
          color: 0xf5f5f4,
          roughness: 0.46,
          metalness: 0.08,
        });
      } else if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => m.clone());
      } else if (mesh.material) {
        mesh.material = mesh.material.clone();
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          // Tone down baked full-bright emissive maps (e.g. muay_thai) so 3D shading reads clearly
          if (m.emissiveMap && m.emissiveIntensity >= 0.8) {
            m.emissiveIntensity = 0.22;
          }
          joints.flashMaterials.push(m);
          joints.baseColors.push(m.color.clone());
          joints.baseEmissives.push(m.emissive.clone());
          joints.baseEmissiveIntensities.push(m.emissiveIntensity);
        }
      }
    }
  });

  joints.glbContainer.add(model);
  joints.glbContainer.visible = true;
  joints.proceduralRoot.visible = false;

  // Bind skeleton for procedural pose driving (Ronaldo, Gladiator, Spider-Man)
  joints.glbSkeleton = buildGlbSkeletonMap(model);

  // Only bind AnimationMixer clips if the GLB actually contains named gameplay clips
  // (ignoring Blender helper actions like CameraAction / Calibration).
  if (!joints.glbSkeleton && animations.length > 0) {
    const validClips = animations.filter((c) => {
      const lower = c.name.toLowerCase();
      return !lower.includes('camera') && !lower.includes('calibrat');
    });
    if (validClips.length > 0) {
      const mixer = new THREE.AnimationMixer(model);
      joints.glbMixer = mixer;
      for (const clip of validClips) {
        const lower = clip.name.toLowerCase();
        const action = mixer.clipAction(clip);
        if (lower.includes('idle')) joints.glbActions.idle = action;
        else if (lower.includes('run') || lower.includes('walk')) joints.glbActions.run = action;
        else if (lower.includes('jump')) joints.glbActions.jump = action;
        else if (lower.includes('kick') || lower.includes('attack')) joints.glbActions.kick = action;
        else if (lower.includes('celeb') || lower.includes('win') || lower.includes('siu')) {
          joints.glbActions.celebration = action;
        }
      }
      if (joints.glbActions.idle) {
        joints.glbActions.idle.play();
        joints.activeGlbClip = 'idle';
      }
    }
  }
}

export async function loadGlbForCharacter(joints: FighterJoints): Promise<void> {
  const url = CHARACTER_PROFILES[joints.characterId].glbUrl;
  const version = ++joints.glbLoadVersion;

  try {
    let promise = glbCache.get(url);
    if (!promise) {
      const loader = getGltfLoader();
      promise = loader.loadAsync(url).catch((err) => {
        glbCache.delete(url);
        throw err;
      });
      glbCache.set(url, promise);
    }

    const gltf = await promise;
    if (joints.disposed || joints.glbLoadVersion !== version) return;

    mountGlbScene(joints, gltf.scene, gltf.animations ?? []);
  } catch (err) {
    console.warn(`Failed to load GLB asset ${url}, keeping fallback rig:`, err);
  }
}

export async function loadCustomGlbModel(
  joints: FighterJoints,
  file: File,
): Promise<void> {
  const version = ++joints.glbLoadVersion;
  const buffer = await file.arrayBuffer();
  const loader = getGltfLoader();

  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, '', resolve, reject);
  });

  if (joints.disposed || joints.glbLoadVersion !== version) return;
  mountGlbScene(joints, gltf.scene, gltf.animations ?? []);
}

const _tmpAxis = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpDown = new THREE.Vector3(0, -1, 0);
const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();
const _tmpModelDelta = new THREE.Quaternion();
const _tmpInvRestModel = new THREE.Quaternion();

function applyModelAxisRotation(
  mapped: MappedBone | undefined,
  rx: number,
  ry: number,
  rz: number,
  slerpAlpha: number,
): void {
  if (!mapped) return;
  _tmpEuler.set(rx, ry, rz, 'YXZ');
  _tmpModelDelta.setFromEuler(_tmpEuler);

  _tmpInvRestModel.copy(mapped.restModelQuat).invert();
  // boneLocalDelta = restModelQuat^-1 * modelDelta * restModelQuat
  _tmpQuat
    .copy(_tmpInvRestModel)
    .multiply(_tmpModelDelta)
    .multiply(mapped.restModelQuat);
  _tmpQuat.premultiply(mapped.restQuat);
  mapped.bone.quaternion.slerp(_tmpQuat, slerpAlpha);
}

function applyLimbAim(
  mapped: MappedBone | undefined,
  sx: number,
  sy: number,
  sz: number,
  slerpAlpha: number,
): void {
  if (!mapped) return;
  if (!mapped.restModelDir) {
    applyModelAxisRotation(mapped, sx, sy, sz, slerpAlpha);
    return;
  }

  _tmpEuler.set(sx, sy, sz, 'YXZ');
  _tmpDir.copy(_tmpDown).applyEuler(_tmpEuler).normalize();
  _tmpModelDelta.setFromUnitVectors(mapped.restModelDir, _tmpDir);

  _tmpInvRestModel.copy(mapped.restModelQuat).invert();
  _tmpQuat
    .copy(_tmpInvRestModel)
    .multiply(_tmpModelDelta)
    .multiply(mapped.restModelQuat);
  _tmpQuat.premultiply(mapped.restQuat);
  mapped.bone.quaternion.slerp(_tmpQuat, slerpAlpha);
}

function applyHingeBend(
  mapped: MappedBone | undefined,
  bendAngle: number,
  slerpAlpha: number,
): void {
  if (!mapped) return;
  _tmpAxis.copy(mapped.hingeModelAxis ?? new THREE.Vector3(-1, 0, 0));
  _tmpAxis.applyQuaternion(_tmpInvRestModel.copy(mapped.restModelQuat).invert());
  _tmpQuat.setFromAxisAngle(_tmpAxis, bendAngle);
  _tmpQuat.premultiply(mapped.restQuat);
  mapped.bone.quaternion.slerp(_tmpQuat, slerpAlpha);
}

function computeTargetPose(fighter: FighterRuntime, elapsed: number): PoseTargets {
  const p: PoseTargets = { ...DEFAULT_POSE };
  const t = fighter.stateTime;
  const attacks = CHARACTER_ATTACKS[fighter.characterId];
  const cid = fighter.characterId;

  switch (fighter.state) {
    case 'idle': {
      const speed =
        cid === 'sonic' || cid === 'spiderman' ? 7.0 : cid === 'sculpt' ? 3.5 : 5.4;
      const bob = Math.sin(elapsed * speed + (fighter.id === 'p1' ? 0 : 1.4)) * 0.03;
      p.bodyY = -0.04 + bob;
      p.pelvisTiltX = 0.08;
      p.torsoLeanX = cid === 'sculpt' ? 0.08 : 0.16;
      p.torsoTwistY = -0.25;
      p.headTiltY = 0.2;
      p.lShoulderX = -0.95;
      p.lShoulderY = 0.25;
      p.lShoulderZ = 0.24;
      p.lElbowX = -1.45;
      p.rShoulderX = -0.82;
      p.rShoulderY = -0.2;
      p.rShoulderZ = -0.24;
      p.rElbowX = -1.65;
      p.lHipX = -0.32;
      p.lKneeX = 0.45;
      p.rHipX = 0.25;
      p.rKneeX = 0.22;
      break;
    }

    case 'walkForward':
    case 'walkBackward': {
      const dir = fighter.state === 'walkForward' ? 1 : -1;
      const freq =
        cid === 'sonic' || cid === 'spiderman' ? 15.5 : cid === 'sculpt' ? 8.5 : 12;
      const stride = Math.sin(elapsed * freq * dir);
      const lift = Math.abs(Math.cos(elapsed * freq));
      p.bodyY = -0.05 + lift * 0.05;
      p.torsoLeanX =
        dir > 0 ? (cid === 'sonic' ? 0.52 : cid === 'spiderman' ? 0.36 : 0.22) : -0.05;
      p.torsoTwistY = -0.15 + stride * 0.14;
      p.headTiltY = 0.14;
      p.lShoulderX =
        cid === 'sonic' && dir > 0 ? 0.65 : -0.85 + stride * 0.25;
      p.lElbowX = cid === 'sonic' && dir > 0 ? -0.45 : -1.45;
      p.rShoulderX =
        cid === 'sonic' && dir > 0 ? 0.65 : -0.85 - stride * 0.25;
      p.rElbowX = cid === 'sonic' && dir > 0 ? -0.45 : -1.55;
      p.lHipX = -0.15 + stride * 0.62;
      p.lKneeX = Math.max(0.15, 0.35 - stride * 0.32);
      p.rHipX = -0.15 - stride * 0.62;
      p.rKneeX = Math.max(0.15, 0.35 + stride * 0.32);
      break;
    }

    case 'dash': {
      p.bodyY = -0.14;
      p.pelvisTiltX = 0.25;
      p.torsoLeanX = cid === 'sonic' ? 0.68 : 0.46;
      p.torsoTwistY = -0.22;
      p.headTiltX = -0.35;
      p.lShoulderX = 0.65;
      p.lElbowX = -0.5;
      p.rShoulderX = 0.65;
      p.rElbowX = -0.5;
      p.lHipX = -0.88;
      p.lKneeX = 0.98;
      p.rHipX = 0.58;
      p.rKneeX = 0.45;
      break;
    }

    case 'backstep': {
      p.bodyY = 0.06;
      p.pelvisTiltX = -0.18;
      p.torsoLeanX = -0.2;
      p.lShoulderX = -1.1;
      p.lShoulderZ = 0.45;
      p.lElbowX = -1.35;
      p.rShoulderX = -1.1;
      p.rShoulderZ = -0.45;
      p.rElbowX = -1.35;
      p.lHipX = -0.6;
      p.lKneeX = 0.9;
      p.rHipX = 0.3;
      p.rKneeX = 0.65;
      break;
    }

    case 'crouch': {
      p.bodyY = -0.34;
      p.pelvisTiltX = 0.25;
      p.torsoLeanX = 0.32;
      p.torsoTwistY = -0.2;
      p.headTiltX = -0.22;
      p.headTiltY = 0.18;
      p.lShoulderX = -1.05;
      p.lElbowX = -1.65;
      p.rShoulderX = -0.95;
      p.rElbowX = -1.75;
      p.lHipX = -1.15;
      p.lKneeX = 1.65;
      p.rHipX = -0.85;
      p.rKneeX = 1.45;
      break;
    }

    case 'jump': {
      const rising = fighter.vy > 0;
      p.bodyY = rising ? 0.05 : -0.04;
      p.torsoLeanX = rising ? 0.18 : 0.28;
      p.lShoulderX = -1.2;
      p.lShoulderZ = 0.45;
      p.lElbowX = -1.2;
      p.rShoulderX = -1.1;
      p.rShoulderZ = -0.45;
      p.rElbowX = -1.2;
      p.lHipX = rising ? -0.95 : -0.6;
      p.lKneeX = rising ? 1.55 : 0.95;
      p.rHipX = rising ? -0.45 : -0.25;
      p.rKneeX = rising ? 1.15 : 0.55;
      break;
    }

    case 'block': {
      p.bodyY = -0.06;
      p.torsoLeanX = -0.14;
      p.torsoTwistY = 0.12;
      p.headTiltX = 0.15;
      p.lShoulderX = -1.45;
      p.lShoulderY = -0.55;
      p.lShoulderZ = -0.15;
      p.lElbowX = -1.65;
      p.rShoulderX = -1.35;
      p.rShoulderY = 0.55;
      p.rShoulderZ = 0.15;
      p.rElbowX = -1.65;
      p.lHipX = -0.4;
      p.lKneeX = 0.55;
      p.rHipX = 0.25;
      p.rKneeX = 0.35;
      break;
    }

    case 'marbleParry': {
      p.bodyY = -0.08;
      p.torsoLeanX = -0.08;
      p.torsoTwistY = -0.35;
      p.lShoulderX = -1.55;
      p.lShoulderY = -0.6;
      p.lElbowX = -1.75;
      p.rShoulderX = -1.55;
      p.rShoulderY = 0.6;
      p.rElbowX = -1.75;
      p.lHipX = -0.45;
      p.lKneeX = 0.65;
      p.rHipX = 0.35;
      p.rKneeX = 0.35;
      break;
    }

    case 'attack': {
      const spec = fighter.attackKind ? attacks[fighter.attackKind] : attacks.light1;
      const total = spec.startup + spec.active + spec.recovery;
      const norm = Math.min(1, t / Math.max(0.01, total));
      const strikePeak =
        t < spec.startup
          ? (t / Math.max(0.01, spec.startup)) * 0.35
          : t < spec.startup + spec.active
            ? 1.0
            : Math.max(
                0,
                1 - (t - spec.startup - spec.active) / Math.max(0.01, spec.recovery),
              );

      if (spec.kind === 'light1') {
        if (cid === 'ronaldo') {
          p.torsoLeanX = -0.25 * strikePeak;
          p.lHipX = -1.55 * strikePeak;
          p.lKneeX = 0.1;
          p.rHipX = 0.18;
          p.rKneeX = 0.22;
        } else {
          p.torsoLeanX = 0.24 * strikePeak;
          p.torsoTwistY = 0.6 * strikePeak;
          p.lShoulderX = -0.95 - 0.62 * strikePeak;
          p.lElbowX = -1.45 + 1.38 * strikePeak;
          p.rShoulderX = -0.95;
          p.rElbowX = -1.85;
        }
      } else if (spec.kind === 'light2') {
        if (cid === 'ronaldo' || cid === 'muay_thai') {
          p.bodyRotY = norm * Math.PI * 2;
          p.torsoLeanX = -0.28 * strikePeak;
          p.rHipX = -1.65 * strikePeak;
          p.rKneeX = 0.1;
        } else {
          p.torsoLeanX = 0.32 * strikePeak;
          p.torsoTwistY = -0.82 * strikePeak;
          p.rShoulderX = -0.9 - 0.72 * strikePeak;
          p.rElbowX = -1.55 + 1.48 * strikePeak;
          p.lShoulderX = -0.75;
          p.lElbowX = -1.85;
        }
      } else if (spec.kind === 'light3' || spec.kind === 'heavy') {
        if (cid === 'ronaldo' || cid === 'spiderman') {
          p.bodyY = 0.38 * Math.sin(norm * Math.PI);
          p.bodyRotX = -Math.PI * 1.15 * Math.sin(norm * Math.PI);
          p.rHipX = -1.65 * strikePeak;
          p.rKneeX = 0.08;
          p.lHipX = -0.45;
          p.lKneeX = 0.9;
        } else if (cid === 'sonic') {
          p.bodyY = -0.36;
          p.bodyRotY = norm * Math.PI * 2;
          p.rHipX = -1.35 * strikePeak;
          p.rKneeX = 0.1;
          p.lHipX = -1.0;
          p.lKneeX = 1.5;
        } else if (cid === 'muay_thai') {
          p.bodyRotY = norm * Math.PI * 2;
          p.torsoLeanX = 0.32 * strikePeak;
          p.rShoulderX = -1.45 * strikePeak;
          p.rElbowX = -1.85;
        } else {
          // Gladiator & Sculpt heavy cleave / haymaker
          p.bodyY = -0.08;
          p.torsoLeanX = 0.4 * strikePeak;
          p.torsoTwistY = -1.1 * strikePeak;
          p.rShoulderX = -1.52 * strikePeak;
          p.rShoulderY = 0.65 * strikePeak;
          p.rElbowX = -0.35 * strikePeak;
        }
      } else if (spec.kind === 'crouchHeavy') {
        const isStartup = t < spec.startup;
        const rise = isStartup ? 0 : strikePeak;
        p.bodyY = isStartup ? -0.4 : -0.04 + 0.32 * rise;
        p.torsoLeanX = isStartup ? 0.38 : -0.25 * rise;
        p.torsoTwistY = isStartup ? 0.4 : -0.65 * rise;
        p.rShoulderX = isStartup ? -0.2 : -2.65 * rise;
        p.rElbowX = isStartup ? -1.8 : -0.75 * rise;
        if (cid === 'ronaldo' || cid === 'muay_thai') {
          p.rHipX = isStartup ? -0.3 : -1.85 * rise;
          p.rKneeX = 1.55 * rise;
        }
      } else if (spec.kind === 'airStrike') {
        p.torsoLeanX = -0.3;
        p.rHipX = -1.4;
        p.rKneeX = 0.12;
      } else if (spec.kind === 'skill1') {
        if (cid === 'ronaldo') {
          p.torsoLeanX = -0.25 * strikePeak;
          p.torsoTwistY = 0.72 * strikePeak;
          p.lShoulderX = -0.7;
          p.lShoulderZ = 0.85;
          p.lElbowX = -0.5;
          p.rHipX = t < spec.startup ? 0.85 : -1.55 * strikePeak;
          p.rKneeX = t < spec.startup ? 1.15 : 0.1;
        } else if (cid === 'gladiator') {
          // Pilum Spear Throw
          const windup = t < spec.startup;
          p.torsoLeanX = windup ? -0.28 : 0.42 * strikePeak;
          p.torsoTwistY = windup ? -0.85 : 0.75 * strikePeak;
          p.rShoulderX = windup ? -2.35 : -1.25 * strikePeak;
          p.rElbowX = windup ? -1.4 : -0.15;
          p.lShoulderX = -1.1;
        } else if (cid === 'spiderman') {
          // Web-Shooter Blast
          p.torsoLeanX = 0.25 * strikePeak;
          p.rShoulderX = -1.55 * strikePeak;
          p.rElbowX = -0.1;
          p.lShoulderX = -1.35 * strikePeak;
          p.lElbowX = -0.15;
        } else if (cid === 'muay_thai') {
          // Tiger Knee Surge
          p.torsoLeanX = -0.22 * strikePeak;
          p.rHipX = -1.75 * strikePeak;
          p.rKneeX = 1.7;
        } else if (cid === 'sculpt') {
          const isStartup = t < spec.startup;
          p.bodyY = isStartup ? 0.18 : -0.35;
          p.torsoLeanX = isStartup ? -0.2 : 0.85;
          p.lShoulderX = isStartup ? -2.4 : -0.8;
          p.lElbowX = -0.3;
          p.rShoulderX = isStartup ? -2.4 : -0.8;
          p.rElbowX = -0.3;
        }
      } else if (spec.kind === 'skill2') {
        if (cid === 'ronaldo') {
          p.bodyY = -0.15;
          p.torsoLeanX = 0.48;
          p.torsoTwistY = Math.sin(t * 24) * 0.45;
          p.lHipX = -0.75;
          p.rHipX = 0.45;
        } else if (cid === 'gladiator') {
          // Aegis Shield Charge
          p.bodyY = -0.12;
          p.torsoLeanX = 0.42;
          p.lShoulderX = -1.5;
          p.lShoulderY = -0.6;
          p.lElbowX = -1.5;
        } else if (cid === 'muay_thai') {
          // Iron Shin Sweep
          p.bodyY = -0.32;
          p.bodyRotY = norm * Math.PI * 1.5;
          p.rHipX = -1.35 * strikePeak;
          p.rKneeX = 0.1;
        } else if (cid === 'spiderman') {
          // Web-Zip Strike
          p.torsoLeanX = 0.45;
          p.rShoulderX = -2.2;
          p.rElbowX = -0.2;
          p.lHipX = -1.1;
          p.lKneeX = 0.2;
        } else if (cid === 'sculpt') {
          p.torsoLeanX = 0.38 * strikePeak;
          p.rShoulderX = -1.55 * strikePeak;
          p.rElbowX = -0.25;
        }
      } else if (spec.kind === 'ultimate') {
        if (cid === 'ronaldo') {
          if (t < spec.startup) {
            p.bodyRotY = (t / spec.startup) * Math.PI * 2;
            p.torsoLeanX = 0.1;
            p.lShoulderX = -1.2;
            p.rShoulderX = -1.2;
          } else {
            p.bodyY = -0.1;
            p.torsoLeanX = -0.18;
            p.headTiltX = -0.25;
            p.lShoulderX = 0.35;
            p.lShoulderZ = 1.25;
            p.lElbowX = -0.15;
            p.rShoulderX = 0.35;
            p.rShoulderZ = -1.25;
            p.rElbowX = -0.15;
            p.lHipX = -0.35;
            p.lHipZ = 0.35;
            p.lKneeX = 0.35;
            p.rHipX = -0.25;
            p.rHipZ = -0.35;
            p.rKneeX = 0.35;
          }
        } else if (cid === 'sonic' || cid === 'muay_thai' || cid === 'spiderman') {
          p.bodyRotY = t * 28;
          p.torsoLeanX = 0.55;
          p.lShoulderX = -1.5;
          p.rShoulderX = -1.5;
        } else {
          // Gladiator Champion Execution / Sculpt Titan Crush
          if (t < spec.startup) {
            p.bodyRotX = t * 14;
            p.lShoulderX = -2.2;
            p.rShoulderX = -2.2;
          } else {
            p.bodyY = -0.4;
            p.torsoLeanX = 0.88;
            p.lShoulderX = -0.9;
            p.rShoulderX = -0.9;
            p.lHipX = -0.95;
            p.lKneeX = 1.45;
          }
        }
      }
      break;
    }

    case 'guardBreak': {
      const shiver = Math.sin(t * 24) * 0.12;
      p.bodyY = -0.06;
      p.torsoLeanX = -0.52 + shiver;
      p.headTiltX = -0.55;
      p.lShoulderZ = 1.25;
      p.rShoulderZ = -1.25;
      break;
    }

    case 'hitStun': {
      const wobble = Math.sin(t * 28) * 0.08;
      p.bodyY = -0.05;
      p.torsoLeanX = -0.42 + wobble;
      p.torsoTwistY = 0.25;
      p.headTiltX = -0.45;
      p.lShoulderZ = 0.65;
      p.rShoulderZ = -0.65;
      break;
    }

    case 'knockdown':
    case 'ko': {
      if (fighter.state === 'ko' || fighter.knockdownPhase !== 'rise') {
        p.bodyY = -0.74;
        p.pelvisTiltX = -Math.PI * 0.48;
        p.lShoulderZ = 0.75;
        p.rShoulderZ = -0.75;
      } else {
        p.bodyY = -0.25;
        p.pelvisTiltX = 0.2;
        p.torsoLeanX = 0.35;
      }
      break;
    }

    case 'victory': {
      if (cid === 'ronaldo') {
        p.torsoLeanX = -0.15;
        p.lShoulderX = 0.25;
        p.lShoulderZ = 1.18;
        p.lElbowX = -0.15;
        p.rShoulderX = 0.25;
        p.rShoulderZ = -1.18;
        p.rElbowX = -0.15;
        p.lHipZ = 0.28;
        p.rHipZ = -0.28;
      } else {
        p.torsoLeanX = -0.08;
        p.rShoulderX = -2.65;
        p.rShoulderZ = -0.22;
        p.rElbowX = -0.35;
      }
      break;
    }
  }

  return p;
}

export function updateFighterRig(
  joints: FighterJoints,
  fighter: FighterRuntime,
  dt: number,
  elapsed: number,
): void {
  joints.root.position.set(fighter.x, fighter.y, 0);

  const targetRotY = fighter.facing === 1 ? Math.PI * 0.4 : -Math.PI * 0.4;
  joints.root.rotation.y = THREE.MathUtils.damp(joints.root.rotation.y, targetRotY, 18, dt);

  const squash = fighter.landingSquash;
  let scaleY = 1 - squash * 0.16;
  let scaleXZ = 1 + squash * 0.1;

  const isSonicBall =
    fighter.characterId === 'sonic' &&
    ((fighter.state === 'attack' &&
      (fighter.attackKind === 'skill1' ||
        fighter.attackKind === 'skill2' ||
        fighter.attackKind === 'airStrike')) ||
      fighter.state === 'dash');

  if (joints.spinBall) {
    joints.spinBall.visible = isSonicBall;
    joints.pelvis.visible = !isSonicBall;
    if (isSonicBall) {
      joints.spinBall.rotation.x += dt * 38;
      joints.spinBall.rotation.y += dt * 14;
      scaleY *= 0.92 + Math.sin(elapsed * 40) * 0.08;
      scaleXZ *= 1.08 - Math.sin(elapsed * 40) * 0.06;
    }
  }

  // If Sonic's GLB is visible while spinning into ball mode, hide GLB briefly so spinBall renders cleanly
  if (fighter.characterId === 'sonic' && joints.glbContainer.children.length > 0) {
    joints.glbContainer.visible = !isSonicBall;
  }

  if (joints.superAura) {
    joints.superAura.visible = fighter.superFormTimer > 0;
    if (joints.superAura.visible) {
      const pulse = 1 + Math.sin(elapsed * 22) * 0.12;
      joints.superAura.scale.setScalar(pulse);
    }
  }

  joints.bodyRoot.scale.set(scaleXZ, scaleY, scaleXZ);

  joints.contactShadow.position.y = -fighter.y + 0.015;
  const heightFade = THREE.MathUtils.clamp(1 - fighter.y * 0.22, 0.32, 1);
  joints.contactShadow.scale.setScalar(heightFade);
  (joints.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.55 * heightFade;

  const target = computeTargetPose(fighter, elapsed);
  const speed = fighter.state === 'attack' || fighter.state === 'hitStun' ? 30 : 17;

  joints.bodyRoot.position.y = THREE.MathUtils.damp(
    joints.bodyRoot.position.y,
    target.bodyY,
    speed,
    dt,
  );
  joints.bodyRoot.rotation.x = THREE.MathUtils.damp(
    joints.bodyRoot.rotation.x,
    target.bodyRotX,
    speed,
    dt,
  );
  joints.bodyRoot.rotation.y = THREE.MathUtils.damp(
    joints.bodyRoot.rotation.y,
    target.bodyRotY,
    speed,
    dt,
  );

  // Drive GLB skeleton bones (Ronaldo, Gladiator, Spider-Man) or whole-body GLB motion (Sonic, Sculpt, Muay Thai)
  if (joints.glbContainer.visible) {
    const skel = joints.glbSkeleton;
    if (skel) {
      const slerpAlpha = 1 - Math.exp(-speed * dt);
      applyModelAxisRotation(skel.pelvis, target.pelvisTiltX, 0, target.pelvisTiltZ, slerpAlpha);
      applyModelAxisRotation(skel.torso, target.torsoLeanX, target.torsoTwistY, 0, slerpAlpha);
      applyModelAxisRotation(skel.head, target.headTiltX, target.headTiltY, 0, slerpAlpha);

      applyLimbAim(
        skel.leftShoulder,
        target.lShoulderX,
        target.lShoulderY,
        target.lShoulderZ,
        slerpAlpha,
      );
      applyHingeBend(skel.leftElbow, target.lElbowX, slerpAlpha);

      applyLimbAim(
        skel.rightShoulder,
        target.rShoulderX,
        target.rShoulderY,
        target.rShoulderZ,
        slerpAlpha,
      );
      applyHingeBend(skel.rightElbow, target.rElbowX, slerpAlpha);

      applyLimbAim(skel.leftHip, target.lHipX, 0, target.lHipZ, slerpAlpha);
      applyHingeBend(skel.leftKnee, target.lKneeX, slerpAlpha);

      applyLimbAim(skel.rightHip, target.rHipX, 0, target.rHipZ, slerpAlpha);
      applyHingeBend(skel.rightKnee, target.rKneeX, slerpAlpha);
    } else {
      // Unrigged static GLB procedural motion (Sonic, Fighter Sculpt, Muay Thai)
      if (joints.glbMixer) {
        joints.glbMixer.update(dt);
      }

      let gPosY = 0;
      let gRotX = 0;
      let gRotY = 0;
      let gRotZ = 0;
      let gScaleY = 1;
      let gScaleXZ = 1;

      if (fighter.state === 'crouch') {
        gScaleY = 0.72;
        gScaleXZ = 1.12;
        gRotX = 0.24;
      } else if (fighter.state === 'walkForward' || fighter.state === 'walkBackward') {
        const dir = fighter.state === 'walkForward' ? 1 : -1;
        const freq = fighter.characterId === 'sonic' ? 16 : 11;
        gPosY = Math.abs(Math.sin(elapsed * freq)) * 0.08;
        gRotX = dir > 0 ? (fighter.characterId === 'sonic' ? 0.42 : 0.22) : -0.1;
        gRotZ = Math.sin(elapsed * freq) * 0.08;
      } else if (fighter.state === 'dash') {
        gRotX = 0.48;
      } else if (fighter.state === 'block' || fighter.state === 'marbleParry') {
        gRotX = -0.18;
        gScaleY = 0.94;
      } else if (fighter.state === 'hitStun' || fighter.state === 'guardBreak') {
        gRotX = -0.38;
        gRotZ = Math.sin(fighter.stateTime * 28) * 0.1;
      } else if (fighter.state === 'knockdown' || fighter.state === 'ko') {
        if (fighter.state === 'ko' || fighter.knockdownPhase !== 'rise') {
          gPosY = 0.28;
          gRotX = -Math.PI * 0.46;
        }
      } else if (fighter.state === 'attack') {
        const spec = fighter.attackKind
          ? CHARACTER_ATTACKS[fighter.characterId][fighter.attackKind]
          : null;
        if (spec) {
          const total = spec.startup + spec.active + spec.recovery;
          const norm = Math.min(1, fighter.stateTime / Math.max(0.01, total));
          if (spec.kind === 'light1') {
            gRotX = 0.24 * Math.sin(norm * Math.PI);
            gRotY = 0.45 * Math.sin(norm * Math.PI);
          } else if (spec.kind === 'light2') {
            gRotX = 0.28 * Math.sin(norm * Math.PI);
            gRotY = -0.55 * Math.sin(norm * Math.PI);
          } else if (spec.kind === 'crouchHeavy') {
            gPosY = 0.24 * Math.sin(norm * Math.PI);
            gRotX = -0.22 * Math.sin(norm * Math.PI);
          } else if (spec.kind === 'skill1' && fighter.characterId === 'muay_thai') {
            gRotX = 0.35;
            gPosY = 0.18;
          } else if (spec.kind === 'skill1' && fighter.characterId === 'sculpt') {
            gRotX = fighter.stateTime < spec.startup ? -0.25 : 0.72;
            gPosY = fighter.stateTime < spec.startup ? 0.22 : -0.15;
          }
        }
      }

      joints.glbContainer.position.y = THREE.MathUtils.damp(
        joints.glbContainer.position.y,
        gPosY,
        speed,
        dt,
      );
      joints.glbContainer.rotation.x = THREE.MathUtils.damp(
        joints.glbContainer.rotation.x,
        gRotX,
        speed,
        dt,
      );
      joints.glbContainer.rotation.y = THREE.MathUtils.damp(
        joints.glbContainer.rotation.y,
        gRotY,
        speed,
        dt,
      );
      joints.glbContainer.rotation.z = THREE.MathUtils.damp(
        joints.glbContainer.rotation.z,
        gRotZ,
        speed,
        dt,
      );
      joints.glbContainer.scale.set(
        THREE.MathUtils.damp(joints.glbContainer.scale.x, gScaleXZ, speed, dt),
        THREE.MathUtils.damp(joints.glbContainer.scale.y, gScaleY, speed, dt),
        THREE.MathUtils.damp(joints.glbContainer.scale.z, gScaleXZ, speed, dt),
      );
    }
  } else {
    // Procedural fallback rig pose updates
    joints.pelvis.rotation.x = THREE.MathUtils.damp(
      joints.pelvis.rotation.x,
      target.pelvisTiltX,
      speed,
      dt,
    );
    joints.pelvis.rotation.z = THREE.MathUtils.damp(
      joints.pelvis.rotation.z,
      target.pelvisTiltZ,
      speed,
      dt,
    );
    joints.torso.rotation.y = THREE.MathUtils.damp(
      joints.torso.rotation.y,
      target.torsoTwistY,
      speed,
      dt,
    );
    joints.torso.rotation.x = THREE.MathUtils.damp(
      joints.torso.rotation.x,
      target.torsoLeanX,
      speed,
      dt,
    );
    joints.head.rotation.x = THREE.MathUtils.damp(
      joints.head.rotation.x,
      target.headTiltX,
      speed,
      dt,
    );
    joints.head.rotation.y = THREE.MathUtils.damp(
      joints.head.rotation.y,
      target.headTiltY,
      speed,
      dt,
    );

    joints.leftShoulder.rotation.x = THREE.MathUtils.damp(
      joints.leftShoulder.rotation.x,
      target.lShoulderX,
      speed,
      dt,
    );
    joints.leftShoulder.rotation.y = THREE.MathUtils.damp(
      joints.leftShoulder.rotation.y,
      target.lShoulderY,
      speed,
      dt,
    );
    joints.leftShoulder.rotation.z = THREE.MathUtils.damp(
      joints.leftShoulder.rotation.z,
      target.lShoulderZ,
      speed,
      dt,
    );
    joints.leftElbow.rotation.x = THREE.MathUtils.damp(
      joints.leftElbow.rotation.x,
      target.lElbowX,
      speed,
      dt,
    );

    joints.rightShoulder.rotation.x = THREE.MathUtils.damp(
      joints.rightShoulder.rotation.x,
      target.rShoulderX,
      speed,
      dt,
    );
    joints.rightShoulder.rotation.y = THREE.MathUtils.damp(
      joints.rightShoulder.rotation.y,
      target.rShoulderY,
      speed,
      dt,
    );
    joints.rightShoulder.rotation.z = THREE.MathUtils.damp(
      joints.rightShoulder.rotation.z,
      target.rShoulderZ,
      speed,
      dt,
    );
    joints.rightElbow.rotation.x = THREE.MathUtils.damp(
      joints.rightElbow.rotation.x,
      target.rElbowX,
      speed,
      dt,
    );

    joints.leftHip.rotation.x = THREE.MathUtils.damp(
      joints.leftHip.rotation.x,
      target.lHipX,
      speed,
      dt,
    );
    joints.leftHip.rotation.z = THREE.MathUtils.damp(
      joints.leftHip.rotation.z,
      target.lHipZ,
      speed,
      dt,
    );
    joints.leftKnee.rotation.x = THREE.MathUtils.damp(
      joints.leftKnee.rotation.x,
      target.lKneeX,
      speed,
      dt,
    );

    joints.rightHip.rotation.x = THREE.MathUtils.damp(
      joints.rightHip.rotation.x,
      target.rHipX,
      speed,
      dt,
    );
    joints.rightHip.rotation.z = THREE.MathUtils.damp(
      joints.rightHip.rotation.z,
      target.rHipZ,
      speed,
      dt,
    );
    joints.rightKnee.rotation.x = THREE.MathUtils.damp(
      joints.rightKnee.rotation.x,
      target.rKneeX,
      speed,
      dt,
    );
  }

  for (let i = 0; i < joints.blueParts.length; i++) {
    const mat = joints.blueParts[i];
    if (fighter.superFormTimer > 0) {
      mat.color.setHex(0xfacc15);
    } else {
      mat.color.setHex(0x1d4ed8);
    }
  }

  const isSuperAttack = fighter.state === 'attack' && fighter.attackKind === 'ultimate';
  for (let i = 0; i < joints.flashMaterials.length; i++) {
    const mat = joints.flashMaterials[i];
    const baseEm = joints.baseEmissives[i];
    const baseInt = joints.baseEmissiveIntensities[i];
    if (fighter.parryFlash > 0) {
      mat.emissive.setHex(0xfde047);
      mat.emissiveIntensity = Math.max(baseInt, fighter.parryFlash * 2.5);
    } else if (fighter.hitFlash > 0) {
      mat.emissive.setHex(0xff5522);
      mat.emissiveIntensity = Math.max(baseInt, fighter.hitFlash * 2.2);
    } else if (fighter.guardFlash > 0) {
      mat.emissive.setHex(0x38bdf8);
      mat.emissiveIntensity = Math.max(baseInt, fighter.guardFlash * 1.8);
    } else if (fighter.superFormTimer > 0 || isSuperAttack) {
      mat.emissive.setHex(0xf59e0b);
      mat.emissiveIntensity = Math.max(baseInt, 0.9);
    } else if (fighter.state === 'marbleParry') {
      mat.emissive.setHex(0xfbbf24);
      mat.emissiveIntensity = Math.max(baseInt, 0.55);
    } else if (fighter.superArmorActive) {
      mat.emissive.setHex(0xf97316);
      mat.emissiveIntensity = Math.max(baseInt, 0.45);
    } else {
      mat.emissive.copy(baseEm);
      mat.emissiveIntensity = baseInt;
    }
  }
}
