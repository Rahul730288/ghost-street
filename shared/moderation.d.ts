export type CapsuleCategoryId =
  | "memories"
  | "mystery"
  | "fiction"
  | "humour"
  | "nostalgia"
  | "history"
  | "secret_letters"
  | "future_messages";

export type ModerationStatus =
  | "private_draft"
  | "pending_moderation"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "removed";

export const CAPSULE_CATEGORIES: Array<{ id: CapsuleCategoryId; label: string }>;
export const PROHIBITED_CATEGORIES: Array<{
  code: string;
  label: string;
  severity: "critical_legal_escalation" | "high" | "standard";
}>;
export const MODERATION_STATUSES: ModerationStatus[];

export function isCapsulePubliclyDiscoverable(
  capsule: {
    status: string;
    moderationStatus: string;
    underUrgentReview?: boolean;
  },
  creatorProfile?: { accountStatus?: string } | null
): boolean;

export function runIntakeTextScreen(
  title?: string,
  description?: string,
  hint?: string
): {
  automatedFlags: string[];
  requiresCarefulReview: boolean;
  disclaimer: string;
};
