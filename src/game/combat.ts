import {
  ARENA_HALF_WIDTH,
  AttackKind,
  BACKSTEP_SPEED,
  BASE_GRAVITY,
  CHARACTER_ATTACKS,
  CHARACTER_PROFILES,
  CharacterId,
  DASH_SPEED,
  Difficulty,
  FighterInput,
  FighterRuntime,
  HudCallout,
  ProjectileRuntime,
  PUSHBOX_MIN_DIST,
} from './types';

export interface CombatEvents {
  onHit: (
    attacker: FighterRuntime,
    defender: FighterRuntime,
    x: number,
    y: number,
    heavy: boolean,
    launcher: boolean,
    blocked: boolean,
    counter: boolean,
    parried: boolean,
    callout: HudCallout,
  ) => void;
  onStrikeArc: (attacker: FighterRuntime, kind: AttackKind) => void;
  onRadialShockwave: (x: number, y: number, colorHex: number) => void;
  onAfterimage: (fighter: FighterRuntime) => void;
  onWallBounce: (x: number, y: number, attacker: FighterRuntime) => void;
  onGuardBreak: (defender: FighterRuntime, attacker: FighterRuntime) => void;
  onWhoosh: (heavy: boolean) => void;
  onSpecialActivate: (isUltimate: boolean) => void;
  onDash: (x: number) => void;
  onJump: () => void;
  onLand: (x: number) => void;
}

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

let calloutCounter = 1;
let projectileCounter = 1;

export function createFighterRuntime(
  id: 'p1' | 'cpu',
  characterId: CharacterId,
  startX: number,
  facing: 1 | -1,
): FighterRuntime {
  const profile = CHARACTER_PROFILES[characterId];
  return {
    id,
    characterId,
    name: profile.name,
    x: startX,
    y: 0,
    vx: 0,
    vy: 0,
    facing,
    health: profile.maxHealth,
    maxHealth: profile.maxHealth,
    trailHealth: profile.maxHealth,
    meter: 25,
    maxMeter: 100,
    guardMeter: 100,
    maxGuardMeter: 100,
    skill1Cooldown: 0,
    skill2Cooldown: 0,
    state: 'idle',
    stateTime: 0,
    attackKind: null,
    attackHasHit: false,
    attackHitCount: 0,
    bufferedAttack: null,
    hitStunDuration: 0,
    knockdownPhase: 'fall',
    invulnTimer: 0,
    parryWindowTimer: 0,
    superArmorActive: false,
    superFormTimer: 0,
    afterimageTimer: 0,
    wallBouncedInCombo: false,
    comboCount: 0,
    comboTimer: 0,
    hitFlash: 0,
    guardFlash: 0,
    parryFlash: 0,
    landingSquash: 0,
    isGrounded: true,
    spinAngle: 0,
  };
}

export function resetFighterForRound(
  f: FighterRuntime,
  characterId: CharacterId,
  startX: number,
  facing: 1 | -1,
): void {
  const profile = CHARACTER_PROFILES[characterId];
  f.characterId = characterId;
  f.name = profile.name;
  f.x = startX;
  f.y = 0;
  f.vx = 0;
  f.vy = 0;
  f.facing = facing;
  f.maxHealth = profile.maxHealth;
  f.health = profile.maxHealth;
  f.trailHealth = profile.maxHealth;
  f.meter = Math.max(25, Math.min(f.maxMeter, f.meter));
  f.guardMeter = f.maxGuardMeter;
  f.skill1Cooldown = 0;
  f.skill2Cooldown = 0;
  f.state = 'idle';
  f.stateTime = 0;
  f.attackKind = null;
  f.attackHasHit = false;
  f.attackHitCount = 0;
  f.bufferedAttack = null;
  f.hitStunDuration = 0;
  f.knockdownPhase = 'fall';
  f.invulnTimer = 0;
  f.parryWindowTimer = 0;
  f.superArmorActive = false;
  f.superFormTimer = 0;
  f.afterimageTimer = 0;
  f.wallBouncedInCombo = false;
  f.comboCount = 0;
  f.comboTimer = 0;
  f.hitFlash = 0;
  f.guardFlash = 0;
  f.parryFlash = 0;
  f.landingSquash = 0;
  f.isGrounded = true;
  f.spinAngle = 0;
}

function isHoldingBack(fighter: FighterRuntime, input: FighterInput): boolean {
  if (fighter.facing === 1) return input.left && !input.right;
  return input.right && !input.left;
}

function isHoldingForward(fighter: FighterRuntime, input: FighterInput): boolean {
  if (fighter.facing === 1) return input.right && !input.left;
  return input.left && !input.right;
}

function pickRequestedAttack(
  fighter: FighterRuntime,
  input: FighterInput,
  isGrounded: boolean,
): AttackKind | null {
  if (isGrounded && input.ultimatePressed && fighter.meter >= 100) {
    return 'ultimate';
  }

  if (isGrounded) {
    if ((input.leftKickPressed || input.specialPressed) && fighter.skill1Cooldown <= 0) {
      return 'skill1';
    }
    if (input.rightKickPressed && fighter.skill2Cooldown <= 0) {
      return 'skill2';
    }
  } else {
    // Sonic & Spider-Man can use Homing / Web-Zip mid-air!
    if (
      (fighter.characterId === 'sonic' || fighter.characterId === 'spiderman') &&
      input.rightKickPressed &&
      fighter.skill2Cooldown <= 0
    ) {
      return 'skill2';
    }
  }

  const anyLight = input.leftPunchPressed;
  const anyHeavy = input.rightPunchPressed;
  if (!anyLight && !anyHeavy && !input.leftKickPressed && !input.rightKickPressed) {
    return null;
  }

  if (!isGrounded) {
    return 'airStrike';
  }

  if (input.down && (anyHeavy || anyLight)) {
    return 'crouchHeavy';
  }
  if (anyLight) return 'light1';
  if (anyHeavy) return 'heavy';
  return null;
}

