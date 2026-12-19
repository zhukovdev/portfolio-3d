import * as THREE from 'three';

export type StepCallback = (fixedTimeStep: number) => void;
export type RenderCallback = (dt: number) => void;

export class Engine {
  public static readonly FIXED_TIME_STEP = 1 / 60;
  public static readonly MAX_SUB_STEPS = 3;

  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;

  private readonly camera: THREE.PerspectiveCamera;
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private onStep: StepCallback | null = null;
  private onRender: RenderCallback | null = null;

  constructor(container: HTMLElement, camera: THREE.PerspectiveCamera) {
    this.camera = camera;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    container.appendChild(this.renderer.domElement);

    const skyColor = 0xec9c66;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.Fog(skyColor, 55, 135);

    window.addEventListener('resize', this.handleResize);
  }

  public start(onStep: StepCallback, onRender: RenderCallback): void {
    this.onStep = onStep;
    this.onRender = onRender;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.loop);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }

  private readonly handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
  };

  private readonly loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.1);

    this.accumulator += dt;
    let subSteps = 0;
    while (
      this.accumulator >= Engine.FIXED_TIME_STEP &&
      subSteps < Engine.MAX_SUB_STEPS
    ) {
      this.onStep?.(Engine.FIXED_TIME_STEP);
      this.accumulator -= Engine.FIXED_TIME_STEP;
      subSteps++;
    }
    if (subSteps === Engine.MAX_SUB_STEPS) {
      this.accumulator = 0;
    }

    this.onRender?.(dt);
    this.renderer.render(this.scene, this.camera);
  };
}
