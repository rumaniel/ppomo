import { useState } from 'preact/hooks';
import { MIN } from '../domain/types';
import { Character } from './Character';
import { TASK_LABEL, clock } from './labels';
import type { ScreenProps } from './parts';

export function RunScreen({ controller, state }: ScreenProps) {
  const [asking, setAsking] = useState(false);
  const { session, events } = state.block!;
  const { remainingMs, paused } = state.timer!;
  const interruptions = events.flatMap((e) => (e.type === 'DRIFT' || e.type === 'DISTRACT' ? [e.type] : []));
  const { characterOn } = state.settings;

  return (
    <main class="run">
      <div class={characterOn ? 'top shared' : 'top'}>
        <div class="readout">
          <div class="clock">{clock(remainingMs)}</div>
          <div class="status">{`${TASK_LABEL[session.taskType]} · 끊김 ${interruptions.length}`}</div>
          {!state.awake && <div class="warning">화면이 꺼질 수 있어요</div>}
        </div>
        {characterOn && (
          <Character mode="run" taps={{ count: interruptions.length, last: interruptions.at(-1) ?? null }} />
        )}
      </div>
      <div class="line">
        <div data-testid="time-line" style={{ width: `${(remainingMs / (session.plannedMin * MIN)) * 100}%` }} />
      </div>
      <div class="bottom">
        <div class="big">
          {paused ? (
            <button onClick={controller.unpause}>이어하기</button>
          ) : (
            <>
              <button class="drift" onClick={() => controller.interrupt('DRIFT')}>
                멍해짐
              </button>
              <button class="distract" onClick={() => controller.interrupt('DISTRACT')}>
                딴짓함
              </button>
            </>
          )}
        </div>
        {asking ? (
          <div class="small">
            <span>정말 종료할까요?</span>
            <button onClick={controller.stop}>종료</button>
            <button onClick={() => setAsking(false)}>계속</button>
          </div>
        ) : (
          <div class="small">
            {paused ? (
              <span />
            ) : (
              <button class="quiet" onClick={controller.pause}>
                일시정지
              </button>
            )}
            {state.undo ? <button onClick={controller.undo}>취소</button> : <span />}
            <button class="quiet" onClick={() => setAsking(true)}>
              종료
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
