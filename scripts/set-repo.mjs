// Usage: node scripts/set-repo.mjs <owner>/<repo>
// Sets repository, homepage and bugs in package.json (needed for npm provenance) and fills the README badge links.
import { readFileSync, writeFileSync } from 'node:fs';

const slug = process.argv[2];
if (!/^[\w.-]+\/[\w.-]+$/.test(slug ?? '')) {
  console.error('Usage: node scripts/set-repo.mjs <owner>/<repo>');
  process.exit(1);
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.repository = { type: 'git', url: `git+https://github.com/${slug}.git` };
pkg.homepage = `https://github.com/${slug}#readme`;
pkg.bugs = { url: `https://github.com/${slug}/issues` };
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
const readme = readFileSync('README.md', 'utf8').replaceAll('GITHUB_OWNER/GITHUB_REPO', slug);
writeFileSync('README.md', readme);
console.log(`Linked package.json and README to https://github.com/${slug}`);
