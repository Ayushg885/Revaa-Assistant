// Reject empty, invalid and near-silent PCM before asking the decoder for words.
export function hasAudibleSignal(audio) {
  if (!(audio instanceof Float32Array) || audio.length < 1600) return false;
  let active = 0;
  for (let i = 0; i < audio.length; i += 320) {
    const end = Math.min(audio.length, i + 320), count = end - i;
    let sum = 0, squares = 0;
    for (let j = i; j < end; j++) {
      const x = audio[j]; if (!Number.isFinite(x)) return false;
      sum += x; squares += x * x;
    }
    // DC offsets are not audible speech.
    const variance = Math.max(0, squares / count - (sum / count) ** 2);
    if (variance >= 0.000009) active += count;
  }
  // Match the segmenter's 80 ms minimum instead of discarding short words
  // after they have already passed its voice-duration check.
  return active >= 1280;
}
export function tokenProbability(logits, tokenId) {
  if (!logits || tokenId >= logits.length) return 0;
  let max = -Infinity;
  for (const x of logits) if (x > max) max = x;
  let total = 0;
  for (const x of logits) total += Math.exp(x - max);
  return total > 0 ? Math.exp(logits[tokenId] - max) / total : 0;
}
