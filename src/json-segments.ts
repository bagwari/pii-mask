/** A JSON object or array found inside a larger string. */
export interface JsonSegment {
  start: number;
  end: number;
  value: object;
  /** True when the JSON was itself string-escaped (`{\"a\":1}`), as in many CloudWatch / API Gateway logs. */
  escaped: boolean;
}

const MAX_SEGMENTS = 256;
/** Deepest bracket nesting a candidate may reach before it is rejected. */
const MAX_NESTING = 64;
/**
 * Work budget, in characters scanned or parsed, per character of input. Once spent, the search stops
 * and the rest of the string gets plain-text detection only. This keeps hostile input such as
 * `[[[[...` or `{"a":{"a":...` linear instead of quadratic.
 */
const WORK_PER_CHAR = 8;
const MIN_WORK = 65_536;

interface Budget {
  left: number;
}

/** Finds the end of a bracketed region starting at `start`, honouring JSON strings. Returns -1 if unbalanced. */
function matchBracket(text: string, start: number, escapedQuotes: boolean, budget: Budget): number {
  const stack: string[] = [];
  let inString = false;
  for (let i = start; i < text.length; i++) {
    if (--budget.left < 0) return -1;
    const c = text[i];
    if (inString) {
      if (escapedQuotes) {
        // In escaped JSON a string ends at \" and a literal backslash is \\\\.
        if (c === '\\' && text[i + 1] === '\\') i++;
        else if (c === '\\' && text[i + 1] === '"') {
          i++;
          inString = false;
        }
      } else if (c === '\\') i++;
      else if (c === '"') inString = false;
      continue;
    }
    if (escapedQuotes ? c === '\\' && text[i + 1] === '"' : c === '"') {
      if (escapedQuotes) i++;
      inString = true;
    } else if (c === '{' || c === '[') {
      if (stack.push(c === '{' ? '}' : ']') > MAX_NESTING) return -1;
    }
    else if (c === '}' || c === ']') {
      if (stack.pop() !== c) return -1;
      if (stack.length === 0) return i + 1;
    }
  }
  return -1;
}

const tryParse = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
};

/**
 * Finds JSON objects and arrays embedded in a string, plain or escaped.
 * Only containers with at least one key or element are returned; scalars are left to normal detection.
 */
export function findJsonSegments(text: string): JsonSegment[] {
  const out: JsonSegment[] = [];
  if (!text.includes('{') && !text.includes('[')) return out;
  const budget: Budget = { left: Math.max(MIN_WORK, text.length * WORK_PER_CHAR) };
  const parse = (s: string): unknown => {
    budget.left -= s.length;
    return budget.left < 0 ? undefined : tryParse(s);
  };
  for (let i = 0; i < text.length && out.length < MAX_SEGMENTS && budget.left > 0; i++) {
    const c = text[i];
    if (c !== '{' && c !== '[') continue;
    // Plain JSON.
    let end = matchBracket(text, i, false, budget);
    if (end > 0) {
      const v = parse(text.slice(i, end));
      if (v !== null && typeof v === 'object' && Object.keys(v).length > 0) {
        out.push({ start: i, end, value: v, escaped: false });
        i = end - 1;
        continue;
      }
    }
    // Escaped JSON: {\"key\":\"value\"}
    if (text.startsWith('\\"', i + 1) || (c === '[' && text.startsWith('{\\"', i + 1))) {
      end = matchBracket(text, i, true, budget);
      if (end > 0) {
        const unescaped = parse(`"${text.slice(i, end)}"`);
        const v = typeof unescaped === 'string' ? parse(unescaped) : undefined;
        if (v !== null && typeof v === 'object' && Object.keys(v).length > 0) {
          out.push({ start: i, end, value: v, escaped: true });
          i = end - 1;
        }
      }
    }
  }
  return out;
}

/** Serialises a masked segment back in the same style (plain or escaped). */
export function serializeSegment(value: unknown, escaped: boolean): string {
  const json = JSON.stringify(value, (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v));
  return escaped ? JSON.stringify(json).slice(1, -1) : json;
}
