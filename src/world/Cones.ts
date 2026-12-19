import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { SyncRegistry } from '../physics/SyncRegistry';

export class Cones {
  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    syncRegistry: SyncRegistry
  ) {
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      roughness: 0.55,
      metalness: 0.04,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xfff7ee,
      roughness: 0.45,
      metalness: 0.02,
    });
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x2e2929,
      roughness: 0.85,
      metalness: 0.05,
    });

    const baseGeo = new THREE.BoxGeometry(0.68, 0.08, 0.68);
    const coneGeo = new THREE.CylinderGeometry(0.07, 0.26, 0.82, 10);
    const stripeGeo = new THREE.CylinderGeometry(0.145, 0.195, 0.2, 10);

    // 10-cone bowling triangle (1 + 2 + 3 + 4) angled toward the start pad
    const originX = -14;
    const originZ = 10;
    const yaw = -0.35;
    const rowSpacing = 1.05;
    const colSpacing = 0.95;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    for (let row = 0; row < 4; row++) {
      const count = row + 1;
      for (let col = 0; col < count; col++) {
        const localX = (col - (count - 1) / 2) * colSpacing;
        const localZ = -row * rowSpacing;

        const worldX = originX + localX * cosY + localZ * sinY;
        const worldZ = originZ - localX * sinY + localZ * cosY;

        const group = new THREE.Group();

        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.y = 0.04;
        base.castShadow = true;
        base.receiveShadow = true;

        const cone = new THREE.Mesh(coneGeo, orangeMat);
        cone.position.y = 0.48;
        cone.castShadow = true;
        cone.receiveShadow = true;

        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.y = 0.52;
        stripe.castShadow = true;

        group.add(base, cone, stripe);
        group.position.set(worldX, 0, worldZ);
        scene.add(group);

        const body = new CANNON.Body({
          mass: 0.65,
          material: physics.materials.prop,
          linearDamping: 0.16,
          angularDamping: 0.22,
          allowSleep: true,
          sleepSpeedLimit: 0.25,
          sleepTimeLimit: 0.4,
        });
        body.addShape(
          new CANNON.Box(new CANNON.Vec3(0.34, 0.04, 0.34)),
          new CANNON.Vec3(0, 0.04, 0)
        );
        body.addShape(
          new CANNON.Cylinder(0.08, 0.25, 0.82, 8),
          new CANNON.Vec3(0, 0.48, 0)
        );
        body.position.set(worldX, 0, worldZ);
        body.sleep();

        physics.addBody(body);
        syncRegistry.register(group, body, true);
      }
    }
  }
}
