import { decide } from '../engine/bot';

self.onmessage = (e: MessageEvent) => {
  const { view, side, level, seed } = e.data;
  const { intents, raise, retreat } = decide(view, side, level, seed);
  self.postMessage({ intents, raise, retreat });
};
