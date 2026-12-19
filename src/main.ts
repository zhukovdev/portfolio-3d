import './style.css';
import { SoundManager } from './audio/SoundManager';
import { CameraController } from './core/CameraController';
import { Engine } from './core/Engine';
import { Lighting } from './core/Lighting';
import { ParticleSystem } from './effects/ParticleSystem';
import { SkidMarks } from './effects/SkidMarks';
import { PhysicsWorld } from './physics/PhysicsWorld';
import { SyncRegistry } from './physics/SyncRegistry';
import { Hud } from './ui/Hud';
import { Controls } from './vehicle/Controls';
import { Vehicle, VehicleCollisionEvent } from './vehicle/Vehicle';
import { World } from './world/World';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Root element #app not found');
}

const cameraController = new CameraController();
const engine = new Engine(appRoot, cameraController.camera);
const lighting = new Lighting(engine.scene, engine.renderer);

const physics = new PhysicsWorld();
const syncRegistry = new SyncRegistry();
const world = new World(engine.scene, physics, syncRegistry);

const skidMarks = new SkidMarks(engine.scene);
const particleSystem = new ParticleSystem(engine.scene);
const soundManager = new SoundManager();

let lastShakeTime = 0;

const handleVehicleCollision = (event: VehicleCollisionEvent): void => {
  const impactNorm = Math.min(1, (event.impactSpeed - 2.5) / 11);
  soundManager.playImpact(impactNorm);

  const isStrongImpact =
    (event.isPropOrBoundary && event.impactSpeed >= 4.5) ||
    (!event.isPropOrBoundary && event.impactSpeed >= 6.5);

  if (isStrongImpact) {
    const now = performance.now();
    if (now - lastShakeTime >= 140) {
      lastShakeTime = now;
      cameraController.addShake(0.32 + impactNorm * 0.45);
    }
    if (event.isPropOrBoundary) {
      particleSystem.spawnSparks(event.point, event.normal, 13);
    }
  }
};

const vehicle = new Vehicle(
  physics,
  engine.scene,
  world.surfaceMap,
  handleVehicleCollision
);

const resetVehicle = (): void => {
  vehicle.resetInPlaceOrStart();
  skidMarks.breakTrails();
};

const toggleDayNight = (): void => {
  const isNight = lighting.toggleNight();
  hud.setNightMode(isNight);
};

const toggleMute = (): void => {
  const muted = soundManager.toggleMute();
  hud.setMuted(muted);
};

const controls = new Controls({
  onReset: resetVehicle,
  onToggleDayNight: toggleDayNight,
  onHorn: () => soundManager.playHorn(),
  onToggleMute: toggleMute,
});

const hud = new Hud(appRoot, {
  onResetVehicle: resetVehicle,
  onResetBlocks: () => syncRegistry.resetDestructibles(),
  onToggleDayNight: toggleDayNight,
  onToggleMute: toggleMute,
});

cameraController.snapTo(vehicle.getPosition());
lighting.update(vehicle.getPosition(), 0);

engine.start(
  (fixedDt) => {
    vehicle.update(fixedDt, controls.state);
    physics.step(fixedDt);
  },
  (dt) => {
    vehicle.syncModel();
    syncRegistry.sync();

    const carPos = vehicle.getPosition();
    const carVel = vehicle.getVelocity();
    cameraController.update(dt, carPos, carVel);
    lighting.update(carPos, dt);

    const nightFactor = lighting.getNightFactor();
    vehicle.model.setNightFactor(nightFactor);
    world.setNightFactor(nightFactor);

    const wheels = vehicle.getWheelTelemetry();
    skidMarks.update(dt, wheels);
    particleSystem.update(dt, wheels, carVel);

    const skidState = vehicle.getMaxSkidState();
    soundManager.update(
      vehicle.getSpeed(),
      vehicle.getThrottleLoad(),
      skidState.intensity,
      skidState.surface
    );

    const surface = vehicle.getCurrentSurface();
    const surfaceProps = world.surfaceMap.getProperties(surface);
    hud.setSurface(surface, surfaceProps.label);
  }
);
