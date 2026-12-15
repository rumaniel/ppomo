import { useState } from 'preact/hooks';
import { needsBackup } from '../controller';
import { suggest } from '../domain/suggest';
import type { Energy } from '../domain/types';
import { Character } from './Character';
import { PLACE_LABEL, TASK_LABEL } from './labels';
import { Choices, EnergyPicker, type ScreenProps } from './parts';

function Goal({ controller, state }: ScreenProps) {
  const { lastTask, plannedMin, keptAt } = state.settings;
  const sameTask = state.blocks.filter((b) => b.session.taskType === lastTask);
  const suggestion = suggest(sameTask, plannedMin[lastTask], keptAt[lastTask]);

  if (!suggestion) return <div class="goal">끊김 없이 마치기</div>;
  if (suggestion.kind === 'STEADY') {
    return (
      <div class="suggestion">
        <span>잘 이어가고 있어요</span>
        <button onClick={controller.keepLength}>확인</button>
      </div>
    );
  }
  const up = suggestion.kind === 'UP';
  return (
    <div class="suggestion">
      <span>
        {up
          ? `10번 중 ${suggestion.clean}번 해냈어요. ${suggestion.to}분으로 늘려 볼까요?`
          : `조금 짧게 해 볼까요? ${suggestion.to}분`}
      </span>
      <button onClick={() => controller.changeLength(up ? 5 : -5)}>{up ? '늘리기' : '줄이기'}</button>
      <button onClick={controller.keepLength}>유지</button>
    </div>
  );
}

export function StartScreen({ controller, state }: ScreenProps) {
  const [energy, setEnergy] = useState<Energy | null>(null);
  const { lastTask, lastPlace, plannedMin, characterOn } = state.settings;

  return (
    <main class="start">
      <section class="what">
        <div class="heading">
          <span class="label">무엇을 할까요?</span>
          {characterOn && <Character mode="idle" />}
        </div>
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
        <Goal controller={controller} state={state} />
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
        {needsBackup(state.settings, state.blocks, controller.now()) && (
          <div class="backup">7일 넘게 내보내지 않은 기록이 있어요</div>
        )}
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
