import type { ResolutionType, ReturnReason, ReturnStatus } from "./domain";

export const STATUS_LABELS: Record<ReturnStatus, string> = {
  OPEN: "Open",
  IN_REVIEW: "In Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  COMPLETED: "Completed",
};

export const STATUS_STYLES: Record<ReturnStatus, string> = {
  OPEN: "bg-sky-500/10 text-sky-400 border-sky-500/25 ring-1 ring-inset ring-sky-500/10",
  IN_REVIEW: "bg-amber-500/10 text-amber-400 border-amber-500/25 ring-1 ring-inset ring-amber-500/10",
  APPROVED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25 ring-1 ring-inset ring-emerald-500/10",
  REJECTED: "bg-rose-500/10 text-rose-400 border-rose-500/25 ring-1 ring-inset ring-rose-500/10",
  COMPLETED: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30 ring-1 ring-inset ring-zinc-500/10",
};

export const STATUS_DOT_STYLES: Record<ReturnStatus, string> = {
  OPEN: "bg-sky-400",
  IN_REVIEW: "bg-amber-400",
  APPROVED: "bg-emerald-400",
  REJECTED: "bg-rose-400",
  COMPLETED: "bg-zinc-400",
};

export const REASON_LABELS: Record<ReturnReason, string> = {
  DAMAGED: "Damaged",
  WRONG_ITEM: "Wrong Item",
  SIZE_ISSUE: "Size Issue",
  NOT_AS_DESCRIBED: "Not As Described",
  CHANGED_MIND: "Changed Mind",
};

export const RESOLUTION_LABELS: Record<ResolutionType, string> = {
  REFUND: "Refund",
  REPLACEMENT: "Replacement",
  STORE_CREDIT: "Store Credit",
};