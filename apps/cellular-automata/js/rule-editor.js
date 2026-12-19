import {
  MAX_LINE_REACH, MAX_PLANE_REACH, MAX_STATES, neighbourhood,
} from './engine.js';
import { stateColour } from './palette.js';

const make = (tag, properties = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};

const choice = (value, text, current) => new Option(text, String(value), false, String(value) === String(current));
const asTarget = (value) => (/^\d+$/.test(value) ? Number(value) : value);
const states = (count) => [...Array(count).keys()];

const measureOf = ({ what, state }) => (what === 'count' ? `count:${state}` : what);

function placeholderFor(what, span) {
  if (what === 'pattern') return `${span} cells, e.g. ${'1?0'.padEnd(span, '?')}`;
  return 'e.g. 2,3 or 2-4 or 5+';
}

export class RuleEditor {
  constructor(root, { onChange, onCopyClassic }) {
    this.root = root;
    this.onChange = onChange;
    this.onCopyClassic = onCopyClassic;
  }

  load(definition, dimensions) {
    this.definition = definition;
    this.dimensions = dimensions;
    this.render();
  }

  get span() {
    return 2 * this.definition.reach + 1;
  }

  render() {
    const rule = this.definition;
    this.swatches = make('div', { className: 'ca-swatches', ariaLabel: 'State colours' });
    this.lines = make('ol', { className: 'ca-lines' });
    this.otherwise = make('div', { className: 'ca-otherwise' });
    this.report = make('p', { className: 'ca-hint', role: 'status' });

    const reachLimit = this.dimensions === 1 ? MAX_LINE_REACH : MAX_PLANE_REACH;
    const header = make('div', { className: 'ca-pair' }, [
      this.numberField('States', rule.states, 2, MAX_STATES, (value) => this.setStates(value)),
      this.numberField(this.dimensions === 1 ? 'Reach each side' : 'Reach', rule.reach, 1, reachLimit, (value) => {
        rule.reach = value;
        this.renderLines();
        this.onChange();
      }),
    ]);
    const shape = this.dimensions === 2 ? this.shapeField() : '';

    const addLine = make('button', { type: 'button', textContent: '+ Line' });
    addLine.addEventListener('click', () => {
      rule.lines.push({ from: 'any', when: [{ what: 'count', state: 1, values: '3' }], to: 1 });
      this.renderLines();
      this.onChange();
      this.lines.lastElementChild?.querySelector('select')?.focus();
    });
    const copyClassic = make('button', { type: 'button', textContent: 'Copy the classic rule' });
    copyClassic.addEventListener('click', () => this.onCopyClassic());

    this.root.replaceChildren(
      header,
      shape,
      this.swatches,
      make('p', { className: 'ca-hint', textContent: 'Lines are checked from the top. The first line that fits a cell decides its next state.' }),
      this.lines,
      make('div', { className: 'ca-buttons' }, [addLine, copyClassic]),
      this.otherwise,
      this.report,
    );
    this.renderSwatches();
    this.renderLines();
    this.renderOtherwise();
  }

  numberField(label, value, min, max, apply) {
    const input = make('input', { type: 'number', min, max, step: 1, value, inputMode: 'numeric' });
    input.addEventListener('change', () => {
      const clamped = Math.max(min, Math.min(max, Math.round(Number(input.value) || min)));
      input.value = clamped;
      apply(clamped);
    });
    return make('label', { className: 'ca-field' }, [make('span', { textContent: label }), input]);
  }

  shapeField() {
    const select = make('select', {}, [
      choice('moore', 'Square (Moore)', this.definition.shape),
      choice('vonNeumann', 'Diamond (von Neumann)', this.definition.shape),
    ]);
    select.addEventListener('change', () => {
      this.definition.shape = select.value;
      this.onChange();
    });
    return make('label', { className: 'ca-field' }, [make('span', { textContent: 'Neighbourhood' }), select]);
  }

  setStates(count) {
    const rule = this.definition;
    const fit = (value) => (typeof value === 'number' ? Math.min(value, count - 1) : value);
    rule.states = count;
    rule.otherwise = fit(rule.otherwise);
    for (const line of rule.lines) {
      line.from = fit(line.from);
      line.to = fit(line.to);
      for (const condition of line.when) condition.state = fit(condition.state);
    }
    this.renderSwatches();
    this.renderLines();
    this.renderOtherwise();
    this.onChange();
  }

  renderSwatches() {
    this.swatches.replaceChildren(...states(this.definition.states).map((state) => make('span', {
      className: 'ca-swatch',
      textContent: state.toString(16),
      title: `State ${state}`,
      style: `--swatch: ${stateColour(state)}`,
    })));
  }

  renderLines() {
    this.lines.replaceChildren(...this.definition.lines.map((line, index) => this.lineItem(line, index)));
  }

