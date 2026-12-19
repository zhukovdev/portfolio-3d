import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { SyncRegistry } from '../physics/SyncRegistry';
import { Cones } from './Cones';
import { DestructibleText } from './DestructibleText';
import { DestructibleWalls } from './DestructibleWalls';
import { Ground } from './Ground';
import { Ramp } from './Ramp';
import { StreetLamps } from './StreetLamps';
import { SurfaceMap } from './SurfaceMap';

export class World {
  public readonly surfaceMap: SurfaceMap;
  public readonly ground: Ground;
  public readonly text: DestructibleText;
  public readonly walls: DestructibleWalls;
  public readonly cones: Cones;
  public readonly ramp: Ramp;
  public readonly streetLamps: StreetLamps;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    syncRegistry: SyncRegistry
  ) {
    this.surfaceMap = new SurfaceMap();
    this.ground = new Ground(scene, physics, this.surfaceMap);
    this.text = new DestructibleText(scene, physics, syncRegistry);
    this.walls = new DestructibleWalls(scene, physics, syncRegistry);
    this.cones = new Cones(scene, physics, syncRegistry);
    this.ramp = new Ramp(scene, physics);
    this.streetLamps = new StreetLamps(scene, physics);
  }

  public setNightFactor(nightFactor: number): void {
    this.streetLamps.setNightFactor(nightFactor);
    this.text.setNightFactor(nightFactor);
  }
}
