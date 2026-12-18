import { describe, expect, it } from "vitest";
import { MAX_AUDIO_BYTES, validateAudioUpload } from "../shared/audioValidation.js";
import { isCapsulePubliclyDiscoverable, runIntakeTextScreen } from "../shared/moderation.js";
import { extractQrTokenFromScan } from "../shared/qr.js";
import { generateProceduralWavBuffer } from "../server/audioSynth.mjs";

describe("Audio validation, moderation visibility, and QR token safety", () => {
  it("accepts genuine WAV audio headers within size & duration limits and rejects disguised HTML", () => {
    const validWav = new Uint8Array(generateProceduralWavBuffer({ durationSeconds: 2 }));
    const okRes = validateAudioUpload({
      mimeType: "audio/wav",
      sizeBytes: validWav.length,
      durationSeconds: 2,
      bytes: validWav,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.detectedFormat).toBe("wav");

    const disguisedHtml = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const badRes = validateAudioUpload({
      mimeType: "audio/mpeg",
      sizeBytes: disguisedHtml.length,
      durationSeconds: 5,
      bytes: disguisedHtml,
    });
    expect(badRes.ok).toBe(false);

    const tooBig = validateAudioUpload({
      mimeType: "audio/wav",
      sizeBytes: MAX_AUDIO_BYTES + 1,
      durationSeconds: 10,
      bytes: validWav,
    });
    expect(tooBig.ok).toBe(false);

    const tooLong = validateAudioUpload({
      mimeType: "audio/wav",
      sizeBytes: validWav.length,
      durationSeconds: 61,
      bytes: validWav,
    });
    expect(tooLong.ok).toBe(false);
  });

  it("blocks pending, rejected, quarantined, or suspended-user capsules from public discovery", () => {
    expect(
      isCapsulePubliclyDiscoverable(
        { status: "published", moderationStatus: "approved", underUrgentReview: false },
        { accountStatus: "active" }
      )
    ).toBe(true);
    expect(
      isCapsulePubliclyDiscoverable({ status: "submitted", moderationStatus: "pending_moderation" })
    ).toBe(false);
    expect(
      isCapsulePubliclyDiscoverable({ status: "published", moderationStatus: "approved", underUrgentReview: true })
    ).toBe(false);
    expect(
      isCapsulePubliclyDiscoverable(
        { status: "published", moderationStatus: "approved" },
        { accountStatus: "suspended" }
      )
    ).toBe(false);
  });

  it("flags possible PII phone/email patterns during intake screening", () => {
    const res = runIntakeTextScreen("Lost bench", "Call me at +91 9876543210", "");
    expect(res.requiresCarefulReview).toBe(true);
  });

  it("rejects raw GPS coordinate QR payloads and accepts opaque signed tokens", () => {
    expect(extractQrTokenFromScan("12.9716, 77.6412")).toBeNull();
    expect(extractQrTokenFromScan("geo:12.9716,77.6412")).toBeNull();
    expect(extractQrTokenFromScan("https://ghoststreet.pages.dev/qr?token=gsqr_v1_validtoken12345678")).toBe(
      "gsqr_v1_validtoken12345678"
    );
  });
});
