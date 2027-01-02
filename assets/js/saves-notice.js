import { holdsProgress, NOTICE_DISMISSED_KEY } from './saved-apps.js';

const SAVES_PAGE = new URL('../../saves.html', import.meta.url);

function shouldWarn() {
  try {
    return !localStorage.getItem(NOTICE_DISMISSED_KEY) && Object.keys(localStorage).some(holdsProgress);
  } catch {
    return false;
  }
}

function dismiss(notice) {
  notice.remove();
  try {
    localStorage.setItem(NOTICE_DISMISSED_KEY, 'yes');
  } catch {
    return;
  }
}

function warn() {
  const notice = document.createElement('aside');
  notice.className = 'saves-notice';
  notice.setAttribute('aria-label', 'About your saves');

  const text = document.createElement('p');
  text.textContent = "Your saves live only in this browser. If this site ever moves to a new address, they won't move with it.";

  const link = document.createElement('a');
  link.className = 'site-button';
  link.href = SAVES_PAGE;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'Back them up';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'site-button site-button-quiet';
  close.textContent = 'Got it';
  close.addEventListener('click', () => dismiss(notice));

  notice.append(text, link, close);
  document.body.append(notice);
}

if (shouldWarn()) warn();
