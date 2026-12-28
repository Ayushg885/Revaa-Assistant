// At most two recent complete utterances; never replay old voice commands.
export class UtteranceQueue {
  constructor({ limit = 2, maxAgeMs = 3000 } = {}) { this.limit = limit; this.maxAgeMs = maxAgeMs; this.items = []; }
  clear() { this.items = []; }
  push(item) { const dropped = this.items.length >= this.limit; if (dropped) this.items.shift(); this.items.push(item); return dropped; }
  take(now, token, tabId, epoch) {
    while (this.items.length) {
      const item = this.items.shift();
      if (now - item.at <= this.maxAgeMs && item.token === token && item.tabId === tabId && item.epoch === epoch) return item;
    }
    return null;
  }
}
