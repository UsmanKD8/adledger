if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

// "Sign in as …": which account roles each choice accepts, and its sample account (database/04_seed.sql).
const CHOICES = {
  Customer: { roles: ['Customer'], email: 'customer@adledger.test' },
  Admin: { roles: ['Admin', 'Manager', 'Sales'], email: 'admin@adledger.test' },
  Developer: { roles: ['Developer'], email: 'dev@adledger.test' },
};
const LABEL = { Customer: 'Customer', Admin: 'Admin', Developer: 'Dev' };
const SAMPLE_PASSWORD = 'password123';
const form = document.getElementById('loginForm');
let chosen = null;

function show(step) {
  document.querySelectorAll('.auth-card section').forEach(s => { s.hidden = s.id !== step; });
  document.querySelector('.auth-switch').hidden = step === 'stepStart';
  const first = document.querySelector(`#${step} .choice, #${step} input`);
  if (first) first.focus();
}

document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
document.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => {
  chosen = b.dataset.role;
  document.getElementById('formTitle').textContent = `Sign in as ${LABEL[chosen]}`;
  form.email.value = CHOICES[chosen].email;
  form.password.value = SAMPLE_PASSWORD;
  show('stepForm');
  form.querySelector('button').focus();
}));

form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = new FormData(form);
  const btn = form.querySelector('button');
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  try {
    const { user } = await API.withDemoFallback(() => API.login(data.get('email'), data.get('password')));
    if (chosen && !CHOICES[chosen].roles.includes(user.role)) {
      await API.logout();
      const right = Object.keys(CHOICES).find(k => CHOICES[k].roles.includes(user.role));
      throw new Error(`This is ${/^[AEIOU]/.test(user.role) ? 'an' : 'a'} ${user.role} account. Go back and choose "Sign in as ${LABEL[right]}".`);
    }
    Session.set(user);
    window.location.href = `pages/${homePage(user)}`;
  } catch (err) {
    UI.toast(err.message, 'err');
    btn.disabled = false;
    btn.textContent = 'Sign in';
  }
});
