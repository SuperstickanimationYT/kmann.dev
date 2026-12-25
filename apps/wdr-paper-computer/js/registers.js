const GROUP_SIZE = 5;
const MAX_DRAWN = 200;
const MAX_START = 1_000_000;

function element(tag, className) {
  const created = document.createElement(tag);
  created.className = className;
  return created;
}

function drawMatches(box, count) {
  const drawn = Math.min(Math.abs(count), MAX_DRAWN);
  box.classList.toggle('is-negative', count < 0);
  const groups = Math.ceil(drawn / GROUP_SIZE);
  while (box.children.length > groups) box.lastChild.remove();
  while (box.children.length < groups) box.append(element('span', 'match-group'));
  [...box.children].forEach((group, position) => {
    group.style.setProperty('--matches', Math.min(GROUP_SIZE, drawn - position * GROUP_SIZE));
  });
}

function startCount(text) {
  const count = Math.trunc(Number(text));
  return Math.min(MAX_START, Math.max(-MAX_START, count)) || 0;
}

export function createRegisterTable({ body, onStartChange }) {
  let rows = [];

  function createRow(register) {
    const row = element('tr', 'register');
    const name = element('th', 'register-name');
    name.scope = 'row';
    name.textContent = register + 1;

    const start = element('input', 'register-start');
    Object.assign(start, { type: 'number', min: -MAX_START, max: MAX_START, step: 1 });
    start.setAttribute('aria-label', `Starting matches in register ${register + 1}`);
    start.addEventListener('input', () => onStartChange(register, startCount(start.value)));

    const now = element('td', 'register-now');
    const matches = element('div', 'matches');
    matches.setAttribute('aria-hidden', 'true');
    const more = element('span', 'matches-more');

    const startCell = element('td', '');
    startCell.append(start);
    const matchesCell = element('td', 'register-matches');
    matchesCell.append(matches, more);
    row.append(name, startCell, now, matchesCell);
    return { row, start, now, matches, more, count: null };
  }

  return {
    showStarts(starts, registerCount) {
      if (rows.length !== registerCount) {
        rows = Array.from({ length: registerCount }, (_, register) => rows[register] || createRow(register));
        body.replaceChildren(...rows.map(({ row }) => row));
      }
      rows.forEach(({ start }, register) => {
        if (document.activeElement !== start) start.value = starts[register] || 0;
      });
    },
    showCounts(counts, { flagChanges }) {
      rows.forEach((cells, register) => {
        const count = counts[register];
        cells.row.classList.toggle('is-changed', flagChanges && cells.count !== count);
        if (cells.count === count) return;
        cells.count = count;
        cells.now.textContent = count.toLocaleString('en-US');
        drawMatches(cells.matches, count);
        cells.more.textContent = Math.abs(count) > MAX_DRAWN ? `and ${(Math.abs(count) - MAX_DRAWN).toLocaleString('en-US')} more` : '';
      });
    },
  };
}
