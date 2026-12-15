export type SquadEvent = { at: number; op: 'remove' | 'add' | 'move'; board?: string; from?: string; to?: string; name: string; key: string };
export function squadEvents(rows: { kind: string; data: Record<string, unknown> }[] | undefined): SquadEvent[];
export function applySquadChanges<D extends { players?: { id: string; boardId: string; name: string }[] }>(dataset: D, events: SquadEvent[]): D;