function startAttack(
  fighter: FighterRuntime,
  opponent: FighterRuntime,
  kind: AttackKind,
  projectiles: ProjectileRuntime[],
  events: CombatEvents,
): void {
  const spec = CHARACTER_ATTACKS[fighter.characterId][kind];
  if (spec.meterCost) {
    if (fighter.meter < spec.meterCost) return;
    fighter.meter = Math.max(0, fighter.meter - spec.meterCost);
    events.onSpecialActivate(true);
  } else {
    events.onWhoosh(kind === 'light3' || kind === 'heavy' || kind === 'crouchHeavy' || kind === 'skill1');
  }

  if (kind === 'skill1' && spec.cooldown) {
    fighter.skill1Cooldown = spec.cooldown;
  }
  if (kind === 'skill2' && spec.cooldown) {
    fighter.skill2Cooldown = spec.cooldown;
  }

  // Sculpt's Skill 2 enters Marble Guard (Parry Stance) directly!
  if (fighter.characterId === 'sculpt' && kind === 'skill2') {
    fighter.state = 'marbleParry';
    fighter.stateTime = 0;
    fighter.vx = 0;
    fighter.attackKind = null;
    events.onWhoosh(false);
    return;
  }

  fighter.state = 'attack';
  fighter.stateTime = 0;
  fighter.attackKind = kind;
  fighter.attackHasHit = false;
  fighter.attackHitCount = 0;
  fighter.bufferedAttack = null;
  fighter.superArmorActive = Boolean(spec.armorStartup);

  if (spec.invulnDuration) {
    fighter.invulnTimer = spec.invulnDuration;
  }

  if (spec.isTeleportBlitz && fighter.characterId === 'sonic') {
    fighter.superFormTimer = 2.6;
  }

  if (spec.lungeY && spec.lungeY > 0) {
    fighter.vy = spec.lungeY;
    fighter.isGrounded = false;
  }

  if (spec.isHoming && (fighter.characterId === 'sonic' || fighter.characterId === 'spiderman')) {
    // Leap slightly and lock onto opponent vector!
    fighter.vy = Math.max(fighter.vy, 5.8);
    fighter.isGrounded = false;
    const dx = opponent.x - fighter.x;
    fighter.facing = dx >= 0 ? 1 : -1;
    fighter.vx = fighter.facing * spec.lungeX;
  } else if (fighter.isGrounded || spec.lungeY) {
    fighter.vx = fighter.facing * spec.lungeX;
  }

  events.onStrikeArc(fighter, kind);

  // If projectile spawns immediately or at startup end, schedule via state update
  void projectiles;
}

