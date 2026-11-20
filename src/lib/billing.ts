/** Pure billing/entitlement rules shared by server functions and UI. Unit-tested. */

export type CostTable = Record<string, number>;

/** Video credit cost: smallest tier covering the duration; beyond 25s add `video_extra_10s` per started 10s. */
export function videoCost(seconds: number, costs: CostTable): number {
  const s = Math.max(1, Math.ceil(seconds));
  if (s <= 5) return costs["video_5"] ?? 30;
  if (s <= 10) return costs["video_10"] ?? 50;
  if (s <= 15) return costs["video_15"] ?? 70;
  if (s <= 25) return costs["video_25"] ?? 120;
  const extraBlocks = Math.ceil((s - 25) / 10);
  return (costs["video_25"] ?? 120) + extraBlocks * (costs["video_extra_10s"] ?? 50);
}

/** Owners have no duration cap (null); everyone else is capped by their plan. */
export function maxVideoSeconds(isOwner: boolean, planMax: number | null | undefined): number | null {
  if (isOwner) return null;
  return planMax ?? 5;
}

export function assertDurationAllowed(seconds: number, isOwner: boolean, planMax: number | null | undefined) {
  const max = maxVideoSeconds(isOwner, planMax);
  if (!Number.isFinite(seconds) || seconds < 1) throw new Error("Choose a duration of at least 1 second.");
  if (max !== null && seconds > max) {
    throw new Error(`Your plan allows videos up to ${max} seconds. Upgrade your plan for longer videos.`);
  }
}

/** Owners are never charged. */
export function chargeFor(isOwner: boolean, cost: number): number {
  return isOwner ? 0 : Math.max(0, Math.round(cost));
}

/**
 * Split a requested duration into provider clips no longer than `maxClip` seconds.
 * Veo models only accept 4/6/8 second clips, so each clip is rounded up to a valid length.
 */
export function planClips(totalSeconds: number, maxClip: number, allowed?: number[]): number[] {
  const total = Math.max(1, Math.ceil(totalSeconds));
  const clips: number[] = [];
  let remaining = total;
  while (remaining > 0) {
    let len = Math.min(maxClip, remaining);
    if (allowed && allowed.length) {
      const fit = allowed.filter((a) => a >= len).sort((a, b) => a - b)[0];
      len = fit ?? Math.max(...allowed);
    } else {
      len = Math.max(2, len);
    }
    clips.push(len);
    remaining -= len;
  }
  return clips;
}
