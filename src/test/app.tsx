import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { createController, type Controller } from '../controller';
import { openStore, type Store } from '../store';
import { App } from '../ui/App';
import { T0, m } from './blocks';
import { fakeDevice, type FakeDevice } from './fakeDevice';

let n = 0;

/** The whole app on a fake phone. */
export class TestApp {
  readonly name = `app-${++n}`;
  device!: FakeDevice;
  controller!: Controller;

  static async open(openWith?: (name: string) => Promise<Store>): Promise<TestApp> {
    const app = new TestApp();
    await app.reopen(T0, openWith);
    return app;
  }

  async reopen(at: number, openWith: (name: string) => Promise<Store> = openStore) {
    await this.controller?.idle();
    cleanup();
    this.device = fakeDevice(at);
    this.controller = createController(() => openWith(this.name), this.device);
    render(<App controller={this.controller} />);
    await act(() => this.controller.init());
    await this.settle();
  }

  async settle() {
    await act(() => this.controller.idle());
  }

  async tap(name: string | RegExp) {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
    // Starting a block also waits for storage.
    await act(() => new Promise((r) => setTimeout(r, 5)));
    await this.settle();
  }

  /** Moves the clock to the given minute and lets the app notice. */
  async at(minute: number) {
    this.device.set(m(minute));
    await act(async () => this.controller.tick());
    await this.settle();
  }

  /** Starts a block with energy 3. */
  async start() {
    await this.tap('3');
    await this.tap('시작');
  }
}

export const button = (name: string | RegExp) => screen.queryByRole('button', { name }) as HTMLButtonElement | null;
export const text = (t: string | RegExp) => screen.queryByText(t);