export function updateFighterState(
  fighter: FighterRuntime,
  opponent: FighterRuntime,
  input: FighterInput,
  projectiles: ProjectileRuntime[],
  dt: number,
  canControl: boolean,
  events: CombatEvents,
): void {
  const profile = CHARACTER_PROFILES[fighter.characterId];
  const attacks = CHARACTER_ATTACKS[fighter.characterId];

  fighter.stateTime += dt;
  fighter.invulnTimer = Math.max(0, fighter.invulnTimer - dt);
  fighter.parryWindowTimer = Math.max(0, fighter.parryWindowTimer - dt);
  fighter.skill1Cooldown = Math.max(0, fighter.skill1Cooldown - dt);
  fighter.skill2Cooldown = Math.max(0, fighter.skill2Cooldown - dt);
  fighter.superFormTimer = Math.max(0, fighter.superFormTimer - dt);
  fighter.afterimageTimer = Math.max(0, fighter.afterimageTimer - dt);
  fighter.hitFlash = Math.max(0, fighter.hitFlash - dt * 5.5);
  fighter.guardFlash = Math.max(0, fighter.guardFlash - dt * 5.5);
  fighter.parryFlash = Math.max(0, fighter.parryFlash - dt * 4.5);
  fighter.landingSquash = Math.max(0, fighter.landingSquash - dt * 6.5);

  if (fighter.state !== 'block' && fighter.state !== 'guardBreak') {
    fighter.guardMeter = Math.min(fighter.maxGuardMeter, fighter.guardMeter + dt * 11);
  }

  if (fighter.comboTimer > 0) {
    fighter.comboTimer -= dt;
    if (fighter.comboTimer <= 0) {
      fighter.comboCount = 0;
      opponent.wallBouncedInCombo = false;
    }
  }

  if (fighter.trailHealth > fighter.health) {
    fighter.trailHealth = Math.max(fighter.health, fighter.trailHealth - dt * 34);
  } else {
    fighter.trailHealth = fighter.health;
  }

  const effectiveInput = canControl ? input : EMPTY_INPUT;

  if (canControl && fighter.isGrounded && effectiveInput.backJustPressed) {
    fighter.parryWindowTimer = 0.16;
  }

  if (
    fighter.isGrounded &&
    (fighter.state === 'idle' ||
      fighter.state === 'walkForward' ||
      fighter.state === 'walkBackward' ||
      fighter.state === 'crouch')
  ) {
    if (Math.abs(opponent.x - fighter.x) > 0.12) {
      fighter.facing = opponent.x >= fighter.x ? 1 : -1;
    }
  }

  switch (fighter.state) {
    case 'ko': {
      fighter.superArmorActive = false;
      fighter.vx *= Math.pow(0.02, dt);
      break;
    }

    case 'victory': {
      fighter.superArmorActive = false;
      fighter.vx = 0;
      break;
    }

    case 'guardBreak': {
      fighter.superArmorActive = false;
      fighter.vx *= Math.pow(0.05, dt);
      if (fighter.stateTime >= 0.88) {
        fighter.guardMeter = fighter.maxGuardMeter;
        fighter.state = 'idle';
        fighter.stateTime = 0;
      }
      break;
    }

    case 'marbleParry': {
      fighter.vx = 0;
      if (fighter.stateTime >= 0.56) {
        fighter.state = 'idle';
        fighter.stateTime = 0;
      }
      break;
    }

    case 'knockdown': {
      fighter.superArmorActive = false;
      fighter.vx *= Math.pow(0.04, dt);
      if (fighter.isGrounded) {
        if (fighter.knockdownPhase === 'fall' && fighter.stateTime >= 0.32) {
          fighter.knockdownPhase = 'down';
          fighter.stateTime = 0;
        } else if (fighter.knockdownPhase === 'down' && fighter.stateTime >= 0.36) {
          fighter.knockdownPhase = 'rise';
          fighter.stateTime = 0;
          fighter.invulnTimer = 0.35;
        } else if (fighter.knockdownPhase === 'rise' && fighter.stateTime >= 0.22) {
          fighter.state = 'idle';
          fighter.stateTime = 0;
          fighter.facing = opponent.x >= fighter.x ? 1 : -1;
        }
      }
      break;
    }

    case 'hitStun': {
      fighter.superArmorActive = false;
      fighter.vx *= Math.pow(0.09, dt);
      if (fighter.isGrounded && fighter.stateTime >= fighter.hitStunDuration) {
        fighter.state = 'idle';
        fighter.stateTime = 0;
        fighter.wallBouncedInCombo = false;
      }
      break;
    }

    case 'block': {
      fighter.superArmorActive = false;
      fighter.vx *= Math.pow(0.04, dt);
      if (fighter.stateTime >= fighter.hitStunDuration) {
        fighter.state = effectiveInput.down ? 'crouch' : 'idle';
        fighter.stateTime = 0;
      }
      break;
    }

    case 'dash': {
      const attack = pickRequestedAttack(fighter, effectiveInput, true);
      if (attack) {
        startAttack(fighter, opponent, attack, projectiles, events);
        break;
      }
      if (effectiveInput.jumpPressed) {
        fighter.vy = profile.jumpVelocity;
        fighter.isGrounded = false;
        fighter.state = 'jump';
        fighter.stateTime = 0;
        fighter.vx = fighter.facing * profile.walkForwardSpeed * 1.25;
        events.onJump();
        break;
      }
      const speedMult = fighter.superFormTimer > 0 ? 1.65 : 1.0;
      fighter.vx = fighter.facing * profile.dashSpeed * speedMult * (1 - (fighter.stateTime / 0.24) * 0.3);
      if (fighter.afterimageTimer <= 0 && fighter.characterId !== 'sculpt') {
        fighter.afterimageTimer = 0.055;
        events.onAfterimage(fighter);
      }
      if (fighter.stateTime >= 0.21) {
        fighter.vx = 0;
        fighter.state = 'idle';
        fighter.stateTime = 0;
      }
      break;
    }

    case 'backstep': {
      fighter.vx = -fighter.facing * BACKSTEP_SPEED;
      if (fighter.isGrounded && fighter.stateTime >= 0.24) {
        fighter.vx = 0;
        fighter.state = 'idle';
        fighter.stateTime = 0;
      }
      break;
    }

    case 'attack': {
      const spec = fighter.attackKind ? attacks[fighter.attackKind] : attacks.light1;
      const totalDuration = spec.startup + spec.active + spec.recovery;
      const prevTime = fighter.stateTime - dt;

      // Spawn projectile when entering active frames!
      if (
        spec.spawnsProjectile &&
        prevTime < spec.startup &&
        fighter.stateTime >= spec.startup
      ) {
        const kind = spec.spawnsProjectile;
        const projConfig =
          kind === 'football'
            ? { y: 0.92, vx: 16.0, vy: 3.2, radius: 0.42, launch: false }
            : kind === 'spear'
              ? { y: 1.1, vx: 19.5, vy: 0, radius: 0.44, launch: false }
              : kind === 'web'
                ? { y: 1.12, vx: 17.5, vy: 0, radius: 0.42, launch: false }
                : { y: 0.08, vx: 11.4, vy: 0, radius: 0.6, launch: true };

        projectiles.push({
          id: projectileCounter++,
          ownerId: fighter.id,
          kind,
          x: fighter.x + fighter.facing * 0.85,
          y: projConfig.y,
          vx: fighter.facing * projConfig.vx,
          vy: projConfig.vy,
          facing: fighter.facing,
          radius: projConfig.radius,
          damage: spec.damage,
          chipDamage: spec.chipDamage,
          guardDamage: spec.guardDamage,
          knockbackX: spec.knockbackX,
          knockbackY: spec.knockbackY,
          hitStun: spec.hitStun,
          causesLaunch: projConfig.launch,
          life: 0,
          maxLife: 1.4,
          hasHit: false,
        });
      }

      // Radial slam shockwave VFX when SIUUU, Champion Execution, or Titan Crush lands active frame
      if (
        spec.isRadialSlam &&
        prevTime < spec.startup &&
        fighter.stateTime >= spec.startup
      ) {
        fighter.y = 0;
        fighter.vy = 0;
        fighter.isGrounded = true;
        const slamColor =
          fighter.characterId === 'ronaldo'
            ? 0xfacc15
            : fighter.characterId === 'gladiator'
              ? 0xf59e0b
              : 0xf97316;
        events.onRadialShockwave(fighter.x, 0.35, slamColor);
      }

      // Ronaldo Step-Over Dash & Sonic Blitz afterimages
      if (
        (spec.kind === 'skill2' && fighter.characterId === 'ronaldo') ||
        spec.isTeleportBlitz
      ) {
        if (fighter.afterimageTimer <= 0) {
          fighter.afterimageTimer = 0.045;
          events.onAfterimage(fighter);
        }
      }

      // Sonic Homing Attack tracks opponent in 2D X-Y!
      if (spec.isHoming && fighter.stateTime >= spec.startup && !fighter.attackHasHit) {
        const dx = opponent.x - fighter.x;
        const dy = opponent.y + 0.7 - fighter.y;
        const dist = Math.max(0.1, Math.hypot(dx, dy));
        fighter.vx = (dx / dist) * 17.5;
        fighter.vy = (dy / dist) * 14.5;
        fighter.facing = dx >= 0 ? 1 : -1;
      }

      // Super Sonic Blitz multi-teleport strikes!
      if (
        spec.isTeleportBlitz &&
        fighter.stateTime >= spec.startup &&
        fighter.stateTime <= spec.startup + spec.active
      ) {
        const stepInterval = 0.13;
        const stepIdx = Math.floor((fighter.stateTime - spec.startup) / stepInterval);
        if (stepIdx > fighter.attackHitCount && stepIdx <= 3) {
          fighter.attackHitCount = stepIdx;
          fighter.attackHasHit = false; // re-enable hit detection for next blitz strike!
          const side = stepIdx % 2 === 0 ? 1 : -1;
          fighter.x = Math.max(
            -ARENA_HALF_WIDTH + 0.5,
            Math.min(ARENA_HALF_WIDTH - 0.5, opponent.x + side * 1.15),
          );
          fighter.y = opponent.y + 0.35;
          fighter.facing = opponent.x >= fighter.x ? 1 : -1;
          events.onAfterimage(fighter);
          events.onStrikeArc(fighter, 'ultimate');
        }
      }

      if (fighter.isGrounded && !spec.isHoming && !spec.isTeleportBlitz) {
        const drag =
          spec.kind === 'skill1' || spec.kind === 'skill2' || spec.kind === 'ultimate'
            ? 0.08
            : 0.015;
        fighter.vx *= Math.pow(drag, dt);
      }

      // Jump-Cancel out of crouching launcher for aerial combos!
      if (
        spec.jumpCancelOnHit &&
        fighter.attackHasHit &&
        (effectiveInput.jumpPressed || effectiveInput.up)
      ) {
        fighter.attackKind = null;
        fighter.bufferedAttack = null;
        fighter.superArmorActive = false;
        fighter.vy = profile.jumpVelocity * 1.04;
        fighter.vx = fighter.facing * profile.walkForwardSpeed * 0.95;
        fighter.isGrounded = false;
        fighter.state = 'jump';
        fighter.stateTime = 0;
        events.onJump();
        break;
      }

      // Gatling / Combo Buffering
      if (spec.cancelRoutes && fighter.stateTime >= spec.startup * 0.5) {
        let desired = pickRequestedAttack(fighter, effectiveInput, fighter.isGrounded);
        if (
          desired === 'light1' &&
          spec.kind === 'light1' &&
          spec.cancelRoutes.includes('light2')
        ) {
          desired = 'light2';
        } else if (
          desired === 'light1' &&
          spec.kind === 'light2' &&
          spec.cancelRoutes.includes('light3')
        ) {
          desired = 'light3';
        }

        if (desired && spec.cancelRoutes.includes(desired)) {
          const nextSpec = attacks[desired];
          if (!nextSpec.meterCost || fighter.meter >= nextSpec.meterCost) {
            fighter.bufferedAttack = desired;
          }
        }
      }

      const cancelReady =
        fighter.stateTime >= spec.startup + spec.active ||
        (fighter.attackHasHit &&
          fighter.bufferedAttack !== null &&
          (fighter.bufferedAttack === 'skill1' ||
            fighter.bufferedAttack === 'skill2' ||
            fighter.bufferedAttack === 'ultimate'));

      if (fighter.bufferedAttack && cancelReady) {
        startAttack(fighter, opponent, fighter.bufferedAttack, projectiles, events);
        break;
      }

      if (fighter.stateTime >= totalDuration) {
        fighter.attackKind = null;
        fighter.bufferedAttack = null;
        fighter.superArmorActive = false;
        fighter.state = fighter.isGrounded
          ? effectiveInput.down
            ? 'crouch'
            : 'idle'
          : 'jump';
        fighter.stateTime = 0;
      }
      break;
    }

    case 'jump': {
      const airAttack = pickRequestedAttack(fighter, effectiveInput, false);
      if (airAttack) {
        startAttack(fighter, opponent, airAttack, projectiles, events);
      }
      break;
    }

    case 'idle':
    case 'walkForward':
    case 'walkBackward':
    case 'crouch': {
      const attack = pickRequestedAttack(fighter, effectiveInput, true);
      if (attack) {
        startAttack(fighter, opponent, attack, projectiles, events);
        break;
      }

      if (effectiveInput.dashForwardPressed) {
        fighter.state = 'dash';
        fighter.stateTime = 0;
        fighter.vx = fighter.facing * profile.dashSpeed;
        events.onDash(fighter.x);
        break;
      }
      if (effectiveInput.dashBackwardPressed) {
        fighter.state = 'backstep';
        fighter.stateTime = 0;
        fighter.vx = -fighter.facing * BACKSTEP_SPEED;
        fighter.vy = 4.2;
        fighter.isGrounded = false;
        fighter.invulnTimer = 0.15;
        events.onDash(fighter.x);
        break;
      }

      if (effectiveInput.jumpPressed || (effectiveInput.up && fighter.isGrounded)) {
        fighter.vy = profile.jumpVelocity;
        fighter.isGrounded = false;
        fighter.state = 'jump';
        fighter.stateTime = 0;
        const speedBoost = fighter.superFormTimer > 0 ? 1.5 : 1.0;
        if (effectiveInput.left && !effectiveInput.right) {
          fighter.vx = -profile.walkForwardSpeed * 0.94 * speedBoost;
        } else if (effectiveInput.right && !effectiveInput.left) {
          fighter.vx = profile.walkForwardSpeed * 0.94 * speedBoost;
        } else {
          fighter.vx = 0;
        }
        events.onJump();
        break;
      }

      if (effectiveInput.down) {
        fighter.vx = 0;
        if (fighter.state !== 'crouch') {
          fighter.state = 'crouch';
          fighter.stateTime = 0;
        }
        break;
      }

      const speedBoost = fighter.superFormTimer > 0 ? 1.75 : 1.0;
      if (isHoldingForward(fighter, effectiveInput)) {
        fighter.vx = fighter.facing * profile.walkForwardSpeed * speedBoost;
        if (fighter.state !== 'walkForward') {
          fighter.state = 'walkForward';
          fighter.stateTime = 0;
        }
      } else if (isHoldingBack(fighter, effectiveInput)) {
        fighter.vx = -fighter.facing * profile.walkBackwardSpeed * speedBoost;
        if (fighter.state !== 'walkBackward') {
          fighter.state = 'walkBackward';
          fighter.stateTime = 0;
        }
      } else {
        fighter.vx = 0;
        if (fighter.state !== 'idle') {
          fighter.state = 'idle';
          fighter.stateTime = 0;
        }
      }
      break;
    }
  }

  // 2D Plane Physics Integration (Z is strictly 0)
  fighter.x += fighter.vx * dt;

  // Wall Bounce Detection
  if (
    (fighter.state === 'hitStun' || fighter.state === 'knockdown') &&
    !fighter.wallBouncedInCombo &&
    Math.abs(fighter.x) >= ARENA_HALF_WIDTH &&
    Math.abs(fighter.vx) >= 9.0
  ) {
    const wallSign = fighter.x >= 0 ? 1 : -1;
    fighter.x = wallSign * (ARENA_HALF_WIDTH - 0.05);
    fighter.vx = -wallSign * 4.6;
    fighter.vy = Math.max(fighter.vy, 8.2);
    fighter.isGrounded = false;
    fighter.state = 'hitStun';
    fighter.hitStunDuration = 0.78;
    fighter.stateTime = 0;
    fighter.wallBouncedInCombo = true;
    events.onWallBounce(wallSign * ARENA_HALF_WIDTH, Math.max(0.9, fighter.y + 1.0), opponent);
  } else {
    fighter.x = Math.max(-ARENA_HALF_WIDTH, Math.min(ARENA_HALF_WIDTH, fighter.x));
  }

  if (!fighter.isGrounded || fighter.vy !== 0) {
    // Juggle gravity resistance when airborne in hitStun so players can link 3-5 hit combos!
    const juggleGravMult = fighter.state === 'hitStun' ? 0.66 : 1.0;
    fighter.vy += BASE_GRAVITY * profile.gravityScale * juggleGravMult * dt;
    fighter.y += fighter.vy * dt;

    if (fighter.y <= 0) {
      fighter.y = 0;
      const impactVy = Math.abs(fighter.vy);
      fighter.vy = 0;
      fighter.isGrounded = true;

      if (impactVy > 5) {
        fighter.landingSquash = 1;
        events.onLand(fighter.x);
      }

      if (
        fighter.state === 'jump' ||
        fighter.state === 'backstep' ||
        (fighter.state === 'attack' && fighter.attackKind === 'airStrike')
      ) {
        fighter.attackKind = null;
        fighter.state = effectiveInput.down ? 'crouch' : 'idle';
        fighter.stateTime = 0;
        fighter.vx = 0;
      } else if (fighter.state === 'hitStun') {
        fighter.state = 'knockdown';
        fighter.knockdownPhase = 'fall';
        fighter.stateTime = 0;
      }
    }
  }
}

