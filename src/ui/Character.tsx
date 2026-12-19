import { useEffect, useRef, useState } from 'preact/hooks';
import sheet from '../assets/character.webp';
import { HOP, LOOK, SEQ, SHEET, cellPosition, type CharacterMode, type Frame } from '../domain/character';

interface Props {
  mode: CharacterMode;
  taps?: { count: number; last: 'DRIFT' | 'DISTRACT' | null };
}

/** Decoration only: nothing here touches the timer or the records. */
export function Character({ mode, taps }: Props) {
  const [[cell, , lift], setFrame] = useState(SEQ[mode][0]);
  const play = useRef<(frames: Frame[]) => void>(() => {});

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setTimeout>;
    let frames = SEQ[mode];
    let next = 0;
    const step = () => {
      if (next === frames.length) {
        frames = SEQ[mode];
        next = 0;
      }
      const frame = frames[next++];
      setFrame(frame);
      timer = setTimeout(step, frame[1]);
    };
    play.current = (reaction) => {
      clearTimeout(timer);
      frames = reaction;
      next = 0;
      step();
    };
    step();
    return () => {
      clearTimeout(timer);
      play.current = () => {};
    };
  }, [mode]);

  const count = taps?.count ?? 0;
  const seen = useRef(count);
  useEffect(() => {
    if (count > seen.current && taps?.last) play.current(LOOK[taps.last]);
    seen.current = count;
  }, [count]);

  const { x, y } = cellPosition(cell);
  return (
    <div
      class={`character ${mode}`}
      data-testid="character"
      data-cell={cell}
      aria-hidden="true"
      onClick={mode === 'run' ? undefined : () => play.current(HOP)}
      style={{
        transform: lift ? `translateY(-${lift}%)` : undefined,
        aspectRatio: `${SHEET.cellW} / ${SHEET.cellH}`,
        backgroundImage: `url(${sheet})`,
        backgroundPosition: `${x}% ${y}%`,
        backgroundSize: `${SHEET.cols * 100}% ${SHEET.rows * 100}%`,
      }}
    />
  );
}
