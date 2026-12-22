function toggleButton({ key, name, icon, about }, shown, toggle) {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  button.dataset.tipName = name;
  button.dataset.toggle = key;
  button.setAttribute('aria-pressed', String(shown[key]));
  button.setAttribute('aria-description', about);
  button.innerHTML = `<svg class="fh-icon" aria-hidden="true"><use href="#${icon}"/></svg>`;
  button.append(Object.assign(document.createElement('span'), { textContent: name }));
  button.addEventListener('click', () => toggle(key));
  return button;
}

export function openPanelWith(openButton, panel) {
  function setOpen(open) {
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
  }
  openButton.addEventListener('click', () => setOpen(panel.hidden));
  panel.querySelector('[data-panel-close]').addEventListener('click', () => {
    setOpen(false);
    openButton.focus();
  });
  return setOpen;
}

export function createToggleMenu({ openButton, panel, grid, items, shown, changed }) {
  const buttons = new Map();
  function toggle(key) {
    shown[key] = !shown[key];
    buttons.get(key).setAttribute('aria-pressed', String(shown[key]));
    changed(shown, key);
  }
  for (const item of items) buttons.set(item.key, toggleButton(item, shown, toggle));
  grid.replaceChildren(...buttons.values());
  const setOpen = openPanelWith(openButton, panel);
  return { close: () => setOpen(false), toggle, buttonFor: (key) => buttons.get(key) };
}
