
export const LANGUAGES = {
  PYTHON: 'python',
  JAVASCRIPT: 'javascript',
  JAVA: 'java',
  CPP: 'cpp',
  C: 'c',
  CSHARP: 'csharp',
  GO: 'go',
  RUST: 'rust',
  RUBY: 'ruby',
  PHP: 'php',
  TYPESCRIPT: 'typescript',
  SWIFT: 'swift',
  KOTLIN: 'kotlin',
  SCALA: 'scala',
  R: 'r',
  PERL: 'perl',
  LUA: 'lua',
  BASH: 'bash',
  HASKELL: 'haskell',
  BRAINFUCK: 'brainfuck',
  SQL: 'sql',
};

const LANGUAGE_VERSIONS = {
  [LANGUAGES.PYTHON]: '3.10.0',
  [LANGUAGES.JAVASCRIPT]: '18.15.0',
  [LANGUAGES.JAVA]: '15.0.2',
  [LANGUAGES.CPP]: '10.2.0',
  [LANGUAGES.C]: '10.2.0',
  [LANGUAGES.CSHARP]: '6.12.0',
  [LANGUAGES.GO]: '1.16.2',
  [LANGUAGES.RUST]: '1.68.2',
  [LANGUAGES.RUBY]: '3.0.1',
  [LANGUAGES.PHP]: '8.2.3',
  [LANGUAGES.TYPESCRIPT]: '5.0.3',
  [LANGUAGES.SWIFT]: '5.3.3',
  [LANGUAGES.KOTLIN]: '1.8.20',
  [LANGUAGES.SCALA]: '3.2.2',
  [LANGUAGES.R]: '4.1.1',
  [LANGUAGES.PERL]: '5.36.0',
  [LANGUAGES.LUA]: '5.4.4',
  [LANGUAGES.BASH]: '5.2.0',
  [LANGUAGES.HASKELL]: '9.0.1',
};

const API_LANGUAGE_NAMES = {
  [LANGUAGES.PYTHON]: 'python',
  [LANGUAGES.JAVASCRIPT]: 'javascript',
  [LANGUAGES.JAVA]: 'java',
  [LANGUAGES.CPP]: 'c++',
  [LANGUAGES.C]: 'c',
  [LANGUAGES.CSHARP]: 'csharp',
  [LANGUAGES.GO]: 'go',
  [LANGUAGES.RUST]: 'rust',
  [LANGUAGES.RUBY]: 'ruby',
  [LANGUAGES.PHP]: 'php',
  [LANGUAGES.TYPESCRIPT]: 'typescript',
  [LANGUAGES.SWIFT]: 'swift',
  [LANGUAGES.KOTLIN]: 'kotlin',
  [LANGUAGES.SCALA]: 'scala',
  [LANGUAGES.R]: 'r',
  [LANGUAGES.PERL]: 'perl',
  [LANGUAGES.LUA]: 'lua',
  [LANGUAGES.BASH]: 'bash',
  [LANGUAGES.HASKELL]: 'haskell',
};

