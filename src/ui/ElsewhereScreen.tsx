import type { ScreenProps } from './parts';

export function ElsewhereScreen({ controller }: ScreenProps) {
  return (
    <main class="resume">
      <p>다른 창에서 열려 있어요</p>
      <button class="primary" onClick={() => void controller.init()}>
        여기서 열기
      </button>
    </main>
  );
}
