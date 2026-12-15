import { useEffect, useState } from 'preact/hooks';
import type { ShareResult } from '../device';
import { formatLocal, type OffsetOf } from '../domain/csv';
import type { Block, EventType } from '../domain/types';
import { PLACE_LABEL, TASK_LABEL } from './labels';
import type { ScreenProps } from './parts';

const SHARE_MESSAGE: Record<ShareResult, string | null> = {
  shared: '보낸 곳에 파일 두 개가 있는지 확인해 주세요.',
  cancelled: null,
  failed: '공유하지 못했어요. 아래에서 하나씩 내려받아 주세요.',
};

function Row({ block, offsetOf, onDelete }: { block: Block; offsetOf: OffsetOf; onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  const { startedAt, taskType, place, plannedMin, status } = block.session;
  const iso = formatLocal(startedAt, offsetOf(startedAt));
  const count = (type: EventType) => block.events.filter((e) => e.type === type).length;
  return (
    <li>
      <span class="when">{`${iso.slice(5, 10).replace('-', '/')} ${iso.slice(11, 16)}`}</span>
      <span>{`${TASK_LABEL[taskType]} · ${PLACE_LABEL[place]} · ${plannedMin}분 · ${status === 'COMPLETED' ? '완료' : '중단'}`}</span>
      <span class="label">{`멍해짐 ${count('DRIFT')} · 딴짓함 ${count('DISTRACT')}`}</span>
      {asking ? (
        <div class="small confirm">
          <span>지울까요? 되돌릴 수 없어요</span>
          <button onClick={onDelete}>지우기</button>
          <button onClick={() => setAsking(false)}>취소</button>
        </div>
      ) : (
        <button class="quiet delete" onClick={() => setAsking(true)}>
          삭제
        </button>
      )}
    </li>
  );
}

export function RecordsScreen({ controller, state }: ScreenProps) {
  const [message, setMessage] = useState<string | null>(null);
  const empty = state.blocks.length === 0;

  // The phone's back button should close this screen, not the app.
  useEffect(() => {
    history.pushState(null, '');
    addEventListener('popstate', controller.closeRecords);
    return () => removeEventListener('popstate', controller.closeRecords);
  }, [controller]);

  return (
    <main class="records">
      <header>
        <h1>기록</h1>
        <button class="quiet" onClick={() => history.back()}>
          닫기
        </button>
      </header>
      {empty ? (
        <p class="label">아직 기록이 없어요</p>
      ) : (
        <ul>
          {state.blocks.map((block) => (
            <Row
              key={block.session.id}
              block={block}
              offsetOf={controller.offsetOf}
              onDelete={() => controller.deleteBlock(block.session.id)}
            />
          ))}
        </ul>
      )}
      <section class="export">
        {message && <p role="status">{message}</p>}
        <button
          class="primary"
          disabled={empty}
          onClick={async () => setMessage(SHARE_MESSAGE[await controller.exportBoth()])}
        >
          CSV 내보내기
        </button>
        <div class="small">
          <button disabled={empty} onClick={() => controller.download('sessions')}>
            블록 파일 받기
          </button>
          <button disabled={empty} onClick={() => controller.download('events')}>
            끊김 파일 받기
          </button>
        </div>
        <button class="quiet" onClick={controller.toggleCharacter}>
          {state.settings.characterOn ? '캐릭터 숨기기' : '캐릭터 보이기'}
        </button>
      </section>
    </main>
  );
}
