import * as THREE from 'three';
import { BattleArena, createBattleArena, detectSoftwareGl } from './arena';
import { arcadeAudio } from './audio';
import {
  CombatEvents,
  CpuBrain,
  createFighterRuntime,
  resetFighterForRound,
  resolveHitDetection,
  resolvePushboxes,
  updateFighterState,
  updateProjectiles,
} from './combat';
import {
  createFighterRig,
  FighterJoints,
  loadCustomGlbModel,
  loadGlbForCharacter,
  updateFighterRig,
} from './fighterRig';
import { DualInputManager } from './input';
import {
  ArenaId,
  AttackKind,
  CHARACTER_PROFILES,
  CharacterId,
  Difficulty,
  FighterId,
  FighterInput,
  FighterRuntime,
  HudCallout,
  HudSnapshot,
  MatchPhase,
  ProjectileRuntime,
  ROUND_DURATION_SECONDS,
  ROUNDS_TO_WIN,
} from './types';
import { PooledVfxSystem } from './vfx';

const EMPTY_INPUT: FighterInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  leftPunchPressed: false,
  rightPunchPressed: false,
  leftKickPressed: false,
  rightKickPressed: false,
  jumpPressed: false,
  dashForwardPressed: false,
  dashBackwardPressed: false,
  specialPressed: false,
  ultimatePressed: false,
  backJustPressed: false,
};

let extraCalloutCounter = 10000;

function disposeRigMeshes(joints: FighterJoints): void {
  joints.disposed = true;
  joints.glbMixer?.stopAllAction();
  joints.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material?.dispose();
      }
    }
  });
}

