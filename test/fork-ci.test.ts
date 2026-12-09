import { describe, expect, test } from 'bun:test';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(import.meta.dir, '..');
const WORKFLOWS = path.join(ROOT, '.github', 'workflows');

function read(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf-8');
}

function jobBlock(content: string, job: string): string {
  const marker = `  ${job}:\n`;
  const start = content.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  const body = content.slice(start + marker.length);
  const nextJob = body.search(/^  [A-Za-z0-9_-]+:$/m);
  return nextJob === -1 ? body : body.slice(0, nextJob);
}

describe('fork CI acceptance', () => {
  test('fork-ci runs free tests for every PR and the fork default branch', () => {
    const workflow = read('.github/workflows/fork-ci.yml');
    expect(workflow).toContain('  pull_request:\n');
    expect(workflow).toContain('    branches: [chris/remove-unused-hosts]');
    expect(workflow).toContain('    name: fork-ci');
    expect(workflow).toContain('    runs-on: ubuntu-latest');
    expect(workflow).toContain('bun install --frozen-lockfile');
    expect(workflow).toContain('bunx --no-install playwright install chromium');
    expect(workflow).toContain('bun run test:free');
    expect(workflow).not.toContain('ubicloud');
  });

  test('every third-party Action is pinned to a full commit SHA', () => {
    const actionReferences: string[] = [];
    for (const file of fs.readdirSync(WORKFLOWS).filter(file => file.endsWith('.yml'))) {
      const content = read(`.github/workflows/${file}`);
      for (const match of content.matchAll(/uses:\s*([^\s#]+)/g)) {
        actionReferences.push(`${file}: ${match[1]}`);
      }
    }
    expect(actionReferences.length).toBeGreaterThan(0);
    for (const reference of actionReferences) {
      expect(reference).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  test('upstream-only jobs cannot queue in the fork', () => {
    const jobs: Record<string, string[]> = {
      'evals.yml': ['build-image', 'evals', 'report'],
      'evals-periodic.yml': ['build-image', 'evals'],
      'ci-image.yml': ['build'],
      'make-pdf-gate.yml': ['gate'],
      'version-gate.yml': ['check'],
      'pr-title-sync.yml': ['sync'],
    };
    for (const [file, jobNames] of Object.entries(jobs)) {
      const workflow = read(`.github/workflows/${file}`);
      for (const job of jobNames) {
        expect(jobBlock(workflow, job)).toContain("github.repository == 'garrytan/gstack'");
      }
    }
  });

  test('setup never installs ad-hoc npm packages or ignores the lockfile', () => {
    const setup = read('setup');
    expect(setup).not.toContain('npm install');
    expect(setup).not.toContain('bunx playwright');
    expect(setup).not.toMatch(/bun install --frozen-lockfile[^\n]*\|\|/);
    expect(setup).toContain('bunx --no-install playwright install chromium');
    expect(setup).toContain('Node.js cannot load @ngrok/ngrok');
  });

  test('automatic updates require an exact reviewed tag', () => {
    const updater = read('bin/gstack-session-update');
    expect(updater).toContain('get reviewed_tag');
    expect(updater).toContain('git -C "$GSTACK_DIR" fetch --no-tags -q origin "refs/tags/$REVIEWED_TAG"');
    expect(updater).toContain('git -C "$GSTACK_DIR" merge --ff-only -q "$NEW_HEAD"');
    expect(updater).toContain('VERSION_MISMATCH');
    expect(updater).not.toContain('git -C "$GSTACK_DIR" pull');
  });

  test('fork-sync dry run stops before rebase, installation, PR, or tagging', () => {
    const skill = read('gstack-fork-sync/SKILL.md.tmpl');
    const dryRun = skill.indexOf('## 3. Dry-run boundary');
    const rebase = skill.indexOf('## 4. Rebase and test');
    expect(dryRun).toBeGreaterThan(0);
    expect(rebase).toBeGreaterThan(dryRun);
    expect(skill).toContain('**Stop here.**');
    expect(skill).toContain('gh pr create --repo CyberBrown/gstack');
    expect(skill).toContain('git push origin "refs/tags/$REVIEWED_TAG"');
    for (const reviewArea of ['Egress:', 'Hooks:', 'Packages:', 'Installers:', 'Telemetry:', 'CI:']) {
      expect(skill).toContain(reviewArea);
    }
  });
});
