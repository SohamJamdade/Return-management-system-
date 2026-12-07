export const STATUSES = ["OPEN", "IN_REVIEW", "APPROVED", "REJECTED", "COMPLETED"] as const;
export type ReturnStatus = (typeof STATUSES)[number];

export const REASONS = ["DAMAGED", "WRONG_ITEM", "SIZE_ISSUE", "NOT_AS_DESCRIBED", "CHANGED_MIND"] as const;
export type ReturnReason = (typeof REASONS)[number];

export const RESOLUTIONS = ["REFUND", "REPLACEMENT", "STORE_CREDIT"] as const;
export type ResolutionType = (typeof RESOLUTIONS)[number];

const ALLOWED_TRANSITIONS: Record<ReturnStatus, readonly ReturnStatus[]> = {
  OPEN: ["IN_REVIEW"],
  IN_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["COMPLETED"],
  REJECTED: [],
  COMPLETED: [],
};

export function getAllowedTransitions(current: ReturnStatus): readonly ReturnStatus[] {
  return ALLOWED_TRANSITIONS[current];
}

export function canTransition(from: ReturnStatus, to: ReturnStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function canEditDetails(status: ReturnStatus): boolean {
  return status === "OPEN" || status === "IN_REVIEW";
}

export function canRemoveRequest(status: ReturnStatus): boolean {
  return status === "OPEN" || status === "REJECTED";
}
