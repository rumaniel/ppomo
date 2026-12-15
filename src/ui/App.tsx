import { useLayoutEffect, useState } from 'preact/hooks';
import type { Controller } from '../controller';
import { BreakScreen } from './BreakScreen';
import { ElsewhereScreen } from './ElsewhereScreen';
import { EndScreen } from './EndScreen';
import type { ScreenProps } from './parts';
import { RecordsScreen } from './RecordsScreen';
import { ResumeScreen } from './ResumeScreen';
import { RunScreen } from './RunScreen';
import { StartScreen } from './StartScreen';

function Current(props: ScreenProps) {
  switch (props.state.screen) {
    case 'elsewhere':
      return <ElsewhereScreen {...props} />;
    case 'start':
      return <StartScreen {...props} />;
    case 'resume':
      return <ResumeScreen {...props} />;
    case 'run':
      return <RunScreen {...props} />;
    case 'end':
      return <EndScreen {...props} />;
    case 'break':
      return <BreakScreen {...props} />;
    case 'records':
      return <RecordsScreen {...props} />;
    default:
      return null;
  }
}

export function App({ controller }: { controller: Controller }) {
  const [state, setState] = useState(controller.state());
  useLayoutEffect(() => {
    setState(controller.state());
    return controller.subscribe(() => setState(controller.state()));
  }, [controller]);

  return (
    <>
      {state.error && (
        <div class="error" role="alert">
          <span>저장하지 못했어요</span>
          <button onClick={state.error.retry}>다시 시도</button>
        </div>
      )}
      <Current controller={controller} state={state} />
    </>
  );
}
