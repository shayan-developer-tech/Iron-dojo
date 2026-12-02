import { FighterInput } from './types';

const ANALOG_DEADZONE = 0.25;
const DOUBLE_TAP_WINDOW_MS = 250;

export interface GamepadStatus {
  connected: boolean;
  name: string | null;
}

export class DualInputManager {
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();

  private prevPadButtons: boolean[] = [];
  private prevPadUp = false;
  private prevCombinedLeft = false;
  private prevCombinedRight = false;
  private lastLeftTapTime = -1000;
  private lastRightTapTime = -1000;

  private padConnected = false;
  private padName: string | null = null;
  private onGamepadChange?: (status: GamepadStatus) => void;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundPadConnected: (e: GamepadEvent) => void;
  private boundPadDisconnected: (e: GamepadEvent) => void;

  constructor(onGamepadChange?: (status: GamepadStatus) => void) {
    this.onGamepadChange = onGamepadChange;

    this.boundKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === 'KeyA' ||
        code === 'KeyD' ||
        code === 'KeyW' ||
        code === 'KeyS' ||
        code === 'KeyJ' ||
        code === 'KeyK' ||
        code === 'KeyU' ||
        code === 'KeyI' ||
        code === 'KeyL' ||
        code === 'KeyO' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      if (!e.repeat && !this.heldKeys.has(code)) {
        this.justPressedKeys.add(code);
      }
      this.heldKeys.add(code);
    };

    this.boundKeyUp = (e: KeyboardEvent) => {
      this.heldKeys.delete(e.code);
    };

    this.boundBlur = () => {
      this.heldKeys.clear();
      this.justPressedKeys.clear();
      this.prevPadButtons = [];
      this.prevPadUp = false;
      this.prevCombinedLeft = false;
      this.prevCombinedRight = false;
    };

    this.boundPadConnected = (e: GamepadEvent) => {
      this.updatePadStatus(true, e.gamepad.id);
    };

    this.boundPadDisconnected = () => {
      const active = this.findActiveGamepad();
      if (!active) {
        this.updatePadStatus(false, null);
      } else {
        this.updatePadStatus(true, active.id);
      }
    };

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('gamepadconnected', this.boundPadConnected);
    window.addEventListener('gamepaddisconnected', this.boundPadDisconnected);

