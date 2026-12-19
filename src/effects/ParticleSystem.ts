import * as THREE from 'three';
import { WheelTelemetry } from '../vehicle/Vehicle';

interface ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  readonly capacity: number;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly velZ: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly startScale: Float32Array;
  readonly endScale: Float32Array;
  readonly active: Uint8Array;
  cursor: number;
}

export class ParticleSystem {
  private static readonly PUFF_CAPACITY = 140;
  private static readonly MUD_CAPACITY = 60;
  private static readonly SPARK_CAPACITY = 48;

  private readonly puffs: ParticlePool;
  private readonly mudDrops: ParticlePool;
  private readonly sparks: ParticlePool;

  private readonly wheelEmitAccum = new Float32Array(4);
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpLookTarget = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const puffGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const puffMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.puffs = this.createPool(
      scene,
      puffGeo,
      puffMat,
      ParticleSystem.PUFF_CAPACITY
    );

    const mudGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const mudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
    });
    this.mudDrops = this.createPool(
      scene,
      mudGeo,
      mudMat,
      ParticleSystem.MUD_CAPACITY
    );

    const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.3);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    this.sparks = this.createPool(
      scene,
      sparkGeo,
      sparkMat,
      ParticleSystem.SPARK_CAPACITY
    );
  }

  public spawnSparks(
    origin: THREE.Vector3,
    normal: THREE.Vector3,
    count = 13
  ): void {
    const clampedCount = THREE.MathUtils.clamp(Math.round(count), 10, 15);
    const sparkColors = [0xfff3a8, 0xffbc38, 0xff6e24];

    for (let i = 0; i < clampedCount; i++) {
      const rx = (Math.random() - 0.5) * 1.4 + normal.x * 0.6;
      const ry = 0.35 + Math.random() * 0.95 + Math.max(0, normal.y) * 0.3;
      const rz = (Math.random() - 0.5) * 1.4 + normal.z * 0.6;
      const len = Math.hypot(rx, ry, rz) || 1;
      const speed = 5.0 + Math.random() * 6.0;

      this.emit(
        this.sparks,
        origin.x + (Math.random() - 0.5) * 0.25,
        origin.y + Math.random() * 0.25,
        origin.z + (Math.random() - 0.5) * 0.25,
        (rx / len) * speed,
        (ry / len) * speed,
        (rz / len) * speed,
        0.28 + Math.random() * 0.24,
        1.15,
        0.15,
        sparkColors[i % sparkColors.length]
      );
    }
  }

  public update(
    dt: number,
    wheels: readonly WheelTelemetry[],
    carVelocity: THREE.Vector3
  ): void {
    // Emit wheel particles based on surface and slip
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (!w.isInContact) continue;

      if (w.surface === 'asphalt' && w.isRear && w.skidIntensity > 0.2) {
        this.wheelEmitAccum[i] += dt * (14 + w.skidIntensity * 18);
        if (this.wheelEmitAccum[i] >= 1) {
          this.wheelEmitAccum[i] -= 1;
          this.emit(
            this.puffs,
            w.contactPoint.x + (Math.random() - 0.5) * 0.22,
            w.contactPoint.y + 0.14,
            w.contactPoint.z + (Math.random() - 0.5) * 0.22,
            carVelocity.x * 0.15 + (Math.random() - 0.5) * 1.1,
            0.75 + Math.random() * 0.9,
            carVelocity.z * 0.15 + (Math.random() - 0.5) * 1.1,
            0.45 + Math.random() * 0.3,
            0.55,
            1.65,
            0xf2f3f5
          );
        }
      } else if (
        w.surface === 'sand' &&
        (w.skidIntensity > 0.15 || w.speed > 5.0)
      ) {
        const rate = w.skidIntensity > 0.15 ? 16 : 7;
        this.wheelEmitAccum[i] += dt * rate;
        if (this.wheelEmitAccum[i] >= 1) {
          this.wheelEmitAccum[i] -= 1;
          const color = Math.random() > 0.45 ? 0xe4b27c : 0xd49a60;
          this.emit(
            this.puffs,
            w.contactPoint.x + (Math.random() - 0.5) * 0.24,
            w.contactPoint.y + 0.12,
            w.contactPoint.z + (Math.random() - 0.5) * 0.24,
            -carVelocity.x * 0.12 + (Math.random() - 0.5) * 1.4,
            0.65 + Math.random() * 1.1,
            -carVelocity.z * 0.12 + (Math.random() - 0.5) * 1.4,
            0.4 + Math.random() * 0.25,
            0.5,
            1.35,
            color
          );
        }
      } else if (w.surface === 'mud' && w.speed > 1.8) {
        const rate = 10 + Math.min(w.speed, 12) * 1.5;
        this.wheelEmitAccum[i] += dt * rate;
        if (this.wheelEmitAccum[i] >= 1) {
          this.wheelEmitAccum[i] -= 1;
          const color = Math.random() > 0.5 ? 0x3b2617 : 0x28190e;
          this.emit(
            this.mudDrops,
            w.contactPoint.x + (Math.random() - 0.5) * 0.2,
            w.contactPoint.y + 0.1,
            w.contactPoint.z + (Math.random() - 0.5) * 0.2,
            carVelocity.x * 0.25 + (Math.random() - 0.5) * 2.4,
            2.0 + Math.random() * 2.2,
            carVelocity.z * 0.25 + (Math.random() - 0.5) * 2.4,
            0.35 + Math.random() * 0.2,
            1.0,
            0.4,
            color
          );
        }
      } else {
        this.wheelEmitAccum[i] = Math.min(this.wheelEmitAccum[i], 0.5);
      }
    }

    this.stepPool(this.puffs, dt, -0.4, 2.2, false);
    this.stepPool(this.mudDrops, dt, 14.0, 0.5, false);
    this.stepPool(this.sparks, dt, 16.0, 1.2, true);
  }

  private createPool(
    scene: THREE.Scene,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number
  ): ParticlePool {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    this.tmpColor.setHex(0xffffff);

    for (let i = 0; i < capacity; i++) {
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, this.tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    scene.add(mesh);

    return {
      mesh,
      capacity,
      posX: new Float32Array(capacity),
      posY: new Float32Array(capacity),
      posZ: new Float32Array(capacity),
      velX: new Float32Array(capacity),
      velY: new Float32Array(capacity),
      velZ: new Float32Array(capacity),
      age: new Float32Array(capacity),
      life: new Float32Array(capacity),
      startScale: new Float32Array(capacity),
      endScale: new Float32Array(capacity),
      active: new Uint8Array(capacity),
      cursor: 0,
    };
  }

  private emit(
    pool: ParticlePool,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    colorHex: number
  ): void {
    const idx = pool.cursor;
    pool.cursor = (pool.cursor + 1) % pool.capacity;

    pool.active[idx] = 1;
    pool.age[idx] = 0;
    pool.life[idx] = life;
    pool.posX[idx] = x;
    pool.posY[idx] = y;
    pool.posZ[idx] = z;
    pool.velX[idx] = vx;
    pool.velY[idx] = vy;
    pool.velZ[idx] = vz;
    pool.startScale[idx] = startScale;
    pool.endScale[idx] = endScale;

    this.tmpColor.setHex(colorHex);
    pool.mesh.setColorAt(idx, this.tmpColor);
    if (pool.mesh.instanceColor) {
      pool.mesh.instanceColor.needsUpdate = true;
    }
  }

  private stepPool(
    pool: ParticlePool,
    dt: number,
    gravity: number,
    drag: number,
    alignToVelocity: boolean
  ): void {
    let dirty = false;
    const damp = Math.exp(-drag * dt);

    for (let i = 0; i < pool.capacity; i++) {
      if (pool.active[i] === 0) continue;

      pool.age[i] += dt;
      if (pool.age[i] >= pool.life[i]) {
        pool.active[i] = 0;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        pool.mesh.setMatrixAt(i, this.dummy.matrix);
        dirty = true;
        continue;
      }

      pool.velY[i] -= gravity * dt;
      pool.velX[i] *= damp;
      pool.velY[i] *= damp;
      pool.velZ[i] *= damp;

      pool.posX[i] += pool.velX[i] * dt;
      pool.posY[i] += pool.velY[i] * dt;
      pool.posZ[i] += pool.velZ[i] * dt;

      if (pool.posY[i] < 0.04) {
        pool.posY[i] = 0.04;
        if (pool.velY[i] < 0) pool.velY[i] *= -0.25;
      }

      const t = pool.age[i] / pool.life[i];
      // Ease out near end of life so puffs fade gracefully by shrinking
      const scale =
        t < 0.72
          ? THREE.MathUtils.lerp(pool.startScale[i], pool.endScale[i], t / 0.72)
          : THREE.MathUtils.lerp(pool.endScale[i], 0.02, (t - 0.72) / 0.28);

      this.dummy.position.set(pool.posX[i], pool.posY[i], pool.posZ[i]);
      if (alignToVelocity) {
        this.tmpLookTarget.set(
          pool.posX[i] + pool.velX[i],
          pool.posY[i] + pool.velY[i],
          pool.posZ[i] + pool.velZ[i]
        );
        this.dummy.lookAt(this.tmpLookTarget);
      } else {
        this.dummy.rotation.set(0, 0, 0);
      }
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      pool.mesh.setMatrixAt(i, this.dummy.matrix);
      dirty = true;
    }

    if (dirty) {
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
