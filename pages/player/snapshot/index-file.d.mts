export interface SnapshotEntry {
  key: string;
  threads: number;
  file: string;
  bytes: number;
}
export interface SnapshotIndex {
  format: number;
  snapshots: SnapshotEntry[];
}
export const INDEX_FORMAT: number;
export const SNAPSHOT_FOLDER: string;
export function indexPath(enginePackage: string): string;
export function indexUrl(contentBase: string, enginePackage: string): string;
export function snapshotsOf(index: unknown): SnapshotEntry[];
export function withSnapshots(index: unknown, entries: SnapshotEntry[]): SnapshotIndex;
