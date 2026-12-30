/**
 * Finds `object.name = value` in the source text of a YouTube TV function.
 *
 * ui/customUI.js uses it to learn the minified method names of the player
 * controls. Up to 5.1 a complete JavaScript parser (esprima) was shipped for
 * this one question. It was the largest part of YTArk's script, it built a
 * syntax tree of the whole class, and it stops at syntax newer than 2017, so
 * a single `?.` in YouTube's code would have switched the player buttons off.
 *
 * This reads the text once, token by token. It only needs to know where
 * strings, templates, regular expressions, comments and brackets begin and
 * end, which does not change with new syntax.
 */

const WORD = /[A-Za-z0-9_$\u0080-\uffff#]/;
/** After these a `/` starts a regular expression, not a division. */
const BEFORE_EXPRESSION = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new',
  'else', 'do', 'instanceof', 'yield', 'await', 'extends', 'default']);
const DECLARES = new Set(['const', 'let', 'var']);
/** Words that carry an expression on over a line break. */
const CONTINUES = new Set(['in', 'instanceof', 'of']);
const PUNCTUATORS = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=',
  '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**'];
const ASSIGNS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=', '**=', '&&=', '||=', '??=']);
const CLOSES = { '(': ')', '[': ']', '{': '}' };

function endOfString(code, start) {
  const quote = code[start];
  let index = start + 1;
  while (index < code.length && code[index] !== quote) index += code[index] === '\\' ? 2 : 1;
  return index + 1;
}

function endOfRegex(code, start) {
  let index = start + 1;
  let inClass = false;
  for (; index < code.length; index += 1) {
    const char = code[index];
    if (char === '\\') index += 1;
    else if (char === '\n') throw new Error('unterminated regular expression');
    else if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    else if (char === '/' && !inClass) break;
  }
  index += 1;
  while (index < code.length && WORD.test(code[index])) index += 1;
  return index;
}

/** Tokens of `code` from `from`, or up to the `}` that closes a template's `${`. */
function tokenize(code, from = 0, inTemplate = false) {
  const tokens = [];
  const open = [];
  let index = from;
  let newline = false;
  const add = (kind, end) => {
    tokens.push({ kind, start: index, end, text: kind === 'punctuator' || kind === 'word' ? code.slice(index, end) : '', newline, pair: -1 });
    newline = false;
    index = end;
  };
  while (index < code.length) {
    const char = code[index];
    if (char === '\n') { newline = true; index += 1; continue; }
    if (/\s/.test(char)) { index += 1; continue; }
    if (char === '/' && code[index + 1] === '/') {
      while (index < code.length && code[index] !== '\n') index += 1;
      continue;
    }
    if (char === '/' && code[index + 1] === '*') {
      const end = code.indexOf('*/', index + 2);
      if (end < 0) throw new Error('unterminated comment');
      if (code.slice(index, end).includes('\n')) newline = true;
      index = end + 2;
      continue;
    }
    if (char === '"' || char === "'") { add('value', endOfString(code, index)); continue; }
    if (char === '`') {
      let end = index + 1;
      while (end < code.length && code[end] !== '`') {
        if (code[end] === '\\') end += 2;
        else if (code[end] === '$' && code[end + 1] === '{') end = tokenize(code, end + 2, true).end;
        else end += 1;
      }
      add('value', end + 1);
      continue;
    }
    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(code[index + 1] || ''))) {
      let end = index + 1;
      while (end < code.length && (/[A-Za-z0-9_.]/.test(code[end])
        || (/[+-]/.test(code[end]) && /[eE]/.test(code[end - 1]) && !/^0x/i.test(code.slice(index, index + 2))))) end += 1;
      add('value', end);
      continue;
    }
    if (WORD.test(char)) {
      let end = index + 1;
      while (end < code.length && WORD.test(code[end])) end += 1;
      add('word', end);
      continue;
    }
    const last = tokens[tokens.length - 1];
    if (char === '/' && (!last || (last.kind === 'word' ? BEFORE_EXPRESSION.has(last.text) && !isProperty(tokens, tokens.length - 1)
      : last.kind === 'punctuator' && ![')', ']', '}', '++', '--'].includes(last.text)))) {
      add('value', endOfRegex(code, index));
      continue;
    }
    let text = PUNCTUATORS.find(candidate => code.startsWith(candidate, index)) || char;
    if (text === '?.' && /[0-9]/.test(code[index + 2] || '')) text = '?'; // a ? .5 : b
    if (inTemplate && text === '}' && !open.length) return { tokens, end: index + 1 };
    add('punctuator', index + text.length);
    const position = tokens.length - 1;
    if (CLOSES[text]) open.push(position);
    else if (text === ')' || text === ']' || text === '}') {
      const opener = open.pop();
      if (opener === undefined || CLOSES[tokens[opener].text] !== text) throw new Error('unbalanced brackets');
      tokens[opener].pair = position;
      tokens[position].pair = opener;
    }
  }
  if (inTemplate || open.length) throw new Error('unexpected end of source');
  return { tokens, end: index };
}

