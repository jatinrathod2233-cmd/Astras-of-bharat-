import { DemonVariant, NpcRole } from '../types/world';

/**
 * Kinematics metrics attached to `rig.root.userData.npcAnatomy` so the
 * articulated IK locomotion solver uses exact per-class bone lengths,
 * foot sole clearance, and natural outward arm rest splay.
 */
export interface NpcKinematicsMetrics {
  thighLen: number;
  shinLen: number;
  soleOffset: number;
  locomotionHipY: number;
  armRestSplayZ: number;
  halfStepScale: number;
  liftHeightScale: number;
}

export interface NpcAnatomyProfile extends NpcKinematicsMetrics {
  /** Uniform root scale distinguishing classes without distorting proportions */
  overallScale: number;
  /** Initial hip / torso vertical origin in local rig meters (flush with y = 0 sole) */
  hipY: number;
  hipHalfWidth: number;
  shoulderHalfWidth: number;
  torsoWidthScale: number;
  torsoDepthScale: number;
  headScale: number;
  contactShadowSize: number;
}

/**
 * Canonical, grounded anatomical proportion profiles for every humanoid NPC role.
 * Invariant: thighLen + shinLen + soleOffset === hipY so soles sit flush at y = 0.
 *
 * Distinct silhouettes at a glance:
 * - CHILD:     youthful ~5.8-head-tall, compact legs & limbs
 * - WOMAN:     graceful tapered frame, balanced shoulders & waist, barefoot/anklet sole
 * - SPY:       agile, slightly compact & sleek
 * - SERVANT:   grounded utilitarian build
 * - GROOM:     sturdy stablehand build
 * - CITIZEN:   balanced adult baseline
 * - MINISTER:  poised upright scholar stature
 * - SOLDIER:   tall athletic warrior silhouette
 * - COMMANDER: heroic broad-shouldered leader silhouette
 */
export const NPC_ANATOMY_PROFILES: Record<NpcRole, NpcAnatomyProfile> = {
  CHILD: {
    overallScale: 1.0,
    hipY: 0.56,
    locomotionHipY: 0.56,
    thighLen: 0.28,
    shinLen: 0.24,
    soleOffset: 0.04,
    hipHalfWidth: 0.088,
    shoulderHalfWidth: 0.188,
    torsoWidthScale: 1.0,
    torsoDepthScale: 1.0,
    headScale: 0.84,
    contactShadowSize: 0.44,
    armRestSplayZ: 0.085,
    halfStepScale: 0.66,
    liftHeightScale: 0.72,
  },
  WOMAN: {
    overallScale: 1.0,
    hipY: 0.82,
    locomotionHipY: 0.82,
    thighLen: 0.42,
    shinLen: 0.36,
    soleOffset: 0.04,
    hipHalfWidth: 0.098,
    shoulderHalfWidth: 0.214,
    torsoWidthScale: 1.0,
    torsoDepthScale: 1.0,
    headScale: 0.79,
    contactShadowSize: 0.58,
    armRestSplayZ: 0.095,
    halfStepScale: 0.88,
    liftHeightScale: 0.84,
  },
  SPY: {
    overallScale: 0.96,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.114,
    shoulderHalfWidth: 0.218,
    torsoWidthScale: 0.94,
    torsoDepthScale: 0.94,
    headScale: 0.82,
    contactShadowSize: 0.58,
    armRestSplayZ: 0.075,
    halfStepScale: 0.98,
    liftHeightScale: 0.95,
  },
  SERVANT: {
    overallScale: 0.98,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.118,
    shoulderHalfWidth: 0.222,
    torsoWidthScale: 0.98,
    torsoDepthScale: 0.98,
    headScale: 0.82,
    contactShadowSize: 0.6,
    armRestSplayZ: 0.08,
    halfStepScale: 0.95,
    liftHeightScale: 0.92,
  },
  GROOM: {
    overallScale: 0.99,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.122,
    shoulderHalfWidth: 0.228,
    torsoWidthScale: 1.03,
    torsoDepthScale: 1.02,
    headScale: 0.82,
    contactShadowSize: 0.62,
    armRestSplayZ: 0.085,
    halfStepScale: 0.95,
    liftHeightScale: 0.92,
  },
  CITIZEN: {
    overallScale: 1.0,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.12,
    shoulderHalfWidth: 0.226,
    torsoWidthScale: 1.0,
    torsoDepthScale: 1.0,
    headScale: 0.82,
    contactShadowSize: 0.62,
    armRestSplayZ: 0.085,
    halfStepScale: 1.0,
    liftHeightScale: 1.0,
  },
  MINISTER: {
    overallScale: 1.03,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.122,
    shoulderHalfWidth: 0.228,
    torsoWidthScale: 1.01,
    torsoDepthScale: 1.0,
    headScale: 0.81,
    contactShadowSize: 0.64,
    armRestSplayZ: 0.08,
    halfStepScale: 0.94,
    liftHeightScale: 0.9,
  },
  SOLDIER: {
    overallScale: 1.05,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.126,
    shoulderHalfWidth: 0.236,
    torsoWidthScale: 1.06,
    torsoDepthScale: 1.04,
    headScale: 0.8,
    contactShadowSize: 0.66,
    armRestSplayZ: 0.1,
    halfStepScale: 1.02,
    liftHeightScale: 1.0,
  },
  COMMANDER: {
    overallScale: 1.09,
    hipY: 0.875,
    locomotionHipY: 0.875,
    thighLen: 0.43,
    shinLen: 0.37,
    soleOffset: 0.075,
    hipHalfWidth: 0.132,
    shoulderHalfWidth: 0.246,
    torsoWidthScale: 1.1,
    torsoDepthScale: 1.06,
    headScale: 0.79,
    contactShadowSize: 0.7,
    armRestSplayZ: 0.115,
    halfStepScale: 1.04,
    liftHeightScale: 1.02,
  },
};

