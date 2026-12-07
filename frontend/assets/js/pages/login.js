if (Session.get()) window.location.replace('pages/dashboard.html');

document.getElementById('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = new FormData(e.target);
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  try {
    let user;
    try {
      ({ user } = await API.login(form.get('email'), form.get('password')));
    } catch (err) {
      // 401 = wrong email/password. Anything else (server or database down) -> demo mode.
      if (CONFIG.USE_MOCK || err.status === 401 || err.status === 400) throw err;
      CONFIG.USE_MOCK = true;
      ({ user } = await API.login(form.get('email'), form.get('password')));
      localStorage.setItem('adledger_demo', '1');
    }
    Session.set(user);
    window.location.href = 'pages/dashboard.html';
  } catch (err) {
    UI.toast(err.message, 'err');
    btn.disabled = false;
    btn.textContent = 'Sign in';
  }
});
