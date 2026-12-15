import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { browserDevice, type Device } from './device';

class FakeLock extends EventTarget {
  released = false;
  release = vi.fn(async () => {
    this.drop();
  });
  /** What the system does when the page is hidden or the battery is low. */
  drop() {
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

let visibility: DocumentVisibilityState;
let locks: FakeLock[];
let request: ReturnType<typeof vi.fn>;
let device: Device;
let awake: boolean[];

const define = (key: string, value: unknown) =>
  Object.defineProperty(navigator, key, { value, configurable: true });
const settle = () => new Promise((r) => setTimeout(r));

function setVisible(v: boolean) {
  visibility = v ? 'visible' : 'hidden';
  if (!v) for (const lock of locks) lock.drop();
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  locks = [];
  request = vi.fn(async () => {
    const lock = new FakeLock();
    locks.push(lock);
    return lock;
  });
  define('wakeLock', { request });
  device = browserDevice();
  awake = [];
  device.onAwake((held) => awake.push(held));
});

afterEach(() => {
  device.keepAwake(false);
  vi.restoreAllMocks();
  for (const key of ['wakeLock', 'share', 'canShare', 'vibrate', 'storage', 'locks']) define(key, undefined);
});

test('asks for the lock again when the page returns', async () => {
  device.keepAwake(true);
  await settle();
  expect(request).toHaveBeenCalledTimes(1);
  setVisible(false);
  setVisible(true);
  await settle();
  expect(request).toHaveBeenCalledTimes(2);
  expect(awake).toEqual([true, true]);
});

test('does not hold two locks', async () => {
  device.keepAwake(true);
  device.keepAwake(true);
  await settle();
  device.keepAwake(true);
  await settle();
  expect(locks.filter((l) => !l.released)).toHaveLength(1);
});

test('does not ask again after keepAwake(false)', async () => {
  device.keepAwake(true);
  await settle();
  device.keepAwake(false);
  expect(locks[0].release).toHaveBeenCalled();
  setVisible(false);
  setVisible(true);
  await settle();
  expect(request).toHaveBeenCalledTimes(1);
});

test('releases a lock that arrives after keepAwake(false)', async () => {
  device.keepAwake(true);
  device.keepAwake(false);
  await settle();
  expect(locks[0].released).toBe(true);
  expect(awake).toEqual([]);
});

test('reports a refused lock', async () => {
  request.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
  device.keepAwake(true);
  await settle();
  expect(awake).toEqual([false]);
});

test('reports a missing lock', async () => {
  define('wakeLock', undefined);
  device.keepAwake(true);
  await settle();
  expect(awake).toEqual([false]);
});

test('reports a lock the system takes away', async () => {
  device.keepAwake(true);
  await settle();
  locks[0].drop();
  expect(awake).toEqual([true, false]);
});

test('reports visibility changes until unsubscribed', () => {
  const seen: boolean[] = [];
  const stop = device.onVisibility((v) => seen.push(v));
  setVisible(false);
  setVisible(true);
  stop();
  setVisible(false);
  expect(seen).toEqual([false, true]);
  expect(device.visible()).toBe(false);
});

test('maps share outcomes', async () => {
  const files = [new File(['a'], 'a.csv', { type: 'text/csv' })];
  const share = vi.fn(async () => {});
  define('share', share);
  define('canShare', () => true);
  expect(await device.share(files)).toBe('shared');
  expect(share).toHaveBeenCalledWith({ files });
  share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
  expect(await device.share(files)).toBe('cancelled');
  share.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
  expect(await device.share(files)).toBe('failed');
  define('canShare', () => false);
  expect(await device.share(files)).toBe('failed');
  define('canShare', undefined);
  define('share', undefined);
  expect(await device.share(files)).toBe('failed');
});

test('passes vibration through and survives without it', () => {
  const vibrate = vi.fn();
  define('vibrate', vibrate);
  device.vibrate([500, 200, 500]);
  expect(vibrate).toHaveBeenCalledWith([500, 200, 500]);
  define('vibrate', undefined);
  expect(() => device.vibrate(40)).not.toThrow();
});

test('a refused storage request is ignored', async () => {
  define('storage', { persist: vi.fn().mockRejectedValue(new Error('no')) });
  expect(() => device.requestPersist()).not.toThrow();
  await settle();
  define('storage', undefined);
  expect(() => device.requestPersist()).not.toThrow();
});

test('gives the offset ahead of UTC', () => {
  const now = Date.now();
  expect(device.offsetMin(now)).toBe(0 - new Date(now).getTimezoneOffset());
});

test('claiming takes the lock from other windows and reports losing it', async () => {
  let lose!: (e: Error) => void;
  const locks = { request: vi.fn(() => new Promise((_, reject) => (lose = reject))) };
  define('locks', locks);
  const lost = vi.fn();
  device.claim(lost);
  expect(locks.request).toHaveBeenCalledWith('ppomo', { steal: true }, expect.any(Function));
  await settle();
  expect(lost).not.toHaveBeenCalled();
  lose(new DOMException('stolen', 'AbortError'));
  await settle();
  expect(lost).toHaveBeenCalledTimes(1);
});

test('claiming without lock support does nothing', () => {
  define('locks', undefined);
  expect(() => device.claim(() => {})).not.toThrow();
});