export interface HumanoidDemonAnatomy extends NpcKinematicsMetrics {
  hipHalfWidth: number;
  shoulderHalfWidth: number;
  chestTopRadius: number;
  chestBottomRadius: number;
  chestHeight: number;
  upperArmTopRadius: number;
  upperArmBottomRadius: number;
  upperArmLen: number;
  forearmTopRadius: number;
  forearmBottomRadius: number;
  forearmLen: number;
  neckRadiusTop: number;
  neckRadiusBottom: number;
  neckHeight: number;
  headY: number;
  shoulderY: number;
  thighRadiusTop: number;
  thighRadiusBottom: number;
  shinRadiusTop: number;
  shinRadiusBottom: number;
  contactShadowSize: number;
}

/**
 * Grounded anatomical profiles for humanoid demon classes.
 * Invariant: thighLen + shinLen + soleOffset === locomotionHipY (0.47 + 0.44 + 0.07 = 0.98)
 * so heavy basalt boots sit flush at y = 0 with zero ground sink.
 */
export const HUMANOID_DEMON_ANATOMY: Record<'BRUTE_HUMAN' | 'SORCERER_HUMAN', HumanoidDemonAnatomy> = {
  BRUTE_HUMAN: {
    thighLen: 0.47,
    shinLen: 0.44,
    soleOffset: 0.07,
    locomotionHipY: 0.98,
    armRestSplayZ: 0.14,
    halfStepScale: 0.96,
    liftHeightScale: 0.95,
    hipHalfWidth: 0.19,
    shoulderHalfWidth: 0.41,
    chestTopRadius: 0.34,
    chestBottomRadius: 0.24,
    chestHeight: 0.7,
    upperArmTopRadius: 0.112,
    upperArmBottomRadius: 0.095,
    upperArmLen: 0.35,
    forearmTopRadius: 0.096,
    forearmBottomRadius: 0.078,
    forearmLen: 0.33,
    neckRadiusTop: 0.105,
    neckRadiusBottom: 0.135,
    neckHeight: 0.16,
    headY: 0.89,
    shoulderY: 0.64,
    thighRadiusTop: 0.148,
    thighRadiusBottom: 0.118,
    shinRadiusTop: 0.114,
    shinRadiusBottom: 0.088,
    contactShadowSize: 0.98,
  },
  SORCERER_HUMAN: {
    thighLen: 0.47,
    shinLen: 0.44,
    soleOffset: 0.07,
    locomotionHipY: 0.98,
    armRestSplayZ: 0.11,
    halfStepScale: 0.92,
    liftHeightScale: 0.88,
    hipHalfWidth: 0.165,
    shoulderHalfWidth: 0.305,
    chestTopRadius: 0.235,
    chestBottomRadius: 0.195,
    chestHeight: 0.72,
    upperArmTopRadius: 0.074,
    upperArmBottomRadius: 0.064,
    upperArmLen: 0.34,
    forearmTopRadius: 0.064,
    forearmBottomRadius: 0.052,
    forearmLen: 0.32,
    neckRadiusTop: 0.078,
    neckRadiusBottom: 0.096,
    neckHeight: 0.16,
    headY: 0.89,
    shoulderY: 0.64,
    thighRadiusTop: 0.128,
    thighRadiusBottom: 0.102,
    shinRadiusTop: 0.098,
    shinRadiusBottom: 0.076,
    contactShadowSize: 0.84,
  },
};

export function getNpcAnatomyProfile(role: NpcRole): NpcAnatomyProfile {
  return NPC_ANATOMY_PROFILES[role] ?? NPC_ANATOMY_PROFILES.CITIZEN;
}

export function getHumanoidDemonAnatomy(variant: DemonVariant): HumanoidDemonAnatomy {
  return variant === 'SORCERER_HUMAN'
    ? HUMANOID_DEMON_ANATOMY.SORCERER_HUMAN
    : HUMANOID_DEMON_ANATOMY.BRUTE_HUMAN;
}

/**
 * Helper to extract a clean lightweight kinematics object for `rig.root.userData.npcAnatomy`.
 */
export function toKinematicsMetrics(src: NpcKinematicsMetrics): NpcKinematicsMetrics {
  return {
    thighLen: src.thighLen,
    shinLen: src.shinLen,
    soleOffset: src.soleOffset,
    locomotionHipY: src.locomotionHipY,
    armRestSplayZ: src.armRestSplayZ,
    halfStepScale: src.halfStepScale,
    liftHeightScale: src.liftHeightScale,
  };
}
