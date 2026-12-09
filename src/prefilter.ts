/**
 * Builds one combined regular expression from all detector patterns. It matches whenever any detector
 * could match (it is a superset: backreferences are loosened; each pattern keeps its own case-sensitivity
 * through an inline `(?i:…)` modifier), so text that
 * fails it can skip every detector. Most log lines hold no personal data, so this is the common fast path.
 */

/** Returns the source with capturing groups made non-capturing and backreferences replaced by the group's pattern. */
function loosen(source: string): string {
  // First pass: record the source of each capturing group by number and name.
  const groups: string[] = [];
  const named = new Map<string, number>();
  const opens: { index: number; start: number }[] = [];
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      continue;
    }
    if (c === '[') inClass = true;
    else if (c === '(') {
      const capturing = source[i + 1] !== '?' || (source[i + 2] === '<' && source[i + 3] !== '=' && source[i + 3] !== '!');
      if (capturing) {
        const index = groups.push('') - 1;
        if (source[i + 1] === '?') {
          const close = source.indexOf('>', i);
          named.set(source.slice(i + 3, close), index);
          opens.push({ index, start: close + 1 });
        } else opens.push({ index, start: i + 1 });
      } else opens.push({ index: -1, start: i + 1 });
    } else if (c === ')') {
      const open = opens.pop();
      if (open && open.index >= 0) groups[open.index] = source.slice(open.start, i);
    }
  }
  // Second pass: rewrite.
  let out = '';
  inClass = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i] as string;
    if (c === '\\') {
      const next = source[i + 1] ?? '';
      if (!inClass && /[1-9]/.test(next)) {
        let j = i + 1;
        while (/\d/.test(source[j] ?? '')) j++;
        const g = groups[Number(source.slice(i + 1, j)) - 1];
        out += g === undefined ? '' : `(?:${loosen(g)})`;
        i = j - 1;
        continue;
      }
      if (!inClass && next === 'k' && source[i + 2] === '<') {
        const close = source.indexOf('>', i);
        const g = groups[named.get(source.slice(i + 3, close)) ?? -1];
        out += g === undefined ? '' : `(?:${loosen(g)})`;
        i = close;
        continue;
      }
      out += c + next;
      i++;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      out += c;
      continue;
    }
    if (c === '[') inClass = true;
    if (c === '(' && source[i + 1] !== '?') {
      out += '(?:';
      continue;
    }
    if (c === '(' && source[i + 1] === '?' && source[i + 2] === '<' && source[i + 3] !== '=' && source[i + 3] !== '!') {
      out += '(?:';
      i = source.indexOf('>', i);
      continue;
    }
    out += c;
  }
  return out;
}

/** One gate per unicode mode, since `u` changes how a pattern is parsed. Undefined if a gate can't be built. */
export function buildPrefilter(patterns: readonly RegExp[]): RegExp[] | undefined {
  try {
    const plain: string[] = [];
    const unicode: string[] = [];
    let unicodeFlag = 'u';
    for (const p of patterns) {
      const src = p.flags.includes('i') ? `(?i:${loosen(p.source)})` : `(?:${loosen(p.source)})`;
      if (p.flags.includes('v')) unicodeFlag = 'v';
      (p.flags.includes('u') || p.flags.includes('v') ? unicode : plain).push(src);
    }
    if (unicodeFlag === 'v' && unicode.length) return undefined; // v-mode syntax differs; not worth the risk
    const gates: RegExp[] = [];
    if (plain.length) gates.push(new RegExp(plain.join('|')));
    if (unicode.length) gates.push(new RegExp(unicode.join('|'), unicodeFlag));
    return gates;
  } catch {
    return undefined;
  }
}
