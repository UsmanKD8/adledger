if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

let role = 'Customer';

function show(step) {
  document.querySelectorAll('.auth-card section').forEach(s => { s.hidden = s.id !== step; });
}

document.getElementById('back').addEventListener('click', () => show('stepRoles'));
document.querySelectorAll('[data-role]').forEach(b => { b.insertAdjacentHTML('beforeend', icon('right')); });
document.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => {
  role = b.dataset.role;
  const customer = role === 'Customer';
  UI.rolePicture(role);
  document.getElementById('formTitle').textContent = b.querySelector('b').textContent;
  document.getElementById('formNote').textContent = customer
    ? 'This creates an account for your company.' : 'An Admin must approve this account before you can sign in.';
  document.getElementById('companyField').hidden = !customer;
  document.querySelector('[name=company_name]').required = customer;
  show('stepForm');
  document.querySelector('[name=full_name]').focus();
}));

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
    const { user, pending } = await API.withDemoFallback(() =>
      API.signup({
        role, full_name: form.get('full_name'), company_name: form.get('company_name'),
        email: form.get('email'), password: form.get('password'),
      }));
    if (pending) { show('stepDone'); return; }
    Session.set(user);
    window.location.href = `pages/${homePage(user)}`;
  } catch (err) {
    UI.toast(err.message, 'err');
    btn.disabled = false;
    btn.textContent = 'Create account';
  }
});

// signup.html#Customer opens that form directly.
[...document.querySelectorAll('[data-role]')].find(b => b.dataset.role === location.hash.slice(1))?.click();
