import { GRAND_SLAM_AREAS, valueToRank } from "../../rules/rules-reference.js";

/** Numeric Strength uses the same rank boundaries as the actor sheet. */
export function getGrandSlamDistance(strengthValue) {
  return GRAND_SLAM_AREAS[valueToRank(strengthValue)];
}

/**
 * Resolve Slam effect via Endurance FEAT
 * Target rolls Endurance FEAT on Universal Table to determine slam outcome
 * 
 * @param {Object} options - Slam resolution options
 * @param {string} options.targetEnduranceRank - Target's Endurance rank name
 * @param {number} options.targetEnduranceValue - Target's Endurance rank value
 * @param {number} options.attackerStrength - Attacker's Strength value (for Grand Slam distance)
 * @param {number} options.penetratingDamage - Damage that got through armor
 * @param {number} [options.roll] - Optional pre-rolled d100 value (for testing/manual mode)
 * @returns {Object} Slam resolution results
 *   - canApply: boolean - Whether effect can apply
 *   - effect: string - "No Slam" | "Stagger" | "1 Area" | "Grand Slam"
 *   - roll: number - The d100 roll
 *   - colorResult: string - "white" | "green" | "yellow" | "red"
 *   - knockbackDistance: number - Distance in areas
 *   - description: string - Human-readable description
 */
export function resolveSlamFeat(options) {
  const {
    targetEnduranceRank = "Typical",
    targetEnduranceValue = 6,
    attackerStrength = 0,
    penetratingDamage = 0,
    roll = null
  } = options;

  // Check if effect can apply (must deal damage per FASERIP rules)
  // Note: Martial Arts A/D bypass this - handle in action logic or manual mode
  if (penetratingDamage <= 0) {
    return {
      canApply: false,
      reason: "No penetrating damage - effect does not apply",
      effect: "No Slam",
      knockbackDistance: 0
    };
  }

  // Roll or use provided roll
  const diceRoll = roll ?? Math.ceil(Math.random() * 100);
  
  // Lookup result on Universal Table
  const colorResult = game.msh?.rollUniversalTable(targetEnduranceRank, diceRoll) || 'white';

  let effect;
  let knockbackDistance = 0;
  let description = "";

  switch (colorResult.toLowerCase()) {
    case 'white':
      effect = 'Grand Slam';
      knockbackDistance = getGrandSlamDistance(attackerStrength);
      description = `Target is knocked away ${knockbackDistance} areas (attacker's strength as ground speed).`;
      break;
    case 'green':
      effect = '1 Area';
      knockbackDistance = 1;
      description = 'Target is knocked 1 area away.';
      break;
    case 'yellow':
      effect = 'Stagger';
      description = 'Target is knocked back a step or two, no longer adjacent to attacker.';
      break;
    case 'red':
      effect = 'No Slam';
      description = 'Target is not affected by the slam. Takes damage as for a normal hit.';
      break;
  }

  return {
    canApply: true,
    effect,
    roll: diceRoll,
    colorResult,
    knockbackDistance,
    description
  };
}

/**
 * Resolve Stun effect via Endurance FEAT
 * Target rolls Endurance FEAT on Universal Table to determine stun outcome
 * 
 * @param {Object} options - Stun resolution options
 * @param {string} options.targetEnduranceRank - Target's Endurance rank name
 * @param {number} options.targetEnduranceValue - Target's Endurance rank value
 * @param {number} options.penetratingDamage - Damage that got through armor
 * @param {number} [options.roll] - Optional pre-rolled d100 value (for testing/manual mode)
 * @returns {Object} Stun resolution results
 *   - canApply: boolean - Whether effect can apply
 *   - effect: string - "1-10 rounds" | "1 round" | "No effect"
 *   - roll: number - The d100 roll
 *   - colorResult: string - "white" | "green" | "yellow" | "red"
 *   - stunDuration: number - Duration in rounds (0 = no effect)
 *   - description: string - Human-readable description
 */
export function resolveStunFeat(options) {
  const {
    targetEnduranceRank = "Typical",
    targetEnduranceValue = 6,
    penetratingDamage = 0,
    roll = null
  } = options;

  // Check if effect can apply (must deal damage per FASERIP rules)
  // Note: Martial Arts A/D bypass this - handle in action logic or manual mode
  if (penetratingDamage <= 0) {
    return {
      canApply: false,
      reason: "No penetrating damage - effect does not apply",
      effect: "No effect",
      stunDuration: 0
    };
  }

  // Roll or use provided roll
  const diceRoll = roll ?? Math.ceil(Math.random() * 100);
  
  // Lookup result on Universal Table
  const colorResult = game.msh?.rollUniversalTable(targetEnduranceRank, diceRoll) || 'white';

  let effect;
  let stunDuration = 0;
  let description = "";

  switch (colorResult.toLowerCase()) {
    case 'white':
      effect = '1-10 rounds';
      stunDuration = Math.ceil(Math.random() * 10); // Roll 1d10
      description = `Knocked out for ${stunDuration} rounds. May take no actions.`;
      break;
    case 'green':
      effect = '1 round';
      stunDuration = 1;
      description = 'Knocked down for 1 round. May take no action next round.';
      break;
    case 'yellow':
    case 'red':
      effect = 'No effect';
      stunDuration = 0;
      description = 'Not affected by the stun result.';
      break;
  }

  return {
    canApply: true,
    effect,
    roll: diceRoll,
    colorResult,
    stunDuration,
    description
  };
}
