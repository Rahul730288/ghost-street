# Privacy Posture (India-First Draft)

> **Draft Notice:** This document is an engineering draft aligned with Indian privacy principles as of December 18, 2026 and requires review by qualified legal counsel before commercial or large-scale public launch.

## Data Minimisation & Purpose Limitation
- **Account Data:** Display pseudonym, email address (kept private), adult 18+ confirmation, and explicit consent flags.
- **Location Data:** Accessed solely on user action on `/radar` or `/create/location`. Location polling stops immediately when leaving `/radar`. We do not store background breadcrumb tracks of listener movements.
- **Audio Recordings:** Stored in private storage. Creators confirm copyright ownership, speaker consent, and synthetic-media disclosure prior to submission.
- **No Sale of Data:** Ghost Street does not sell personal data or run third-party advertising trackers.

## Data Principal Rights (DPDP Act, 2023)
- **Access & Portability:** Available directly in `/settings/privacy` (`Export My Data (JSON)`) and `/my-capsules` (`Download Original Audio`).
- **Correction & Erasure:** Display name editable in `/profile`; full account deletion available in `/settings/delete-account` (subject to mandatory preservation of items under active serious legal/safety hold).
- **Grievance Redressal:** Available at `/contact` with tracked receipt IDs.