export function updateProjectiles(
  projectiles: ProjectileRuntime[],
  fighters: [FighterRuntime, FighterRuntime],
  inputs: [FighterInput, FighterInput],
  dt: number,
  events: CombatEvents,
): { hitStop: number; shake: number } {
  let maxHitStop = 0;
  let totalShake = 0;

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life += dt;
    p.x += p.vx * dt;

    if (p.kind === 'football') {
      // Curved free-kick trajectory!
      p.vy -= 9.5 * dt;
      p.y = Math.max(0.28, p.y + p.vy * dt);
    }

    if (p.life >= p.maxLife || Math.abs(p.x) > ARENA_HALF_WIDTH + 1.2) {
      projectiles.splice(i, 1);
      continue;
    }

    const attacker = fighters[0].id === p.ownerId ? fighters[0] : fighters[1];
    const defender = fighters[0].id === p.ownerId ? fighters[1] : fighters[0];
    const defenderInput = fighters[0].id === p.ownerId ? inputs[1] : inputs[0];

    if (defender.invulnTimer > 0 || defender.state === 'ko' || defender.state === 'knockdown') {
      continue;
    }

    const hurtMinX = defender.x - 0.45;
    const hurtMaxX = defender.x + 0.45;
    const hurtMinY = defender.y;
    const hurtMaxY = defender.y + (defender.state === 'crouch' ? 1.18 : 1.78);

    const overlap =
      p.x + p.radius >= hurtMinX &&
      p.x - p.radius <= hurtMaxX &&
      p.y + p.radius >= hurtMinY &&
      p.y - p.radius <= hurtMaxY;

    if (!overlap) continue;

    // Marble Guard Parry on Projectile!
    if (defender.state === 'marbleParry') {
      defender.parryFlash = 1;
      defender.meter = Math.min(defender.maxMeter, defender.meter + 20);
      projectiles.splice(i, 1);
      events.onHit(attacker, defender, p.x, p.y, false, false, true, false, true, {
        id: calloutCounter++,
        side: defender.id,
        text: 'MARBLE PARRY!',
        tone: 'parry',
      });
      maxHitStop = Math.max(maxHitStop, 0.07);
      continue;
    }

    const canGuardState =
      defender.isGrounded &&
      (defender.state === 'idle' ||
        defender.state === 'walkBackward' ||
        defender.state === 'crouch' ||
        defender.state === 'block');

    const holdingBack = isHoldingBack(defender, defenderInput);
    const lowBlocked = p.kind !== 'rockWave' || defenderInput.down;

    if (canGuardState && holdingBack && lowBlocked) {
      if (defender.parryWindowTimer > 0) {
        defender.parryFlash = 1;
        defender.meter = Math.min(defender.maxMeter, defender.meter + 18);
        events.onHit(attacker, defender, p.x, p.y, false, false, true, false, true, {
          id: calloutCounter++,
          side: defender.id,
          text: 'JUST PARRY!',
          tone: 'parry',
        });
        projectiles.splice(i, 1);
        maxHitStop = Math.max(maxHitStop, 0.065);
        continue;
      }

      defender.health = Math.max(0, defender.health - p.chipDamage);
      defender.guardMeter = Math.max(0, defender.guardMeter - p.guardDamage);
      defender.guardFlash = 1;
      defender.state = 'block';
      defender.stateTime = 0;
      defender.hitStunDuration = 0.2;
      defender.vx = p.facing * 3.5;

      events.onHit(attacker, defender, p.x, p.y, false, false, true, false, false, {
        id: calloutCounter++,
        side: defender.id,
        text: 'BLOCKED',
        tone: 'guard',
      });
      projectiles.splice(i, 1);
      maxHitStop = Math.max(maxHitStop, 0.04);
      totalShake += 0.14;
      continue;
    }

    // Direct Projectile Hit!
    const weight = CHARACTER_PROFILES[defender.characterId].weight;
    defender.health = Math.max(0, defender.health - p.damage);
    defender.hitFlash = 1;
    defender.attackKind = null;
    defender.bufferedAttack = null;
    attacker.meter = Math.min(attacker.maxMeter, attacker.meter + 12);
    attacker.comboCount += 1;
    attacker.comboTimer = 1.6;

    if (defender.health <= 0) {
      defender.state = 'ko';
      defender.stateTime = 0;
      defender.vx = p.facing * 9.5;
      defender.vy = 5.5;
      defender.isGrounded = false;
    } else {
      defender.state = 'hitStun';
      defender.stateTime = 0;
      defender.hitStunDuration = p.hitStun;
      defender.vx = p.facing * p.knockbackX * weight;
      if (p.knockbackY > 0) {
        defender.vy = p.knockbackY * weight;
        defender.isGrounded = false;
      }
    }

    events.onHit(
      attacker,
      defender,
      p.x,
      p.y,
      true,
      p.causesLaunch,
      false,
      false,
      false,
      {
        id: calloutCounter++,
        side: attacker.id,
        text:
          p.kind === 'football'
            ? 'POWER FREE KICK!'
            : p.kind === 'spear'
              ? 'PILUM STRIKE!'
              : p.kind === 'web'
                ? 'WEB BLAST!'
                : 'SEISMIC LAUNCH!',
        tone: p.causesLaunch ? 'launch' : 'super',
      },
    );
    projectiles.splice(i, 1);
    maxHitStop = Math.max(maxHitStop, 0.065);
    totalShake += 0.28;
  }

  return { hitStop: maxHitStop, shake: totalShake };
}

