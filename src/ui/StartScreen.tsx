import { useState } from 'preact/hooks';
import type { Energy } from '../domain/types';
import { PLACE_LABEL, TASK_LABEL } from './labels';
import { Choices, EnergyPicker, type ScreenProps } from './parts';

export function StartScreen({ controller, state }: ScreenProps) {
  const [energy, setEnergy] = useState<Energy | null>(null);
  const { lastTask, lastPlace, plannedMin } = state.settings;

  return (
    <main class="start">
      <section class="what">
        <span class="label">무엇을 할까요?</span>
        <Choices labels={TASK_LABEL} value={lastTask} onChange={controller.setTask} />
        <span class="label">장소</span>
        <Choices labels={PLACE_LABEL} value={lastPlace} onChange={controller.setPlace} />
      </section>
      <section class="how">
        <div class="length">
          <button aria-label="5분 줄이기" onClick={() => controller.changeLength(-5)}>
            −
          </button>
          <span class="minutes">{`${plannedMin[lastTask]}분`}</span>
          <button aria-label="5분 늘리기" onClick={() => controller.changeLength(5)}>
            +
          </button>
        </div>
        <div class="goal">끊김 없이 마치기</div>
        <EnergyPicker
          value={energy}
          onChange={(value) => {
            controller.touch();
            setEnergy(value);
          }}
        />
        <button class="primary" disabled={energy === null} onClick={() => void controller.start(energy!)}>
          시작
        </button>
        <footer>
          <span class="label">진동 모드인지 확인하세요</span>
          <button class="quiet" onClick={controller.openRecords}>
            기록
          </button>
        </footer>
      </section>
    </main>
  );
}
