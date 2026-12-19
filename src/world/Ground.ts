import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { EllipseZone, SURFACE_ZONES, SurfaceMap } from './SurfaceMap';

export class Ground {
  public static readonly ARENA_HALF_SIZE = 40;
  private static readonly WORLD_SIZE = 260;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    _surfaceMap?: SurfaceMap
  ) {
    this.buildVisualGround(scene);
    this.buildPhysicsGround(physics);
    this.buildBoundaryWalls(physics);
    this.buildBoundaryMarkers(scene);
  }

  private buildVisualGround(scene: THREE.Scene): void {
    const { colorTexture, roughnessTexture } = this.createGroundTextures();
    const geometry = new THREE.PlaneGeometry(
      Ground.WORLD_SIZE,
      Ground.WORLD_SIZE
    );
    const material = new THREE.MeshStandardMaterial({
      map: colorTexture,
      roughnessMap: roughnessTexture,
      roughness: 1.0,
      metalness: 0.04,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  private createGroundTextures(): {
    colorTexture: THREE.CanvasTexture;
    roughnessTexture: THREE.CanvasTexture;
  } {
    const colorSize = 2048;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = colorSize;
    colorCanvas.height = colorSize;
    const ctx = colorCanvas.getContext('2d');

    if (ctx) {
      this.paintColorMap(ctx, colorSize);
    }

    const colorTexture = new THREE.CanvasTexture(colorCanvas);
    colorTexture.colorSpace = THREE.SRGBColorSpace;
    colorTexture.anisotropy = 8;

    const roughSize = 1024;
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = roughSize;
    roughCanvas.height = roughSize;
    const rCtx = roughCanvas.getContext('2d');

    if (rCtx) {
      this.paintRoughnessMap(rCtx, roughSize);
    }

    const roughnessTexture = new THREE.CanvasTexture(roughCanvas);
    roughnessTexture.anisotropy = 4;

    return { colorTexture, roughnessTexture };
  }

  private paintColorMap(ctx: CanvasRenderingContext2D, size: number): void {
    const half = size / 2;
    const pxPerUnit = size / Ground.WORLD_SIZE;
    const toPxX = (wx: number): number => half + wx * pxPerUnit;
    const toPxY = (wz: number): number => half + wz * pxPerUnit;

    // 1. Warm desert sand / gravel base matching the horizon fog
    const grad = ctx.createRadialGradient(half, half, 60, half, half, half);
    grad.addColorStop(0, '#f5c58d');
    grad.addColorStop(0.55, '#efae76');
    grad.addColorStop(1, '#ec9c66');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Deterministic sand ripples & gravel speckles
    ctx.fillStyle = 'rgba(182, 102, 54, 0.06)';
    for (let i = 0; i < 16000; i++) {
      const x = (i * 7919) % size;
      const y = (i * 104729) % size;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = 'rgba(130, 74, 42, 0.08)';
    for (let i = 0; i < 4800; i++) {
      const x = (i * 15485863) % size;
      const y = (i * 32452843) % size;
      ctx.fillRect(x, y, 3, 2);
    }
    ctx.fillStyle = 'rgba(255, 240, 214, 0.08)';
    for (let i = 0; i < 3600; i++) {
      const x = (i * 49979687) % size;
      const y = (i * 67867967) % size;
      ctx.fillRect(x, y, 2, 2);
    }

    // 2. Mud & puddle outskirts zone with soft multi-step feathered edges
    this.paintMudZone(ctx, pxPerUnit, toPxX, toPxY);

    // 3. Asphalt plaza, ring road & connectors with dusty shoulder feather
    this.paintAsphaltZone(ctx, pxPerUnit, toPxX, toPxY);

    // 4. Subtle painted arena boundary inside the 260x260 plane
    const arenaPx = 38 * 2 * pxPerUnit;
    const start = half - arenaPx / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 245, 226, 0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 14]);
    ctx.strokeRect(start, start, arenaPx, arenaPx);
    ctx.restore();
  }

  private paintMudZone(
    ctx: CanvasRenderingContext2D,
    pxPerUnit: number,
    toPxX: (wx: number) => number,
    toPxY: (wz: number) => number
  ): void {
    const drawLobes = (
      lobes: readonly EllipseZone[],
      padUnits: number,
      fillStyle: string
    ): void => {
      ctx.fillStyle = fillStyle;
      for (const lobe of lobes) {
        ctx.beginPath();
        ctx.ellipse(
          toPxX(lobe.cx),
          toPxY(lobe.cz),
          (lobe.rx + padUnits) * pxPerUnit,
          (lobe.rz + padUnits) * pxPerUnit,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    };

    // Soft multi-step transition from dry sand to damp earth to wet mud
    drawLobes(SURFACE_ZONES.mudLobes, 1.8, 'rgba(138, 88, 50, 0.24)');
    drawLobes(SURFACE_ZONES.mudLobes, 1.0, 'rgba(110, 68, 38, 0.42)');
    drawLobes(SURFACE_ZONES.mudLobes, 0.35, 'rgba(84, 52, 30, 0.72)');
    drawLobes(SURFACE_ZONES.mudLobes, 0, '#462c1c');

    // Mud texture speckles inside the mud zone bounding region
    ctx.save();
    ctx.beginPath();
    for (const lobe of SURFACE_ZONES.mudLobes) {
      ctx.ellipse(
        toPxX(lobe.cx),
        toPxY(lobe.cz),
        lobe.rx * pxPerUnit,
        lobe.rz * pxPerUnit,
        0,
        0,
        Math.PI * 2
      );
    }
    ctx.clip();

    const mudMinX = toPxX(-37);
    const mudMinY = toPxY(14);
    const mudSpan = 24 * pxPerUnit;
    for (let i = 0; i < 1400; i++) {
      const sx = mudMinX + ((i * 7919) % Math.max(1, Math.floor(mudSpan)));
      const sy = mudMinY + ((i * 104729) % Math.max(1, Math.floor(mudSpan)));
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(30, 18, 11, 0.32)' : 'rgba(118, 78, 48, 0.24)';
      ctx.fillRect(sx, sy, 4, 3);
    }

    // Wet water puddle cores with subtle murky rim
    drawLobes(SURFACE_ZONES.puddleLobes, 0.55, 'rgba(56, 48, 42, 0.65)');
    drawLobes(SURFACE_ZONES.puddleLobes, 0, '#2b3c42');
    drawLobes(SURFACE_ZONES.puddleLobes, -0.7, 'rgba(66, 92, 98, 0.45)');
    ctx.restore();
  }

  private paintAsphaltZone(
    ctx: CanvasRenderingContext2D,
    pxPerUnit: number,
    toPxX: (wx: number) => number,
    toPxY: (wz: number) => number
  ): void {
    const { plaza, ringRoad, northConnector, southConnector } = SURFACE_ZONES;

    const strokeAsphaltShape = (padUnits: number, color: string): void => {
      ctx.fillStyle = color;

      // Plaza rounded rectangle
      const px = toPxX(plaza.centerX - plaza.halfW - padUnits);
      const py = toPxY(plaza.centerZ - plaza.halfD - padUnits);
      const pw = (plaza.halfW + padUnits) * 2 * pxPerUnit;
      const pd = (plaza.halfD + padUnits) * 2 * pxPerUnit;
      const pr = (plaza.cornerRadius + padUnits) * pxPerUnit;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, pd, pr);
      ctx.fill();

      // North & south connectors
      const nW = (northConnector.halfWidth + padUnits) * 2 * pxPerUnit;
      const nH = (northConnector.maxZ - northConnector.minZ + padUnits * 2) * pxPerUnit;
      ctx.fillRect(
        toPxX(-northConnector.halfWidth - padUnits),
        toPxY(northConnector.minZ - padUnits),
        nW,
        nH
      );

      const sW = (southConnector.halfWidth + padUnits) * 2 * pxPerUnit;
      const sH = (southConnector.maxZ - southConnector.minZ + padUnits * 2) * pxPerUnit;
      ctx.fillRect(
        toPxX(-southConnector.halfWidth - padUnits),
        toPxY(southConnector.minZ - padUnits),
        sW,
        sH
      );

      // Ring road annulus
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = (ringRoad.halfWidth + padUnits) * 2 * pxPerUnit;
      ctx.beginPath();
      ctx.arc(
        toPxX(ringRoad.centerX),
        toPxY(ringRoad.centerZ),
        ringRoad.radius * pxPerUnit,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    };

    // Dusty gravel shoulder feather around asphalt
    strokeAsphaltShape(1.15, 'rgba(155, 114, 82, 0.30)');
    strokeAsphaltShape(0.55, 'rgba(104, 90, 82, 0.55)');
    strokeAsphaltShape(0, '#3a3d44');

    // Subtle aggregate grain clipped to asphalt region
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(
      toPxX(plaza.centerX - plaza.halfW),
      toPxY(plaza.centerZ - plaza.halfD),
      plaza.halfW * 2 * pxPerUnit,
      plaza.halfD * 2 * pxPerUnit,
      plaza.cornerRadius * pxPerUnit
    );
    ctx.rect(
      toPxX(-northConnector.halfWidth),
      toPxY(northConnector.minZ),
      northConnector.halfWidth * 2 * pxPerUnit,
      (northConnector.maxZ - northConnector.minZ) * pxPerUnit
    );
    ctx.rect(
      toPxX(-southConnector.halfWidth),
      toPxY(southConnector.minZ),
      southConnector.halfWidth * 2 * pxPerUnit,
      (southConnector.maxZ - southConnector.minZ) * pxPerUnit
    );
    const outerR = (ringRoad.radius + ringRoad.halfWidth) * pxPerUnit;
    const innerR = (ringRoad.radius - ringRoad.halfWidth) * pxPerUnit;
    const rcx = toPxX(ringRoad.centerX);
    const rcy = toPxY(ringRoad.centerZ);
    ctx.moveTo(rcx + outerR, rcy);
    ctx.arc(rcx, rcy, outerR, 0, Math.PI * 2, false);
    ctx.moveTo(rcx + innerR, rcy);
    ctx.arc(rcx, rcy, innerR, 0, Math.PI * 2, true);
    ctx.clip();

    const minPx = toPxX(-28);
    const spanPx = 56 * pxPerUnit;
    for (let i = 0; i < 12000; i++) {
      const gx = minPx + ((i * 7919) % Math.max(1, Math.floor(spanPx)));
      const gy = minPx + ((i * 104729) % Math.max(1, Math.floor(spanPx)));
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(16, 18, 22, 0.14)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Ring road subtle outer/inner curb border lines & dashed centerline
    ctx.strokeStyle = 'rgba(255, 240, 214, 0.22)';
    ctx.lineWidth = Math.max(2, 0.18 * pxPerUnit);
    ctx.beginPath();
    ctx.arc(rcx, rcy, (ringRoad.radius + ringRoad.halfWidth - 0.35) * pxPerUnit, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rcx, rcy, (ringRoad.radius - ringRoad.halfWidth + 0.35) * pxPerUnit, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 236, 198, 0.62)';
    ctx.lineWidth = Math.max(2, 0.22 * pxPerUnit);
    ctx.setLineDash([1.6 * pxPerUnit, 1.4 * pxPerUnit]);
    ctx.beginPath();
    ctx.arc(rcx, rcy, ringRoad.radius * pxPerUnit, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Connector lane center dashes
    ctx.strokeStyle = 'rgba(255, 236, 198, 0.45)';
    ctx.lineWidth = Math.max(2, 0.18 * pxPerUnit);
    ctx.setLineDash([1.1 * pxPerUnit, 1.1 * pxPerUnit]);
    ctx.beginPath();
    ctx.moveTo(toPxX(0), toPxY(northConnector.minZ + 1.5));
    ctx.lineTo(toPxX(0), toPxY(northConnector.maxZ - 0.5));
    ctx.moveTo(toPxX(0), toPxY(southConnector.minZ + 0.5));
    ctx.lineTo(toPxX(0), toPxY(southConnector.maxZ - 1.5));
    ctx.stroke();
    ctx.setLineDash([]);

    // Main plaza subtle perimeter stripe
    ctx.strokeStyle = 'rgba(255, 242, 220, 0.24)';
    ctx.lineWidth = Math.max(2, 0.2 * pxPerUnit);
    ctx.beginPath();
    ctx.roundRect(
      toPxX(plaza.centerX - plaza.halfW + 0.55),
      toPxY(plaza.centerZ - plaza.halfD + 0.55),
      (plaza.halfW - 0.55) * 2 * pxPerUnit,
      (plaza.halfD - 0.55) * 2 * pxPerUnit,
      Math.max(1, plaza.cornerRadius - 0.55) * pxPerUnit
    );
    ctx.stroke();

    // Start pad around (0, 6)
    const padW = 4.6 * pxPerUnit;
    const padH = 6.2 * pxPerUnit;
    const padX = toPxX(0) - padW / 2;
    const padY = toPxY(6) - padH / 2;
    ctx.fillStyle = 'rgba(255, 243, 223, 0.08)';
    ctx.fillRect(padX, padY, padW, padH);
    ctx.strokeStyle = 'rgba(255, 234, 194, 0.52)';
    ctx.lineWidth = Math.max(2, 0.2 * pxPerUnit);
    ctx.strokeRect(padX, padY, padW, padH);

    // Subtle coral accent bar at front of start pad
    ctx.fillStyle = 'rgba(232, 93, 68, 0.72)';
    ctx.fillRect(padX + 0.2 * pxPerUnit, padY, padW - 0.4 * pxPerUnit, 0.35 * pxPerUnit);

    ctx.restore();
  }

  private paintRoughnessMap(ctx: CanvasRenderingContext2D, size: number): void {
    const half = size / 2;
    const pxPerUnit = size / Ground.WORLD_SIZE;
    const toPxX = (wx: number): number => half + wx * pxPerUnit;
    const toPxY = (wz: number): number => half + wz * pxPerUnit;
    const { plaza, ringRoad, northConnector, southConnector, mudLobes, puddleLobes } =
      SURFACE_ZONES;

    // Sand = high roughness (~0.95)
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, size, size);

    // Asphalt = medium-high roughness (~0.78)
    ctx.fillStyle = '#c8c8c8';
    ctx.beginPath();
    ctx.roundRect(
      toPxX(plaza.centerX - plaza.halfW),
      toPxY(plaza.centerZ - plaza.halfD),
      plaza.halfW * 2 * pxPerUnit,
      plaza.halfD * 2 * pxPerUnit,
      plaza.cornerRadius * pxPerUnit
    );
    ctx.fill();

    ctx.fillRect(
      toPxX(-northConnector.halfWidth),
      toPxY(northConnector.minZ),
      northConnector.halfWidth * 2 * pxPerUnit,
      (northConnector.maxZ - northConnector.minZ) * pxPerUnit
    );
    ctx.fillRect(
      toPxX(-southConnector.halfWidth),
      toPxY(southConnector.minZ),
      southConnector.halfWidth * 2 * pxPerUnit,
      (southConnector.maxZ - southConnector.minZ) * pxPerUnit
    );

    ctx.strokeStyle = '#c8c8c8';
    ctx.lineWidth = ringRoad.halfWidth * 2 * pxPerUnit;
    ctx.beginPath();
    ctx.arc(
      toPxX(ringRoad.centerX),
      toPxY(ringRoad.centerZ),
      ringRoad.radius * pxPerUnit,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    // Mud = damp sheen (~0.41)
    ctx.fillStyle = '#686868';
    for (const lobe of mudLobes) {
      ctx.beginPath();
      ctx.ellipse(
        toPxX(lobe.cx),
        toPxY(lobe.cz),
        lobe.rx * pxPerUnit,
        lobe.rz * pxPerUnit,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Puddles = glossy reflection (~0.14)
    ctx.fillStyle = '#242424';
    for (const lobe of puddleLobes) {
      ctx.beginPath();
      ctx.ellipse(
        toPxX(lobe.cx),
        toPxY(lobe.cz),
        lobe.rx * pxPerUnit,
        lobe.rz * pxPerUnit,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  private buildPhysicsGround(physics: PhysicsWorld): void {
    const groundBody = new CANNON.Body({
      mass: 0,
      material: physics.materials.ground,
    });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    physics.addBody(groundBody);
  }

  private buildBoundaryWalls(physics: PhysicsWorld): void {
    const half = Ground.ARENA_HALF_SIZE;
    const thickness = 2;
    const height = 8;

    const specs: Array<{ x: number; z: number; sx: number; sz: number }> = [
      { x: 0, z: -half - thickness / 2, sx: half + thickness, sz: thickness / 2 },
      { x: 0, z: half + thickness / 2, sx: half + thickness, sz: thickness / 2 },
      { x: -half - thickness / 2, z: 0, sx: thickness / 2, sz: half + thickness },
      { x: half + thickness / 2, z: 0, sx: thickness / 2, sz: half + thickness },
    ];

    for (const s of specs) {
      const wall = new CANNON.Body({
        mass: 0,
        material: physics.materials.boundary,
      });
      wall.addShape(new CANNON.Box(new CANNON.Vec3(s.sx, height / 2, s.sz)));
      wall.position.set(s.x, height / 2, s.z);
      physics.addBody(wall);
    }
  }

  private buildBoundaryMarkers(scene: THREE.Scene): void {
    const postGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.9, 8);
    const capGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 8);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xd97348,
      roughness: 0.75,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xfff3df,
      roughness: 0.55,
    });

    const d = 38;
    const coords: Array<[number, number]> = [
      [-d, -d],
      [0, -d],
      [d, -d],
      [-d, 0],
      [d, 0],
      [-d, d],
      [0, d],
      [d, d],
    ];

    for (const [x, z] of coords) {
      const group = new THREE.Group();
      group.position.set(x, 0, z);

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 0.45;
      post.castShadow = true;
      post.receiveShadow = true;

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.95;
      cap.castShadow = true;

      group.add(post, cap);
      scene.add(group);
    }
  }
}
