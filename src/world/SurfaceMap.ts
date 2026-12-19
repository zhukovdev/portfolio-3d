export type SurfaceType = 'asphalt' | 'sand' | 'mud';

export interface SurfaceProperties {
  readonly type: SurfaceType;
  readonly label: string;
  readonly frontFriction: number;
  readonly rearFriction: number;
  readonly handbrakeRearFriction: number;
  readonly maxForwardSpeed: number;
  readonly maxReverseSpeed: number;
  readonly viscousDrag: number;
}

export interface EllipseZone {
  readonly cx: number;
  readonly cz: number;
  readonly rx: number;
  readonly rz: number;
}

export const SURFACE_PROPERTIES: Record<SurfaceType, SurfaceProperties> = {
  asphalt: {
    type: 'asphalt',
    label: 'Асфальт',
    frontFriction: 2.45,
    rearFriction: 2.2,
    handbrakeRearFriction: 0.72,
    maxForwardSpeed: 19.0,
    maxReverseSpeed: 9.0,
    viscousDrag: 0,
  },
  sand: {
    type: 'sand',
    label: 'Песок / гравий',
    frontFriction: 1.75,
    rearFriction: 1.45,
    handbrakeRearFriction: 0.58,
    maxForwardSpeed: 17.5,
    maxReverseSpeed: 8.5,
    viscousDrag: 12,
  },
  mud: {
    type: 'mud',
    label: 'Грязь / лужа',
    frontFriction: 1.35,
    rearFriction: 1.15,
    handbrakeRearFriction: 0.52,
    maxForwardSpeed: 11.5,
    maxReverseSpeed: 6.0,
    viscousDrag: 95,
  },
};

export const SURFACE_ZONES = {
  plaza: {
    centerX: 0,
    centerZ: -1.5,
    halfW: 10.5,
    halfD: 11.5,
    cornerRadius: 3.5,
  },
  ringRoad: {
    centerX: 0,
    centerZ: 0,
    radius: 22.5,
    halfWidth: 3.8,
  },
  northConnector: {
    halfWidth: 3.2,
    minZ: -22.5,
    maxZ: -12.5,
  },
  southConnector: {
    halfWidth: 3.2,
    minZ: 9.5,
    maxZ: 22.5,
  },
  mudLobes: [
    { cx: -25.5, cz: 24.5, rx: 8.2, rz: 6.8 },
    { cx: -31.0, cz: 20.0, rx: 5.2, rz: 4.6 },
    { cx: -20.5, cz: 29.5, rx: 5.5, rz: 4.5 },
  ] as readonly EllipseZone[],
  puddleLobes: [
    { cx: -25.5, cz: 24.5, rx: 4.6, rz: 3.6 },
    { cx: -30.5, cz: 20.5, rx: 2.6, rz: 2.1 },
  ] as readonly EllipseZone[],
} as const;

export class SurfaceMap {
  public getSurfaceAt(x: number, z: number): SurfaceType {
    if (this.isAsphalt(x, z)) {
      return 'asphalt';
    }
    if (this.isMud(x, z)) {
      return 'mud';
    }
    return 'sand';
  }

  public getProperties(surface: SurfaceType): SurfaceProperties {
    return SURFACE_PROPERTIES[surface];
  }

  private isAsphalt(x: number, z: number): boolean {
    const { plaza, ringRoad, northConnector, southConnector } = SURFACE_ZONES;

    // Central rounded-rectangle plaza
    const dx = Math.max(Math.abs(x - plaza.centerX) - (plaza.halfW - plaza.cornerRadius), 0);
    const dz = Math.max(Math.abs(z - plaza.centerZ) - (plaza.halfD - plaza.cornerRadius), 0);
    if (dx * dx + dz * dz <= plaza.cornerRadius * plaza.cornerRadius) {
      return true;
    }

    // Ring road
    const rx = x - ringRoad.centerX;
    const rz = z - ringRoad.centerZ;
    const dist = Math.hypot(rx, rz);
    if (Math.abs(dist - ringRoad.radius) <= ringRoad.halfWidth) {
      return true;
    }

    // North & south connectors
    if (Math.abs(x) <= northConnector.halfWidth && z >= northConnector.minZ && z <= northConnector.maxZ) {
      return true;
    }
    if (Math.abs(x) <= southConnector.halfWidth && z >= southConnector.minZ && z <= southConnector.maxZ) {
      return true;
    }

    return false;
  }

  private isMud(x: number, z: number): boolean {
    for (const lobe of SURFACE_ZONES.mudLobes) {
      const nx = (x - lobe.cx) / lobe.rx;
      const nz = (z - lobe.cz) / lobe.rz;
      if (nx * nx + nz * nz <= 1) {
        return true;
      }
    }
    return false;
  }
}
