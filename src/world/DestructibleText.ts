import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { SyncRegistry } from '../physics/SyncRegistry';

interface BlockSpec {
  readonly gx: number;
  readonly gy: number;
  readonly gw: number;
  readonly gh: number;
}

interface GlyphDef {
  readonly width: number;
  readonly blocks: readonly BlockSpec[];
}

const GLYPHS: Record<string, GlyphDef> = {
  D: {
    width: 2.95,
    blocks: [
      { gx: 0, gy: 0, gw: 1, gh: 5 },
      { gx: 1.02, gy: 0, gw: 1.65, gh: 1 },
      { gx: 1.02, gy: 4, gw: 1.65, gh: 1 },
      { gx: 1.98, gy: 1.02, gw: 0.95, gh: 2.96 },
    ],
  },
  E: {
    width: 3,
    blocks: [
      { gx: 0, gy: 0, gw: 1, gh: 5 },
      { gx: 1.02, gy: 0, gw: 1.95, gh: 1 },
      { gx: 1.02, gy: 2, gw: 1.6, gh: 1 },
      { gx: 1.02, gy: 4, gw: 1.95, gh: 1 },
    ],
  },
  V: {
    width: 3,
    blocks: [
      { gx: 0, gy: 1.5, gw: 1, gh: 3.5 },
      { gx: 2, gy: 1.5, gw: 1, gh: 3.5 },
      { gx: 0.8, gy: 0, gw: 1.4, gh: 1.48 },
    ],
  },
  P: {
    width: 2.95,
    blocks: [
      { gx: 0, gy: 0, gw: 1, gh: 5 },
      { gx: 1.02, gy: 4, gw: 1.75, gh: 1 },
      { gx: 1.02, gy: 2, gw: 1.75, gh: 1 },
      { gx: 2, gy: 3.02, gw: 0.95, gh: 0.96 },
    ],
  },
  O: {
    width: 3,
    blocks: [
      { gx: 0, gy: 1.02, gw: 1, gh: 2.96 },
      { gx: 2, gy: 1.02, gw: 1, gh: 2.96 },
      { gx: 0.35, gy: 0, gw: 2.3, gh: 1 },
      { gx: 0.35, gy: 4, gw: 2.3, gh: 1 },
    ],
  },
  R: {
    width: 2.95,
    blocks: [
      { gx: 0, gy: 0, gw: 1, gh: 5 },
      { gx: 1.02, gy: 4, gw: 1.75, gh: 1 },
      { gx: 1.02, gy: 2, gw: 1.75, gh: 1 },
      { gx: 2, gy: 3.02, gw: 0.95, gh: 0.96 },
      { gx: 1.8, gy: 0, gw: 1.05, gh: 1.98 },
    ],
  },
  T: {
    width: 3,
    blocks: [
      { gx: 1, gy: 0, gw: 1, gh: 3.98 },
      { gx: 0, gy: 4, gw: 3, gh: 1 },
    ],
  },
  F: {
    width: 3,
    blocks: [
      { gx: 0, gy: 0, gw: 1, gh: 5 },
      { gx: 1.02, gy: 4, gw: 1.95, gh: 1 },
      { gx: 1.02, gy: 2, gw: 1.6, gh: 1 },
    ],
  },
  L: {
    width: 3,
    blocks: [
      { gx: 0, gy: 0, gw: 1, gh: 5 },
      { gx: 1.02, gy: 0, gw: 1.95, gh: 1 },
    ],
  },
  I: {
    width: 2.7,
    blocks: [
      { gx: 0.85, gy: 1.02, gw: 1, gh: 2.96 },
      { gx: 0.35, gy: 0, gw: 2, gh: 1 },
      { gx: 0.35, gy: 4, gw: 2, gh: 1 },
    ],
  },
};

export class DestructibleText {
  private static readonly UNIT = 0.55;
  private static readonly DEPTH = 0.72;
  private static readonly LETTER_GAP = 0.42;

  private readonly devMaterial: THREE.MeshStandardMaterial;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    syncRegistry: SyncRegistry
  ) {
    this.devMaterial = new THREE.MeshStandardMaterial({
      color: 0xe85d44,
      emissive: 0xe85d44,
      emissiveIntensity: 0,
      roughness: 0.55,
      metalness: 0.05,
    });
    const portfolioMaterial = new THREE.MeshStandardMaterial({
      color: 0xfff5e6,
      roughness: 0.52,
      metalness: 0.04,
    });

    this.spawnWord('DEV', 0, -12.0, this.devMaterial, scene, physics, syncRegistry);
    this.spawnWord(
      'PORTFOLIO',
      0,
      -6.5,
      portfolioMaterial,
      scene,
      physics,
      syncRegistry
    );
  }

  public setNightFactor(nightFactor: number): void {
    this.devMaterial.emissiveIntensity = 0.28 * THREE.MathUtils.clamp(nightFactor, 0, 1);
  }

  private spawnWord(
    word: string,
    centerX: number,
    centerZ: number,
    material: THREE.Material,
    scene: THREE.Scene,
    physics: PhysicsWorld,
    syncRegistry: SyncRegistry
  ): void {
    const u = DestructibleText.UNIT;
    const d = DestructibleText.DEPTH;
    const gap = DestructibleText.LETTER_GAP;

    let totalWidth = 0;
    for (let i = 0; i < word.length; i++) {
      totalWidth += GLYPHS[word[i]].width * u;
      if (i < word.length - 1) totalWidth += gap;
    }

    let cursorX = centerX - totalWidth / 2;

    for (let i = 0; i < word.length; i++) {
      const glyph = GLYPHS[word[i]];

      for (const block of glyph.blocks) {
        const w = block.gw * u;
        const h = block.gh * u;
        const x = cursorX + (block.gx + block.gw / 2) * u;
        const y = (block.gy + block.gh / 2) * u;

        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.set(x, y, centerZ);
        scene.add(mesh);

        const body = new CANNON.Body({
          mass: 1.4,
          material: physics.materials.prop,
          linearDamping: 0.14,
          angularDamping: 0.2,
          allowSleep: true,
          sleepSpeedLimit: 0.25,
          sleepTimeLimit: 0.4,
        });
        body.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)));
        body.position.set(x, y, centerZ);
        body.sleep();

        physics.addBody(body);
        syncRegistry.register(mesh, body, true);
      }

      cursorX += glyph.width * u + gap;
    }
  }
}
