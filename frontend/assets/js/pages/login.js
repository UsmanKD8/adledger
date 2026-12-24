if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

// "Sign in as …": which account roles each choice accepts, and its sample account (database/04_seed.sql).
const CHOICES = {
  Customer: { roles: ['Customer'], email: 'customer@adledger.test' },
  Admin: { roles: ['Admin', 'Manager', 'Sales'], email: 'admin@adledger.test' },
  Developer: { roles: ['Developer'], email: 'dev@adledger.test' },
};
const LABEL = { Customer: 'Customer', Admin: 'Admin', Developer: 'Dev' };
// One sample account per company, to compare: each opens only its own records.
const COMPANIES = [
  { name: 'Bloom Cosmetics', email: 'customer@adledger.test' },
  { name: 'UrbanFit Gym', email: 'gym@adledger.test' },
  { name: 'TechNest Store', email: 'store@adledger.test' },
];
const SAMPLE_PASSWORD = 'password123';
const form = document.getElementById('loginForm');
let chosen = null;

function show(step) {
  document.querySelectorAll('.auth-card section').forEach(s => { s.hidden = s.id !== step; });
  const first = document.querySelector(`#${step} .choice, #${step} input`);
  if (first) first.focus();
}

document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
function choose(role) {
  chosen = role;
  document.getElementById('formTitle').textContent = `Sign in as ${LABEL[chosen]}`;
  const customer = chosen === 'Customer';
  UI.rolePicture(chosen);
  document.getElementById('sampleText').textContent = customer
    ? 'Only looking around? Open a sample company. Each one sees only its own records.'
    : 'Only looking around? Use the sample account.';
  document.getElementById('sampleBtns').innerHTML = (customer ? COMPANIES : [{ name: 'Use the sample account', email: CHOICES[chosen].email }])
    .map(c => `<button type="button" class="btn" data-sample="${c.email}">${c.name}</button>`).join('');
  show('stepForm');
}
document.querySelectorAll('[data-role]').forEach(b => {
  b.insertAdjacentHTML('beforeend', icon('right'));
  b.addEventListener('click', () => choose(b.dataset.role));
});
// signin.html#Admin opens that form directly.
if (Object.hasOwn(CHOICES, location.hash.slice(1))) choose(location.hash.slice(1));
document.getElementById('sampleBtns').addEventListener('click', e => {
  if (!e.target.dataset.sample) return;
  form.email.value = e.target.dataset.sample;
  form.password.value = SAMPLE_PASSWORD;
  form.requestSubmit();
});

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
