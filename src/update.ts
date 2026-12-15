import type { registerSW } from 'virtual:pwa-register';
import type { AppState, Controller } from './controller';

/** A reload must not interrupt a block, drop a choice, or lose an unsaved change. */
export function canApplyUpdate(s: Pick<AppState, 'screen' | 'touched' | 'error'>): boolean {
  return s.screen === 'start' && !s.touched && s.error === null;
}

/** Returns a function to call when a new version is ready. It is applied at the first quiet moment. */
export function updateWhenIdle(controller: Controller, apply: () => void): () => void {
  let ready = false;
  let applying = false;

  async function check() {
    if (!ready || applying || !canApplyUpdate(controller.state())) return;
    applying = true;
    await controller.idle();
    if (canApplyUpdate(controller.state())) apply();
    else applying = false;
  }

  controller.subscribe(() => void check());
  return () => {
    ready = true;
    void check();
  };
}

/**
 * A new version takes over every open window at once, whichever one asked for
 * it, so each window also decides for itself when to reload.
 */
export function connectUpdates(controller: Controller, register: typeof registerSW, reload: () => void) {
  const applyUpdate = register({
    immediate: true,
    onNeedRefresh: updateWhenIdle(controller, () => void applyUpdate(true)),
    onNeedReload: updateWhenIdle(controller, reload),
  });
}
