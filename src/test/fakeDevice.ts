import type { Device, ShareResult } from '../device';

export interface FakeDevice extends Device {
  set(ms: number): void;
  setVisible(v: boolean): void;
  setAwake(held: boolean): void;
  /** Another window takes over. */
  takeOver(): void;
  vibrations: (number | number[])[];
  awakeOn: boolean;
  shareResult: ShareResult;
  shared: File[][];
  downloaded: File[];
}

export function fakeDevice(startMs: number): FakeDevice {
  let now = startMs;
  let visible = true;
  let onLost: (() => void) | null = null;
  const onVisible = new Set<(v: boolean) => void>();
  const onAwake = new Set<(held: boolean) => void>();
  const subscribe = <T>(set: Set<T>, cb: T) => {
    set.add(cb);
    return () => set.delete(cb);
  };

  const device: FakeDevice = {
    vibrations: [],
    awakeOn: false,
    shareResult: 'shared',
    shared: [],
    downloaded: [],

    set: (ms) => void (now = ms),
    setVisible(v) {
      visible = v;
      onVisible.forEach((cb) => cb(v));
    },
    setAwake: (held) => onAwake.forEach((cb) => cb(held)),
    takeOver() {
      onLost?.();
      onLost = null;
    },

    now: () => now,
    offsetMin: () => 540,
    visible: () => visible,
    onVisibility: (cb) => subscribe(onVisible, cb),
    keepAwake: (on) => void (device.awakeOn = on),
    onAwake: (cb) => subscribe(onAwake, cb),
    vibrate: (pattern) => void device.vibrations.push(pattern),
    async share(files) {
      device.shared.push(files);
      return device.shareResult;
    },
    download: (file) => void device.downloaded.push(file),
    requestPersist() {},
    claim: (cb) => void (onLost = cb),
  };
  return device;
}
