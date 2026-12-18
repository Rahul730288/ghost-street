export const MAX_AUDIO_BYTES: number;
export const MAX_AUDIO_DURATION_SECONDS: number;
export const MIN_AUDIO_DURATION_SECONDS: number;
export const ALLOWED_AUDIO_MIME_TYPES: string[];

export function normalizeMimeType(mimeType?: string): string;
export function detectAudioSignature(bytes: Uint8Array): {
  valid: boolean;
  detectedFormat: string | null;
};
export function validateAudioUpload(input: {
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  bytes: Uint8Array;
}): {
  ok: boolean;
  errors: string[];
  normalizedMime: string;
  detectedFormat: string | null;
};
