import * as THREE from 'three';

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly baseOffset = new THREE.Vector3(11, 16.5, 19.5);
  private readonly baseCameraPos = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();
  private readonly smoothedLookAhead = new THREE.Vector3();
  private readonly desiredPosition = new THREE.Vector3();
  private readonly desiredLookAhead = new THREE.Vector3();
  private readonly dynamicOffset = new THREE.Vector3();
  private readonly shakeOffset = new THREE.Vector3();
  private readonly shakenTarget = new THREE.Vector3();

  private shakeTrauma = 0;
  private shakePhase = 0;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(
      36,
      window.innerWidth / window.innerHeight,
      0.5,
      220
    );
  }

  public addShake(intensity: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + Math.max(0, intensity));
  }

  public snapTo(targetPosition: THREE.Vector3): void {
    this.shakeTrauma = 0;
    this.smoothedLookAhead.set(0, 0, 0);
    this.currentTarget.copy(targetPosition);
    this.computeScaledOffset(this.dynamicOffset);
    this.baseCameraPos.copy(targetPosition).add(this.dynamicOffset);
    this.camera.position.copy(this.baseCameraPos);
    this.camera.lookAt(this.currentTarget);
  }

  public update(
    dt: number,
    targetPosition: THREE.Vector3,
    targetVelocity: THREE.Vector3
  ): void {
    this.desiredLookAhead
      .set(targetVelocity.x, 0, targetVelocity.z)
      .multiplyScalar(0.22);
    if (this.desiredLookAhead.length() > 3.5) {
      this.desiredLookAhead.setLength(3.5);
    }

    const lookAheadAlpha = 1 - Math.exp(-4.5 * dt);
    this.smoothedLookAhead.lerp(this.desiredLookAhead, lookAheadAlpha);

    const targetAlpha = 1 - Math.exp(-7.0 * dt);
    this.desiredPosition.copy(targetPosition).add(this.smoothedLookAhead);
    this.currentTarget.lerp(this.desiredPosition, targetAlpha);

    this.computeScaledOffset(this.dynamicOffset);
    this.desiredPosition.copy(this.currentTarget).add(this.dynamicOffset);

    const camAlpha = 1 - Math.exp(-5.5 * dt);
    this.baseCameraPos.lerp(this.desiredPosition, camAlpha);

    if (this.shakeTrauma > 0.001) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 3.4);
      this.shakePhase += dt * 46;
      const amp = this.shakeTrauma * this.shakeTrauma * 0.42;
      this.shakeOffset.set(
        Math.sin(this.shakePhase * 1.1) * amp,
        Math.cos(this.shakePhase * 1.7) * amp * 0.85,
        Math.sin(this.shakePhase * 0.85 + 1.3) * amp
      );
      this.camera.position.copy(this.baseCameraPos).add(this.shakeOffset);
      this.shakenTarget
        .copy(this.currentTarget)
        .addScaledVector(this.shakeOffset, 0.35);
      this.camera.lookAt(this.shakenTarget);
    } else {
      this.shakeTrauma = 0;
      this.camera.position.copy(this.baseCameraPos);
      this.camera.lookAt(this.currentTarget);
    }
  }

  private computeScaledOffset(out: THREE.Vector3): void {
    const aspect = this.camera.aspect;
    const zoomScale =
      aspect < 1 ? Math.min(1.45, 1 / Math.max(aspect, 0.65)) : 1;
    out.copy(this.baseOffset).multiplyScalar(zoomScale);
  }
}
