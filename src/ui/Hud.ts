import { SurfaceType } from '../world/SurfaceMap';

export interface HudCallbacks {
  readonly onResetVehicle: () => void;
  readonly onResetBlocks: () => void;
  readonly onToggleDayNight: () => void;
  readonly onToggleMute: () => void;
}

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly surfaceDot: HTMLSpanElement;
  private readonly surfaceText: HTMLSpanElement;
  private readonly dayNightBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private currentSurface: SurfaceType | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'hud';

    const status = document.createElement('div');
    status.className = 'hud-status';

    this.surfaceDot = document.createElement('span');
    this.surfaceDot.className = 'hud-surface-dot hud-surface-dot--asphalt';

    this.surfaceText = document.createElement('span');
    this.surfaceText.className = 'hud-surface-text';
    this.surfaceText.textContent = 'Покрытие: Асфальт';

    status.append(this.surfaceDot, this.surfaceText);

    const hints = document.createElement('div');
    hints.className = 'hud-hints';
    hints.append(
      this.createHintRow(['W', 'A', 'S', 'D', '↑ ← ↓ →'], 'движение'),
      this.createHintRow(['Space'], 'дрифт / ручник'),
      this.createHintRow(['R'], 'сброс авто'),
      this.createHintRow(['N'], 'день / ночь'),
      this.createHintRow(['H'], 'гудок'),
      this.createHintRow(['M'], 'звук')
    );

    const actions = document.createElement('div');
    actions.className = 'hud-actions';

    const resetCarBtn = this.createButton(
      'Сброс (R)',
      'hud-btn',
      callbacks.onResetVehicle
    );
    const resetBlocksBtn = this.createButton(
      'Сбросить блоки',
      'hud-btn hud-btn--secondary',
      callbacks.onResetBlocks
    );
    this.dayNightBtn = this.createButton(
      'Ночь (N)',
      'hud-btn hud-btn--secondary',
      callbacks.onToggleDayNight
    );
    this.muteBtn = this.createButton(
      'Звук: Вкл (M)',
      'hud-btn hud-btn--secondary',
      callbacks.onToggleMute
    );

    actions.append(resetCarBtn, resetBlocksBtn, this.dayNightBtn, this.muteBtn);
    this.root.append(status, hints, actions);
    container.appendChild(this.root);

    this.setSurface('asphalt', 'Асфальт');
  }

  public setSurface(surface: SurfaceType, label: string): void {
    if (this.currentSurface === surface) return;
    this.currentSurface = surface;
    this.surfaceDot.className = `hud-surface-dot hud-surface-dot--${surface}`;
    this.surfaceText.textContent = `Покрытие: ${label}`;
  }

  public setNightMode(isNight: boolean): void {
    this.root.classList.toggle('hud--night', isNight);
    this.dayNightBtn.textContent = isNight ? 'День (N)' : 'Ночь (N)';
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? 'Звук: Выкл (M)' : 'Звук: Вкл (M)';
  }

  private createHintRow(keys: string[], label: string): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'hud-row';

    const keysWrap = document.createElement('span');
    keysWrap.className = 'hud-keys';
    for (const key of keys) {
      const kbd = document.createElement('span');
      kbd.className = 'hud-kbd';
      kbd.textContent = key;
      keysWrap.appendChild(kbd);
    }

    const text = document.createElement('span');
    text.className = 'hud-label';
    text.textContent = `— ${label}`;

    row.append(keysWrap, text);
    return row;
  }

  private createButton(
    label: string,
    className: string,
    onClick: () => void
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      onClick();
      btn.blur();
    });
    return btn;
  }
}
