export type ShareResult = 'shared' | 'cancelled' | 'failed';

/** Everything the app needs from the phone, so the rest can be tested without one. */
export interface Device {
  now(): number;
  /** Minutes ahead of UTC at a given moment: 540 in Korea. */
  offsetMin(ms: number): number;
  visible(): boolean;
  onVisibility(cb: (visible: boolean) => void): () => void;
  /** While on, asks again by itself whenever the page returns to the screen. */
  keepAwake(on: boolean): void;
  onAwake(cb: (held: boolean) => void): () => void;
  vibrate(pattern: number | number[]): void;
  share(files: File[]): Promise<ShareResult>;
  download(file: File): void;
  requestPersist(): void;
  /** Makes this the only live window until another one claims it. */
  claim(onLost: () => void): void;
}

export function browserDevice(): Device {
  const awakeListeners = new Set<(held: boolean) => void>();
  const tellAwake = (held: boolean) => awakeListeners.forEach((cb) => cb(held));
  const visible = () => document.visibilityState === 'visible';

  let wanted = false;
  let asking = false;
  let lock: WakeLockSentinel | null = null;

  async function ask() {
    if (!wanted || asking || lock || !visible()) return;
    asking = true;
    try {
      const got = await navigator.wakeLock.request('screen');
      if (!wanted) {
        void got.release();
        return;
      }
      lock = got;
      got.addEventListener('release', () => {
        if (lock === got) lock = null;
        if (wanted && visible()) tellAwake(false);
      });
      tellAwake(true);
    } catch {
      if (wanted) tellAwake(false);
    } finally {
      asking = false;
    }
  }

  document.addEventListener('visibilitychange', () => void ask());

  return {
    now: () => Date.now(),
    offsetMin: (ms) => 0 - new Date(ms).getTimezoneOffset(),
    visible,

    onVisibility(cb) {
      const listener = () => cb(visible());
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },

    keepAwake(on) {
      wanted = on;
      if (on) {
        void ask();
      } else {
        const held = lock;
        lock = null;
        void held?.release();
      }
    },

    onAwake(cb) {
      awakeListeners.add(cb);
      return () => awakeListeners.delete(cb);
    },

    vibrate(pattern) {
      navigator.vibrate?.(pattern);
    },

    async share(files) {
      if (!navigator.canShare?.({ files })) return 'failed';
      try {
        await navigator.share({ files });
        return 'shared';
      } catch (e) {
        return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
      }
    },

    download(file) {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },

    requestPersist() {
      navigator.storage?.persist?.().catch(() => {});
    },

    claim(onLost) {
      // Held until this window closes or another one steals it.
      navigator.locks?.request('ppomo', { steal: true }, () => new Promise(() => {})).catch(onLost);
    },
  };
}
