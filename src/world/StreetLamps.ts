import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';

interface LampSpec {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly color: number;
}

interface LampInstance {
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly glowMat: THREE.MeshBasicMaterial;
  readonly glowCone: THREE.Mesh;
  readonly pointLight: THREE.PointLight;
}

const LAMP_SPECS: readonly LampSpec[] = [
  { x: -11.8, z: 10.2, yaw: 0, color: 0xffa84c },
  { x: 11.8, z: 10.2, yaw: Math.PI, color: 0x4ce8ff },
  { x: -11.8, z: -13.2, yaw: 0, color: 0x4ce8ff },
  { x: 11.8, z: -13.2, yaw: Math.PI, color: 0xffa84c },
];

export class StreetLamps {
  private readonly lamps: LampInstance[] = [];
  private lastNightFactor = -1;

  constructor(scene: THREE.Scene, physics: PhysicsWorld) {
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.55,
      metalness: 0.45,
    });
    const baseGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.45, 8);
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8);
    const armGeo = new THREE.BoxGeometry(1.35, 0.1, 0.12);
    const headGeo = new THREE.BoxGeometry(0.75, 0.14, 0.34);
    const bulbGeo = new THREE.BoxGeometry(0.62, 0.06, 0.24);
    const glowGeo = new THREE.ConeGeometry(2.4, 4.8, 14, 1, true);
    const glowTex = this.createConeGradientTexture();

    for (const spec of LAMP_SPECS) {
      const group = new THREE.Group();
      group.position.set(spec.x, 0, spec.z);
      group.rotation.y = spec.yaw;

      const base = new THREE.Mesh(baseGeo, poleMat);
      base.position.y = 0.225;
      base.castShadow = true;
      base.receiveShadow = true;

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 2.6;
      pole.castShadow = true;
      pole.receiveShadow = true;

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(0.6, 5.1, 0);
      arm.castShadow = true;

      const head = new THREE.Mesh(headGeo, poleMat);
      head.position.set(1.25, 5.05, 0);
      head.castShadow = true;

      const bulbMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.2,
        roughness: 0.25,
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(1.25, 4.96, 0);

      const glowMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        map: glowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const glowCone = new THREE.Mesh(glowGeo, glowMat);
      glowCone.position.set(1.25, 2.55, 0);
      glowCone.visible = false;

      const pointLight = new THREE.PointLight(spec.color, 0, 26, 1.6);
      pointLight.position.set(1.25, 4.75, 0);
      pointLight.castShadow = false;
      pointLight.visible = false;

      group.add(base, pole, arm, head, bulb, glowCone, pointLight);
      scene.add(group);

      // Static pole base collider so car cannot drive through streetlamp poles
      const body = new CANNON.Body({
        mass: 0,
        material: physics.materials.boundary,
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.24, 2.6, 0.24)));
      body.position.set(spec.x, 2.6, spec.z);
      physics.addBody(body);

      this.lamps.push({ bulbMat, glowMat, glowCone, pointLight });
    }

    this.setNightFactor(0);
  }

  public setNightFactor(nightFactor: number): void {
    const clamped = THREE.MathUtils.clamp(nightFactor, 0, 1);
    if (Math.abs(clamped - this.lastNightFactor) < 0.002) {
      return;
    }
    this.lastNightFactor = clamped;

    const active = clamped > 0.02;
    const bulbEmissive = THREE.MathUtils.lerp(0.2, 4.0, clamped);
    const coneOpacity = 0.16 * clamped;
    const lightIntensity = 22 * clamped;

    for (const lamp of this.lamps) {
      lamp.bulbMat.emissiveIntensity = bulbEmissive;
      lamp.glowCone.visible = active;
      lamp.glowMat.opacity = coneOpacity;
      lamp.pointLight.visible = active;
      lamp.pointLight.intensity = lightIntensity;
    }
  }

  private createConeGradientTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.42)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
