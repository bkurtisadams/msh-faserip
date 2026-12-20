// Foundry v14 sends combatRound/combatTurn before persistence on the caller.
// Only suppress core's competing delta here. Do all work after updateCombat.
import { TURN_SECONDS } from "../recovery-timing.js";

const scope = "msh-faserip";
const queues = new WeakMap();
const cttTimes = new WeakMap();

function clockMode() {
  const setting = game.settings.get(scope, "ctt.syncMode");
  if (setting !== "off" && game.modules.get("calendar-time-tracker")?.active) {
    return setting === "turn" && !game.settings.get(scope, "useRawTurnPhases") ? "turn" : "round";
  }
  return game.settings.get(scope, "combatSyncEnabled") ? "local" : "off";
}

export function suppressCoreDelta(combat, changed, options) {
  if (options?.worldTime && clockMode() !== "off") options.worldTime.delta = 0;
}

export function isClockGM() {
  return game.user.isGM && (game.users?.activeGM?.id ?? game.user.id) === game.user.id;
}

export async function tickCriticalActors(actors, now, poison, dying) {
  const seen = new Set();
  for (const actor of actors) {
    const key = actor?.uuid ?? actor?.id;
    if (!actor || seen.has(key)) continue;
    seen.add(key);
    try {
      // Poison writes the rank-loss stamp that Dying checks at this exact time.
      if (actor.effects.some(e => !e.disabled && e.flags?.[scope]?.ongoingId === "poison"))
        await poison(actor, { effectiveWorldTime: now });
      if (actor.effects.some(e => !e.disabled && (e.flags?.[scope]?.ongoingId === "dying"
        || e.flags?.[scope]?.isDying || e.statuses?.has?.("dying"))))
        await dying(actor, { effectiveWorldTime: now });
    } catch (error) {
      console.error("[FASERIP] Critical effect failed", key, error);
    }
  }
}

// Capture the event before awaiting anything. A second update can already be
// changing the live Combat document when the first actor update finishes.
export function committedClock(combat, changed, options, advanceCTT, tick) {
  if (!isClockGM()) return Promise.resolve(false);
  const round = Number(changed.round ?? combat.round);
  const roundChange = "round" in changed;
  const previous = Number(combat.previous?.round ?? round - 1);
  const cursor = "turn" in changed && changed.turn != null && !options?.mshNoTimeAdvance;
  const mode = clockMode();
  const actors = Array.from(combat.combatants, c => c.actor);
  const prior = queues.get(combat) ?? Promise.resolve();
  const run = prior.catch(() => {}).then(async () => {
    if (!isClockGM() || options?.direction < 0) return false;
    if (!roundChange) {
      if (round > 0 && cursor && mode === "turn") await advanceCTT(1);
      return false;
    }
    // Round 1 is the start, not an elapsed turn. A rewind never refunds time.
    const last = Math.max(1, previous, Number(combat.getFlag(scope, "elapsedThroughRound") ?? 0));
    if (!Number.isInteger(round) || round <= last) return false;
    for (let index = last + 1; index <= round; index++) {
      const start = game.time.worldTime;
      let now = start;
      if (mode === "local") {
        cttTimes.delete(combat);
        await game.time.advance(TURN_SECONDS);
        now = game.time.worldTime;
      } else if (mode === "round" || (mode === "turn" && !options?.mshNoTimeAdvance)) {
        // CTT may publish its worldTime update after advanceTime returns.
        if (await advanceCTT(1)) {
          const priorTime = Math.max(start, cttTimes.get(combat) ?? start);
          now = Math.max(game.time.worldTime, priorTime + TURN_SECONDS);
          cttTimes.set(combat, now);
        }
      }
      await combat.setFlag(scope, "elapsedThroughRound", index);
      await tick(actors, now);
      Hooks.callAll("msh-faserip.timeUpdated");
    }
    return true;
  });
  queues.set(combat, run);
  return run;
}
