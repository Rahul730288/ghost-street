// Opaque QR code token helpers.
// QR codes must NEVER contain raw GPS coordinates or private user details.

export const QR_PREFIX = "gsqr_v1_";

export function buildQrPayloadUrl(origin, token) {
  const cleanOrigin = String(origin || "").replace(/\/$/, "");
  return `${cleanOrigin}/qr?token=${encodeURIComponent(token)}`;
}

export function extractQrTokenFromScan(rawScanText = "") {
  const trimmed = String(rawScanText).trim();
  if (!trimmed) return null;

  // Reject any accidental coordinate payloads
  if (/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(trimmed) || /^geo:/i.test(trimmed)) {
    return null;
  }

  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      const token = url.searchParams.get("token");
      return token && token.startsWith(QR_PREFIX) ? token : null;
    }
  } catch {
    return null;
  }

  if (trimmed.startsWith(QR_PREFIX) && /^[a-zA-Z0-9_-]{16,128}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}
