export const MIN = 60_000;

export type TaskType = 'READ' | 'WRITE' | 'CALC' | 'ENGLISH' | 'CAMERA' | 'CODE';
export type Place = 'LIBRARY' | 'HOME' | 'CAFE';
export type Status = 'RUNNING' | 'COMPLETED' | 'STOPPED';
export type EventType = 'DRIFT' | 'DISTRACT' | 'PAUSE' | 'RESUME' | 'LEAVE' | 'RETURN';
export type Energy = 1 | 2 | 3 | 4 | 5;

export interface Session {
  id: string;
  startedAt: number;
  endedAt: number | null;
  plannedMin: number;
  taskType: TaskType;
  place: Place;
  status: Status;
  energyBefore: Energy;
  energyAfter: Energy | null;
  /** The end was handled on screen. Always false while the block is running. */
  endObserved: boolean;
  answeredAt: number | null;
}

export interface BlockEvent {
  id: string;
  sessionId: string;
  /** Null when added afterwards, so the time is unknown. */
  at: number | null;
  type: EventType;
}

export interface Block {
  session: Session;
  /** In the order they were recorded. */
  events: BlockEvent[];
}
