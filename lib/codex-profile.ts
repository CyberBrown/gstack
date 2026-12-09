import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export interface CodexProfileSelection {
  name: string;
  file: string;
  args: string[];
}

export function codexProfile(env: Record<string, string | undefined> = process.env): CodexProfileSelection {
  const name = (env.GSTACK_CODEX_PROFILE || 'gstack').trim();
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(name)) throw new Error('GSTACK_CODEX_PROFILE must be a plain 1-64 character profile name');
  const home = env.CODEX_HOME || path.join(env.HOME || os.homedir(), '.codex');
  const file = path.join(home, `${name}.config.toml`);
  return { name, file, args: fs.existsSync(file) && fs.statSync(file).isFile() ? ['-p', name] : [] };
}
