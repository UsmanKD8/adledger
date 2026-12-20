if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

document.getElementById('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = new FormData(e.target);
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  try {
    const { user } = await API.withDemoFallback(() => API.login(form.get('email'), form.get('password')));
    Session.set(user);
    window.location.href = `pages/${homePage(user)}`;
  } catch (err) {
    UI.toast(err.message, 'err');
    btn.disabled = false;
    btn.textContent = 'Sign in';
  }
});
