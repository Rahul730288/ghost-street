export const QR_PREFIX: string;
export function buildQrPayloadUrl(origin: string, token: string): string;
export function extractQrTokenFromScan(rawScanText?: string): string | null;
