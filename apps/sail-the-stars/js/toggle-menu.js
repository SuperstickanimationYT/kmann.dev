function toggleButton({ key, name, icon, about }, shown, toggle) {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  button.dataset.tipName = name;
  button.setAttribute('aria-pressed', String(shown[key]));
  button.setAttribute('aria-description', about);
  button.innerHTML = `<svg class="fh-icon" aria-hidden="true"><use href="#${icon}"/></svg>`;
  button.append(Object.assign(document.createElement('span'), { textContent: name }));
  button.addEventListener('click', () => {
    toggle(key);
    button.setAttribute('aria-pressed', String(shown[key]));
  });
  return button;
}

export function createToggleMenu({ openButton, panel, grid, items, shown, changed }) {
  function toggle(key) {
    shown[key] = !shown[key];
    changed(shown, key);
  }
  grid.replaceChildren(...items.map((item) => toggleButton(item, shown, toggle)));
  function setOpen(open) {
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
  }
  openButton.addEventListener('click', () => setOpen(panel.hidden));
  return { close: () => setOpen(false) };
}
