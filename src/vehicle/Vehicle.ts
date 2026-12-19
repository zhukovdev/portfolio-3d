import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { SURFACE_PROPERTIES, SurfaceMap, SurfaceType } from '../world/SurfaceMap';
import { ControlState } from './Controls';
import { VehicleModel } from './VehicleModel';

export interface WheelTelemetry {
  index: number;
  isRear: boolean;
  isInContact: boolean;
  surface: SurfaceType;
  mudTimer: number;
  contactPoint: THREE.Vector3;
  lateralSpeed: number;
  forwardSpeed: number;
  speed: number;
  isSkidding: boolean;
  skidIntensity: number;
}

export interface VehicleCollisionEvent {
  readonly point: THREE.Vector3;
  readonly normal: THREE.Vector3;
  readonly impactSpeed: number;
  readonly isPropOrBoundary: boolean;
}

interface MutableWheelTelemetry {
  index: number;
  isRear: boolean;
  isInContact: boolean;
  surface: SurfaceType;
  mudTimer: number;
  contactPoint: THREE.Vector3;
  lateralSpeed: number;
  forwardSpeed: number;
  speed: number;
  isSkidding: boolean;
  skidIntensity: number;
}

export class Vehicle {
  public static readonly SPAWN_POS = new THREE.Vector3(0, 1.1, 6.0);
  private static readonly ARENA_LIMIT = 42;
  private static readonly MAX_FORWARD_SPEED = 19;
  private static readonly MAX_REVERSE_SPEED = 9;
  private static readonly ENGINE_FORCE = 820;
  private static readonly REVERSE_FORCE = 520;
  private static readonly BRAKE_FORCE = 24;
  private static readonly HANDBRAKE_FORCE = 34;
  private static readonly MUD_CARRYOVER_SECONDS = 2.5;

  public readonly chassisBody: CANNON.Body;
  public readonly raycastVehicle: CANNON.RaycastVehicle;
  public readonly model: VehicleModel;

  private readonly surfaceMap: SurfaceMap;
  private readonly onCollision?: (event: VehicleCollisionEvent) => void;
  private readonly wheelRadius = 0.42;
  private readonly wheelWidth = 0.34;
  private currentSteer = 0;
  private lastResetTime = 0;

  private currentSurface: SurfaceType = 'asphalt';
  private currentMaxForwardSpeed = Vehicle.MAX_FORWARD_SPEED;
  private currentMaxReverseSpeed = Vehicle.MAX_REVERSE_SPEED;
  private currentSpeed = 0;
  private throttleLoad = 0;
  private maxSkidIntensity = 0;
  private maxSkidSurface: SurfaceType = 'asphalt';

  private readonly wheelTelemetry: MutableWheelTelemetry[] = [];

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();
  private readonly collisionPoint = new THREE.Vector3();
  private readonly collisionNormal = new THREE.Vector3();
  private readonly localForward = new CANNON.Vec3(0, 0, -1);
  private readonly worldForward = new CANNON.Vec3();
  private readonly localRight = new CANNON.Vec3(1, 0, 0);
  private readonly worldRight = new CANNON.Vec3();
  private readonly localUp = new CANNON.Vec3(0, 1, 0);
  private readonly worldUp = new CANNON.Vec3();
  private readonly dragForce = new CANNON.Vec3();

