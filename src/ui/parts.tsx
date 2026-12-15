import type { AppState, Controller } from '../controller';
import type { Energy } from '../domain/types';

export interface ScreenProps {
  controller: Controller;
  state: AppState;
}

export function Choices<T extends string>(props: {
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div class="choices">
      {(Object.entries(props.labels) as [T, string][]).map(([value, label]) => (
        <button key={value} aria-pressed={value === props.value} onClick={() => props.onChange(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const LEVELS: Energy[] = [1, 2, 3, 4, 5];

export function EnergyPicker(props: { value: Energy | null; onChange: (value: Energy) => void }) {
  return (
    <div class="field">
      <span class="label">지금 에너지</span>
      <div class="energy">
        {LEVELS.map((level) => (
          <button key={level} aria-pressed={level === props.value} onClick={() => props.onChange(level)}>
            {level}
          </button>
        ))}
      </div>
    </div>
  );
}
