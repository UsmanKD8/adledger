if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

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
      API.signup({
        full_name: form.get('full_name'), company_name: form.get('company_name'),
        email: form.get('email'), password: form.get('password'),
      }));
    Session.set(user);
    window.location.href = `pages/${homePage(user)}`;
  } catch (err) {
    UI.toast(err.message, 'err');
    btn.disabled = false;
    btn.textContent = 'Create account';
  }
});
