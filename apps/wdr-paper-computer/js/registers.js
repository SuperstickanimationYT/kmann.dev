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

export function createRegisterCards({ list, onStartChange }) {
  let cards = [];

  function createCard(register) {
    const card = element('li', 'register');
    const name = element('h3', 'register-name');
    name.textContent = `Register ${register + 1}`;
    const now = element('strong', 'register-now');
    const matches = element('div', 'matches');
    matches.setAttribute('aria-hidden', 'true');
    const more = element('span', 'matches-more');

    const startLabel = element('label', 'register-start-label');
    const start = element('input', 'register-start');
    Object.assign(start, { type: 'number', min: -MAX_START, max: MAX_START, step: 1 });
    start.setAttribute('aria-label', `Starting matches in register ${register + 1}`);
    start.addEventListener('input', () => onStartChange(register, startCount(start.value)));
    startLabel.append('Start', start);

    card.append(name, now, matches, more, startLabel);
    return { card, start, now, matches, more, count: null };
  }

  return {
    showStarts(starts, registerCount) {
      if (cards.length !== registerCount) {
        cards = Array.from({ length: registerCount }, (_, register) => cards[register] || createCard(register));
        list.replaceChildren(...cards.map(({ card }) => card));
      }
      cards.forEach(({ start }, register) => {
        if (document.activeElement !== start) start.value = starts[register] || 0;
      });
    },
    showCounts(counts, { flagChanges }) {
      cards.forEach((shown, register) => {
        const count = counts[register];
        shown.card.classList.toggle('is-changed', flagChanges && shown.count !== count);
        if (shown.count === count) return;
        shown.count = count;
        shown.now.textContent = count.toLocaleString('en-US');
        drawMatches(shown.matches, count);
        shown.more.textContent = Math.abs(count) > MAX_DRAWN ? `and ${(Math.abs(count) - MAX_DRAWN).toLocaleString('en-US')} more` : '';
      });
    },
  };
}
