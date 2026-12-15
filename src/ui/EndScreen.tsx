import { useState } from 'preact/hooks';
import type { Energy } from '../domain/types';
import { EnergyPicker, type ScreenProps } from './parts';

export function EndScreen({ controller }: ScreenProps) {
  const [energy, setEnergy] = useState<Energy | null>(null);
  const [missed, setMissed] = useState(0);

  return (
    <main class="end">
      <EnergyPicker value={energy} onChange={setEnergy} />
      <div class="missed">
        <span>못 누른 멍해짐</span>
        <button aria-label="하나 빼기" onClick={() => setMissed((n) => Math.max(0, n - 1))}>
          −
        </button>
        <span class="count" data-testid="missed">
          {missed}
        </span>
        <button aria-label="하나 더하기" onClick={() => setMissed((n) => n + 1)}>
          +
        </button>
      </div>
      <button class="primary" disabled={energy === null} onClick={() => controller.answer(energy!, missed)}>
        저장
      </button>
    </main>
  );
}
