import * as THREE from 'three';
import { ProjectileRuntime } from './types';

interface SparkParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface StrikeArc {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  spinRate: number;
}

interface AfterimageGhost {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 140;
const MAX_RINGS = 14;
const MAX_ARCS = 12;
const MAX_AFTERIMAGES = 16;

export class PooledVfxSystem {
  public readonly group = new THREE.Group();
  private particles: SparkParticle[] = [];
  private rings: ShockRing[] = [];
  private arcs: StrikeArc[] = [];
  private afterimages: AfterimageGhost[] = [];
  private projectileMeshes = new Map<number, THREE.Group>();

  private particleGeom: THREE.BoxGeometry;
  private ringGeom: THREE.RingGeometry;
  private arcGeom: THREE.RingGeometry;
  private ghostGeom: THREE.CapsuleGeometry;
  private footballGeom: THREE.IcosahedronGeometry;
  private rockSpikeGeom: THREE.ConeGeometry;
  private spearShaftGeom: THREE.CylinderGeometry;
  private spearTipGeom: THREE.ConeGeometry;

  constructor() {
    this.particleGeom = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffaa33,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3,
        gravity: -18,
      });
    }

    this.ringGeom = new THREE.RingGeometry(0.22, 0.34, 24);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffcc44,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.25,
        maxScale: 3.5,
      });
    }

    this.arcGeom = new THREE.RingGeometry(0.45, 0.72, 18, 1, -0.7, 1.55);
    for (let i = 0; i < MAX_ARCS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff7733,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.arcGeom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.arcs.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.14,
        spinRate: 4,
      });
    }

    this.ghostGeom = new THREE.CapsuleGeometry(0.26, 0.9, 4, 8);
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ghostGeom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.afterimages.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.24,
      });
    }

    this.footballGeom = new THREE.IcosahedronGeometry(0.24, 1);
    this.rockSpikeGeom = new THREE.ConeGeometry(0.32, 1.05, 5);
    this.spearShaftGeom = new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8);
    this.spearTipGeom = new THREE.ConeGeometry(0.09, 0.34, 6);
  }

  public spawnAfterimage(x: number, y: number, colorHex: number): void {
    for (let i = 0; i < this.afterimages.length; i++) {
      const g = this.afterimages[i];
      if (g.active) continue;
      g.active = true;
      g.life = 0;
      g.maxLife = 0.24;
      g.mesh.position.set(x, y + 0.85, -0.05);
      g.mesh.visible = true;
      const mat = g.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.46;
      break;
    }
  }

  public spawnStrikeArc(
    x: number,
    y: number,
    facing: 1 | -1,
    colorHex: number,
    scale = 1.0,
    tiltZ = 0,
  ): void {
    for (let i = 0; i < this.arcs.length; i++) {
      const a = this.arcs[i];
      if (a.active) continue;
      a.active = true;
      a.life = 0;
      a.maxLife = 0.14;
      a.spinRate = facing * 6.5;

      a.mesh.position.set(x + facing * 0.42, y, 0.18);
      a.mesh.scale.set(facing * scale, scale, 1);
      a.mesh.rotation.set(0, 0, tiltZ);
      a.mesh.visible = true;
      const mat = a.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.85;
      break;
    }
  }

  public spawnHitBurst(
    x: number,
    y: number,
    heavy: boolean,
    blocked: boolean,
    counter = false,
  ): void {
    const count = blocked ? 10 : counter ? 26 : heavy ? 22 : 12;
    const baseColor = blocked
      ? 0x38bdf8
      : counter
        ? 0xfef08a
        : heavy
          ? 0xff7722
          : 0xffcc44;

    this.spawnParticles(x, y, count, baseColor, heavy || counter ? 8.2 : 4.8, blocked ? -10 : -20);
    this.spawnRing(x, y, baseColor, counter ? 5.2 : heavy ? 4.4 : 2.5);
  }

  public spawnRadialShockwave(x: number, y: number, colorHex: number): void {
    this.spawnParticles(x, y, 32, colorHex, 10.5, -14);
    this.spawnRing(x, y, colorHex, 8.2);
    this.spawnRing(x, y + 0.15, 0xffffff, 6.2);
  }

  public spawnParryBurst(x: number, y: number): void {
    this.spawnParticles(x, y, 20, 0xfde047, 7.6, -8);
    this.spawnRing(x, y, 0xfef08a, 4.8);
    this.spawnRing(x, y, 0x38bdf8, 3.4);
  }

  public spawnWallBounce(x: number, y: number): void {
    this.spawnParticles(x, y, 18, 0xfb923c, 7.2, -16);
    this.spawnRing(x, y, 0xffedd5, 4.2);
  }

  public spawnDust(x: number, y = 0.06, count = 6): void {
    this.spawnParticles(x, y, count, 0xd6bfa6, 3.2, -3);
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    colorHex: number,
    baseSpeed: number,
    gravity: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      p.active = true;
      p.life = 0;
      p.maxLife = 0.26 + Math.random() * 0.18;
      p.gravity = gravity;

      const angle = Math.random() * Math.PI * 2;
      const speed = baseSpeed + Math.random() * 4.5;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed + 1.8;
      p.vz = (Math.random() - 0.5) * 3.5;

      p.mesh.position.set(x, y, (Math.random() - 0.5) * 0.2);
      p.mesh.scale.setScalar(1.1);
      p.mesh.visible = true;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 1;

      spawned++;
    }
  }

  private spawnRing(x: number, y: number, colorHex: number, maxScale: number): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.active) continue;
      r.active = true;
      r.life = 0;
      r.maxLife = 0.28;
      r.maxScale = maxScale;
      r.mesh.position.set(x, y, 0.25);
      r.mesh.scale.setScalar(0.35);
      r.mesh.visible = true;
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.9;
      break;
    }
  }

  public syncProjectiles(projectiles: ProjectileRuntime[], dt: number): void {
    const activeIds = new Set<number>();

    for (const proj of projectiles) {
      activeIds.add(proj.id);
      let meshGroup = this.projectileMeshes.get(proj.id);
      if (!meshGroup) {
        meshGroup = new THREE.Group();
        if (proj.kind === 'football') {
          const ball = new THREE.Mesh(
            this.footballGeom,
            new THREE.MeshStandardMaterial({
              color: 0xfef08a,
              emissive: 0xf59e0b,
              emissiveIntensity: 1.4,
              roughness: 0.25,
              metalness: 0.2,
            }),
          );
          const halo = new THREE.Mesh(
            this.ringGeom,
            new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.75,
            }),
          );
          halo.scale.setScalar(1.1);
          meshGroup.add(ball);
          meshGroup.add(halo);
        } else if (proj.kind === 'spear') {
          const shaft = new THREE.Mesh(
            this.spearShaftGeom,
            new THREE.MeshStandardMaterial({
              color: 0x78350f,
              emissive: 0xd97706,
              emissiveIntensity: 0.6,
              roughness: 0.5,
            }),
          );
          shaft.rotation.z = Math.PI * 0.5;
          const tip = new THREE.Mesh(
            this.spearTipGeom,
            new THREE.MeshStandardMaterial({
              color: 0xfde047,
              emissive: 0xf59e0b,
              emissiveIntensity: 1.5,
              metalness: 0.85,
              roughness: 0.2,
            }),
          );
          tip.rotation.z = -proj.facing * Math.PI * 0.5;
          tip.position.x = proj.facing * 0.65;
          meshGroup.add(shaft);
          meshGroup.add(tip);
        } else if (proj.kind === 'web') {
          const orb = new THREE.Mesh(
            this.footballGeom,
            new THREE.MeshStandardMaterial({
              color: 0xf8fafc,
              emissive: 0x38bdf8,
              emissiveIntensity: 1.35,
              roughness: 0.3,
              wireframe: true,
            }),
          );
          const core = new THREE.Mesh(
            this.ringGeom,
            new THREE.MeshBasicMaterial({
              color: 0xffffff,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.85,
            }),
          );
          core.scale.setScalar(0.95);
          meshGroup.add(orb);
          meshGroup.add(core);
        } else {
          // Jagged 3-spike seismic marble rock wave
          for (let s = -1; s <= 1; s++) {
            const spike = new THREE.Mesh(
              this.rockSpikeGeom,
              new THREE.MeshStandardMaterial({
                color: 0xd6d3d1,
                emissive: 0xf97316,
                emissiveIntensity: 0.65,
                roughness: 0.72,
                metalness: 0.08,
              }),
            );
            spike.position.set(s * 0.28, 0.42 - Math.abs(s) * 0.14, 0);
            spike.rotation.z = -proj.facing * 0.18;
            meshGroup.add(spike);
          }
        }
        this.group.add(meshGroup);
        this.projectileMeshes.set(proj.id, meshGroup);
      }

      meshGroup.position.set(proj.x, proj.y, 0);
      if (proj.kind === 'football' || proj.kind === 'web') {
        meshGroup.rotation.z -= proj.facing * dt * 20;
        meshGroup.rotation.y += dt * 10;
      } else if (proj.kind === 'spear') {
        meshGroup.rotation.x += dt * 16;
      } else {
        const pulse = 0.85 + Math.sin(proj.life * 28) * 0.15;
        meshGroup.scale.set(1, pulse, 1);
      }
    }

    for (const [id, group] of this.projectileMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(group);
        group.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            ((c as THREE.Mesh).material as THREE.Material).dispose();
          }
        });
        this.projectileMeshes.delete(id);
      }
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const norm = p.life / p.maxLife;
      p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.04, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 10 * dt;
      p.mesh.rotation.y += 12 * dt;
      p.mesh.scale.setScalar(1 - norm * 0.7);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - norm;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const norm = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - norm, 3);
      r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - norm);
    }

    for (let i = 0; i < this.arcs.length; i++) {
      const a = this.arcs[i];
      if (!a.active) continue;
      a.life += dt;
      if (a.life >= a.maxLife) {
        a.active = false;
        a.mesh.visible = false;
        continue;
      }
      const norm = a.life / a.maxLife;
      a.mesh.rotation.z += a.spinRate * dt;
      (a.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - norm);
    }

    for (let i = 0; i < this.afterimages.length; i++) {
      const g = this.afterimages[i];
      if (!g.active) continue;
      g.life += dt;
      if (g.life >= g.maxLife) {
        g.active = false;
        g.mesh.visible = false;
        continue;
      }
      const norm = g.life / g.maxLife;
      (g.mesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - norm);
    }
  }

  public dispose(): void {
    this.particleGeom.dispose();
    this.ringGeom.dispose();
    this.arcGeom.dispose();
    this.ghostGeom.dispose();
    this.footballGeom.dispose();
    this.rockSpikeGeom.dispose();
    this.spearShaftGeom.dispose();
    this.spearTipGeom.dispose();
    this.particles.forEach((p) => (p.mesh.material as THREE.Material).dispose());
    this.rings.forEach((r) => (r.mesh.material as THREE.Material).dispose());
    this.arcs.forEach((a) => (a.mesh.material as THREE.Material).dispose());
    this.afterimages.forEach((g) => (g.mesh.material as THREE.Material).dispose());
    for (const group of this.projectileMeshes.values()) {
      group.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          ((c as THREE.Mesh).material as THREE.Material).dispose();
        }
      });
    }
    this.projectileMeshes.clear();
  }
}
