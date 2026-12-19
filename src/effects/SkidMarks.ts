import * as THREE from 'three';
import { WheelTelemetry } from '../vehicle/Vehicle';

export class SkidMarks {
  private static readonly CAPACITY = 200;
  private static readonly MAX_AGE = 12.0;
  private static readonly FADE_DURATION = 4.0;
  private static readonly RING_FADE_WINDOW = 25;
  private static readonly HALF_WIDTH = 0.16;
  private static readonly MIN_SEGMENT_DIST = 0.28;
  private static readonly MAX_SEGMENT_DIST = 2.5;

  private readonly geometry: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly positionAttr: THREE.BufferAttribute;
  private readonly colorAttr: THREE.BufferAttribute;

  private readonly ages = new Float32Array(SkidMarks.CAPACITY);
  private readonly baseAlphas = new Float32Array(SkidMarks.CAPACITY);
  private readonly active = new Uint8Array(SkidMarks.CAPACITY);

  private head = 0;
  private activeCount = 0;

  private readonly hasPrev: boolean[] = [false, false, false, false];
  private readonly prevPos: THREE.Vector3[] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  private readonly prevRight: THREE.Vector3[] = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(1, 0, 0),
  ];

  private readonly dir = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    const cap = SkidMarks.CAPACITY;
    this.positions = new Float32Array(cap * 4 * 3);
    const normals = new Float32Array(cap * 4 * 3);
    this.colors = new Float32Array(cap * 4 * 4);
    const indices = new Uint16Array(cap * 6);

    for (let i = 0; i < cap; i++) {
      for (let v = 0; v < 4; v++) {
        normals[(i * 4 + v) * 3 + 1] = 1;
      }
      const vBase = i * 4;
      const iBase = i * 6;
      indices[iBase + 0] = vBase + 0;
      indices[iBase + 1] = vBase + 1;
      indices[iBase + 2] = vBase + 2;
      indices[iBase + 3] = vBase + 2;
      indices[iBase + 4] = vBase + 1;
      indices[iBase + 5] = vBase + 3;
    }

    this.geometry = new THREE.BufferGeometry();
    this.positionAttr = new THREE.BufferAttribute(this.positions, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 4);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.positionAttr);
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    this.geometry.setAttribute('color', this.colorAttr);
    this.geometry.setIndex(new THREE.BufferAttribute(indices, 1));

    const material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  public breakTrails(): void {
    for (let i = 0; i < 4; i++) {
      this.hasPrev[i] = false;
    }
  }

  public update(dt: number, wheels: readonly WheelTelemetry[]): void {
    let geometryDirty = false;
    let colorDirty = false;

    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (!w.isInContact) {
        this.hasPrev[i] = false;
        continue;
      }

      const markStyle = this.getMarkStyle(w);
      if (!markStyle) {
        this.hasPrev[i] = false;
        continue;
      }

      const currX = w.contactPoint.x;
      const currY = w.contactPoint.y + 0.025;
      const currZ = w.contactPoint.z;

      if (!this.hasPrev[i]) {
        this.prevPos[i].set(currX, currY, currZ);
        this.hasPrev[i] = true;
        continue;
      }

      this.dir.set(
        currX - this.prevPos[i].x,
        currY - this.prevPos[i].y,
        currZ - this.prevPos[i].z
      );
      const dist = this.dir.length();

      if (dist > SkidMarks.MAX_SEGMENT_DIST) {
        this.prevPos[i].set(currX, currY, currZ);
        continue;
      }

      if (dist < SkidMarks.MIN_SEGMENT_DIST) {
        continue;
      }

      this.dir.divideScalar(dist);
      this.right.crossVectors(this.dir, this.up);
      if (this.right.lengthSq() < 1e-4) {
        this.right.set(1, 0, 0);
      } else {
        this.right.normalize();
      }

      this.emitSegment(
        this.prevPos[i],
        this.prevRight[i],
        currX,
        currY,
        currZ,
        this.right,
        markStyle.r,
        markStyle.g,
        markStyle.b,
        markStyle.alpha
      );

      this.prevPos[i].set(currX, currY, currZ);
      this.prevRight[i].copy(this.right);
      geometryDirty = true;
      colorDirty = true;
    }

    // Age & fade existing ring-buffer segments
    const cap = SkidMarks.CAPACITY;
    for (let i = 0; i < cap; i++) {
      if (this.active[i] === 0) continue;

      this.ages[i] += dt;
      if (this.ages[i] >= SkidMarks.MAX_AGE) {
        this.active[i] = 0;
        this.setSegmentAlpha(i, 0);
        colorDirty = true;
        continue;
      }

      let ageFactor = 1;
      const fadeStart = SkidMarks.MAX_AGE - SkidMarks.FADE_DURATION;
      if (this.ages[i] > fadeStart) {
        ageFactor = Math.max(
          0,
          1 - (this.ages[i] - fadeStart) / SkidMarks.FADE_DURATION
        );
      }

      // Smooth fade as a segment approaches overwrite in the ring buffer
      let ringFactor = 1;
      if (this.activeCount >= cap) {
        const stepsAhead = (i - this.head + cap) % cap;
        if (stepsAhead < SkidMarks.RING_FADE_WINDOW) {
          ringFactor = stepsAhead / SkidMarks.RING_FADE_WINDOW;
        }
      }

      this.setSegmentAlpha(i, this.baseAlphas[i] * ageFactor * ringFactor);
      colorDirty = true;
    }

    if (geometryDirty) {
      this.positionAttr.needsUpdate = true;
    }
    if (colorDirty) {
      this.colorAttr.needsUpdate = true;
    }
  }

  private getMarkStyle(
    w: WheelTelemetry
  ): { r: number; g: number; b: number; alpha: number } | null {
    // Mud carry-over on asphalt/sand for 2.5s after leaving mud
    if (w.mudTimer > 0 && w.surface !== 'mud' && w.speed > 0.8) {
      return {
        r: 0.24,
        g: 0.15,
        b: 0.09,
        alpha: 0.72 * Math.min(1, w.mudTimer / 1.0),
      };
    }

    // Driving directly in mud
    if (w.surface === 'mud' && w.speed > 0.8) {
      return {
        r: 0.17,
        g: 0.1,
        b: 0.06,
        alpha: 0.65,
      };
    }

    // Asphalt skid / brake / handbrake marks
    if (w.surface === 'asphalt' && w.skidIntensity > 0.15) {
      return {
        r: 0.07,
        g: 0.07,
        b: 0.08,
        alpha: 0.45 + 0.35 * w.skidIntensity,
      };
    }

    // Sand / gravel drift & acceleration ruts
    if (w.surface === 'sand' && w.skidIntensity > 0.15) {
      return {
        r: 0.58,
        g: 0.36,
        b: 0.19,
        alpha: 0.38 + 0.24 * w.skidIntensity,
      };
    }

    return null;
  }

  private emitSegment(
    p0: THREE.Vector3,
    r0: THREE.Vector3,
    x1: number,
    y1: number,
    z1: number,
    r1: THREE.Vector3,
    r: number,
    g: number,
    b: number,
    alpha: number
  ): void {
    const idx = this.head;
    const hw = SkidMarks.HALF_WIDTH;
    const vOff = idx * 4 * 3;
    const cOff = idx * 4 * 4;

    // v0: p0 - r0 * hw
    this.positions[vOff + 0] = p0.x - r0.x * hw;
    this.positions[vOff + 1] = p0.y;
    this.positions[vOff + 2] = p0.z - r0.z * hw;
    // v1: p0 + r0 * hw
    this.positions[vOff + 3] = p0.x + r0.x * hw;
    this.positions[vOff + 4] = p0.y;
    this.positions[vOff + 5] = p0.z + r0.z * hw;
    // v2: p1 - r1 * hw
    this.positions[vOff + 6] = x1 - r1.x * hw;
    this.positions[vOff + 7] = y1;
    this.positions[vOff + 8] = z1 - r1.z * hw;
    // v3: p1 + r1 * hw
    this.positions[vOff + 9] = x1 + r1.x * hw;
    this.positions[vOff + 10] = y1;
    this.positions[vOff + 11] = z1 + r1.z * hw;

    for (let v = 0; v < 4; v++) {
      this.colors[cOff + v * 4 + 0] = r;
      this.colors[cOff + v * 4 + 1] = g;
      this.colors[cOff + v * 4 + 2] = b;
      this.colors[cOff + v * 4 + 3] = alpha;
    }

    this.ages[idx] = 0;
    this.baseAlphas[idx] = alpha;
    this.active[idx] = 1;

    this.head = (this.head + 1) % SkidMarks.CAPACITY;
    if (this.activeCount < SkidMarks.CAPACITY) {
      this.activeCount++;
    }
  }

  private setSegmentAlpha(idx: number, alpha: number): void {
    const cOff = idx * 4 * 4;
    this.colors[cOff + 3] = alpha;
    this.colors[cOff + 7] = alpha;
    this.colors[cOff + 11] = alpha;
    this.colors[cOff + 15] = alpha;
  }
}
