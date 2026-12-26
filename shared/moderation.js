// Shared content categories, moderation policy taxonomy (15 prohibited categories),
// and strict visibility checks.

export const CAPSULE_CATEGORIES = [
  { id: "memories", label: "Memories" },
  { id: "mystery", label: "Mystery" },
  { id: "fiction", label: "Fiction" },
  { id: "humour", label: "Humour" },
  { id: "nostalgia", label: "Nostalgia" },
  { id: "history", label: "History" },
  { id: "secret_letters", label: "Secret Letters" },
  { id: "future_messages", label: "Messages to the Future" },
];

export const PROHIBITED_CATEGORIES = [
  { code: "csam_csae", label: "Child sexual abuse or exploitation (CSAM/CSAE)", severity: "critical_legal_escalation" },
  { code: "minor_sexual_material", label: "Sexual material involving minors", severity: "critical_legal_escalation" },
  { code: "explicit_sexual_content", label: "Pornographic or explicitly sexual material", severity: "high" },
  { code: "graphic_violence_gore", label: "Graphic death, gore, mutilation, or real-world violent footage", severity: "high" },
  { code: "violence_threats", label: "Threats or encouragement of physical violence", severity: "critical_legal_escalation" },
  { code: "stalking_harassment", label: "Stalking, harassment, and targeted intimidation", severity: "high" },
  { code: "doxxing_private_info", label: "Doxxing or disclosure of private personal information", severity: "high" },
  { code: "non_consensual_recording", label: "Non-consensual recordings or private conversations", severity: "high" },
  { code: "hate_speech", label: "Hate speech and targeted abuse", severity: "high" },
  { code: "suicide_self_harm", label: "Suicide encouragement or instructions for self-harm", severity: "critical_legal_escalation" },
  { code: "criminal_instructions", label: "Criminal instructions or encouragement of illegal acts", severity: "high" },
  { code: "terrorism_extremism", label: "Terrorist recruitment or extremist propaganda", severity: "critical_legal_escalation" },
  { code: "impersonation_synthetic", label: "Impersonation or unauthorised synthetic voice imitations", severity: "high" },
  { code: "copyright_infringement", label: "Copyright-infringing audio", severity: "standard" },
  { code: "defamation_endangerment", label: "Recordings designed to defame, threaten, or endanger another person", severity: "high" },
];

export const MODERATION_STATUSES = [
  "private_draft",
  "pending_moderation",
  "approved",
  "rejected",
  "changes_requested",
  "removed",
];

/**
 * Determines whether a capsule is eligible for public radar scanning and discovery.
 * Unapproved, pending, draft, rejected, removed, or suspended-creator content is NEVER discoverable.
 */
export function isCapsulePubliclyDiscoverable(capsule, creatorProfile = null) {
  if (!capsule) return false;
  if (capsule.status !== "published") return false;
  if (capsule.moderationStatus !== "approved") return false;
  if (capsule.underUrgentReview) return false;
  if (creatorProfile && creatorProfile.accountStatus && creatorProfile.accountStatus !== "active") {
    return false;
  }
  return true;
}

/**
 * Lightweight pre-moderation text hygiene screen.
 * NOTE: Never substitutes for human moderator review. Treated only as an intake aid.
 */
export function runIntakeTextScreen(title = "", description = "", hint = "") {
  const combined = `${title} ${description} ${hint}`.toLowerCase();
  const flags = [];

  // Flag obvious phone/aadhaar-like/email patterns (possible doxxing)
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(combined)) {
    flags.push("Possible email address detected in text (review for doxxing/PII)");
  }
  if (/(?:\+91[\s-]?)?[6-9]\d{9}\b/.test(combined)) {
    flags.push("Possible Indian mobile number detected (review for doxxing/PII)");
  }
  if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(combined)) {
    flags.push("Possible 12-digit identifier detected (review for PII)");
  }

  // Flag high-severity harm, non-consensual threats, or exploitation terms for mandatory human triage
  if (/(child porn|csam|kill myself|commit suicide|how to make a bomb|rape threat|kill you|bomb threat)/i.test(combined)) {
    flags.push("High-risk safety keywords detected (mandatory moderator quarantine)");
  }

  return {
    automatedFlags: flags,
    requiresCarefulReview: flags.length > 0,
    disclaimer: "Automated checks are triage aids only and cannot guarantee detection of prohibited content.",
  };
}
