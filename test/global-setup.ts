import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

/** Builds dist/ before the tests, so the CLI tests run against current sources on a fresh clone. */
export default function setup(): void {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [tsc, '-p', 'tsconfig.build.json'], { stdio: 'inherit' });
}
