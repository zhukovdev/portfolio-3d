import * as THREE from 'three';

export class Lighting {
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunLight: THREE.DirectionalLight;

  private readonly scene: THREE.Scene;
  private readonly renderer?: THREE.WebGLRenderer;

  private readonly daySkyColor = new THREE.Color(0xec9c66);
  private readonly nightSkyColor = new THREE.Color(0x0d1024);
  private readonly dayHemiSky = new THREE.Color(0xfff5e4);
  private readonly nightHemiSky = new THREE.Color(0x2b3c7a);
  private readonly dayHemiGround = new THREE.Color(0xd47842);
  private readonly nightHemiGround = new THREE.Color(0x221030);
  private readonly daySunColor = new THREE.Color(0xfff0d4);
  private readonly nightSunColor = new THREE.Color(0x7aa4ff);

  private readonly daySunOffset = new THREE.Vector3(22, 36, 18);
  private readonly nightSunOffset = new THREE.Vector3(-18, 34, -14);
  private readonly currentSunOffset = new THREE.Vector3(22, 36, 18);
  private readonly currentSkyColor = new THREE.Color(0xec9c66);

  private targetNight = 0;
  private nightFactor = 0;

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;

    this.hemiLight = new THREE.HemisphereLight(0xfff5e4, 0xd47842, 0.9);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.85);
    this.sunLight.position.copy(this.daySunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;

    const shadowCam = this.sunLight.shadow.camera;
    shadowCam.left = -28;
    shadowCam.right = 28;
    shadowCam.top = 28;
    shadowCam.bottom = -28;
    shadowCam.near = 5;
    shadowCam.far = 95;

    scene.add(this.sunLight);
    scene.add(this.sunLight.target);
  }

  public toggleNight(): boolean {
    this.targetNight = this.targetNight > 0.5 ? 0 : 1;
    return this.isNight();
  }

  public isNight(): boolean {
    return this.targetNight > 0.5;
  }

  public getNightFactor(): number {
    return this.nightFactor;
  }

  public update(targetPos: THREE.Vector3, dt = 0): void {
    if (dt > 0 && Math.abs(this.nightFactor - this.targetNight) > 0.0005) {
      const alpha = 1 - Math.exp(-3.2 * dt);
      this.nightFactor = THREE.MathUtils.lerp(
        this.nightFactor,
        this.targetNight,
        alpha
      );
      if (Math.abs(this.nightFactor - this.targetNight) <= 0.0005) {
        this.nightFactor = this.targetNight;
      }
      this.applyEnvironment();
    }

    this.sunLight.target.position.set(targetPos.x, 0, targetPos.z);
    this.sunLight.position.set(
      targetPos.x + this.currentSunOffset.x,
      this.currentSunOffset.y,
      targetPos.z + this.currentSunOffset.z
    );
    this.sunLight.target.updateMatrixWorld();
  }

  private applyEnvironment(): void {
    const t = this.nightFactor;

    this.currentSkyColor.copy(this.daySkyColor).lerp(this.nightSkyColor, t);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.currentSkyColor);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.currentSkyColor);
      this.scene.fog.near = THREE.MathUtils.lerp(55, 42, t);
      this.scene.fog.far = THREE.MathUtils.lerp(135, 115, t);
    }
    document.body.style.backgroundColor = `#${this.currentSkyColor.getHexString()}`;

    this.hemiLight.color.copy(this.dayHemiSky).lerp(this.nightHemiSky, t);
    this.hemiLight.groundColor
      .copy(this.dayHemiGround)
      .lerp(this.nightHemiGround, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.9, 0.48, t);

    this.sunLight.color.copy(this.daySunColor).lerp(this.nightSunColor, t);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.85, 0.44, t);
    this.currentSunOffset
      .copy(this.daySunOffset)
      .lerp(this.nightSunOffset, t);

    if (this.renderer) {
      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.05, 1.12, t);
    }
  }
}
