import type { Place, TaskType } from '../domain/types';

export const TASK_LABEL: Record<TaskType, string> = {
  READ: '읽기',
  WRITE: '쓰기',
  CALC: '계산',
  ENGLISH: '영어',
  CAMERA: '카메라',
  CODE: '코딩',
};

export const PLACE_LABEL: Record<Place, string> = {
  LIBRARY: '도서관',
  HOME: '집',
  CAFE: '카페',
};

/** Remaining time as MM:SS, rounded up so 00:00 means it is over. */
export function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