export function resolvePushboxes(a: FighterRuntime, b: FighterRuntime): void {
  const verticalOverlap = Math.abs(a.y - b.y) < 1.35;
  if (!verticalOverlap) return;

  const dx = b.x - a.x;
  const dist = Math.abs(dx);
  if (dist < PUSHBOX_MIN_DIST) {
    const overlap = PUSHBOX_MIN_DIST - dist;
    const sign = dx >= 0 ? 1 : -1;
    a.x -= sign * overlap * 0.5;
    b.x += sign * overlap * 0.5;

    a.x = Math.max(-ARENA_HALF_WIDTH, Math.min(ARENA_HALF_WIDTH, a.x));
    b.x = Math.max(-ARENA_HALF_WIDTH, Math.min(ARENA_HALF_WIDTH, b.x));
  }
}

export function resolveHitDetection(
  attacker: FighterRuntime,
  defender: FighterRuntime,
  defenderInput: FighterInput,
  events: CombatEvents,
): { hitStop: number; shake: number } {
  if (attacker.state !== 'attack' || !attacker.attackKind || attacker.attackHasHit) {
    return { hitStop: 0, shake: 0 };
  }
  if (defender.invulnTimer > 0 || defender.state === 'ko' || defender.state === 'knockdown') {
    return { hitStop: 0, shake: 0 };
  }

  const spec = CHARACTER_ATTACKS[attacker.characterId][attacker.attackKind];
  // Projectiles handle their own impact
  if (spec.spawnsProjectile) {
    return { hitStop: 0, shake: 0 };
  }

  if (
    attacker.stateTime < spec.startup ||
    attacker.stateTime > spec.startup + spec.active
  ) {
    return { hitStop: 0, shake: 0 };
  }

  const hitMinX = spec.backReach
    ? attacker.x - spec.backReach
    : attacker.facing === 1
      ? attacker.x + 0.1
      : attacker.x - spec.reach;
  const hitMaxX = spec.backReach
    ? attacker.x + spec.reach
    : attacker.facing === 1
      ? attacker.x + spec.reach
      : attacker.x - 0.1;

  const hitMinY = attacker.y + spec.yOffset - spec.hitboxHeight * 0.5;
  const hitMaxY = attacker.y + spec.yOffset + spec.hitboxHeight * 0.5;

  const isCrouching = defender.state === 'crouch';
  const hurtHalfW = 0.45;
  const hurtMinX = defender.x - hurtHalfW;
  const hurtMaxX = defender.x + hurtHalfW;
  const hurtMinY = defender.y;
  const hurtMaxY = defender.y + (isCrouching ? 1.18 : 1.78);

  const overlapX = hitMinX <= hurtMaxX && hitMaxX >= hurtMinX;
  const overlapY = hitMinY <= hurtMaxY && hitMaxY >= hurtMinY;
  if (!overlapX || !overlapY) {
    return { hitStop: 0, shake: 0 };
  }

  attacker.attackHasHit = true;

  // Sonic Homing Attack & Spider-Man Web-Zip safely bounce off opponent on hit/block!
  if (spec.isHoming && (attacker.characterId === 'sonic' || attacker.characterId === 'spiderman')) {
    attacker.vy = 9.4;
    attacker.vx = -attacker.facing * 4.6;
    attacker.isGrounded = false;
  }

  const impactX = (attacker.x + defender.x) * 0.5 + attacker.facing * 0.18;
  const impactY = Math.max(0.45, Math.min(hurtMaxY - 0.15, attacker.y + spec.yOffset));

  // Fighter Sculpt's Marble Guard Parry Stance -> negates damage & auto-counters!
  if (defender.state === 'marbleParry') {
    defender.parryFlash = 1;
    defender.meter = Math.min(defender.maxMeter, defender.meter + 22);
    defender.facing = attacker.x >= defender.x ? 1 : -1;

    // Auto-counter blow!
    const counterSpec = CHARACTER_ATTACKS.sculpt.skill2;
    attacker.health = Math.max(0, attacker.health - counterSpec.damage);
    attacker.hitFlash = 1;
    attacker.attackKind = null;
    attacker.bufferedAttack = null;
    attacker.state = attacker.health <= 0 ? 'ko' : 'hitStun';
    attacker.stateTime = 0;
    attacker.hitStunDuration = counterSpec.hitStun;
    attacker.vx = defender.facing * counterSpec.knockbackX;
    attacker.vy = counterSpec.knockbackY;
    attacker.isGrounded = false;

    defender.state = 'attack';
    defender.attackKind = 'skill2';
    defender.attackHasHit = true;
    defender.stateTime = counterSpec.startup;

    events.onHit(defender, attacker, impactX, impactY, true, false, false, true, true, {
      id: calloutCounter++,
      side: defender.id,
      text: 'MARBLE COUNTER!',
      tone: 'parry',
    });
    return { hitStop: 0.095, shake: 0.42 };
  }

  const canGuardState =
    defender.isGrounded &&
    (defender.state === 'idle' ||
      defender.state === 'walkBackward' ||
      defender.state === 'crouch' ||
      defender.state === 'block');

  const holdingBack = isHoldingBack(defender, defenderInput);
  let heightBlocked = true;
  if (spec.height === 'low' && !defenderInput.down) heightBlocked = false;
  if (spec.height === 'overhead' && defenderInput.down) heightBlocked = false;

  const isBlocked = canGuardState && holdingBack && heightBlocked;

  // Just-Frame Guard Parry
  if (isBlocked && defender.parryWindowTimer > 0) {
    defender.parryFlash = 1;
    defender.parryWindowTimer = 0;
    defender.meter = Math.min(defender.maxMeter, defender.meter + 18);
    defender.guardMeter = Math.min(defender.maxGuardMeter, defender.guardMeter + 25);
    defender.vx = attacker.facing * (spec.blockPushback * 0.4);
    defender.state = defenderInput.down ? 'crouch' : 'idle';
    defender.stateTime = 0;

    events.onHit(attacker, defender, impactX, impactY, false, false, true, false, true, {
      id: calloutCounter++,
      side: defender.id,
      text: 'JUST PARRY!',
      tone: 'parry',
    });
    return { hitStop: 0.08, shake: 0.18 };
  }

  if (isBlocked) {
    defender.health = Math.max(0, defender.health - spec.chipDamage);
    defender.guardMeter = Math.max(0, defender.guardMeter - spec.guardDamage);
    defender.meter = Math.min(defender.maxMeter, defender.meter + 4);
    attacker.meter = Math.min(attacker.maxMeter, attacker.meter + spec.meterGainOnHit * 0.45);
    defender.guardFlash = 1;

    if ((spec.causesGuardBreak || defender.guardMeter <= 0) && defender.health > 0) {
      defender.guardMeter = 0;
      defender.state = 'guardBreak';
      defender.stateTime = 0;
      defender.vx = attacker.facing * 5.2;
      events.onGuardBreak(defender, attacker);
      return { hitStop: 0.09, shake: 0.36 };
    }

    defender.state = 'block';
    defender.stateTime = 0;
    defender.hitStunDuration = spec.blockStun;
    defender.vx = attacker.facing * spec.blockPushback;

    events.onHit(attacker, defender, impactX, impactY, false, false, true, false, false, {
      id: calloutCounter++,
      side: defender.id,
      text: 'BLOCKED',
      tone: 'guard',
    });
    return { hitStop: spec.hitStop * 0.65, shake: 0.12 };
  }

  // Counter-Hit & Super Armor check!
  let isCounterHit = false;
  if (defender.state === 'attack' && defender.attackKind) {
    const defSpec = CHARACTER_ATTACKS[defender.characterId][defender.attackKind];
    if (defender.stateTime < defSpec.startup + defSpec.active * 0.4) {
      isCounterHit = true;
    }
    if (defender.superArmorActive && spec.kind !== 'ultimate') {
      defender.health = Math.max(1, defender.health - Math.floor(spec.damage * 0.55));
      defender.hitFlash = 0.7;
      events.onHit(attacker, defender, impactX, impactY, false, false, false, false, false, {
        id: calloutCounter++,
        side: defender.id,
        text: 'SUPER ARMOR!',
        tone: 'super',
      });
      return { hitStop: 0.035, shake: 0.12 };
    }
  }

  // Combo scaling for multi-hit blitz vs normal strikes
  const hitScale = spec.isTeleportBlitz ? 0.32 : 1.0;
  const rawDamage = spec.damage * hitScale;
  const finalDamage = isCounterHit ? Math.round(rawDamage * 1.25) : Math.round(rawDamage);
  const weight = CHARACTER_PROFILES[defender.characterId].weight;

  defender.health = Math.max(0, defender.health - finalDamage);
  defender.hitFlash = 1;
  defender.attackKind = null;
  defender.bufferedAttack = null;
  defender.superArmorActive = false;

  attacker.meter = Math.min(attacker.maxMeter, attacker.meter + spec.meterGainOnHit);
  defender.meter = Math.min(defender.maxMeter, defender.meter + 6);

  attacker.comboCount += 1;
  attacker.comboTimer = 1.65;

  const isLauncher = spec.knockbackY > 6;
  const isSuper = spec.kind === 'ultimate';
  const isHeavy = spec.damage >= 13 || spec.causesKnockdown || isCounterHit;

  const pushDir =
    spec.backReach && defender.x < attacker.x ? -1 : attacker.facing;

  if (defender.health <= 0) {
    defender.state = 'ko';
    defender.stateTime = 0;
    defender.vx = pushDir * Math.max(9.0, spec.knockbackX) * weight;
    defender.vy = Math.max(5.0, spec.knockbackY * 0.65);
    defender.isGrounded = false;
  } else if (spec.causesKnockdown && defender.y === 0 && !isLauncher) {
    defender.state = 'knockdown';
    defender.knockdownPhase = 'fall';
    defender.stateTime = 0;
    defender.vx = pushDir * spec.knockbackX * weight;
    defender.vy = spec.knockbackY * weight;
    if (spec.knockbackY > 0.5) defender.isGrounded = false;
  } else {
    defender.state = 'hitStun';
    defender.stateTime = 0;
    // Hit-stun scaling so 3-5 hit combos link cleanly before knockdown
    const stunScale = Math.max(0.68, 1 - attacker.comboCount * 0.06);
    defender.hitStunDuration = spec.hitStun * stunScale * (isCounterHit ? 1.28 : 1);
    defender.vx = pushDir * spec.knockbackX * weight;
    if (spec.knockbackY > 0) {
      defender.vy = spec.knockbackY * weight;
      defender.isGrounded = false;
    } else if (!defender.isGrounded) {
      defender.vy = Math.max(defender.vy, 6.4);
    }
  }

  const calloutText = isSuper
    ? spec.label
    : isCounterHit && attacker.comboCount <= 1
      ? 'COUNTER HIT!'
      : attacker.comboCount >= 2
        ? `${attacker.comboCount} HIT COMBO`
        : isLauncher
          ? 'LAUNCHER!'
          : spec.label;

  const callout: HudCallout = {
    id: calloutCounter++,
    side: attacker.id,
    text: calloutText,
    tone: isSuper
      ? 'super'
      : isCounterHit
        ? 'counter'
        : isLauncher
          ? 'launch'
          : attacker.comboCount >= 2
            ? 'combo'
            : 'hit',
  };

  events.onHit(
    attacker,
    defender,
    impactX,
    impactY,
    isHeavy,
    isLauncher,
    false,
    isCounterHit,
    false,
    callout,
  );

  return {
    hitStop: spec.hitStop * (isCounterHit ? 1.25 : 1),
    shake: isSuper ? 0.48 : isHeavy || isLauncher ? 0.34 : 0.14,
  };
}

