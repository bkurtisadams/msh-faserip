// Compatibility for macros that used the indexed, Shift-0 through Shift-Z API.
// Use the shared rank list instead of importing missing universal-table exports.
import { RANKS_ORDERED, rankIndex } from "../../rules/rules-reference.js";

const maxIndex = rankIndex("Shift-Z");

export function clampRankIndex(idx) {
  return Math.max(0, Math.min(maxIndex, Math.trunc(Number(idx) || 0)));
}

export function applyColumnShifts(baseRank, totalCS = 0) {
  const base = typeof baseRank === "number" ? baseRank : rankIndex(baseRank);
  const shift = Math.trunc(Number(totalCS) || 0);
  const index = clampRankIndex(base + shift);
  return { index, name: RANKS_ORDERED[index], totalCS: shift };
}