    const initial = this.findActiveGamepad();
    if (initial) {
      this.updatePadStatus(true, initial.id);
    }
  }

  private updatePadStatus(connected: boolean, name: string | null): void {
    const cleanName = name ? name.replace(/\s*\(.*?\)\s*/g, ' ').trim() : null;
    if (this.padConnected !== connected || this.padName !== cleanName) {
      this.padConnected = connected;
      this.padName = cleanName;
      this.onGamepadChange?.({ connected, name: cleanName });
    }
  }

  private findActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) return p;
    }
    return null;
  }

  public getGamepadStatus(): GamepadStatus {
    return { connected: this.padConnected, name: this.padName };
  }

  public pollFrame(playerFacing: 1 | -1 = 1): {
    fighter: FighterInput;
    pausePressed: boolean;
    confirmPressed: boolean;
  } {
    const pad = this.findActiveGamepad();
    if (pad) {
      this.updatePadStatus(true, pad.id);
    } else if (this.padConnected) {
      this.updatePadStatus(false, null);
    }

    const kbLeft = this.heldKeys.has('KeyA');
    const kbRight = this.heldKeys.has('KeyD');
    const kbUp = this.heldKeys.has('KeyW');
    const kbDown = this.heldKeys.has('KeyS');

    const kbLP = this.justPressedKeys.has('KeyJ');
    const kbRP = this.justPressedKeys.has('KeyK');
    const kbLK = this.justPressedKeys.has('KeyU');
    const kbRK = this.justPressedKeys.has('KeyI');
    const kbSpecial = false;
    const kbUltimate =
      this.justPressedKeys.has('KeyL') ||
      this.justPressedKeys.has('KeyO') ||
      (this.heldKeys.has('KeyJ') && this.heldKeys.has('KeyK') && (kbLP || kbRP));
    const kbDashBtn =
      this.justPressedKeys.has('ShiftLeft') || this.justPressedKeys.has('ShiftRight');

    const kbJumpPressed = this.justPressedKeys.has('KeyW');
    const kbPause = this.justPressedKeys.has('Escape') || this.justPressedKeys.has('KeyP');
    const kbConfirm =
      this.justPressedKeys.has('Enter') || this.justPressedKeys.has('Space');

    let gpLeft = false;
    let gpRight = false;
    let gpUp = false;
    let gpDown = false;
    let gpLP = false;
    let gpRP = false;
    let gpLK = false;
    let gpRK = false;
    let gpJumpPressed = false;
    let gpDashBtn = false;
    let gpSpecial = false;
    let gpUltimate = false;
    let gpPause = false;
    let gpConfirm = false;

    if (pad) {
      const axisX = pad.axes.length > 0 ? pad.axes[0] : 0;
      const axisY = pad.axes.length > 1 ? pad.axes[1] : 0;

      const dpadUp = Boolean(pad.buttons[12]?.pressed);
      const dpadDown = Boolean(pad.buttons[13]?.pressed);
      const dpadLeft = Boolean(pad.buttons[14]?.pressed);
      const dpadRight = Boolean(pad.buttons[15]?.pressed);

      gpLeft = axisX < -ANALOG_DEADZONE || dpadLeft;
      gpRight = axisX > ANALOG_DEADZONE || dpadRight;
      gpUp = axisY < -ANALOG_DEADZONE || dpadUp;
      gpDown = axisY > ANALOG_DEADZONE || dpadDown;

      gpJumpPressed = gpUp && !this.prevPadUp;
      this.prevPadUp = gpUp;

      const btnPressed = (idx: number): boolean => Boolean(pad.buttons[idx]?.pressed);
      const btnJustPressed = (idx: number): boolean => {
        const now = btnPressed(idx);
        const prev = this.prevPadButtons[idx] ?? false;
        return now && !prev;
      };

      // Face buttons: X(2)=Light, Y(3)=Heavy, A(0)=Skill1, B(1)=Skill2
      gpLP = btnJustPressed(2);
      gpRP = btnJustPressed(3);
      gpLK = btnJustPressed(0);
      gpRK = btnJustPressed(1);
      // Shoulders: LB(4)=Dash, RB(5)/RT(7)=Ultimate
      gpDashBtn = btnJustPressed(4);
      gpSpecial = false;
      gpUltimate = btnJustPressed(5) || btnJustPressed(7);
      gpPause = btnJustPressed(9);
      gpConfirm = btnJustPressed(0) || btnJustPressed(9);

      const maxBtns = Math.max(pad.buttons.length, 16);
      for (let i = 0; i < maxBtns; i++) {
        this.prevPadButtons[i] = btnPressed(i);
      }
    } else {
      this.prevPadUp = false;
      this.prevPadButtons.length = 0;
    }

    this.justPressedKeys.clear();

    const left = kbLeft || gpLeft;
    const right = kbRight || gpRight;
    const leftJust = left && !this.prevCombinedLeft;
    const rightJust = right && !this.prevCombinedRight;
    this.prevCombinedLeft = left;
    this.prevCombinedRight = right;

    const nowMs = performance.now();
    let doubleTapLeft = false;
    let doubleTapRight = false;
    if (leftJust) {
      if (nowMs - this.lastLeftTapTime <= DOUBLE_TAP_WINDOW_MS) {
        doubleTapLeft = true;
        this.lastLeftTapTime = -1000;
      } else {
        this.lastLeftTapTime = nowMs;
      }
    }
    if (rightJust) {
      if (nowMs - this.lastRightTapTime <= DOUBLE_TAP_WINDOW_MS) {
        doubleTapRight = true;
        this.lastRightTapTime = -1000;
      } else {
        this.lastRightTapTime = nowMs;
      }
    }

    const anyDashBtn = kbDashBtn || gpDashBtn;
    const holdingLeftOnly = left && !right;
    const holdingRightOnly = right && !left;

    const dashForwardPressed =
      (playerFacing === 1 && doubleTapRight) ||
      (playerFacing === -1 && doubleTapLeft) ||
      (anyDashBtn &&
        ((playerFacing === 1 && !holdingLeftOnly) ||
          (playerFacing === -1 && !holdingRightOnly)));

    const dashBackwardPressed =
      (playerFacing === 1 && doubleTapLeft) ||
      (playerFacing === -1 && doubleTapRight) ||
      (anyDashBtn &&
        ((playerFacing === 1 && holdingLeftOnly) ||
          (playerFacing === -1 && holdingRightOnly)));

    const backJustPressed =
      (playerFacing === 1 && leftJust && !right) ||
      (playerFacing === -1 && rightJust && !left);

    return {
      fighter: {
        left,
        right,
        up: kbUp || gpUp,
        down: kbDown || gpDown,
        leftPunchPressed: kbLP || gpLP,
        rightPunchPressed: kbRP || gpRP,
        leftKickPressed: kbLK || gpLK,
        rightKickPressed: kbRK || gpRK,
        jumpPressed: kbJumpPressed || gpJumpPressed,
        dashForwardPressed,
        dashBackwardPressed,
        specialPressed: kbSpecial || gpSpecial,
        ultimatePressed: kbUltimate || gpUltimate,
        backJustPressed,
      },
      pausePressed: kbPause || gpPause,
      confirmPressed: kbConfirm || gpConfirm,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('gamepadconnected', this.boundPadConnected);
    window.removeEventListener('gamepaddisconnected', this.boundPadDisconnected);
  }
}
