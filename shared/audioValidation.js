// Audio upload signature, MIME, duration, and file-size verification.

export const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB conservative free-tier limit
export const MAX_AUDIO_DURATION_SECONDS = 60; // 60 seconds v1 limit
export const MIN_AUDIO_DURATION_SECONDS = 1;

export const ALLOWED_AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
  "audio/x-wav",
  "audio/aac",
];

export function normalizeMimeType(mimeType = "") {
  return String(mimeType).split(";")[0].trim().toLowerCase();
}

/**
 * Inspects binary magic bytes to ensure uploaded payloads are real audio containers
 * rather than disguised scripts or HTML/executable uploads.
 */
export function detectAudioSignature(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
    return { valid: false, detectedFormat: null };
  }

  // Ogg container ("OggS")
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return { valid: true, detectedFormat: "ogg" };
  }

  // WAV ("RIFF....WAVE")
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return { valid: true, detectedFormat: "wav" };
  }

  // WebM / Matroska EBML header (0x1A 0x45 0xDF 0xA3)
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { valid: true, detectedFormat: "webm" };
  }

  // MP3 ID3 tag ("ID3") or MPEG ADTS/frame sync (0xFF 0xE0+)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return { valid: true, detectedFormat: "mp3_or_aac" };
  }

  // MP4 / M4A ("....ftyp")
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { valid: true, detectedFormat: "mp4" };
  }

  return { valid: false, detectedFormat: null };
}

export function validateAudioUpload({ mimeType, sizeBytes, durationSeconds, bytes }) {
  const errors = [];
  const baseMime = normalizeMimeType(mimeType);

  if (!ALLOWED_AUDIO_MIME_TYPES.includes(baseMime)) {
    errors.push(
      `Unsupported audio MIME type "${baseMime || "unknown"}". Allowed: WebM, OGG, MP3, M4A/MP4, WAV.`
    );
  }

  if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    errors.push("Audio file is empty or unreadable.");
  } else if (sizeBytes > MAX_AUDIO_BYTES) {
    errors.push(`Audio file exceeds the 5 MB limit (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB).`);
  }

  if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds)) {
    errors.push("Audio duration could not be verified.");
  } else if (durationSeconds < MIN_AUDIO_DURATION_SECONDS) {
    errors.push("Audio must be at least 1 second long.");
  } else if (durationSeconds > MAX_AUDIO_DURATION_SECONDS) {
    errors.push(`Audio duration (${Math.round(durationSeconds)}s) exceeds the ${MAX_AUDIO_DURATION_SECONDS}s v1 limit.`);
  }

  const signature = detectAudioSignature(bytes);
  if (!signature.valid) {
    errors.push("File signature does not match a valid WebM, OGG, WAV, MP3/AAC, or M4A audio header.");
  }

  return {
    ok: errors.length === 0,
    errors,
    normalizedMime: baseMime,
    detectedFormat: signature.detectedFormat,
  };
}
