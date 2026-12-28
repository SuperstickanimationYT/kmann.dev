import { operationNamed, splitComment } from './language.js';

function span(className, text) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

function highlightedWord(word, version) {
  if (operationNamed(word, version)) return span('token-operation', word);
  if (/^[+-]?\d+$/.test(word)) return span('token-number', word);
  return word;
}

function highlighted(line, version) {
  const [code, comment] = splitComment(line);
  const words = code.split(/(\s+)/).filter(Boolean).map((word) => highlightedWord(word, version));
  return comment ? [...words, span('token-comment', comment)] : words;
}

export function createEditor({ scroller, rowList, input, onEdit }) {
  let rowElements = [];

  function rowOf(index) {
    return rowElements.find((row) => row.dataset.index === String(index));
  }

  function markCaretRow() {
    const caretRow = input.value.slice(0, input.selectionStart).split('\n').length - 1;
    rowElements.forEach((row, position) => row.classList.toggle('is-caret', position === caretRow));
  }

  function scrollToRow(row) {
    const above = row.offsetTop - scroller.scrollTop;
    const below = above + row.offsetHeight - scroller.clientHeight;
    if (above < 0) scroller.scrollTop += above;
    else if (below > 0) scroller.scrollTop += below;
  }

  input.addEventListener('input', () => onEdit(input.value));
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === input) markCaretRow();
  });

  return {
    show(source, { rows, instructions }, version) {
      const showJumpTargets = version === 'kmann314';
      if (input.value !== source) {
        input.value = source;
        input.setSelectionRange(0, 0);
      }
      rowElements = source.split('\n').map((line, position) => {
        const { index } = rows[position];
        const row = document.createElement('div');
        row.className = 'row';
        const code = span('code', '');
        code.append(...highlighted(line, version));
        row.append(span('line-number', index === null ? '' : index + 1), code);
        if (index !== null) {
          row.dataset.index = index;
          const { target, problem } = instructions[index];
          if (showJumpTargets && target !== undefined && !problem) row.append(span('jump-target', `→ line ${target + 1}`));
        }
        return row;
      });
      rowList.replaceChildren(...rowElements);
      markCaretRow();
    },
    markNext(index, { started }) {
      for (const row of rowElements) row.classList.remove('is-next', 'is-running');
      const row = rowOf(index);
      if (!row) return;
      row.classList.add('is-next');
      row.classList.toggle('is-running', started);
      if (started) scrollToRow(row);
    },
    markProblems(indexes) {
      for (const row of rowElements) row.classList.toggle('is-problem', indexes.includes(Number(row.dataset.index)));
      if (indexes.length) scrollToRow(rowOf(indexes[0]));
    },
  };
}