// How a SQL script opens, once its leading comments are set aside: a statement
// keyword and then what only SQL puts after it, so that Python's `select = 3`
// and `with lock as (a, b):`, or a shell's `select x in ...`, `set -e` and
// `truncate -s 0 log` are not taken for one; or psql's \prompt, which the
// runner reads too. SET is how a file written by pg_dump begins.
const SQL_OPENINGS = [
  /^select\s+(?!\w+\s+in\s)[\w*'"(]/i,
  /^insert\s+into\s/i,
  /^update\s+\S+\s+set\s/i,
  /^delete\s+from\s/i,
  /^(?:create|alter|drop)\s+(?:or\s+replace\s+)?(?:temp(?:orary)?\s+|unlogged\s+|unique\s+|materialized\s+)?(?:table|view|index|function|procedure|trigger|schema|extension|type|domain|sequence|policy|role|user|database)\b/i,
  /^with\s+(?:recursive\s+)?\w+\s*(?:\([^)]*\)\s*)?as\s+(?:(?:not\s+)?materialized\s+)?\(\s*(?:select|insert|update|delete|values|with|table)\b/i,
  /^do\s+\$\w*\$/i,
  /^(?:begin\s*;|(?:begin|start)\s+(?:transaction|work)\b)/i,
  /^values\s*\(/i,
  /^explain\s+(?:\([^)]*\)\s*|(?:analyze|verbose|query\s+plan)\s+)*(?:select|insert|update|delete|merge|values|with|table|create|execute|declare|refresh)\b/i,
  /^truncate\s+(?:table\s+)?(?:only\s+)?(?:"[^"]+"|[a-z_][\w$]*)(?:\.(?:"[^"]+"|[\w$]+))?\s*(?:[*,;]|$|(?:restart|continue)\s+identity\b|(?:cascade|restrict)\b)/i,
  /^set\s+(?:(?:session|local)\s+)?[a-z_][\w.]*\s*(?:=|\bto\b)[^;\n]+;/i,
  /^(?:grant|revoke)\s+(?:grant\s+option\s+for\s+)?(?:all|select|insert|update|delete|truncate|references|trigger|usage|create|connect|temporary|temp|execute)\b[\w\s,()]*?\son\s/i,
  /^comment\s+on\s+(?:table|column|view|index|function|schema|type|trigger|policy|database|extension|role|constraint|materialized\s+view)\s/i,
  /^merge\s+into\s/i,
  /^\\prompt\s/,
];

/** What follows the comments a script opens with. One may hold another, as PostgreSQL has it. */
function afterSqlComments(code) {
  let at = 0;
  for (;;) {
    while (/\s/.test(code.charAt(at))) at += 1;
    if (code.startsWith('--', at)) {
      const end = code.indexOf('\n', at);
      if (end === -1) return '';
      at = end + 1;
    } else if (code.startsWith('/*', at)) {
      let depth = 0;
      do {
        if (at >= code.length) return ''; // never closed
        const two = code.slice(at, at + 2);
        if (two === '/*') depth += 1;
        else if (two === '*/') depth -= 1;
        at += two === '/*' || two === '*/' ? 2 : 1;
      } while (depth > 0);
    } else return code.slice(at);
  }
}

function createLanguageResult(key, confidence, method) {
  return {
    key,
    name: API_LANGUAGE_NAMES[key] || key,
    version: LANGUAGE_VERSIONS[key] || '1.0.0',
    confidence,
    method
  };
}

