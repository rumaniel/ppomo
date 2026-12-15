import type { ScreenProps } from './parts';

/** The phone only vibrates after a tap, so a reopened block asks for one. */
export function ResumeScreen({ controller }: ScreenProps) {
  return (
    <main class="resume">
      <p>진행 중인 블록이 있어요</p>
      <button class="primary" onClick={controller.resume}>
        이어서 보기
      </button>
    </main>
  );
}
