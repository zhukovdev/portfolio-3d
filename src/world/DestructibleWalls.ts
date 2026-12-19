import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { SyncRegistry } from '../physics/SyncRegistry';

interface WallOptions {
  readonly originX: number;
  readonly originZ: number;
  readonly yaw: number;
  readonly brickW: number;
  readonly brickH: number;
  readonly brickD: number;
  readonly rowCounts: readonly number[];
  readonly staggerRows: boolean;
  readonly palette: readonly number[];
}

export class DestructibleWalls {
  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    syncRegistry: SyncRegistry
  ) {
    // Wall 1: 4x3 colorful running-bond brick wall (12 bricks)
    this.buildWall(scene, physics, syncRegistry, {
      originX: -16,
      originZ: -2,
      yaw: 0.35,
      brickW: 1.35,
      brickH: 0.65,
      brickD: 0.72,
      rowCounts: [4, 4, 4],
      staggerRows: true,
      palette: [0xe86a50, 0xf2b84b, 0xfff2dc],
    });

    // Wall 2: 4-3-2-1 stepped pyramid directly in the ramp landing zone (10 bricks)
    this.buildWall(scene, physics, syncRegistry, {
      originX: 15,
      originZ: -4,
      yaw: 0,
      brickW: 1.35,
      brickH: 0.68,
      brickD: 0.75,
      rowCounts: [4, 3, 2, 1],
      staggerRows: false,
      palette: [0x4ba39d, 0xd96b43, 0xf7cf78],
    });

    // Wall 3: 3x3 chunky block wall in the back-left zone (9 bricks)
    this.buildWall(scene, physics, syncRegistry, {
      originX: -8,
      originZ: -21,
      yaw: 0.1,
      brickW: 1.5,
      brickH: 0.75,
      brickD: 0.8,
      rowCounts: [3, 3, 3],
      staggerRows: true,
      palette: [0x8c4a6e, 0xf2b84b, 0xfff2dc],
    });
  }

  private buildWall(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    syncRegistry: SyncRegistry,
    opts: WallOptions
  ): void {
    const materials = opts.palette.map(
      (color) =>
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.6,
          metalness: 0.04,
        })
    );
    const geometry = new THREE.BoxGeometry(
      opts.brickW,
      opts.brickH,
      opts.brickD
    );
    const halfExtents = new CANNON.Vec3(
      opts.brickW / 2,
      opts.brickH / 2,
      opts.brickD / 2
    );

    const gapX = 0.04;
    const stepX = opts.brickW + gapX;
    const cosY = Math.cos(opts.yaw);
    const sinY = Math.sin(opts.yaw);

    opts.rowCounts.forEach((count, rowIndex) => {
      const rowWidth = (count - 1) * stepX;
      const stagger =
        opts.staggerRows && rowIndex % 2 === 1 ? stepX * 0.25 : 0;
      const y = opts.brickH / 2 + rowIndex * opts.brickH;

      for (let col = 0; col < count; col++) {
        const localX = -rowWidth / 2 + col * stepX + stagger;
        const worldX = opts.originX + localX * cosY;
        const worldZ = opts.originZ - localX * sinY;

        const mat = materials[(rowIndex + col) % materials.length];
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.position.set(worldX, y, worldZ);
        mesh.rotation.y = opts.yaw;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        const body = new CANNON.Body({
          mass: 1.6,
          material: physics.materials.prop,
          linearDamping: 0.14,
          angularDamping: 0.2,
          allowSleep: true,
          sleepSpeedLimit: 0.25,
          sleepTimeLimit: 0.4,
        });
        body.addShape(new CANNON.Box(halfExtents));
        body.position.set(worldX, y, worldZ);
        body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), opts.yaw);
        body.sleep();

        physics.addBody(body);
        syncRegistry.register(mesh, body, true);
      }
    });
  }
}
