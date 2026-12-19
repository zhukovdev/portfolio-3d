import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';

export class Ramp {
  constructor(scene: THREE.Scene, physics: PhysicsWorld) {
    const posX = 15;
    const posZ = 11;
    const width = 4.6;
    const length = 6.6;
    const angle = 0.23; // ~13.2 deg gentle launch slope
    const thickness = 0.4;

    const horizLen = length * Math.cos(angle);
    const peakHeight = length * Math.sin(angle);

    this.buildVisualRamp(scene, posX, posZ, width, horizLen, peakHeight, length, angle);
    this.buildPhysicsRamp(physics, posX, posZ, width, length, thickness, angle, horizLen, peakHeight);
  }

  private buildVisualRamp(
    scene: THREE.Scene,
    posX: number,
    posZ: number,
    width: number,
    horizLen: number,
    peakHeight: number,
    slopeLength: number,
    angle: number
  ): void {
    const group = new THREE.Group();
    group.position.set(posX, 0, posZ);

    // Side-profile wedge extruded across width (local X)
    // Entry edge at +horizLen/2 (facing car spawn), peak at -horizLen/2 (launching toward -Z)
    const shape = new THREE.Shape();
    shape.moveTo(horizLen / 2, 0);
    shape.lineTo(-horizLen / 2, 0);
    shape.lineTo(-horizLen / 2, peakHeight);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: false,
    });
    // Rotate so extruded depth runs along X and shape X maps to Z
    extrudeGeo.translate(0, 0, -width / 2);
    extrudeGeo.rotateY(-Math.PI / 2);

    const sideMat = new THREE.MeshStandardMaterial({
      color: 0xc8633b,
      roughness: 0.72,
      metalness: 0.04,
    });
    const wedge = new THREE.Mesh(extrudeGeo, sideMat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    group.add(wedge);

    // Painted top deck with warm cream chevron arrows
    const deckMat = new THREE.MeshStandardMaterial({
      map: this.createDeckTexture(),
      roughness: 0.68,
      metalness: 0.02,
    });
    const deckGeo = new THREE.PlaneGeometry(width - 0.16, slopeLength);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, peakHeight / 2 + 0.015, 0);
    deck.rotation.x = -Math.PI / 2 + angle;
    deck.receiveShadow = true;
    group.add(deck);

    // Subtle side edge rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xfff3df,
      roughness: 0.5,
    });
    const railGeo = new THREE.BoxGeometry(0.14, 0.12, slopeLength);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(side * (width / 2 - 0.07), peakHeight / 2 + 0.05, 0);
      rail.rotation.x = angle;
      rail.castShadow = true;
      group.add(rail);
    }

    scene.add(group);
  }

  private createDeckTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.fillStyle = '#e58754';
      ctx.fillRect(0, 0, w, h);

      // Side stripes
      ctx.fillStyle = '#fff3df';
      ctx.fillRect(10, 0, 12, h);
      ctx.fillRect(w - 22, 0, 12, h);

      // Forward-pointing launch chevrons (top of canvas is -Z launch edge)
      ctx.strokeStyle = '#fff5e6';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const y of [110, 250, 390]) {
        ctx.beginPath();
        ctx.moveTo(w * 0.25, y + 48);
        ctx.lineTo(w * 0.5, y);
        ctx.lineTo(w * 0.75, y + 48);
        ctx.stroke();
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private buildPhysicsRamp(
    physics: PhysicsWorld,
    posX: number,
    posZ: number,
    width: number,
    length: number,
    thickness: number,
    angle: number,
    horizLen: number,
    peakHeight: number
  ): void {
    // Top surface passes through y = 0 at entry edge (+Z) and rises toward -Z with zero lip
    const cy =
      (length / 2) * Math.sin(angle) - (thickness / 2) * Math.cos(angle);

    const rampBody = new CANNON.Body({
      mass: 0,
      material: physics.materials.ground,
    });
    rampBody.addShape(
      new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2))
    );
    rampBody.position.set(posX, cy, posZ);
    rampBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), angle);
    physics.addBody(rampBody);

    // Rear vertical support block so cars cannot wedge under the peak end
    const backBody = new CANNON.Body({
      mass: 0,
      material: physics.materials.ground,
    });
    backBody.addShape(
      new CANNON.Box(new CANNON.Vec3(width / 2, peakHeight / 2, 0.25))
    );
    backBody.position.set(posX, peakHeight / 2, posZ - horizLen / 2 + 0.25);
    physics.addBody(backBody);
  }
}
