import { afterEach, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { HERMES_PROMPT_MAX_BYTES, hermesProfile, outsideRunnerForConfig, treeFingerprint } from '../lib/outside-voice-runner';
import { runGeneration } from '../scripts/gen-skill-docs';

const ROOT = path.resolve(import.meta.dir, '..');
const OUTSIDE = path.join(ROOT, 'bin/gstack-outside-voice');
const CONFIG = path.join(ROOT, 'bin/gstack-config');
const temps: string[] = [];

function temp(prefix = 'hermes-hardening-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function fixture(options: { hermesSource?: string } = {}) {
  const base = temp();
  const home = path.join(base, 'home');
  const repo = path.join(base, 'repo');
  const bin = path.join(base, 'bin');
  const profile = path.join(home, '.hermes/profiles/gstack-reviewer');
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(profile, 'config.yaml'), 'model:\n  default: pro\n  base_url: https://gateway.example/v1\n');
  const source = options.hermesSource ?? `#!/bin/sh
while [ "$#" -gt 0 ]; do
  case "$1" in -z) prompt="$2"; shift ;; --usage-file) usage="$2"; shift ;; esac
  shift
done
if [ -n "\${GSTACK_TEST_HERMES_WRITE:-}" ]; then printf 'changed\\n' >> "$GSTACK_TEST_HERMES_WRITE"; fi
if [ "\${GSTACK_TEST_HERMES_NO_USAGE:-}" != 1 ]; then printf '{"failed":false,"completed":true,"input_tokens":10,"output_tokens":2}\\n' > "$usage"; fi
printf 'Recommendation: proceed because no issues found.\\nVERDICT: CLEAN\\n'
`;
  fs.writeFileSync(path.join(bin, 'hermes'), source, { mode: 0o755 });
  spawnSync('git', ['init', '-q', repo], { timeout: 10_000 });
  spawnSync('git', ['-C', repo, 'config', 'user.name', 'Test'], { timeout: 10_000 });
  spawnSync('git', ['-C', repo, 'config', 'user.email', 'test@example.invalid'], { timeout: 10_000 });
  fs.writeFileSync(path.join(repo, 'tracked.txt'), 'original\n');
  expect(spawnSync('git', ['-C', repo, 'add', 'tracked.txt'], { timeout: 10_000 }).status).toBe(0);
  expect(spawnSync('git', ['-C', repo, 'commit', '-qm', 'initial'], { timeout: 10_000 }).status).toBe(0);
  const env = {
    ...process.env,
    HOME: home,
    PATH: `${bin}:${process.env.PATH ?? ''}`,
    GSTACK_HOME: path.join(base, 'state'),
    GSTACK_STATE_ROOT: path.join(base, 'state'),
    GSTACK_OUTSIDE_VOICE: 'hermes',
  };
  return { base, home, repo, bin, profile, env };
}

function runOutside(repo: string, prompt: string, env: Record<string, string | undefined>) {
  const scratch = temp('hermes-run-');
  const promptFile = path.join(scratch, 'prompt.md');
  const out = path.join(scratch, 'review.md');
  fs.writeFileSync(promptFile, prompt, { mode: 0o600 });
  const result = spawnSync(OUTSIDE, ['run', '--runner', 'hermes', '--prompt', promptFile, '--out', out, '--gate', 'review', '--timeout-ms', '10000'], {
    cwd: repo, env, encoding: 'utf8', timeout: 30_000,
  });
  const meta = fs.existsSync(`${out}.meta.json`) ? JSON.parse(fs.readFileSync(`${out}.meta.json`, 'utf8')) : null;
  return { result, meta, out };
}

describe('Hermes outside-voice selection and profile resolution', () => {
  test('auto and codex retain upstream; hermes is explicit; env and config names are plain', () => {
    expect(outsideRunnerForConfig({}, 'claude')).toBe('codex-cli');
    expect(outsideRunnerForConfig({ GSTACK_OUTSIDE_VOICE: 'codex' }, 'claude')).toBe('codex-cli');
    expect(outsideRunnerForConfig({ GSTACK_OUTSIDE_VOICE: 'hermes' }, 'claude')).toBe('hermes');
    expect(() => outsideRunnerForConfig({ GSTACK_OUTSIDE_VOICE: 'other' }, 'claude')).toThrow('not auto, codex or hermes');
    expect(() => outsideRunnerForConfig({ GSTACK_OUTSIDE_VOICE: 'hermes' }, 'hermes')).toThrow('cannot run inside');
    expect(hermesProfile({})).toBe('gstack-reviewer');
    expect(hermesProfile({ GSTACK_HERMES_PROFILE: 'custom.review' })).toBe('custom.review');
  });

  test('config keys round-trip and reject invalid values without replacing the old setting', () => {
    const state = temp('hermes-config-');
    const run = (...args: string[]) => spawnSync(CONFIG, args, {
      env: { ...process.env, GSTACK_HOME: state, GSTACK_STATE_ROOT: state }, encoding: 'utf8', timeout: 30_000,
    });
    expect(run('get', 'outside_voice').stdout.trim()).toBe('auto');
    expect(run('get', 'hermes_profile').stdout.trim()).toBe('gstack-reviewer');
    expect(run('set', 'outside_voice', 'hermes').status).toBe(0);
    expect(run('set', 'hermes_profile', 'review.custom-2').status).toBe(0);
    expect(run('get', 'outside_voice').stdout.trim()).toBe('hermes');
    expect(run('get', 'hermes_profile').stdout.trim()).toBe('review.custom-2');
    expect(run('set', 'outside_voice', 'other').status).toBe(1);
    expect(run('set', 'hermes_profile', 'bad profile').status).toBe(1);
    expect(run('get', 'outside_voice').stdout.trim()).toBe('hermes');
    expect(run('get', 'hermes_profile').stdout.trim()).toBe('review.custom-2');
  });

  test('select --check reports the selected runner and rejects an unavailable profile', () => {
    const f = fixture();
    const selected = spawnSync(OUTSIDE, ['select', '--host', 'claude', '--check'], { env: f.env, encoding: 'utf8', timeout: 10_000 });
    expect(selected.status).toBe(0);
    expect(selected.stdout).toBe('OUTSIDE_RUNNER: hermes\n');
    fs.rmSync(path.join(f.profile, 'config.yaml'));
    const missing = spawnSync(OUTSIDE, ['select', '--host', 'claude', '--check'], { env: f.env, encoding: 'utf8', timeout: 10_000 });
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain('profile gstack-reviewer not found');
  });
});

