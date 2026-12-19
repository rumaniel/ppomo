import { clock } from './labels';
import type { ScreenProps } from './parts';
import { Perch } from './Perch';

export function BreakScreen({ controller, state }: ScreenProps) {
  const over = state.alerting;
  return (
    <main class={over ? 'break over' : 'break'} onClick={over ? controller.skipBreak : undefined}>
      <div class="clock">{clock(state.breakLeftMs!)}</div>
      <div class="status">{over ? '휴식이 끝났어요' : '휴식'}</div>
      <Perch character={state.settings.characterOn ? (over ? 'notice' : 'break') : null} glow={over} />
      <button class="quiet" onClick={controller.skipBreak}>
        {over ? '다음 블록으로' : '건너뛰기'}
      </button>
    </main>
  );
}
