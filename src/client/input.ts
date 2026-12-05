export class InputManager {
  private keys = new Set<string>();
  enabled = false;
  onUse: (() => void) | null = null;
  onReady: (() => void) | null = null;
  onHoldBreath: ((holding: boolean) => void) | null = null;
  /** F: survivor decoy or killer spot-check, depending on the current role. */
  onSecondary: (() => void) | null = null;
  onMap: (() => void) | null = null;
  onPause: (() => void) | null = null;

  constructor() {
    window.addEventListener("keydown", (e) => this.down(e));
    window.addEventListener("keyup", (e) => this.up(e));
    window.addEventListener("blur", () => this.clear());
  }

  private typing(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return Boolean(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable));
  }

  private down(e: KeyboardEvent) {
    if (this.typing(e)) return;
    const code = e.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(code)) {
      e.preventDefault();
    }
    if (!this.enabled) {
      return;
    }
    if (!e.repeat) {
      if (code === "KeyE") this.onUse?.();
      else if (code === "KeyR") this.onReady?.();
      else if (code === "KeyF") this.onSecondary?.();
      else if (code === "KeyM") this.onMap?.();
      else if (code === "Escape") this.onPause?.();
      else if (code === "Space") this.onHoldBreath?.(true);
    }
    this.keys.add(code);
  }

  private up(e: KeyboardEvent) {
    if (this.typing(e)) return;
    if (this.enabled) {
      if (e.code === "Space") this.onHoldBreath?.(false);
    }
    this.keys.delete(e.code);
  }

  clear() {
    this.keys.clear();
    this.onHoldBreath?.(false);
  }

  get move(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y += 1;
    return { x, y };
  }

  get sprint(): boolean {
    return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
  }

  get listen(): boolean {
    return this.keys.has("KeyQ");
  }

  get holdingUse(): boolean {
    return this.keys.has("KeyE");
  }
}
