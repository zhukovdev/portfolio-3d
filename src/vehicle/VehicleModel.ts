import * as THREE from 'three';

export class VehicleModel {
  public readonly chassisGroup = new THREE.Group();
  public readonly wheelGroups: THREE.Group[] = [];

  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly headlightMat: THREE.MeshStandardMaterial;
  private readonly headlightSpot: THREE.SpotLight;
  private readonly taillightPoint: THREE.PointLight;
  private readonly coneMat: THREE.MeshBasicMaterial;
  private readonly headlightCones: THREE.Mesh[] = [];

  private readonly dayBrakeColor = new THREE.Color(0x7a1c1c);
  private readonly nightTailColor = new THREE.Color(0xff2218);
  private readonly activeBrakeColor = new THREE.Color(0xff3b2b);

  private brakeLightsActive = false;
  private nightFactor = 0;

  constructor(wheelRadius: number, wheelWidth: number) {
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x7a1c1c,
      emissive: 0xff2211,
      emissiveIntensity: 0.15,
      roughness: 0.35,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff5cc,
      emissive: 0xffe48f,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    this.buildChassis();
    for (let i = 0; i < 4; i++) {
      this.wheelGroups.push(this.createWheelMesh(wheelRadius, wheelWidth));
    }

    // Real optimized SpotLight in front of hood (no shadows for FPS stability)
    this.headlightSpot = new THREE.SpotLight(
      0xfff2cc,
      0,
      34,
      Math.PI / 4.2,
      0.55,
      1.4
    );
    this.headlightSpot.castShadow = false;
    this.headlightSpot.position.set(0, 0.72, -1.78);
    this.headlightSpot.visible = false;

    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, -0.35, -16.0);
    this.chassisGroup.add(spotTarget);
    this.headlightSpot.target = spotTarget;
    this.chassisGroup.add(this.headlightSpot);

    // Translucent volumetric headlight cones
    const coneTex = this.createHeadlightConeTexture();
    this.coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff1c4,
      map: coneTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const coneLength = 7.2;
    const coneGeo = new THREE.ConeGeometry(1.3, coneLength, 16, 1, true);
    // Shift geometry so apex is at origin and cone opens along +Y, then rotate to -Z
    coneGeo.translate(0, -coneLength / 2, 0);
    coneGeo.rotateX(Math.PI / 2);

    for (const sideX of [-0.68, 0.68]) {
      const cone = new THREE.Mesh(coneGeo, this.coneMat);
      cone.position.set(sideX, 0.52, -1.94);
      cone.rotation.x = -0.07; // slight downward pitch (~4 deg)
      cone.visible = false;
      this.chassisGroup.add(cone);
      this.headlightCones.push(cone);
    }

    // Rear red taillight glow
    this.taillightPoint = new THREE.PointLight(0xff1e24, 0, 6.0, 2.0);
    this.taillightPoint.castShadow = false;
    this.taillightPoint.position.set(0, 0.56, 2.25);
    this.taillightPoint.visible = false;
    this.chassisGroup.add(this.taillightPoint);