export class CpuBrain {
  private decisionCooldown = 0;
  private currentAction: 'approach' | 'retreat' | 'block' | 'crouchBlock' | 'idle' = 'idle';
  private comboStep = 0;
  private comboTimer = 0;

  public update(
    cpu: FighterRuntime,
    player: FighterRuntime,
    difficulty: Difficulty,
    dt: number,
  ): FighterInput {
    const input: FighterInput = { ...EMPTY_INPUT };

    const dist = Math.abs(player.x - cpu.x);
    const towardsPlayerLeft = player.x < cpu.x;
    const awayLeft = !towardsPlayerLeft;

    const blockProb = difficulty === 'novice' ? 0.3 : difficulty === 'challenger' ? 0.56 : 0.78;
    const aggrProb = difficulty === 'novice' ? 0.38 : difficulty === 'challenger' ? 0.68 : 0.88;
    const reactSpeed = difficulty === 'novice' ? 0.35 : difficulty === 'challenger' ? 0.2 : 0.13;

    this.decisionCooldown -= dt;
    this.comboTimer -= dt;

    if (this.comboStep > 0 && this.comboTimer > 0 && cpu.state === 'attack') {
      input.leftPunchPressed = true;
      this.comboStep -= 1;
      this.comboTimer = 0.17;
      return input;
    }

    const playerAttackingClose = player.state === 'attack' && dist < 2.55;
    if (playerAttackingClose && this.decisionCooldown <= 0.08) {
      if (cpu.characterId === 'sculpt' && cpu.skill2Cooldown <= 0 && Math.random() < blockProb * 0.7) {
        input.rightKickPressed = true; // Marble Guard Parry!
        this.decisionCooldown = 0.35;
        return input;
      }
      if (Math.random() < blockProb) {
        this.currentAction = 'block';
        if (difficulty === 'master' && Math.random() < 0.18) {
          input.backJustPressed = true;
        }
        this.decisionCooldown = 0.26;
      }
    }

    if (
      (cpu.state === 'block' && cpu.stateTime >= cpu.hitStunDuration * 0.85) ||
      cpu.parryFlash > 0.7
    ) {
      if (dist < 2.2 && Math.random() < aggrProb) {
        if (cpu.meter >= 100 && Math.random() < 0.65) {
          input.ultimatePressed = true;
        } else if (Math.random() < 0.65) {
          input.leftPunchPressed = true;
          this.comboStep = Math.random() < aggrProb ? 2 : 1;
          this.comboTimer = 0.22;
        } else {
          input.rightPunchPressed = true;
        }
        this.decisionCooldown = reactSpeed;
        return input;
      }
    }

    if (this.decisionCooldown <= 0) {
      this.decisionCooldown = reactSpeed + Math.random() * 0.18;

      if ((player.state === 'guardBreak' || player.state === 'hitStun') && dist < 3.2) {
        if (cpu.meter >= 100) {
          input.ultimatePressed = true;
          return input;
        } else if (cpu.skill1Cooldown <= 0 && Math.random() < 0.55) {
          input.leftKickPressed = true;
          return input;
        }
      }

      // Range tactics per character archetype
      if (dist > 3.8) {
        if (
          cpu.skill1Cooldown <= 0 &&
          (cpu.characterId === 'ronaldo' ||
            cpu.characterId === 'sculpt' ||
            cpu.characterId === 'gladiator' ||
            cpu.characterId === 'spiderman') &&
          Math.random() < 0.44 * aggrProb
        ) {
          input.leftKickPressed = true; // Free kick / Seismic Slam / Spear / Web!
          return input;
        }
        if (
          (cpu.characterId === 'sonic' || cpu.characterId === 'spiderman') &&
          cpu.skill2Cooldown <= 0 &&
          Math.random() < 0.42 * aggrProb
        ) {
          input.rightKickPressed = true; // Homing Attack / Web-Zip!
          return input;
        }
        if (Math.random() < 0.45 * aggrProb) {
          input.dashForwardPressed = true;
          return input;
        }
        this.currentAction = 'approach';
      } else if (dist > 1.7) {
        const roll = Math.random();
        if (cpu.skill1Cooldown <= 0 && roll < 0.36 * aggrProb) {
          input.leftKickPressed = true;
          return input;
        } else if (
          cpu.skill2Cooldown <= 0 &&
          (cpu.characterId === 'gladiator' ||
            cpu.characterId === 'muay_thai' ||
            cpu.characterId === 'ronaldo' ||
            cpu.characterId === 'sonic' ||
            cpu.characterId === 'spiderman') &&
          roll < 0.58 * aggrProb
        ) {
          input.rightKickPressed = true;
          return input;
        } else if (roll < 0.78) {
          this.currentAction = 'approach';
        } else {
          this.currentAction = 'retreat';
        }
      } else {
        if (cpu.meter >= 100 && Math.random() < 0.4 * aggrProb) {
          input.ultimatePressed = true;
          return input;
        }
        const roll = Math.random();
        if (roll < 0.42 * aggrProb) {
          input.leftPunchPressed = true;
          this.comboStep = difficulty === 'novice' ? 1 : 2;
          this.comboTimer = 0.22;
          return input;
        } else if (roll < 0.62 * aggrProb) {
          input.down = true;
          input.rightPunchPressed = true;
          return input;
        } else if (roll < 0.78 * aggrProb) {
          input.rightPunchPressed = true;
          return input;
        } else {
          this.currentAction = 'block';
        }
      }
    }

    if (this.currentAction === 'approach') {
      if (towardsPlayerLeft) input.left = true;
      else input.right = true;
    } else if (
      this.currentAction === 'retreat' ||
      this.currentAction === 'block' ||
      this.currentAction === 'crouchBlock'
    ) {
      if (awayLeft) input.left = true;
      else input.right = true;
      if (this.currentAction === 'crouchBlock') {
        input.down = true;
      }
    }

    return input;
  }

  public reset(): void {
    this.decisionCooldown = 0.2;
    this.currentAction = 'idle';
    this.comboStep = 0;
    this.comboTimer = 0;
  }
}
