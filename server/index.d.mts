import type http from "node:http";

export function createGhostServer(options?: {
  dataDir?: string;
  sessionSecret?: string;
  weatherProvider?: string;
  weatherUserAgent?: string;
  adminBootstrapToken?: string;
  fetchImpl?: typeof fetch;
  strictModerationDefault?: boolean;
  autoStrictUserThreshold?: number;
}): Promise<http.Server>;
