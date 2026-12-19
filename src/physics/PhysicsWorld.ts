import * as CANNON from 'cannon-es';

export interface PhysicsMaterials {
  readonly ground: CANNON.Material;
  readonly chassis: CANNON.Material;
  readonly wheel: CANNON.Material;
  readonly prop: CANNON.Material;
  readonly boundary: CANNON.Material;
}

export class PhysicsWorld {
  public readonly world: CANNON.World;
  public readonly materials: PhysicsMaterials;

  constructor() {
    this.world = new CANNON.World();
    this.world.gravity.set(0, -14, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.defaultContactMaterial.friction = 0.4;
    this.world.defaultContactMaterial.restitution = 0.15;

    this.materials = {
      ground: new CANNON.Material('ground'),
      chassis: new CANNON.Material('chassis'),
      wheel: new CANNON.Material('wheel'),
      prop: new CANNON.Material('prop'),
      boundary: new CANNON.Material('boundary'),
    };

    this.registerContactMaterials();
  }

  public step(fixedTimeStep: number): void {
    this.world.step(fixedTimeStep);
  }

  public addBody(body: CANNON.Body): void {
    this.world.addBody(body);
  }

  private registerContactMaterials(): void {
    const m = this.materials;
    const contacts = [
      new CANNON.ContactMaterial(m.ground, m.chassis, {
        friction: 0.04,
        restitution: 0.05,
      }),
      new CANNON.ContactMaterial(m.ground, m.prop, {
        friction: 0.55,
        restitution: 0.15,
      }),
      new CANNON.ContactMaterial(m.prop, m.prop, {
        friction: 0.45,
        restitution: 0.1,
      }),
      new CANNON.ContactMaterial(m.chassis, m.prop, {
        friction: 0.2,
        restitution: 0.25,
      }),
      new CANNON.ContactMaterial(m.boundary, m.chassis, {
        friction: 0.08,
        restitution: 0.35,
      }),
      new CANNON.ContactMaterial(m.boundary, m.prop, {
        friction: 0.3,
        restitution: 0.25,
      }),
    ];

    for (const contact of contacts) {
      this.world.addContactMaterial(contact);
    }
  }
}