  constructor(
    physics: PhysicsWorld,
    scene: THREE.Scene,
    surfaceMap: SurfaceMap,
    onCollision?: (event: VehicleCollisionEvent) => void
  ) {
    this.surfaceMap = surfaceMap;
    this.onCollision = onCollision;
    this.model = new VehicleModel(this.wheelRadius, this.wheelWidth);
    this.model.addToScene(scene);

    // Low center of mass keeps the vehicle planted during sharp turns and drifts
    this.chassisBody = new CANNON.Body({
      mass: 180,
      material: physics.materials.chassis,
      linearDamping: 0.05,
      angularDamping: 0.12,
      allowSleep: false,
    });
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(0.92, 0.32, 1.9)),
      new CANNON.Vec3(0, 0.36, 0)
    );
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(0.74, 0.24, 0.68)),
      new CANNON.Vec3(0, 0.88, -0.02)
    );
    this.chassisBody.position.set(
      Vehicle.SPAWN_POS.x,
      Vehicle.SPAWN_POS.y,
      Vehicle.SPAWN_POS.z
    );

    this.raycastVehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    const wheelBaseOptions = {
      radius: this.wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: 36,
      suspensionRestLength: 0.38,
      frictionSlip: 2.3,
      dampingRelaxation: 2.8,
      dampingCompression: 4.2,
      maxSuspensionForce: 100000,
      rollInfluence: 0.08,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(),
      maxSuspensionTravel: 0.28,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };

    const trackHalf = 0.98;
    const frontZ = -1.25;
    const rearZ = 1.25;
    const wheelY = 0.24;

    const wheelPositions: Array<{ x: number; z: number; friction: number }> = [
      { x: -trackHalf, z: frontZ, friction: 2.35 },
      { x: trackHalf, z: frontZ, friction: 2.35 },
      { x: -trackHalf, z: rearZ, friction: 2.1 },
      { x: trackHalf, z: rearZ, friction: 2.1 },
    ];

    for (let i = 0; i < wheelPositions.length; i++) {
      const pos = wheelPositions[i];
      this.raycastVehicle.addWheel({
        ...wheelBaseOptions,
        frictionSlip: pos.friction,
        chassisConnectionPointLocal: new CANNON.Vec3(pos.x, wheelY, pos.z),
      });

      this.wheelTelemetry.push({
        index: i,
        isRear: i >= 2,
        isInContact: false,
        surface: 'asphalt',
        mudTimer: 0,
        contactPoint: new THREE.Vector3(),
        lateralSpeed: 0,
        forwardSpeed: 0,
        speed: 0,
        isSkidding: false,
        skidIntensity: 0,
      });
    }

    this.chassisBody.addEventListener(
      'collide',
      (event: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
        if (!this.onCollision) return;

        const impactSpeed = Math.abs(event.contact.getImpactVelocityAlongNormal());
        const mat = event.body.material;
        const isPropOrBoundary =
          mat === physics.materials.prop || mat === physics.materials.boundary;

        if (
          (isPropOrBoundary && impactSpeed >= 3.2) ||
          (!isPropOrBoundary && impactSpeed >= 5.5)
        ) {
          const c = event.contact;
          const bi = c.bi;
          const ri = c.ri;
          this.collisionPoint.set(
            bi.position.x + ri.x,
            Math.max(0.2, bi.position.y + ri.y),
            bi.position.z + ri.z
          );

          const sign = bi === this.chassisBody ? -1 : 1;
          this.collisionNormal.set(
            c.ni.x * sign,
            c.ni.y * sign,
            c.ni.z * sign
          );

          this.onCollision({
            point: this.collisionPoint,
            normal: this.collisionNormal,
            impactSpeed,
            isPropOrBoundary,
          });
        }
      }
    );

    this.raycastVehicle.addToWorld(physics.world);
    this.syncModel();
  }

  public update(dt: number, controls: ControlState): void {
    const pos = this.chassisBody.position;
    if (
      Math.abs(pos.x) > Vehicle.ARENA_LIMIT ||
      Math.abs(pos.z) > Vehicle.ARENA_LIMIT ||
      pos.y < -3 ||
      pos.y > 25
    ) {
      this.resetToStart();
      return;
    }

    this.currentSurface = this.surfaceMap.getSurfaceAt(pos.x, pos.z);
    const surfaceProps = SURFACE_PROPERTIES[this.currentSurface];
    const speedLimitAlpha = 1 - Math.exp(-5 * dt);
    this.currentMaxForwardSpeed = THREE.MathUtils.lerp(
      this.currentMaxForwardSpeed,
      surfaceProps.maxForwardSpeed,
      speedLimitAlpha
    );
    this.currentMaxReverseSpeed = THREE.MathUtils.lerp(
      this.currentMaxReverseSpeed,
      surfaceProps.maxReverseSpeed,
      speedLimitAlpha
    );

    this.chassisBody.quaternion.vmult(this.localForward, this.worldForward);
    this.chassisBody.quaternion.vmult(this.localRight, this.worldRight);
    const vel = this.chassisBody.velocity;
    const forwardSpeed = vel.dot(this.worldForward);
    const baseLateralSpeed = vel.dot(this.worldRight);
    const horizontalSpeed = Math.hypot(vel.x, vel.z);
    this.currentSpeed = horizontalSpeed;

    // Steering: positive steering angle turns left (-X) when facing -Z
    const steerInput = (controls.left ? 1 : 0) - (controls.right ? 1 : 0);
    const speedFactor = Math.min(Math.abs(forwardSpeed) / 22, 1);
    const maxSteer = THREE.MathUtils.lerp(0.52, 0.34, speedFactor);
    const targetSteer = steerInput * maxSteer;
    const steerAlpha = 1 - Math.exp(-12 * dt);
    this.currentSteer = THREE.MathUtils.lerp(
      this.currentSteer,
      targetSteer,
      steerAlpha
    );

    this.raycastVehicle.setSteeringValue(this.currentSteer, 0);
    this.raycastVehicle.setSteeringValue(this.currentSteer, 1);

    let driveForce = 0;
    let frontBrake = 0;
    let rearBrake = 0;
    let brakeLightsOn = false;
    let hardBraking = false;

    if (controls.forward && !controls.backward) {
      if (forwardSpeed < -1.0) {
        frontBrake = Vehicle.BRAKE_FORCE;
        rearBrake = Vehicle.BRAKE_FORCE;
        brakeLightsOn = true;
        hardBraking = true;
      } else if (forwardSpeed < this.currentMaxForwardSpeed) {
        driveForce = Vehicle.ENGINE_FORCE;
      }
    } else if (controls.backward && !controls.forward) {
      brakeLightsOn = true;
      if (forwardSpeed > 1.0) {
        frontBrake = Vehicle.BRAKE_FORCE;
        rearBrake = Vehicle.BRAKE_FORCE;
        hardBraking = true;
      } else if (forwardSpeed > -this.currentMaxReverseSpeed) {
        driveForce = -Vehicle.REVERSE_FORCE;
      }
    } else {
      frontBrake = 1.6;
      rearBrake = 1.6;
    }

    const targetThrottle =
      driveForce !== 0 ? 1 : controls.forward || controls.backward ? 0.45 : 0;
    this.throttleLoad = THREE.MathUtils.lerp(
      this.throttleLoad,
      targetThrottle,
      1 - Math.exp(-8 * dt)
    );

    if (controls.handbrake) {
      brakeLightsOn = true;
      rearBrake = Vehicle.HANDBRAKE_FORCE;
      const frontShare = driveForce * 0.6;
      this.raycastVehicle.applyEngineForce(frontShare, 0);
      this.raycastVehicle.applyEngineForce(frontShare, 1);
      this.raycastVehicle.applyEngineForce(0, 2);
      this.raycastVehicle.applyEngineForce(0, 3);
    } else {
      const frontShare = driveForce * 0.42;
      const rearShare = driveForce * 0.58;
      this.raycastVehicle.applyEngineForce(frontShare, 0);
      this.raycastVehicle.applyEngineForce(frontShare, 1);
      this.raycastVehicle.applyEngineForce(rearShare, 2);
      this.raycastVehicle.applyEngineForce(rearShare, 3);
    }

    this.raycastVehicle.setBrake(frontBrake, 0);
    this.raycastVehicle.setBrake(frontBrake, 1);
    this.raycastVehicle.setBrake(rearBrake, 2);
    this.raycastVehicle.setBrake(rearBrake, 3);

    this.model.setBrakeLights(brakeLightsOn);

    // Update per-wheel surface friction, mud carryover & skid telemetry
    const frictionAlpha = 1 - Math.exp(-10 * dt);
    const omegaY = this.chassisBody.angularVelocity.y;
    let anyWheelInContact = false;
    let peakSkid = 0;
    let peakSurface: SurfaceType = this.currentSurface;

    for (let i = 0; i < this.raycastVehicle.wheelInfos.length; i++) {
      const wheelInfo = this.raycastVehicle.wheelInfos[i];
      const telemetry = this.wheelTelemetry[i];
      const inContact = wheelInfo.isInContact;
      if (inContact) anyWheelInContact = true;

      const hitPos = wheelInfo.raycastResult.hitPointWorld;
      const wheelPos = wheelInfo.worldTransform.position;
      const wx = inContact ? hitPos.x : wheelPos.x;
      const wy = inContact ? hitPos.y : wheelPos.y - this.wheelRadius;
      const wz = inContact ? hitPos.z : wheelPos.z;

      const wheelSurface = this.surfaceMap.getSurfaceAt(wx, wz);
      const wheelProps = SURFACE_PROPERTIES[wheelSurface];

      if (inContact && wheelSurface === 'mud') {
        telemetry.mudTimer = Vehicle.MUD_CARRYOVER_SECONDS;
      } else {
        telemetry.mudTimer = Math.max(0, telemetry.mudTimer - dt);
      }

      const targetFriction = telemetry.isRear
        ? controls.handbrake
          ? wheelProps.handbrakeRearFriction
          : wheelProps.rearFriction
        : wheelProps.frontFriction;

      wheelInfo.frictionSlip = THREE.MathUtils.lerp(
        wheelInfo.frictionSlip,
        targetFriction,
        frictionAlpha
      );

      // Compute wheel-local lateral velocity including yaw spin
      const zSign = telemetry.isRear ? 1.25 : -1.25;
      const wheelLateral = Math.abs(baseLateralSpeed + omegaY * zSign);

      let skidIntensity = 0;
      if (inContact) {
        const lateralThreshold = wheelSurface === 'asphalt' ? 2.4 : 1.7;
        const lateralSkid = THREE.MathUtils.clamp(
          (wheelLateral - lateralThreshold) / 4.2,
          0,
          1
        );
        const handbrakeRearSkid =
          controls.handbrake && telemetry.isRear && horizontalSpeed > 1.8
            ? THREE.MathUtils.clamp((horizontalSpeed - 1.5) / 5.5, 0.35, 1)
            : 0;
        const hardBrakeSkid =
          hardBraking && horizontalSpeed > 3.0
            ? THREE.MathUtils.clamp((horizontalSpeed - 2.5) / 7.5, 0.25, 0.9)
            : 0;
        const sandAccelSkid =
          wheelSurface === 'sand' &&
          driveForce !== 0 &&
          horizontalSpeed > 1.2 &&
          horizontalSpeed < 8.5
            ? 0.35
            : 0;

        skidIntensity = Math.max(
          lateralSkid,
          handbrakeRearSkid,
          hardBrakeSkid,
          sandAccelSkid
        );
      }

      telemetry.isInContact = inContact;
      telemetry.surface = wheelSurface;
      telemetry.contactPoint.set(wx, wy, wz);
      telemetry.lateralSpeed = wheelLateral;
      telemetry.forwardSpeed = forwardSpeed;
      telemetry.speed = horizontalSpeed;
      telemetry.skidIntensity = skidIntensity;
      telemetry.isSkidding = skidIntensity > 0.15;

      if (skidIntensity > peakSkid) {
        peakSkid = skidIntensity;
        peakSurface = wheelSurface;
      }
    }

    this.maxSkidIntensity = peakSkid;
    this.maxSkidSurface = peakSurface;

    // Apply viscous drag on sand/mud while wheels touch the ground
    if (surfaceProps.viscousDrag > 0 && anyWheelInContact && horizontalSpeed > 0.2) {
      this.dragForce.set(
        -vel.x * surfaceProps.viscousDrag,
        0,
        -vel.z * surfaceProps.viscousDrag
      );
      this.chassisBody.applyForce(this.dragForce, this.chassisBody.position);
    }
  }

  public syncModel(): void {
    const pos = this.chassisBody.position;
    const quat = this.chassisBody.quaternion;
    this.model.chassisGroup.position.set(pos.x, pos.y, pos.z);
    this.model.chassisGroup.quaternion.set(quat.x, quat.y, quat.z, quat.w);

    for (let i = 0; i < this.raycastVehicle.wheelInfos.length; i++) {
      this.raycastVehicle.updateWheelTransform(i);
      const t = this.raycastVehicle.wheelInfos[i].worldTransform;
      const wheelMesh = this.model.wheelGroups[i];
      wheelMesh.position.set(t.position.x, t.position.y, t.position.z);
      wheelMesh.quaternion.set(
        t.quaternion.x,
        t.quaternion.y,
        t.quaternion.z,
        t.quaternion.w
      );
    }
  }

  public resetInPlaceOrStart(): void {
    const now = performance.now();
    const isDoublePress = now - this.lastResetTime < 1500;
    this.lastResetTime = now;

    this.chassisBody.quaternion.vmult(this.localUp, this.worldUp);
    const isFlipped = this.worldUp.y < 0.75;
    const speed = this.chassisBody.velocity.length();

    if (isDoublePress || (!isFlipped && speed < 0.5)) {
      this.resetToStart();
      return;
    }

    // Right the vehicle in place while preserving its current yaw
    this.chassisBody.quaternion.vmult(this.localForward, this.worldForward);
    const yaw = Math.atan2(-this.worldForward.x, -this.worldForward.z);
    const safeX = THREE.MathUtils.clamp(this.chassisBody.position.x, -36, 36);
    const safeZ = THREE.MathUtils.clamp(this.chassisBody.position.z, -36, 36);

    this.chassisBody.position.set(safeX, 1.25, safeZ);
    this.chassisBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    this.zeroMotion();
  }

  public resetToStart(): void {
    this.chassisBody.position.set(
      Vehicle.SPAWN_POS.x,
      Vehicle.SPAWN_POS.y,
      Vehicle.SPAWN_POS.z
    );
    this.chassisBody.quaternion.set(0, 0, 0, 1);
    this.zeroMotion();
  }

  public getPosition(): THREE.Vector3 {
    const p = this.chassisBody.position;
    return this.tmpPos.set(p.x, p.y, p.z);
  }

  public getVelocity(): THREE.Vector3 {
    const v = this.chassisBody.velocity;
    return this.tmpVel.set(v.x, v.y, v.z);
  }

  public getCurrentSurface(): SurfaceType {
    return this.currentSurface;
  }

  public getWheelTelemetry(): readonly WheelTelemetry[] {
    return this.wheelTelemetry;
  }

  public getSpeed(): number {
    return this.currentSpeed;
  }

  public getThrottleLoad(): number {
    return this.throttleLoad;
  }

  public getMaxSkidState(): { intensity: number; surface: SurfaceType } {
    return {
      intensity: this.maxSkidIntensity,
      surface: this.maxSkidSurface,
    };
  }

  private zeroMotion(): void {
    this.currentSteer = 0;
    this.currentSpeed = 0;
    this.throttleLoad = 0;
    this.maxSkidIntensity = 0;
    this.chassisBody.velocity.setZero();
    this.chassisBody.angularVelocity.setZero();
    this.chassisBody.force.setZero();
    this.chassisBody.torque.setZero();
    for (const w of this.wheelTelemetry) {
      w.mudTimer = 0;
      w.isSkidding = false;
      w.skidIntensity = 0;
    }
    this.model.setBrakeLights(false);
    this.syncModel();
  }
}
