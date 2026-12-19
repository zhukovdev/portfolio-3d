export interface ControlState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export interface ControlCallbacks {
  readonly onReset: () => void;
  readonly onToggleDayNight: () => void;
  readonly onHorn: () => void;
  readonly onToggleMute: () => void;
}

export class Controls {
  public readonly state: ControlState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    handbrake: false,
  };

  private readonly callbacks: ControlCallbacks;

  constructor(callbacks: ControlCallbacks) {
    this.callbacks = callbacks;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        if (event.code === 'ArrowUp') event.preventDefault();
        this.state.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        if (event.code === 'ArrowDown') event.preventDefault();
        this.state.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        if (event.code === 'ArrowLeft') event.preventDefault();
        this.state.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        if (event.code === 'ArrowRight') event.preventDefault();
        this.state.right = true;
        break;
      case 'Space':
        event.preventDefault();
        this.state.handbrake = true;
        break;
      case 'KeyR':
        if (!event.repeat) {
          this.callbacks.onReset();
        }
        break;
      case 'KeyN':
        if (!event.repeat) {
          this.callbacks.onToggleDayNight();
        }
        break;
      case 'KeyH':
        if (!event.repeat) {
          this.callbacks.onHorn();
        }
        break;
      case 'KeyM':
        if (!event.repeat) {
          this.callbacks.onToggleMute();
        }
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = false;
        break;
      case 'Space':
        this.state.handbrake = false;
        break;
    }
  };

  private readonly handleBlur = (): void => {
    this.state.forward = false;
    this.state.backward = false;
    this.state.left = false;
    this.state.right = false;
    this.state.handbrake = false;
  };
}
