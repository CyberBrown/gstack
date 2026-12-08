import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import fs from "fs";
import path from "path";
import { resolveApiKey } from "../src/auth";

const ENV_KEYS = [
  "HOME",
  "OPENAI_API_KEY",
  "GSTACK_OPENAI_BAO_PATH",
  "GSTACK_TEST_BAO_ARGS",
  "GSTACK_TEST_BAO_OUTPUT",
  "GSTACK_TEST_BAO_EXIT",
  "PATH",
];

let tmpDir: string;
let savedEnv: Record<string, string | undefined>;

function mockBao(output = "", exitCode = 0): void {
  const binDir = path.join(tmpDir, "bin");
  fs.mkdirSync(binDir, { recursive: true });
  const script = path.join(binDir, "claude-bao");
  fs.writeFileSync(script, `#!/usr/bin/env bash
printf '%s\\n' "$@" > "$GSTACK_TEST_BAO_ARGS"
printf '%s' "$GSTACK_TEST_BAO_OUTPUT"
exit "$GSTACK_TEST_BAO_EXIT"
`);
  fs.chmodSync(script, 0o700);
  process.env.PATH = `${binDir}:${process.env.PATH}`;
  process.env.GSTACK_TEST_BAO_ARGS = path.join(tmpDir, "args");
  process.env.GSTACK_TEST_BAO_OUTPUT = output;
  process.env.GSTACK_TEST_BAO_EXIT = String(exitCode);
}

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));
  tmpDir = fs.mkdtempSync(path.join(import.meta.dir, ".auth-test-"));
  process.env.HOME = tmpDir;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GSTACK_OPENAI_BAO_PATH;
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("design OpenAI auth", () => {
  test("reads a raw key from the default OpenBao path", () => {
    mockBao("test-openbao-key\n");

    expect(resolveApiKey()).toBe("test-openbao-key");
    expect(fs.readFileSync(process.env.GSTACK_TEST_BAO_ARGS!, "utf8")).toBe("get\ngstack/openai\n");
  });

  test("supports a custom path and nested OpenBao JSON", () => {
    process.env.GSTACK_OPENAI_BAO_PATH = "custom/openai";
    mockBao(JSON.stringify({ data: { data: { api_key: "test-json-key" } } }));

    expect(resolveApiKey()).toBe("test-json-key");
    expect(fs.readFileSync(process.env.GSTACK_TEST_BAO_ARGS!, "utf8")).toBe("get\ncustom/openai\n");
  });

  test("falls back to the environment when OpenBao fails", () => {
    mockBao("helper failure", 1);
    process.env.OPENAI_API_KEY = "test-environment-key";

    expect(resolveApiKey()).toBe("test-environment-key");
  });

  test("does not read the legacy plaintext file", () => {
    mockBao("", 1);
    const stateDir = path.join(tmpDir, ".gstack");
    fs.mkdirSync(stateDir);
    fs.writeFileSync(path.join(stateDir, "openai.json"), JSON.stringify({ api_key: "test-legacy-key" }));

    expect(resolveApiKey()).toBeNull();
  });

  test("rejects JSON output without an api_key field", () => {
    mockBao(JSON.stringify({ data: { unrelated: "test-value" } }));

    expect(resolveApiKey()).toBeNull();
  });
});