    this.updateLights();
  }

  public addToScene(scene: THREE.Scene): void {
    scene.add(this.chassisGroup);
    for (const wheel of this.wheelGroups) {
      scene.add(wheel);
    }
  }

  public setBrakeLights(active: boolean): void {
    if (this.brakeLightsActive === active) return;
    this.brakeLightsActive = active;
    this.updateLights();
  }

  public setNightFactor(nightFactor: number): void {
    const clamped = THREE.MathUtils.clamp(nightFactor, 0, 1);
    if (Math.abs(clamped - this.nightFactor) < 0.002) return;
    this.nightFactor = clamped;
    this.updateLights();
  }

  private updateLights(): void {
    const headlightLevel = THREE.MathUtils.smoothstep(
      this.nightFactor,
      0.2,
      0.9
    );

    this.headlightMat.emissiveIntensity = THREE.MathUtils.lerp(
      0.9,
      3.8,
      headlightLevel
    );

    const lightsVisible = headlightLevel > 0.01;
    this.headlightSpot.visible = lightsVisible;
    this.headlightSpot.intensity = 30 * headlightLevel;

    this.coneMat.opacity = 0.22 * headlightLevel;
    for (const cone of this.headlightCones) {
      cone.visible = lightsVisible;
    }

    if (this.brakeLightsActive) {
      this.brakeLightMat.color.copy(this.activeBrakeColor);
      this.brakeLightMat.emissiveIntensity = THREE.MathUtils.lerp(
        2.6,
        4.0,
        this.nightFactor
      );
    } else {
      this.brakeLightMat.color
        .copy(this.dayBrakeColor)
        .lerp(this.nightTailColor, this.nightFactor);
      this.brakeLightMat.emissiveIntensity = THREE.MathUtils.lerp(
        0.15,
        1.9,
        this.nightFactor
      );
    }

    this.taillightPoint.visible = lightsVisible;
    this.taillightPoint.intensity =
      (this.brakeLightsActive ? 4.5 : 1.8) * headlightLevel;
  }

  private createHeadlightConeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Top of cone (v=1 -> y=0) is apex near headlight; bottom (v=0 -> y=128) fades out
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
      grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildChassis(): void {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe8533f,
      roughness: 0.55,
      metalness: 0.05,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x2f2a2a,
      roughness: 0.8,
      metalness: 0.1,
    });
    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfff3df,
      roughness: 0.5,
      metalness: 0.05,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x3c4e5e,
      roughness: 0.25,
      metalness: 0.2,
    });

    const addPart = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      if (rx !== 0) mesh.rotation.x = rx;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.chassisGroup.add(mesh);
      return mesh;
    };

    // Lower underbody frame (narrowed between wheel wells)
    addPart(new THREE.BoxGeometry(1.42, 0.24, 3.65), darkMat, 0, 0.26, 0);

    // Main central pickup body & upper deck above wheel wells
    addPart(new THREE.BoxGeometry(1.78, 0.34, 3.74), bodyMat, 0, 0.52, 0);
    // Side sill skirts between front and rear wheels
    addPart(new THREE.BoxGeometry(1.88, 0.22, 1.56), bodyMat, 0, 0.36, 0);

    // Front sloped hood & nose
    addPart(new THREE.BoxGeometry(1.66, 0.24, 1.05), bodyMat, 0, 0.66, -1.25, 0.12);
    // Front grille
    addPart(new THREE.BoxGeometry(1.16, 0.24, 0.08), darkMat, 0, 0.48, -1.89);
    // Front & rear bumpers
    addPart(new THREE.BoxGeometry(1.88, 0.18, 0.18), darkMat, 0, 0.32, -1.92);
    addPart(new THREE.BoxGeometry(1.88, 0.18, 0.18), darkMat, 0, 0.32, 1.92);

    // Cabin structure
    addPart(new THREE.BoxGeometry(1.48, 0.56, 1.32), creamMat, 0, 0.96, -0.05);
    // Roof cap
    addPart(new THREE.BoxGeometry(1.56, 0.1, 1.4), creamMat, 0, 1.27, -0.02);
    // Tinted windshield and side/rear windows
    addPart(new THREE.BoxGeometry(1.36, 0.4, 0.08), glassMat, 0, 0.98, -0.71, 0.18);
    addPart(new THREE.BoxGeometry(1.52, 0.34, 0.96), glassMat, 0, 0.99, -0.04);
    addPart(new THREE.BoxGeometry(1.24, 0.32, 0.08), glassMat, 0, 0.99, 0.61);

    // Pickup cargo bed walls & floor
    addPart(new THREE.BoxGeometry(1.52, 0.08, 1.18), darkMat, 0, 0.68, 1.24);
    addPart(new THREE.BoxGeometry(0.14, 0.28, 1.24), bodyMat, -0.82, 0.81, 1.24);
    addPart(new THREE.BoxGeometry(0.14, 0.28, 1.24), bodyMat, 0.82, 0.81, 1.24);
    addPart(new THREE.BoxGeometry(1.78, 0.28, 0.14), bodyMat, 0, 0.81, 1.8);

    // Roll-bar behind cabin
    addPart(new THREE.BoxGeometry(0.1, 0.52, 0.1), darkMat, -0.68, 0.96, 0.72);
    addPart(new THREE.BoxGeometry(0.1, 0.52, 0.1), darkMat, 0.68, 0.96, 0.72);
    addPart(new THREE.BoxGeometry(1.46, 0.1, 0.1), darkMat, 0, 1.2, 0.72);

    // Front headlights (-Z)
    const headlightGeo = new THREE.BoxGeometry(0.28, 0.16, 0.08);
    addPart(headlightGeo, this.headlightMat, -0.68, 0.54, -1.89);
    addPart(headlightGeo, this.headlightMat, 0.68, 0.54, -1.89);

    // Rear brake lights (+Z)
    const brakeGeo = new THREE.BoxGeometry(0.3, 0.16, 0.08);
    addPart(brakeGeo, this.brakeLightMat, -0.68, 0.54, 1.89);
    addPart(brakeGeo, this.brakeLightMat, 0.68, 0.54, 1.89);
  }

  private createWheelMesh(radius: number, width: number): THREE.Group {
    const wheelGroup = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x262323,
      roughness: 0.88,
      metalness: 0.05,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xfff3df,
      roughness: 0.45,
      metalness: 0.1,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0xe8533f,
      roughness: 0.5,
    });

    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelGroup.add(tire);

    const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.z = Math.PI / 2;
    wheelGroup.add(rim);

    // Crossed spokes so wheel rotation is clearly visible
    const spokeGeo = new THREE.BoxGeometry(width + 0.05, radius * 0.96, 0.09);
    const spokeA = new THREE.Mesh(spokeGeo, hubMat);
    const spokeB = new THREE.Mesh(spokeGeo, hubMat);
    spokeB.rotation.x = Math.PI / 2;
    wheelGroup.add(spokeA, spokeB);

    return wheelGroup;
  }
}
