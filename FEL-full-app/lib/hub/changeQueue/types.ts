/** HUB CHANGE QUEUE: shared shapes. Plain data only; nothing here runs anything. */

export type ChangeRequestStatus = 'queued' | 'split' | 'split_failed' | 'ready_for_push_go';

export interface ScreenshotInfo {
  /** File name inside the queue directory, derived from the request id. Never a path from the browser. */
  file: string;
  type: 'image/png' | 'image/jpeg' | 'image/webp';
  bytes: number;
}

export interface ProposedJob {
  n: number;
  title: string;
  detail: string;
  /** Relative file paths or folders the job may touch. */
  scope: string[];
}

export interface RejectedJob {
  title: string;
  scope: string[];
  reason: string;
}

export interface SplitProposal {
  /** Always true in P1a: the splitter proposes and runs nothing. */
  dryRun: true;
  at: string;
  codeModel: string;
  summaryModel: string;
  jobs: ProposedJob[];
  rejected: RejectedJob[];
  /** Jobs past the fifth that were dropped. */
  droppedOverLimit: number;
  /** Rejected jobs not stored because of the cap. */
  droppedRejected?: number;
  summary: string;
  /** Set when the summary model failed; the jobs are still shown. */
  summaryNote: string | null;
}

export interface ChangeRequest {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  text: string;
  screenshot: ScreenshotInfo | null;
  status: ChangeRequestStatus;
  split: SplitProposal | null;
  splitError: string | null;
  keptAt: string | null;
}
