import { Character } from './Character';
import type { CharacterMode } from '../domain/character';

/** The line the character sits on. It glows when the time is up, with or without the character. */
export function Perch(props: { character: CharacterMode | null; glow: boolean }) {
  return (
    <div class="perch">
      {props.character && <Character mode={props.character} />}
      <div class={props.glow ? 'ledge glow' : 'ledge'} data-testid="ledge" />
    </div>
  );
}
