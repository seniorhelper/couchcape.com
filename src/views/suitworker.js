// Paints suit atlases off the main thread. In: { id, S, size }. Out: { id, r } (see paintSuitPixels) or { id, err }.
import { paintSuitPixels } from './suitpaint.js';
self.onmessage = (e) => {
  const { id, S, size } = e.data;
  try { const r = paintSuitPixels(S, size); self.postMessage({ id, r }, [r.map.buffer, r.normalMap.buffer, r.ormMap.buffer]); } catch (err) { self.postMessage({ id, err: String(err) }); }
};
