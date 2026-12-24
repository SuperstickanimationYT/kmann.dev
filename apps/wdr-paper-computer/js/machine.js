export function createMachine({ instructions, registerCount }, starts = []) {
  const registers = Array.from({ length: registerCount }, (_, index) => starts[index] || 0);
  const machine = { registers, next: 0, steps: 0, outcome: null };

  function execute({ operation, argument, target }) {
    const register = argument - 1;
    switch (operation) {
      case 'inc':
        registers[register] += 1;
        return machine.next + 1;
      case 'dec':
        registers[register] -= 1;
        return machine.next + 1;
      case 'isz':
        return machine.next + (registers[register] === 0 ? 2 : 1);
      case 'jmp':
        return target;
    }
  }

  machine.step = () => {
    if (machine.outcome) return;
    const instruction = instructions[machine.next];
    if (!instruction) {
      machine.outcome = { kind: 'ran-off' };
      return;
    }
    if (instruction.operation === 'dec' && registers[instruction.argument - 1] === 0) {
      machine.outcome = { kind: 'empty-register', register: instruction.argument };
      return;
    }
    machine.steps += 1;
    if (instruction.operation === 'stp') {
      machine.outcome = { kind: 'stopped' };
      return;
    }
    machine.next = execute(instruction);
    if (machine.next >= instructions.length) machine.outcome = { kind: 'ran-off' };
  };

  return machine;
}

export function createBrentLoopDetector(machine) {
  const snapshot = () => ({ next: machine.next, registers: [...machine.registers] });
  let remembered = snapshot();
  let stepsSince = 0;
  let patience = 1;

  return function hasRepeated() {
    if (machine.next === remembered.next && machine.registers.every((count, index) => count === remembered.registers[index])) return true;
    stepsSince += 1;
    if (stepsSince === patience) {
      remembered = snapshot();
      stepsSince = 0;
      patience *= 2;
    }
    return false;
  };
}