describe('Hermes runner hardening', () => {
  test('a completed usage record and valid verdict complete without shell-evaluating prompt text', () => {
    const f = fixture();
    const marker = path.join(f.base, 'prompt-executed');
    const prompt = `Review this. $(touch ${marker}) and \`touch ${marker}\` are data.`;
    const { result, meta } = runOutside(f.repo, prompt, f.env);
    expect(result.status, result.stderr + result.stdout).toBe(0);
    expect(meta).toMatchObject({ runner: 'hermes', status: 'completed', usage: { input_tokens: 10, output_tokens: 2 } });
    expect(fs.existsSync(marker)).toBe(false);
  });

  test('a Hermes write fails closed, reports the tag, and leaves the change for inspection', () => {
    const f = fixture();
    const tracked = path.join(f.repo, 'tracked.txt');
    const before = treeFingerprint(f.repo);
    const { result, meta } = runOutside(f.repo, 'Review this.', { ...f.env, GSTACK_TEST_HERMES_WRITE: tracked });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('[hermes-unavailable: wrote to tree]');
    expect(meta).toMatchObject({ status: 'failed', reason: 'wrote_tree' });
    expect(meta.detail).toContain('no restore attempted');
    expect(treeFingerprint(f.repo)).not.toBe(before);
    expect(fs.readFileSync(tracked, 'utf8')).toBe('original\nchanged\n');
  });

  test('a missing usage record fails even when the CLI exits zero and prints a verdict', () => {
    const f = fixture();
    const { result, meta } = runOutside(f.repo, 'Review this.', { ...f.env, GSTACK_TEST_HERMES_NO_USAGE: '1' });
    expect(result.status).not.toBe(0);
    expect(meta).toMatchObject({ status: 'failed', reason: 'provider_error' });
  });

  test('an oversized prompt is unavailable before Hermes starts', () => {
    const f = fixture();
    const { result, meta } = runOutside(f.repo, 'x'.repeat(HERMES_PROMPT_MAX_BYTES + 1), f.env);
    expect(result.status).not.toBe(0);
    expect(meta).toMatchObject({ status: 'unavailable', reason: 'prompt_too_large' });
  });

  test('tree fingerprints include tracked edits and untracked paths', () => {
    const f = fixture();
    const original = treeFingerprint(f.repo);
    expect(treeFingerprint(f.repo)).toBe(original);
    fs.writeFileSync(path.join(f.repo, 'tracked.txt'), 'edited\n');
    const edited = treeFingerprint(f.repo);
    expect(edited).not.toBe(original);
    fs.writeFileSync(path.join(f.repo, 'tracked.txt'), 'original\n');
    expect(treeFingerprint(f.repo)).toBe(original);
    fs.writeFileSync(path.join(f.repo, 'untracked.txt'), 'new\n');
    expect(treeFingerprint(f.repo)).not.toBe(original);
  });
});

function doubleQuotedInsert(line: string): boolean {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"' && line[i - 1] !== '\\') quoted = !quoted;
    if (quoted && line.startsWith('<insert', i)) return true;
  }
  return false;
}

describe('generated autoplan resolver and prompt tripwire', () => {
  test('all four phases use the shared resolver and private prompt-file plumbing', async () => {
    const out = temp('hermes-render-');
    const generated = await runGeneration({ host: 'claude', outputRoot: out, contentLinkRoot: null });
    expect(generated.exitCode).toBe(0);
    for (const phase of ['ceo', 'design', 'dx', 'eng']) {
      const section = fs.readFileSync(path.join(out, 'autoplan/sections', `${phase}-phase.md`), 'utf8');
      expect(section).toContain('gstack-outside-voice');
      expect(section).toContain('select --host claude');
      expect(section).toContain('mktemp');
      expect(section).toContain('never interpolate user text into shell source');
      expect(section).toContain('[hermes-unavailable: wrote to tree]');
      expect(section).not.toContain('hermes -z');
    }
  }, 120_000);

  test('no generated SKILL.md or section has an <insert placeholder inside a double-quoted shell argument', () => {
    const listed = spawnSync('git', ['ls-files', '-z', '--', '*/SKILL.md', '*/sections/*.md'], { cwd: ROOT, encoding: 'utf8', timeout: 10_000 });
    expect(listed.status).toBe(0);
    const files = listed.stdout.split('\0').filter(Boolean);
    const offenders: string[] = [];
    for (const file of files) {
      fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').forEach((line, index) => {
        if (doubleQuotedInsert(line)) offenders.push(`${file}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
    expect(doubleQuotedInsert('echo "<insert reviewer text>"')).toBe(true);
    expect(doubleQuotedInsert("echo '<insert reviewer text>'")).toBe(false);
  });
});
