/**
 * One shared "did the player or its <video> change?" watcher.
 *
 * The speed menu, the queue and the quality setting each used to observe the
 * whole document and run two selector searches for every node the frontend
 * added or removed. YouTube TV recycles dozens of nodes on every D-pad step,
 * so scrolling paid for all three. One observer now collects a burst of
 * changes and asks the listeners once; each compares the element it holds.
 */

const DELAY_MS = 100;
const watchers = new WeakMap();

/**
 * @param {Document} d
 * @param {() => void} listener called at most once per DELAY_MS after changes
 * @returns {() => void} stop listening
 */
export function watchMediaTree(d, listener) {
  if (!d || !d.body || typeof MutationObserver === 'undefined') return () => {};
  let watcher = watchers.get(d.body);
  if (!watcher) {
    const listeners = new Set();
    let timer = null;
    const observer = new MutationObserver(() => {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        for (const notify of [...listeners]) {
          try { notify(); } catch (error) { console.warn('[YTArk] A player listener failed:', error); }
        }
      }, DELAY_MS);
    });
    watcher = {
      listeners,
      close() { observer.disconnect(); if (timer !== null) clearTimeout(timer); timer = null; },
    };
    watchers.set(d.body, watcher);
    observer.observe(d.body, { childList: true, subtree: true });
  }
  watcher.listeners.add(listener);
  const body = d.body;
  return () => {
    watcher.listeners.delete(listener);
    if (watcher.listeners.size === 0 && watchers.get(body) === watcher) {
      watcher.close();
      watchers.delete(body);
    }
  };
}
