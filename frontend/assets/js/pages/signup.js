if (Session.get()) window.location.replace('pages/dashboard.html');

document.getElementById('signupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = new FormData(e.target);
  if (form.get('password') !== form.get('confirm')) {
    UI.toast('The two passwords do not match', 'err');
    return;
  }
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  btn.textContent = 'Creating account…';
  try {
    const { user } = await API.withDemoFallback(() =>
      API.signup(form.get('full_name'), form.get('email'), form.get('password')));
    Session.set(user);
    window.location.href = 'pages/dashboard.html';
  } catch (err) {
    UI.toast(err.message, 'err');
    btn.disabled = false;
    btn.textContent = 'Create account';
  }
});
