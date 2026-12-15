import type { CategoryType, ClipInfo } from "./types";

export type SubmissionType = "CATEGORY" | "CANDIDATE" | "CLIP";
export type SubmissionStatus = "NEW" | "ACCEPTED" | "REJECTED";

export type SubmissionPageDTO = {
  open: boolean;
  categories: { id: string; name: string; abbreviation: string | null; description: string | null; type: CategoryType }[];
  mine: { id: string; type: SubmissionType; title: string; categoryName: string | null; createdAt: string }[];
};

export type SubmissionDTO = {
  id: string;
  type: SubmissionType;
  status: SubmissionStatus;
  createdAt: string;
  processedAt: string | null;
  submitters: { displayName: string; login: string; avatarUrl: string; createdAt: string }[];
  title: string;
  abbreviation: string | null;
  description: string | null;
  reason: string | null;
  categoryId: string | null;
  categoryName: string | null;
  candidate: { login: string; displayName: string; avatarUrl: string } | null;
  /** Wie viele Zuschauer diesen Kandidaten für diese Kategorie vorgeschlagen haben. */
  proposals: number;
  clip: ClipInfo | null;
  clipUrl: string | null;
};
