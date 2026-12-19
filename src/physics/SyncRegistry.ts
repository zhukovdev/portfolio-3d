import * as CANNON from 'cannon-es';
import * as THREE from 'three';

interface SyncEntry {
  readonly mesh: THREE.Object3D;
  readonly body: CANNON.Body;
  readonly initialPosition: CANNON.Vec3;
  readonly initialQuaternion: CANNON.Quaternion;
  readonly destructible: boolean;
}

export class SyncRegistry {
  private readonly entries: SyncEntry[] = [];

  public register(
    mesh: THREE.Object3D,
    body: CANNON.Body,
    destructible = false
  ): void {
    this.entries.push({
      mesh,
      body,
      initialPosition: body.position.clone(),
      initialQuaternion: body.quaternion.clone(),
      destructible,
    });
  }

  public sync(): void {
    for (const entry of this.entries) {
      const { mesh, body } = entry;
      mesh.position.set(body.position.x, body.position.y, body.position.z);
      mesh.quaternion.set(
        body.quaternion.x,
        body.quaternion.y,
        body.quaternion.z,
        body.quaternion.w
      );
    }
  }

  public resetDestructibles(): void {
    for (const entry of this.entries) {
      if (!entry.destructible) continue;

      const { mesh, body, initialPosition, initialQuaternion } = entry;
      body.position.copy(initialPosition);
      body.quaternion.copy(initialQuaternion);
      body.previousPosition.copy(initialPosition);
      body.interpolatedPosition.copy(initialPosition);
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.force.setZero();
      body.torque.setZero();
      body.sleep();

      mesh.position.set(initialPosition.x, initialPosition.y, initialPosition.z);
      mesh.quaternion.set(
        initialQuaternion.x,
        initialQuaternion.y,
        initialQuaternion.z,
        initialQuaternion.w
      );
    }
  }

  public getDestructibleCount(): number {
    let count = 0;
    for (const entry of this.entries) {
      if (entry.destructible) count++;
    }
    return count;
  }
}
