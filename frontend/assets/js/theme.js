// Light or dark theme, and animations on or off. Loaded in <head>, so a page never
// flashes in the wrong colours. The first visit follows the device; after that the buttons decide.
const THEME_KEY = 'adledger_theme';
const setTheme = theme => { document.documentElement.dataset.theme = theme; };
// The theme set in the Website Editor counts until the visitor presses the button.
const chosenTheme = () => {
  const site = Site.get().theme;
  const own = localStorage.getItem(THEME_KEY);
  if (site && (!own || localStorage.getItem(`${THEME_KEY}_site`) !== site)) return site;
  return own || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
};
setTheme(chosenTheme());
addEventListener('sitechange', () => setTheme(chosenTheme()));

const MOTION_KEY = 'adledger_motion';
const setMotion = motion => { document.documentElement.dataset.motion = motion; };
setMotion(localStorage.getItem(MOTION_KEY) || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on'));
const motionOn = () => document.documentElement.dataset.motion === 'on';

const themeButton = `<button type="button" class="theme-btn" aria-label="Switch between light and dark theme" title="Light or dark theme">
  <svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg>
  <svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/></svg>
</button><button type="button" class="theme-btn motion-btn" aria-label="Turn animations on or off" title="Animations on or off">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h10a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6"/><path class="slash" d="M4 3l16 18"/></svg>
</button>`;

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.theme-slot').forEach(slot => { slot.outerHTML = themeButton; });
});
document.addEventListener('click', e => {
  const button = e.target.closest('.theme-btn');
  if (!button) return;
  if (button.classList.contains('motion-btn')) {
    localStorage.setItem(MOTION_KEY, motionOn() ? 'off' : 'on');
    window.location.reload(); // shows the page with (or without) its animations
    return;
  }
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  localStorage.setItem(`${THEME_KEY}_site`, Site.get().theme || '');
  localStorage.setItem(THEME_KEY, next);
});
// Other open tabs follow.
addEventListener('storage', e => { if (e.key === THEME_KEY && e.newValue) setTheme(e.newValue); });
// A page change that is interrupted (a redirect) skips its animation; that is not an error.
['pageswap', 'pagereveal'].forEach(name => addEventListener(name, e => {
  const change = e.viewTransition;
  if (!change) return;
  [change.ready, change.finished, change.updateCallbackDone].forEach(p => p.catch(() => {}));
  if (!motionOn()) change.skipTransition();
}));
