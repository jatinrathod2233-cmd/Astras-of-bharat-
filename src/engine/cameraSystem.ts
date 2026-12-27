import * as THREE from 'three';

export type CameraPerspective = 'FIRST_PERSON' | 'SECOND_PERSON';

export interface SecondPersonCameraInput {
  torsoWorldPos: THREE.Vector3;
  facingYaw: number; // Character rig world rotation.y (local +Z forward)
  pitch: number; // Vertical look tilt (radians)
  heroScale: number; // HERO_PROFILES[id].scale (1.0..1.24)
  fovDeg: number; // Active camera vertical FOV
  nearPad: number; // Camera near-plane clearance
  orbitYaw?: number; // Free 360° horizontal orbit angle (radians)
  orbitZoom?: number; // Distance multiplier (0.45..2.5)
}

export interface SecondPersonCameraOutput {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const _orbitDir = new THREE.Vector3();
const _rayStep = new THREE.Vector3();

/**
 * Computes a full 3D 360° orbital third-person ("360° 3D") perspective centered
 * smoothly around the hero so dragging horizontally orbits all 360° and dragging
 * vertically sweeps smoothly from sky-island upward angles to overhead panoramic views.
 */
export function computeSecondPersonWaistPose(
  input: SecondPersonCameraInput,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3,
  clampPosition?: (pos: THREE.Vector3, nearPad: number) => void
): void {
  const s = Math.max(0.85, input.heroScale);
  const orbitYaw = input.orbitYaw ?? input.facingYaw + Math.PI;
  const clampedPitch = THREE.MathUtils.clamp(input.pitch, -1.25, 1.38);
  const zoom = THREE.MathUtils.clamp(input.orbitZoom ?? 1.0, 0.45, 2.4);

  // Spherical orbit offset opposite look direction so camera matches camYaw/camPitch 1:1
  const cosP = Math.cos(clampedPitch);
  _orbitDir
    .set(
      Math.sin(orbitYaw) * cosP,
      Math.sin(clampedPitch),
      Math.cos(orbitYaw) * cosP
    )
    .normalize();

  // Look target slightly above mid-torso so the hero stays clearly framed in 3D space
  outTarget.set(
    input.torsoWorldPos.x,
    input.torsoWorldPos.y + 0.56 * s,
    input.torsoWorldPos.z
  );

  const fovScale = Math.max(
    0.85,
    Math.min(1.22, 0.6008 / Math.max(0.32, Math.tan(THREE.MathUtils.degToRad(input.fovDeg * 0.5))))
  );
  const orbitDist = 11.2 * s * fovScale * zoom;

  outPos.copy(outTarget).addScaledVector(_orbitDir, orbitDist);

  // Slight natural lift when looking near-horizontal so ground terrain stays open
  if (Math.abs(clampedPitch) < 0.35) {
    outPos.y += (0.35 - Math.abs(clampedPitch)) * 2.4 * s;
  }

  if (clampPosition) {
    // Sub-step along target -> desired camera ray only breaking on horizontal wall/pillar obstruction
    for (let step = 1; step <= 8; step++) {
      const t = step / 8;
      _rayStep.lerpVectors(outTarget, outPos, t);
      const beforeX = _rayStep.x;
      const beforeZ = _rayStep.z;
      clampPosition(_rayStep, input.nearPad);
      const horizPushed = Math.hypot(_rayStep.x - beforeX, _rayStep.z - beforeZ);
      if (horizPushed > 0.08) {
        outPos.copy(_rayStep);
        break;
      }
    }
    clampPosition(outPos, input.nearPad);
  }
}

/**
 * Standalone perspective manager for toggling between First-Person and
 * Second-Person (360° orbital 3D framing) camera views.
 */
export class CameraPerspectiveController {
  private perspective: CameraPerspective = 'FIRST_PERSON';

  public getPerspective(): CameraPerspective {
    return this.perspective;
  }

  public isFirstPerson(): boolean {
    return this.perspective === 'FIRST_PERSON';
  }

  public isSecondPerson(): boolean {
    return this.perspective === 'SECOND_PERSON';
  }

  public setPerspective(next: CameraPerspective): CameraPerspective {
    this.perspective = next;
    return this.perspective;
  }

  public togglePerspective(): CameraPerspective {
    this.perspective =
      this.perspective === 'FIRST_PERSON' ? 'SECOND_PERSON' : 'FIRST_PERSON';
    return this.perspective;
  }
}
