// Keyboard and mouse flight controls. Keys bank and pitch the Kestrel;
// holding the mouse button and moving it steers toward the pointer, the
// way a yoke would. Throttle is W/S or Shift/Ctrl, brake is Space.
export class FlightInput {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouseDown = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.onAction = onAction;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.onAction(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointerdown', (e) => {
      this.mouseDown = true;
      this.setMouse(e, canvas);
      this.onAction('pointer');
    });
    window.addEventListener('pointerup', () => { this.mouseDown = false; });
    canvas.addEventListener('pointermove', (e) => this.setMouse(e, canvas));
  }

  setMouse(e, canvas) {
    const rect = canvas.getBoundingClientRect();
    this.mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  }

  // Returns desired bank (-1..1, + is right) and pitch (-1..1, + is climb).
  steer() {
    let bank = 0;
    let pitch = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) bank -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) bank += 1;
    if (this.keys.has('arrowup')) pitch += 1;
    if (this.keys.has('arrowdown')) pitch -= 1;
    if (this.mouseDown) {
      bank += Math.max(-1, Math.min(1, this.mouseX * 1.6));
      pitch += Math.max(-1, Math.min(1, -this.mouseY * 1.4));
    }
    return {
      bank: Math.max(-1, Math.min(1, bank)),
      pitch: Math.max(-1, Math.min(1, pitch)),
    };
  }

  throttleDelta() {
    let d = 0;
    if (this.keys.has('w') || this.keys.has('shift')) d += 1;
    if (this.keys.has('s') || this.keys.has('control')) d -= 1;
    return d;
  }

  braking() {
    return this.keys.has(' ') || this.keys.has('b');
  }
}