export class FightingGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private arena: BattleArena;
  private isSoftwareGl: boolean;
  private vfx: PooledVfxSystem;
  private p1Rig: FighterJoints;
  private cpuRig: FighterJoints;
  private inputMgr: DualInputManager;
  private cpuBrain = new CpuBrain();

  private p1Character: CharacterId = 'ronaldo';
  private cpuCharacter: CharacterId = 'sonic';
  private arenaId: ArenaId = 'stadium';
  private p1CustomGlbName: string | null = null;
  private cpuCustomGlbName: string | null = null;

  private p1: FighterRuntime;
  private cpu: FighterRuntime;
  private projectiles: ProjectileRuntime[] = [];

  private phase: MatchPhase = 'title';
  private prePausePhase: MatchPhase = 'fighting';
  private difficulty: Difficulty = 'challenger';
  private roundNumber = 1;
  private p1RoundsWon = 0;
  private cpuRoundsWon = 0;
  private roundTimer = ROUND_DURATION_SECONDS;
  private phaseTimer = 0;
  private hitStopTimer = 0;
  private koSlowMoTimer = 0;
  private superCameraZoom = 0;
  private shakeIntensity = 0;
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private winner: FighterId | 'draw' | null = null;
  private calloutP1: HudCallout | null = null;
  private calloutCpu: HudCallout | null = null;
  private calloutP1Timer = 0;
  private calloutCpuTimer = 0;

  private camX = 0;
  private camY = 2.15;
  private camZ = 13.6;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;
  private hudSyncTimer = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private boundResize: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.arena = createBattleArena(
      this.renderer,
      this.isSoftwareGl,
      width / height,
      this.arenaId,
    );

    this.vfx = new PooledVfxSystem();
    this.arena.scene.add(this.vfx.group);

    this.p1Rig = createFighterRig(this.p1Character);
    this.cpuRig = createFighterRig(this.cpuCharacter);
    this.arena.scene.add(this.p1Rig.root);
    this.arena.scene.add(this.cpuRig.root);

    this.p1 = createFighterRuntime('p1', this.p1Character, -2.5, 1);
    this.cpu = createFighterRuntime('cpu', this.cpuCharacter, 2.5, -1);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.arena.scene, this.arena.camera);
    }

    void this.loadCharacterGlb(this.p1Rig);
    void this.loadCharacterGlb(this.cpuRig);

    this.inputMgr = new DualInputManager(() => {
      this.emitHud();
    });

    this.boundResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.arena.camera.aspect = w / h;
      this.arena.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    };

    this.boundContextRestored = () => {
      if (!this.disposed) {
        this.clock.getDelta();
        this.scheduleNextTick();
      }
    };

    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.emitHud();
    this.tick();
  }

  public goToCharSelect(): void {
    arcadeAudio.unlock();
    this.projectiles.length = 0;
    this.vfx.syncProjectiles(this.projectiles, 0);
    this.bannerText = null;
    this.bannerSubtext = null;
    this.phase = 'charSelect';
    resetFighterForRound(this.p1, this.p1Character, -2.5, 1);
    resetFighterForRound(this.cpu, this.cpuCharacter, 2.5, -1);
    this.emitHud();
  }

  public goToArenaSelect(): void {
    arcadeAudio.unlock();
    this.phase = 'arenaSelect';
    this.emitHud();
  }

  private async loadCharacterGlb(rig: FighterJoints): Promise<void> {
    await loadGlbForCharacter(rig);
    if (!this.disposed && !rig.disposed && !this.isSoftwareGl) {
      this.renderer.compile(this.arena.scene, this.arena.camera);
    }
  }

  public setCharacters(p1Char: CharacterId, cpuChar: CharacterId): void {
    if (p1Char !== this.p1Character) {
      this.p1Character = p1Char;
      this.p1CustomGlbName = null;
      this.arena.scene.remove(this.p1Rig.root);
      disposeRigMeshes(this.p1Rig);
      this.p1Rig = createFighterRig(p1Char);
      this.arena.scene.add(this.p1Rig.root);
      resetFighterForRound(this.p1, p1Char, -2.5, 1);
      void this.loadCharacterGlb(this.p1Rig);
    }

    if (cpuChar !== this.cpuCharacter) {
      this.cpuCharacter = cpuChar;
      this.cpuCustomGlbName = null;
      this.arena.scene.remove(this.cpuRig.root);
      disposeRigMeshes(this.cpuRig);
      this.cpuRig = createFighterRig(cpuChar);
      this.arena.scene.add(this.cpuRig.root);
      resetFighterForRound(this.cpu, cpuChar, 2.5, -1);
      void this.loadCharacterGlb(this.cpuRig);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.arena.scene, this.arena.camera);
    }
    this.emitHud();
  }

  public setArena(arenaId: ArenaId): void {
    if (arenaId === this.arenaId) return;
    this.arenaId = arenaId;

    this.arena.scene.remove(this.p1Rig.root);
    this.arena.scene.remove(this.cpuRig.root);
    this.arena.scene.remove(this.vfx.group);
    this.arena.dispose();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.arena = createBattleArena(
      this.renderer,
      this.isSoftwareGl,
      width / height,
      arenaId,
    );
    this.arena.scene.add(this.vfx.group);
    this.arena.scene.add(this.p1Rig.root);
    this.arena.scene.add(this.cpuRig.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.arena.scene, this.arena.camera);
    }
    this.emitHud();
  }

  public async importGlb(side: FighterId, file: File): Promise<void> {
    const targetRig = side === 'p1' ? this.p1Rig : this.cpuRig;
    await loadCustomGlbModel(targetRig, file);
    if (side === 'p1') {
      this.p1CustomGlbName = file.name;
    } else {
      this.cpuCustomGlbName = file.name;
    }
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.arena.scene, this.arena.camera);
    }
    this.emitHud();
  }

  public startMatch(difficulty?: Difficulty): void {
    arcadeAudio.unlock();
    if (difficulty) {
      this.difficulty = difficulty;
    }
    this.roundNumber = 1;
    this.p1RoundsWon = 0;
    this.cpuRoundsWon = 0;
    this.p1.meter = 25;
    this.cpu.meter = 25;
    this.winner = null;
    this.startRound();
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'fighting' || this.phase === 'intro') {
      this.prePausePhase = this.phase;
      this.phase = 'paused';
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.prePausePhase;
      this.clock.getDelta();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.bannerText = null;
    this.bannerSubtext = null;
    this.winner = null;
    this.calloutP1 = null;
    this.calloutCpu = null;
    this.koSlowMoTimer = 0;
    this.superCameraZoom = 0;
    this.projectiles.length = 0;
    this.vfx.syncProjectiles(this.projectiles, 0);
    this.p1.meter = 25;
    this.cpu.meter = 25;
    resetFighterForRound(this.p1, this.p1Character, -2.5, 1);
    resetFighterForRound(this.cpu, this.cpuCharacter, 2.5, -1);
    this.emitHud();
  }

  public toggleMute(): void {
    arcadeAudio.unlock();
    arcadeAudio.toggleMute();
    this.emitHud();
  }

  private startRound(): void {
    this.projectiles.length = 0;
    this.vfx.syncProjectiles(this.projectiles, 0);
    resetFighterForRound(this.p1, this.p1Character, -2.6, 1);
    resetFighterForRound(this.cpu, this.cpuCharacter, 2.6, -1);
    this.cpuBrain.reset();
    this.roundTimer = ROUND_DURATION_SECONDS;
    this.phase = 'intro';
    this.phaseTimer = 0;
    this.hitStopTimer = 0;
    this.koSlowMoTimer = 0;
    this.superCameraZoom = 0;
    this.shakeIntensity = 0;
    this.calloutP1 = null;
    this.calloutCpu = null;
    this.bannerText = `ROUND ${this.roundNumber}`;
    this.bannerSubtext = `${this.p1.name.toUpperCase()} VS ${this.cpu.name.toUpperCase()}`;
    arcadeAudio.playRoundAnnounce(false);
    this.emitHud();
  }

  private endRound(koWinner: FighterId | 'draw', reason: 'ko' | 'time'): void {
    this.phase = 'roundEnd';
    this.phaseTimer = 0;

    if (koWinner === 'p1') {
      this.p1RoundsWon += 1;
      this.p1.state = 'victory';
      this.p1.stateTime = 0;
    } else if (koWinner === 'cpu') {
      this.cpuRoundsWon += 1;
      this.cpu.state = 'victory';
      this.cpu.stateTime = 0;
    }

    if (reason === 'ko') {
      this.koSlowMoTimer = 0.65;
      this.superCameraZoom = 1.6;
      this.bannerText = koWinner === 'draw' ? 'DOUBLE K.O.!' : 'K.O.!';
      this.bannerSubtext =
        koWinner === 'p1'
          ? `${this.p1.name.toUpperCase()} TAKES THE ROUND`
          : koWinner === 'cpu'
            ? `${this.cpu.name.toUpperCase()} TAKES THE ROUND`
            : 'DRAW';
      arcadeAudio.playKO();
    } else {
      this.bannerText = 'TIME OVER';
      this.bannerSubtext =
        koWinner === 'p1'
          ? `${this.p1.name.toUpperCase()} WINS BY HEALTH`
          : koWinner === 'cpu'
            ? `${this.cpu.name.toUpperCase()} WINS BY HEALTH`
            : 'DRAW';
      arcadeAudio.playRoundAnnounce(false);
    }

    this.emitHud();
  }

  private setCallout(side: FighterId, callout: HudCallout): void {
    if (side === 'p1') {
      this.calloutP1 = callout;
      this.calloutP1Timer = 1.15;
    } else {
      this.calloutCpu = callout;
      this.calloutCpuTimer = 1.15;
    }
  }

  private emitHud(): void {
    const pad = this.inputMgr.getGamepadStatus();
    this.onHudUpdate({
      phase: this.phase,
      roundNumber: this.roundNumber,
      timerSeconds: Math.ceil(Math.max(0, this.roundTimer)),
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      p1Character: this.p1Character,
      cpuCharacter: this.cpuCharacter,
      arenaId: this.arenaId,
      p1CustomGlbName: this.p1CustomGlbName,
      cpuCustomGlbName: this.cpuCustomGlbName,
      p1Health: this.p1.health,
      p1TrailHealth: this.p1.trailHealth,
      p1MaxHealth: this.p1.maxHealth,
      p1Meter: this.p1.meter,
      p1GuardMeter: this.p1.guardMeter,
      p1Skill1Cd: this.p1.skill1Cooldown,
      p1Skill2Cd: this.p1.skill2Cooldown,
      p1RoundsWon: this.p1RoundsWon,
      p1Combo: this.p1.comboCount,
      cpuHealth: this.cpu.health,
      cpuTrailHealth: this.cpu.trailHealth,
      cpuMaxHealth: this.cpu.maxHealth,
      cpuMeter: this.cpu.meter,
      cpuGuardMeter: this.cpu.guardMeter,
      cpuSkill1Cd: this.cpu.skill1Cooldown,
      cpuSkill2Cd: this.cpu.skill2Cooldown,
      cpuRoundsWon: this.cpuRoundsWon,
      cpuCombo: this.cpu.comboCount,
      winner: this.winner,
      gamepadConnected: pad.connected,
      gamepadName: pad.name,
      calloutP1: this.calloutP1,
      calloutCpu: this.calloutCpu,
      difficulty: this.difficulty,
      muted: arcadeAudio.isMuted(),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    const polled = this.inputMgr.pollFrame(this.p1.facing);

    if (
      polled.pausePressed &&
      (this.phase === 'fighting' || this.phase === 'intro' || this.phase === 'paused')
    ) {
      this.togglePause();
    } else if (polled.confirmPressed && this.phase === 'title') {
      this.goToCharSelect();
    } else if (polled.confirmPressed && this.phase === 'matchEnd') {
      this.startMatch();
    }

    if (this.phase !== 'paused') {
      this.updateSimulation(dt, polled.fighter);
    }

    this.updateCameraAndParallax(dt);
    this.renderer.render(this.arena.scene, this.arena.camera);
    this.scheduleNextTick();
  }

  private updateSimulation(dt: number, playerInput: FighterInput): void {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
      this.vfx.update(dt * 0.25);
      return;
    }

    let simDt = dt;
    if (this.koSlowMoTimer > 0) {
      this.koSlowMoTimer -= dt;
      simDt = dt * 0.28;
    }

    this.superCameraZoom = Math.max(0, this.superCameraZoom - dt * 2.2);
    this.elapsed += simDt;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);

    if (this.calloutP1Timer > 0) {
      this.calloutP1Timer -= dt;
      if (this.calloutP1Timer <= 0) this.calloutP1 = null;
    }
    if (this.calloutCpuTimer > 0) {
      this.calloutCpuTimer -= dt;
      if (this.calloutCpuTimer <= 0) this.calloutCpu = null;
    }

    const combatEvents: CombatEvents = {
      onHit: (attacker, _defender, x, y, heavy, launcher, blocked, counter, parried, callout) => {
        if (parried) {
          this.vfx.spawnParryBurst(x, y);
          arcadeAudio.playParry();
        } else {
          this.vfx.spawnHitBurst(x, y, heavy || launcher, blocked, counter);
          if (blocked) {
            arcadeAudio.playBlock();
          } else {
            arcadeAudio.playHit(heavy, launcher, counter);
          }
        }
        this.setCallout(callout.side, callout);
        this.emitHud();
      },
      onStrikeArc: (attacker, kind: AttackKind) => {
        const isSuper = kind === 'ultimate';
        const profileColor = new THREE.Color(
          CHARACTER_PROFILES[attacker.characterId].primaryColor,
        ).getHex();
        const color = isSuper
          ? 0xfacc15
          : attacker.characterId === 'sonic'
            ? 0x38bdf8
            : profileColor;
        const yOff =
          kind === 'crouchHeavy'
            ? 1.25
            : kind === 'heavy' && attacker.characterId === 'sonic'
              ? 0.42
              : 1.15;
        const scale = isSuper ? 1.65 : kind === 'heavy' || kind === 'light3' ? 1.28 : 0.94;
        const tilt = kind === 'crouchHeavy' ? 1.05 : 0;
        this.vfx.spawnStrikeArc(attacker.x, attacker.y + yOff, attacker.facing, color, scale, tilt);
      },
      onRadialShockwave: (x, y, colorHex) => {
        this.vfx.spawnRadialShockwave(x, y, colorHex);
        arcadeAudio.playHit(true, true, true);
        this.shakeIntensity = Math.min(0.68, this.shakeIntensity + 0.48);
      },
      onAfterimage: (fighter) => {
        const colorHex =
          fighter.superFormTimer > 0
            ? 0xfde047
            : fighter.characterId === 'sonic'
              ? 0x38bdf8
              : new THREE.Color(CHARACTER_PROFILES[fighter.characterId].primaryColor).getHex();
        this.vfx.spawnAfterimage(fighter.x, fighter.y, colorHex);
      },
      onWallBounce: (x, y, attacker) => {
        this.vfx.spawnWallBounce(x, y);
        arcadeAudio.playHit(true, false, true);
        this.shakeIntensity = Math.min(0.6, this.shakeIntensity + 0.35);
        this.setCallout(attacker.id, {
          id: extraCalloutCounter++,
          side: attacker.id,
          text: 'WALL BOUNCE!',
          tone: 'launch',
        });
        this.emitHud();
      },
      onGuardBreak: (defender, attacker) => {
        this.vfx.spawnParryBurst(defender.x, 1.2);
        arcadeAudio.playGuardBreak();
        this.setCallout(attacker.id, {
          id: extraCalloutCounter++,
          side: attacker.id,
          text: 'GUARD CRUSH!',
          tone: 'super',
        });
        this.emitHud();
      },
      onWhoosh: (heavy) => arcadeAudio.playWhoosh(heavy),
      onSpecialActivate: (isUltimate) => {
        arcadeAudio.playSpecialActivate(isUltimate);
        this.superCameraZoom = isUltimate ? 1.6 : 0.85;
        this.hitStopTimer = Math.max(this.hitStopTimer, isUltimate ? 0.11 : 0.045);
      },
      onDash: (x) => {
        arcadeAudio.playDash();
        this.vfx.spawnDust(x, 0.06, 7);
      },
      onJump: () => arcadeAudio.playJump(),
      onLand: (x) => this.vfx.spawnDust(x, 0.06, 6),
    };

    if (
      this.phase === 'title' ||
      this.phase === 'charSelect' ||
      this.phase === 'arenaSelect'
    ) {
      updateFighterState(this.p1, this.cpu, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
      updateFighterState(this.cpu, this.p1, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
      updateFighterRig(this.p1Rig, this.p1, simDt, this.elapsed);
      updateFighterRig(this.cpuRig, this.cpu, simDt, this.elapsed);
      this.vfx.update(simDt);
      return;
    }

    if (this.phase === 'intro') {
      this.phaseTimer += simDt;
      if (this.phaseTimer >= 1.15 && this.bannerText !== 'FIGHT!') {
        this.bannerText = 'FIGHT!';
        this.bannerSubtext = null;
        arcadeAudio.playRoundAnnounce(true);
        this.emitHud();
      }
      if (this.phaseTimer >= 1.75) {
        this.phase = 'fighting';
        this.bannerText = null;
        this.bannerSubtext = null;
        this.emitHud();
      }
      updateFighterState(this.p1, this.cpu, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
      updateFighterState(this.cpu, this.p1, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
    } else if (this.phase === 'fighting') {
      this.roundTimer = Math.max(0, this.roundTimer - simDt);

      const cpuInput = this.cpuBrain.update(this.cpu, this.p1, this.difficulty, simDt);

      updateFighterState(this.p1, this.cpu, playerInput, this.projectiles, simDt, true, combatEvents);
      updateFighterState(this.cpu, this.p1, cpuInput, this.projectiles, simDt, true, combatEvents);
      resolvePushboxes(this.p1, this.cpu);

      const p1Hit = resolveHitDetection(this.p1, this.cpu, cpuInput, combatEvents);
      const cpuHit = resolveHitDetection(this.cpu, this.p1, playerInput, combatEvents);

      const projResult = updateProjectiles(
        this.projectiles,
        [this.p1, this.cpu],
        [playerInput, cpuInput],
        simDt,
        combatEvents,
      );
      this.vfx.syncProjectiles(this.projectiles, simDt);

      this.hitStopTimer = Math.max(
        this.hitStopTimer,
        p1Hit.hitStop,
        cpuHit.hitStop,
        projResult.hitStop,
      );
      this.shakeIntensity = Math.min(
        0.68,
        this.shakeIntensity + p1Hit.shake + cpuHit.shake + projResult.shake,
      );

      if (this.p1.state === 'knockdown' && Math.abs(this.p1.vx) > 5) {
        if (Math.random() < 0.45) this.vfx.spawnDust(this.p1.x, 0.05, 2);
      }
      if (this.cpu.state === 'knockdown' && Math.abs(this.cpu.vx) > 5) {
        if (Math.random() < 0.45) this.vfx.spawnDust(this.cpu.x, 0.05, 2);
      }

      if (this.p1.health <= 0 && this.cpu.health <= 0) {
        this.endRound('draw', 'ko');
      } else if (this.cpu.health <= 0) {
        this.endRound('p1', 'ko');
      } else if (this.p1.health <= 0) {
        this.endRound('cpu', 'ko');
      } else if (this.roundTimer <= 0) {
        const p1Ratio = this.p1.health / this.p1.maxHealth;
        const cpuRatio = this.cpu.health / this.cpu.maxHealth;
        const win = p1Ratio > cpuRatio ? 'p1' : cpuRatio > p1Ratio ? 'cpu' : 'draw';
        this.endRound(win, 'time');
      }
    } else if (this.phase === 'roundEnd') {
      this.phaseTimer += dt;
      updateFighterState(this.p1, this.cpu, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
      updateFighterState(this.cpu, this.p1, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
      this.vfx.syncProjectiles(this.projectiles, simDt);

      if (this.phaseTimer >= 2.45) {
        if (this.p1RoundsWon >= ROUNDS_TO_WIN) {
          this.phase = 'matchEnd';
          this.winner = 'p1';
          this.bannerText = `${CHARACTER_PROFILES[this.p1Character].name.toUpperCase()} WINS!`;
          this.bannerSubtext = 'ARENA CHAMPION';
          this.emitHud();
        } else if (this.cpuRoundsWon >= ROUNDS_TO_WIN) {
          this.phase = 'matchEnd';
          this.winner = 'cpu';
          this.bannerText = `${CHARACTER_PROFILES[this.cpuCharacter].name.toUpperCase()} WINS!`;
          this.bannerSubtext = 'DEFEAT — TRY AGAIN';
          this.emitHud();
        } else {
          this.roundNumber += 1;
          this.startRound();
        }
      }
    } else if (this.phase === 'matchEnd') {
      updateFighterState(this.p1, this.cpu, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
      updateFighterState(this.cpu, this.p1, EMPTY_INPUT, this.projectiles, simDt, false, combatEvents);
    }

    updateFighterRig(this.p1Rig, this.p1, simDt, this.elapsed);
    updateFighterRig(this.cpuRig, this.cpu, simDt, this.elapsed);
    this.vfx.update(simDt);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.045) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updateCameraAndParallax(dt: number): void {
    const midX = (this.p1.x + this.cpu.x) * 0.5;
    const sep = Math.abs(this.p1.x - this.cpu.x);
    const maxY = Math.max(this.p1.y, this.cpu.y);

    const isMenuPreview =
      this.phase === 'title' || this.phase === 'charSelect' || this.phase === 'arenaSelect';
    const targetX = isMenuPreview
      ? Math.sin(this.elapsed * 0.35) * 0.85
      : THREE.MathUtils.clamp(midX, -4.8, 4.8);
    const baseZ = THREE.MathUtils.clamp(10.8 + sep * 0.62 + maxY * 0.55 - this.superCameraZoom, 9.6, 17.8);
    const targetZ = isMenuPreview
      ? 11.4 + Math.cos(this.elapsed * 0.25) * 0.35
      : baseZ;
    const targetY = 1.95 + maxY * 0.38;

    this.camX = THREE.MathUtils.damp(this.camX, targetX, 7.5, dt);
    this.camY = THREE.MathUtils.damp(this.camY, targetY, 6.5, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, targetZ, 5.5, dt);

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

    this.arena.camera.position.set(this.camX + shakeX, this.camY + shakeY, this.camZ);
    this.arena.camera.lookAt(this.camX, 1.32 + maxY * 0.28, 0);

    this.arena.update(dt, this.elapsed, this.camX);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.boundResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.inputMgr.dispose();
    this.vfx.dispose();
    disposeRigMeshes(this.p1Rig);
    disposeRigMeshes(this.cpuRig);
    this.arena.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
