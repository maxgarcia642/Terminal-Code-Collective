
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
  };
  return displayNames[key] || key;
}

export function getSupportedLanguages() {
  return Object.values(LANGUAGES);
}