export function detectLanguage(code, filename = '') {
  code = code.trim();

  const extensionMap = {
    'py': LANGUAGES.PYTHON,
    'js': LANGUAGES.JAVASCRIPT,
    'mjs': LANGUAGES.JAVASCRIPT,
    'cjs': LANGUAGES.JAVASCRIPT,
    'ts': LANGUAGES.TYPESCRIPT,
    'mts': LANGUAGES.TYPESCRIPT,
    'bf': LANGUAGES.BRAINFUCK,
    'b': LANGUAGES.BRAINFUCK,
    'java': LANGUAGES.JAVA,
    'cpp': LANGUAGES.CPP,
    'cc': LANGUAGES.CPP,
    'cxx': LANGUAGES.CPP,
    'c': LANGUAGES.C,
    'cs': LANGUAGES.CSHARP,
    'go': LANGUAGES.GO,
    'rs': LANGUAGES.RUST,
    'rb': LANGUAGES.RUBY,
    'php': LANGUAGES.PHP,
    'swift': LANGUAGES.SWIFT,
    'kt': LANGUAGES.KOTLIN,
    'scala': LANGUAGES.SCALA,
    'r': LANGUAGES.R,
    'pl': LANGUAGES.PERL,
    'lua': LANGUAGES.LUA,
    'sh': LANGUAGES.BASH,
    'hs': LANGUAGES.HASKELL,
    'sql': LANGUAGES.SQL,
  };

  if (filename) {
    const ext = filename.split('.').pop().toLowerCase();
    if (extensionMap[ext]) {
      return createLanguageResult(extensionMap[ext], 100, 'extension');
    }
  }

  // Order matters. The first version tested for Python first, and Python's
  // `print(` also matches Java's System.out.print( — so pasted Java was run as
  // Python. The most distinctive languages are now tested first.
  const has = (...needles) => needles.some((n) => code.includes(n));

  if (code.length >= 3 && /^[+\-<>\[\].,\s]+$/.test(code) && /[\[\].,]/.test(code)) {
    return createLanguageResult(LANGUAGES.BRAINFUCK, 95, 'pattern');
  }
  // SQL comes before the scripting languages: `create function` holds the word
  // "function", which read as JavaScript, and a plain query read as nothing
  // and so as Python. The runner offers SQL; the page could never reach it.
  const statement = afterSqlComments(code);
  if (SQL_OPENINGS.some((opening) => opening.test(statement))) {
    return createLanguageResult(LANGUAGES.SQL, 85, 'pattern');
  }
  if (has('public static void main', 'System.out.print', 'import java.')) {
    return createLanguageResult(LANGUAGES.JAVA, 90, 'pattern');
  }
  if (has('fn main()', 'use std::', 'println!(')) {
    return createLanguageResult(LANGUAGES.RUST, 95, 'pattern');
  }
  if (has('package main', 'func main()')) {
    return createLanguageResult(LANGUAGES.GO, 95, 'pattern');
  }
  if (has('#include')) {
    const cxx = has('iostream', 'std::', 'cout', 'cin', 'using namespace', 'class ', 'template<', 'template <', '<vector>', '<string>');
    return createLanguageResult(cxx ? LANGUAGES.CPP : LANGUAGES.C, 90, 'pattern');
  }
  if (has('std::', 'cout <<', 'cin >>')) {
    return createLanguageResult(LANGUAGES.CPP, 85, 'pattern');
  }
  const scriptLike = has('console.log', 'require(', '=>', 'function ', 'const ', 'let ', 'prompt(');
  if (scriptLike && !/^\s*(def |from \w+ import |import \w+\s*$)/m.test(code)) {
    const typed = /\binterface\s+\w+\s*\{|:\s*(string|number|boolean|void|any)\b|\bas\s+(string|number|const)\b/.test(code);
    return createLanguageResult(typed ? LANGUAGES.TYPESCRIPT : LANGUAGES.JAVASCRIPT, typed ? 85 : 80, 'pattern');
  }
  if (has('def ', 'print(', 'input(') || (has('import ') && has(':'))) {
    return createLanguageResult(LANGUAGES.PYTHON, 85, 'pattern');
  }
  return createLanguageResult(LANGUAGES.PYTHON, 50, 'default');
}

export function getLanguageDisplayName(language) {
  const key = typeof language === 'object' ? language.key : language;
  const displayNames = {
    [LANGUAGES.PYTHON]: 'Python',
    [LANGUAGES.JAVASCRIPT]: 'JavaScript',
    [LANGUAGES.JAVA]: 'Java',
    [LANGUAGES.CPP]: 'C++',
    [LANGUAGES.C]: 'C',
    [LANGUAGES.CSHARP]: 'C#',
    [LANGUAGES.GO]: 'Go',
    [LANGUAGES.RUST]: 'Rust',
    [LANGUAGES.RUBY]: 'Ruby',
    [LANGUAGES.PHP]: 'PHP',
    [LANGUAGES.TYPESCRIPT]: 'TypeScript',
    [LANGUAGES.SWIFT]: 'Swift',
    [LANGUAGES.KOTLIN]: 'Kotlin',
    [LANGUAGES.SCALA]: 'Scala',
    [LANGUAGES.R]: 'R',
    [LANGUAGES.PERL]: 'Perl',
    [LANGUAGES.LUA]: 'Lua',
    [LANGUAGES.BASH]: 'Bash',
    [LANGUAGES.HASKELL]: 'Haskell',
    [LANGUAGES.BRAINFUCK]: 'Brainfuck',
    [LANGUAGES.SQL]: 'SQL',
  };
  return displayNames[key] || key;
}

export function getSupportedLanguages() {
  return Object.values(LANGUAGES);
}


