// Light and dark theme. Loaded in <head>, so a page never flashes in the wrong
// colours. The first visit follows the device; after that the button decides.
const THEME_KEY = 'adledger_theme';
const setTheme = theme => { document.documentElement.dataset.theme = theme; };
setTheme(localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

const themeButton = `<button type="button" class="theme-btn" aria-label="Switch between light and dark theme" title="Light or dark theme">
  <svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>
  <svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/></svg>
</button>`;

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.theme-slot').forEach(slot => { slot.outerHTML = themeButton; });
});
document.addEventListener('click', e => {
  if (!e.target.closest('.theme-btn')) return;
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  localStorage.setItem(THEME_KEY, next);
});
// Other open tabs follow.
addEventListener('storage', e => { if (e.key === THEME_KEY && e.newValue) setTheme(e.newValue); });
