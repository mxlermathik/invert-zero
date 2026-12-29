/** Time is in seconds, distances in world units. Focus ranges from 0 to 1. */
export const BREACH = {
  slowMoScale: 0.25,
  focusDrainRate: 0.32,
  focusRegenRate: 0.9,
  focusPerKill: 0.18,
  enemySpeed: 5.8,
  enemyRadius: 0.86,
  magazine: 12,
  energyPerSecond: 3.2,
  energyPerFlip: 4,
  fireInterval: 0.14,
  traceDuration: 0.13,
  range: 88,
  swordDamage: 3,
  swordRange: 3.8,
  swordHalfAngle: 58, // Degrees either side of the aim direction.
  swordCooldown: 0.275,
  swordTrailDuration: 0.2,
  swordHitStop: 0.05,
  swordKnockback: 5.2,
  swordFocusImpulse: 7,
  swordKillEnergyBonus: 3,
  groundEnemyHealth: 6,
  groundEnemySpeed: 3.2,
  groundEnemyRadius: 0.78,
  groundEnemyHeight: 1.8,
  groundAttackRange: 1.85,
  groundAttackWindup: 0.38,
  groundAttackCooldown: 1.2,
} as const

export type BreachCue = 'shot' | 'hit' | 'kill' | 'damage' | 'focus' | 'release' | 'slash' | 'slice'
