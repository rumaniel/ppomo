import { Character } from './Character';
import { clock } from './labels';
import type { ScreenProps } from './parts';

export function BreakScreen({ controller, state }: ScreenProps) {
  return (
    <main class="break">
      <div class="clock">{clock(state.breakLeftMs!)}</div>
      <div class="status">휴식</div>
      {state.settings.characterOn && (
        <>
          <Character mode="break" />
          <div class="ledge" />
        </>
      )}
      <button class="quiet" onClick={controller.skipBreak}>
        건너뛰기
      </button>
    </main>
  );
}
