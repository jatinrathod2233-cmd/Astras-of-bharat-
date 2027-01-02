import {
  applyCharacterAnimPose,
  CHARACTER_ANIM_STATES,
  loadAndAutoRigCharacterGlb,
  setKankalVisibility,
  type AutoRiggedHeroResult,
  type AutoRigOptions,
  type CharacterAnimState,
} from './autoCharacterRigger';

export interface RegisteredCharacterSpec {
  id: string;
  label: string;
  modelUrl: string;
  options?: AutoRigOptions;
}

/**
 * Central declarative registry for 3D characters added into `/public/models/`.
 * Adding a new entry here automatically rigs its 13-bone skeleton (kankal),
 * relaxes T-pose/A-pose arms into natural standing posture, seats feet flush
 * on Y=0, and wires ALL A-to-Z game animations (Idle, Walk, Run, Swim, Jump,
 * Punch, Sit, Fly, Bow Aim).
 */
export const AUTO_RIGGED_CHARACTER_REGISTRY: readonly RegisteredCharacterSpec[] = [
  {
    id: 'VIRADHA',
    label: 'Viradha (Auto-Rigged)',
    modelUrl: '/models/viradha.glb',
    options: {
      targetHeight: 1.92,
      flipFacing: false,
      relaxArms: true,
      showSkeleton: false,
    },
  },
];

export interface ManagedAutoCharacter {
  spec: RegisteredCharacterSpec;
  rigged: AutoRiggedHeroResult;
  currentState: CharacterAnimState;
  setState: (state: CharacterAnimState) => void;
  setShowSkeleton: (visible: boolean) => void;
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

/**
 * One-call helper to load, auto-rig (kankal + skin weights + relaxed arms), and
 * animate ANY 3D character GLB/GLTF added to the project codebase.
 */
export async function spawnAutoRiggedCharacter(
  spec: RegisteredCharacterSpec
): Promise<ManagedAutoCharacter> {
  const rigged = await loadAndAutoRigCharacterGlb(spec.modelUrl, spec.label, spec.options);
  let currentState: CharacterAnimState = 'IDLE';

  // Apply rest-ready initial pose immediately
  applyCharacterAnimPose(rigged, currentState, 0);

  return {
    spec,
    rigged,
    get currentState() {
      return currentState;
    },
    setState(next: CharacterAnimState) {
      currentState = next;
    },
    setShowSkeleton(visible: boolean) {
      setKankalVisibility(rigged, visible);
    },
    update(elapsedSec: number) {
      applyCharacterAnimPose(rigged, currentState, elapsedSec);
    },
    dispose() {
      rigged.dispose();
    },
  };
}

export { CHARACTER_ANIM_STATES };
export type { CharacterAnimState };
