export const MIN_REGISTERS = 4;
export const MAX_REGISTERS = 64;

const JUMP_TARGETS = {
  original: (argument) => argument - 1,
  kmann314: (argument, index) => index + argument,
};

const OPERATIONS = {
  inc: { argument: 'register' },
  dec: { argument: 'register' },
  isz: { argument: 'register' },
  jmp: { argument: 'jump' },
  stp: { argument: null },
};
const SPELLINGS = { stop: 'stp' };

export function operationNamed(word) {
  const name = word.toLowerCase();
  const operation = SPELLINGS[name] || name;
  return Object.hasOwn(OPERATIONS, operation) ? operation : null;
}

export function splitComment(line) {
  const start = line.indexOf('#');
  return start < 0 ? [line, ''] : [line.slice(0, start), line.slice(start)];
}

function readInstruction(code) {
  const [word, ...rest] = code.trim().split(/\s+/);
  const operation = operationNamed(word);
  if (!operation) return { problem: `"${word}" isn't an instruction. Use inc, dec, jmp, isz or stp.` };

  const kind = OPERATIONS[operation].argument;
  if (!kind) return rest.length ? { problem: `${operation} takes no number.` } : { operation };

  const noun = kind === 'register' ? 'a register number' : 'a line number';
  if (!rest.length) return { problem: `${operation} needs ${noun} after it.` };
  if (rest.length > 1) return { problem: 'Write one instruction per line. Comments start with #.' };
  if (!/^[+-]?\d+$/.test(rest[0])) return { problem: `"${rest[0]}" isn't a whole number.` };

  const argument = Number(rest[0]);
  if (kind === 'register' && (argument < 1 || argument > MAX_REGISTERS)) {
    return { problem: `There is no register ${argument}. Registers go from 1 to ${MAX_REGISTERS}.` };
  }
  return { operation, argument };
}

function jumpProblem(target, instructionCount) {
  const exists = target >= 0 && target <= instructionCount;
  return exists ? null : `This jumps to line ${target + 1}, which doesn't exist.`;
}

export function parseProgram(source, version) {
  const instructions = [];
  const rows = source.split('\n').map((line) => {
    const [code] = splitComment(line);
    if (!code.trim()) return { index: null };
    const index = instructions.length;
    instructions.push(readInstruction(code));
    return { index };
  });

  let registerCount = MIN_REGISTERS;
  instructions.forEach((instruction, index) => {
    if (instruction.problem || instruction.argument === undefined) return;
    if (instruction.operation === 'jmp') {
      instruction.target = JUMP_TARGETS[version](instruction.argument, index);
      instruction.problem = jumpProblem(instruction.target, instructions.length);
    } else {
      registerCount = Math.max(registerCount, instruction.argument);
    }
  });

  const problems = instructions.flatMap(({ problem }, index) => (problem ? [{ index, message: problem }] : []));
  return { rows, instructions, problems, registerCount };
}