  lineItem(line, index) {
    const count = this.definition.states;
    const from = make('select', { ariaLabel: `Line ${index + 1}: which cells` }, [
      choice('any', 'any', line.from),
      ...states(count).map((state) => choice(state, String(state), line.from)),
    ]);
    from.addEventListener('change', () => {
      line.from = asTarget(from.value);
      this.onChange();
    });
    const to = make('select', { ariaLabel: `Line ${index + 1}: next state` }, [
      ...states(count).map((state) => choice(state, String(state), line.to)),
      choice('next', 'next state', line.to),
      choice('same', 'unchanged', line.to),
    ]);
    to.addEventListener('change', () => {
      line.to = asTarget(to.value);
      this.onChange();
    });

    const remove = make('button', { type: 'button', className: 'ca-icon', textContent: '×', ariaLabel: `Remove line ${index + 1}` });
    remove.addEventListener('click', () => {
      this.definition.lines.splice(index, 1);
      this.renderLines();
      this.onChange();
    });
    const addCondition = make('button', { type: 'button', className: 'ca-link', textContent: '+ condition' });
    addCondition.addEventListener('click', () => {
      line.when.push({ what: 'count', state: 1, values: '1+' });
      this.renderLines();
      this.onChange();
    });

    return make('li', { className: 'ca-line' }, [
      make('div', { className: 'ca-line-row' }, [
        make('span', { className: 'ca-line-number', textContent: index + 1 }),
        make('label', { className: 'ca-inline' }, [make('span', { textContent: 'A cell in state' }), from]),
        remove,
      ]),
      ...line.when.map((condition, position) => this.conditionRow(line, condition, index, position)),
      make('div', { className: 'ca-line-row' }, [
        addCondition,
        make('label', { className: 'ca-inline' }, [make('span', { textContent: 'becomes' }), to]),
      ]),
    ]);
  }

  conditionRow(line, condition, index, position) {
    const count = this.definition.states;
    const measure = make('select', { ariaLabel: `Line ${index + 1}, condition ${position + 1}: what to measure` }, [
      ...states(count).map((state) => choice(`count:${state}`, `count of ${state}`, measureOf(condition))),
      choice('count:next', 'count of next state', measureOf(condition)),
      choice('sum', 'sum of neighbours', measureOf(condition)),
      choice('total', 'sum incl. the cell', measureOf(condition)),
      ...(this.dimensions === 1 ? [choice('pattern', 'exact pattern', measureOf(condition))] : []),
    ]);
    const values = make('input', {
      type: 'text',
      value: condition.values,
      placeholder: placeholderFor(condition.what, this.span),
      autocomplete: 'off',
      spellcheck: false,
      ariaLabel: `Line ${index + 1}, condition ${position + 1}: allowed values`,
    });
    values.dataset.condition = `${index}:${position}`;
    measure.addEventListener('change', () => {
      const [what, state = '1'] = measure.value.split(':');
      condition.what = what;
      condition.state = asTarget(state);
      values.placeholder = placeholderFor(what, this.span);
      this.onChange();
    });
    values.addEventListener('change', () => {
      condition.values = values.value;
      this.onChange();
    });
    const remove = make('button', { type: 'button', className: 'ca-icon', textContent: '×', ariaLabel: `Remove condition ${position + 1} of line ${index + 1}` });
    remove.addEventListener('click', () => {
      line.when.splice(position, 1);
      this.renderLines();
      this.onChange();
    });
    return make('div', { className: 'ca-condition' }, [make('span', { textContent: 'if' }), measure, remove, make('span', { textContent: 'is' }), values]);
  }

  renderOtherwise() {
    const rule = this.definition;
    const select = make('select', {}, [
      choice('same', 'stays the same', rule.otherwise),
      choice('next', 'moves to the next state', rule.otherwise),
      ...states(rule.states).map((state) => choice(state, `becomes ${state}`, rule.otherwise)),
      choice('random', 'gets a random state, fixed per case', rule.otherwise),
    ]);
    select.addEventListener('change', () => {
      rule.otherwise = asTarget(select.value);
      this.renderOtherwise();
      this.onChange();
    });
    const rows = [make('label', { className: 'ca-field' }, [make('span', { textContent: 'Every other case' }), select])];
    if (rule.otherwise === 'random') {
      const seed = make('input', { type: 'number', step: 1, value: rule.seed, ariaLabel: 'Random seed' });
      seed.addEventListener('change', () => {
        rule.seed = Math.round(Number(seed.value) || 0);
        this.onChange();
      });
      const reroll = make('button', { type: 'button', textContent: 'Reroll' });
      reroll.addEventListener('click', () => {
        rule.seed = Math.floor(Math.random() * 1e9);
        seed.value = rule.seed;
        this.onChange();
      });
      rows.push(make('div', { className: 'ca-seed' }, [make('span', { textContent: 'Seed' }), seed, reroll]));
    }
    this.otherwise.replaceChildren(...rows);
  }

  neighbours() {
    return this.dimensions === 1 ? 2 * this.definition.reach : neighbourhood(this.definition.shape, this.definition.reach).length;
  }

  showReport(text, warn, invalid = new Set()) {
    this.report.textContent = text;
    this.report.classList.toggle('ca-warn', warn);
    for (const input of this.root.querySelectorAll('[data-condition]')) {
      input.setAttribute('aria-invalid', String(invalid.has(input.dataset.condition)));
    }
  }
}