function isProperty(tokens, position) {
  const before = tokens[position - 1];
  return !!before && (before.text === '.' || before.text === '?.');
}

/** Can `token` be the last one of a complete expression? */
function endsValue(tokens, position) {
  const token = tokens[position];
  if (token.kind === 'value') return true;
  if (token.kind === 'word') return !BEFORE_EXPRESSION.has(token.text) || isProperty(tokens, position);
  return [')', ']', '}', '++', '--'].includes(token.text);
}

/** First token of the `a.b[c].d` that ends at `position`, or -1 when there is no property in it. */
function startOfTarget(tokens, position) {
  let at = position;
  let property = false;
  for (;;) {
    const token = tokens[at];
    if (!token) return -1;
    if (token.text === ']' || token.text === ')') {
      const opener = token.pair;
      const before = tokens[opener - 1];
      // `const [a, b] = c` declares names; nothing is assigned to a property.
      const attached = !!before && !DECLARES.has(before.text) && before.text !== '}' && endsValue(tokens, opener - 1);
      if (!attached) return property && token.text === ')' ? opener : -1;
      if (token.text === ']') property = true;
      at = opener - 1;
      continue;
    }
    if (token.kind !== 'word') return -1;
    if (!isProperty(tokens, at)) return property ? at : -1;
    property = true;
    at -= 2;
  }
}

/** Last token of the expression that starts at `position`. */
function endOfValue(tokens, position) {
  let choices = 0;
  let at = position;
  for (; at < tokens.length; at += 1) {
    const { text, newline, kind } = tokens[at];
    if (kind === 'punctuator') {
      if (text === ',' || text === ';' || text === ')' || text === ']' || text === '}') break;
      if (text === '?') choices += 1;
      else if (text === ':') { if (choices === 0) break; choices -= 1; }
    }
    // A statement that ends with its line instead of a semicolon.
    if (newline && at > position && endsValue(tokens, at - 1) && kind !== 'punctuator' && !CONTINUES.has(text)) break;
    if (tokens[at].pair > at) at = tokens[at].pair;
  }
  return at - 1;
}

/**
 * Every assignment to a property, in the order of the source.
 * @returns {{left: string, rhs: string}[]}
 */
export function extractAssignedFunctions(code) {
  const { tokens } = tokenize(String(code));
  const found = [];
  for (let position = 1; position < tokens.length - 1; position += 1) {
    if (tokens[position].kind !== 'punctuator' || !ASSIGNS.has(tokens[position].text)) continue;
    const start = startOfTarget(tokens, position - 1);
    if (start < 0) continue;
    const end = endOfValue(tokens, position + 1);
    if (end <= position) continue;
    found.push({
      left: code.slice(tokens[start].start, tokens[position - 1].end),
      rhs: code.slice(tokens[position + 1].start, tokens[end].end),
    });
  }
  return found;
}
