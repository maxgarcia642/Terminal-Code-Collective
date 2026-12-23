/**
 * scripts.mjs — what a person types to walk through each of the 46 coursework
 * programs, and one thing that must appear on screen when they do.
 *
 * Python and C++ entries list the answers in the order the program asks for
 * them; the test types the next answer only when the program is waiting.
 * Java entries name each prompt, because the Java collective opens a second
 * Scanner on System.in and loses anything typed ahead of its questions — which
 * is exactly the behaviour a real keyboard has and a pasted block of input
 * does not.
 */

/**
 * "random: true" marks a program that draws random numbers. Its output is not
 * compared word for word with native Python: two native runs can agree by
 * chance (rock, paper, scissors does one time in three), and then the page's
 * own run "differs". tests/unit/scripts.test.js holds the marks to the source.
 */
const py = (n, answers, expect, extra = {}) => ({ id: `python-${n}`, choice: String(n), answers, expect, ...extra });

export const PYTHON = [
  py(1, [], /Chocolate Strawberry/),
  py(2, [], /After removing 4/),
  py(3, [], /Element at index 0/),
  py(4, ["Ada", "18", "2006"], /you'll be 100 years old/),
  py(5, [], /Missing numbers/),
  py(6, [], /GC Percentage/),
  py(7, ["10", "ADD", "5"], /15/),
  py(8, [], /Numbers divisible by 7/),
  py(9, ["Hello World 123", "No"], /total/i),
  py(10, ["5"], /area/i),
  py(11, ["Yes", "rock"], /rock|paper|scissors/i, { random: true }),
  py(12, ["5"], /area/i),
  py(13, ["Test123!"], /valid/i),
  py(14, Array(12).fill(""), /dictionary|key/i),
  py(15, [], /sum|random/i, { random: true }),
  py(16, ["100C", "F"], /fahrenheit|temperature|212/i),
  py(17, ["No"], /password is/i, { random: true }),
  py(18, ["current", "central"], /Current Time/, { random: true }),
  py(19, [], /product|multiplication|result/i),
  py(20, ["48", "18"], /\b6\b/),
  py(21, ["aa6???9"], /true|false/i),
  py(22, ["17"], /prime/i),
  py(23, ["central"], /dark|time/i),
  py(24, ["HELLO"], /HELLO|match|target/i, { random: true }),
  py(25, ["Heads"], /heads|tails/i, { slow: true, random: true }),
  py(26, ["1", "-5", "6"], /root/i),
];

/**
 * Challenge 27 is a timed story: the narration is typed out a character at a
 * time, and the mission fails when the agent answers too slowly. The test
 * answers slowly on purpose, so it has to wait for each prompt.
 */
export const PYTHON_STORY = {
  id: "python-27",
  steps: [
    { waitFor: "Enter your challenge number", send: "27" },
    { waitFor: "Who are you", delayMs: 11000, send: "Agent" },
    { waitFor: "passcode", send: "too-slow" },
    { waitFor: "Press Enter to return", send: "" },
    { waitFor: "Enter your challenge number", send: "0" },
  ],
  expect: /MISSION FAILED/,
};

export const CPP = [
  { id: "cpp-1", choice: "1", answers: ["42", "100"], exit: "3", expect: /You will need to supply 4 water stations/ },
  { id: "cpp-2", choice: "2", answers: ["c", "y", "cash", "20"], exit: "3", expect: /Ugh Boots/ },
];

const java = (choice, prompts, expect, extra = {}) => ({
  id: `java-${choice}`,
  steps: [
    { waitFor: "Enter your choice:", send: String(choice) },
    ...prompts.map(([waitFor, send]) => ({ waitFor, send })),
    { waitFor: "Press Enter to return", send: "" },
    { waitFor: "Enter your choice:", send: "0" },
  ],
  expect,
  ...extra,
});

export const JAVA = [
  java(1, [["How many pounds", "10"]], /kg/),
  java(2, [["How many miles", "100"], ["How many gallons", "5"], ["pay per gallon", "3"]], /total cost/i),
  java(3, [], /Rounded to two decimal places/),
  java(4, [["Enter 'Heads' or 'Tails'", "Heads"]], /Heads|Tails/),
  java(5, [], /Randomly selected item/),
  java(6, [], /COMMUNICATION TERMINATED/, { slow: true }),
  java(7, [["Please drop a", "1"], ["Please drop a", "7"], ["Please drop a", "2"], ["Please drop a", "7"], ["Please drop a", "3"], ["Please drop a", "7"], ["Please drop a", "4"]], /won with four in a row|draw/),
  java(8, [["circle1's center x", "0"], ["circle1's center y", "0"], ["circle1's radius", "1"], ["circle2's center x", "3"], ["circle2's center y", "0"], ["circle2's radius", "1"]], /Circle #2/),
  java(9, [["center to a vertex", "5"], ["rounded", "no"]], /area of the pentagon/i),
  java(10, [["Enter a SSN", "123-45-6789"]], /Social Security Number is valid/),
  java(11, [["Enter your Name", "Max"]], /20 characters/),
  java(12, [["university tuition", "10000"], ["percent increase", "0.05"], ["How many years", "2"]], /total cost/i),
  java(13, [["Enter a number (up to 9 digits)", "122333"]], /maximum digit/),
  java(14, [], /Total summed/),
  java(15, [], /Result of exp/),
  java(16, [["Enter a number:", "5"]], /5! = 120/),
  java(17, [["Latitude (in degrees)", "36.1"], ["Longitude (in degrees)", "-94.1"], ["Latitude (in degrees)", "40.7"], ["Longitude (in degrees)", "-74.0"]], /km/),
];

/**
 * One small program per language, written the ordinary way for that language:
 * print a prompt, read a line, answer. `where` says which tier must run it.
 */
export const GENERATED = [
  { id: "generated-python", where: "page", file: "hello.py", code: 'name = input("name: ")\nprint("hello " + name)\n' },
  { id: "generated-javascript", where: "page", file: "hello.js", code: 'const name = prompt("name: ");\nconsole.log("hello " + name);\n' },
  {
    id: "generated-java",
    where: "runner",
    file: "Hello.java",
    code: 'import java.util.Scanner;\npublic class Hello {\n  public static void main(String[] args) {\n    Scanner in = new Scanner(System.in);\n    System.out.print("name: ");\n    System.out.println("hello " + in.nextLine());\n  }\n}\n',
  },
  { id: "generated-c", where: "runner", file: "hello.c", code: '#include <stdio.h>\nint main(void) {\n  char name[64];\n  printf("name: ");\n  if (scanf("%63s", name) != 1) return 1;\n  printf("hello %s\\n", name);\n  return 0;\n}\n' },
  { id: "generated-cpp", where: "runner", file: "hello.cpp", code: '#include <iostream>\n#include <string>\nint main() {\n  std::string name;\n  std::cout << "name: ";\n  std::getline(std::cin, name);\n  std::cout << "hello " << name << std::endl;\n}\n' },
  { id: "generated-rust", where: "runner", file: "hello.rs", code: 'use std::io::{self, Write};\nfn main() {\n    print!("name: ");\n    io::stdout().flush().unwrap();\n    let mut name = String::new();\n    io::stdin().read_line(&mut name).unwrap();\n    println!("hello {}", name.trim());\n}\n' },
  {
    id: "generated-typescript",
    where: "runner",
    file: "hello.ts",
    code: 'import * as readline from "node:readline";\nconst rl = readline.createInterface({ input: process.stdin, output: process.stdout });\nconst greet = (name: string): string => "hello " + name;\nrl.question("name: ", (name: string): void => { console.log(greet(name)); rl.close(); });\n',
  },
];
