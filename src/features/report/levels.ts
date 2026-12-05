// Deterministic XP → level derivation for the technician header and report.
//
// XP is awarded by the engine only on a successful handover (docs/DOMAIN.md: "XP once
// on successful delivery"; reducer `deliver` guards with completedIds so a repeat
// delivery cannot change the ledger). This module adds no reward of its own: it is a
// pure, side-effect-free projection of an already-earned XP total into a level and the
// progress toward the next one. The same XP always yields the same level.
//
// A delivered job awards its 0–100 score as XP. Levels use a flat 100-XP band so each
// fully-scored job is roughly one level; the band is a presentation choice, not a game
// rule, and nothing in the engine depends on it.

export const XP_PER_LEVEL = 100;

export type LevelProgress = {
  level: number;
  xpIntoLevel: number;
  xpForLevel: number;
  xpToNext: number;
};

// Guards against a non-integer or negative input (e.g. a recovered save that somehow
// passed validation): clamps to a safe floor rather than producing NaN in the header.
export function levelForXp(xp: number): LevelProgress {
  const safeXp = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const xpIntoLevel = safeXp % XP_PER_LEVEL;
  return {
    level,
    xpIntoLevel,
    xpForLevel: XP_PER_LEVEL,
    xpToNext: XP_PER_LEVEL - xpIntoLevel,
  };
}
