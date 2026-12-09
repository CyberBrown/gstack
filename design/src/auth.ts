/**
 * Auth resolution for OpenAI API access.
 *
 * Resolution order:
 * 1. OpenBao via `claude-bao get` (raw key or JSON containing api_key)
 * 2. OPENAI_API_KEY environment variable
 * 3. null (caller handles setup instructions or fallback)
 */

import { spawnSync } from "child_process";

const DEFAULT_BAO_PATH = "gstack/openai";

function parseSecret(output: string): string | null {
  const trimmed = output.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === "string") return parsed.trim() || null;
    const key = parsed?.api_key ?? parsed?.data?.api_key ?? parsed?.data?.data?.api_key;
    return typeof key === "string" && key.trim() ? key.trim() : null;
  } catch {
    return trimmed;
  }
}

function readOpenBaoKey(): string | null {
  const result = spawnSync(
    "claude-bao",
    ["get", process.env.GSTACK_OPENAI_BAO_PATH || DEFAULT_BAO_PATH],
    {
      encoding: "utf8",
      timeout: 10_000,
      maxBuffer: 64 * 1024,
      windowsHide: true,
    },
  );

  if (result.error || result.status !== 0 || typeof result.stdout !== "string") {
    return null;
  }
  return parseSecret(result.stdout);
}

export function resolveApiKey(): string | null {
  return readOpenBaoKey() || process.env.OPENAI_API_KEY || null;
}

/**
 * Get API key or exit with setup instructions.
 */
export function requireApiKey(): string {
  const key = resolveApiKey();
  if (!key) {
    console.error("No OpenAI API key found.");
    console.error("");
    console.error(`Store api_key in OpenBao at ${DEFAULT_BAO_PATH} (read with claude-bao get).`);
    console.error("Set GSTACK_OPENAI_BAO_PATH for a different OpenBao path,");
    console.error("or set OPENAI_API_KEY environment variable.");
    console.error("");
    console.error("Get a key at: https://platform.openai.com/api-keys");
    process.exit(1);
  }
  return key;
}
