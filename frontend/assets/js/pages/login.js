if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

// Which account roles each choice accepts, and its sample accounts (database/04_seed.sql).
// One sample per company, to compare: each opens only its own records.
const CHOICES = {
  Customer: { label: 'Customer', roles: ['Customer'], samples: [
    ['Bloom Cosmetics', 'customer@adledger.test'], ['UrbanFit Gym', 'gym@adledger.test'], ['TechNest Store', 'store@adledger.test']] },
  Admin: { label: 'Admin', roles: AGENCY, samples: [
    ['Admin', 'admin@adledger.test'], ['Strategist', 'strategist@adledger.test'], ['Content Creator', 'content@adledger.test'],
    ['Ads Specialist', 'ads@adledger.test'], ['Community Manager', 'community@adledger.test'], ['Analyst', 'analyst@adledger.test']] },
  Developer: { label: 'Dev', roles: ['Developer'], samples: [['Sample Dev', 'dev@adledger.test']] },
};
const SAMPLE_PASSWORD = 'password123';
const form = document.getElementById('loginForm');
let chosen = 'Customer';

function choose(role) {
  chosen = role;
  document.getElementById('sampleText').textContent = {
    Customer: 'Only looking around? Open a sample company. Each sees only its own records.',
    Admin: 'Only looking around? Open the Admin, or one of the five team accounts.',
  }[role] || 'Only looking around? Use the sample account.';
  document.getElementById('sampleBtns').innerHTML = CHOICES[role].samples.map(([name, email]) => `
    <button type="button" class="account" data-sample="${email}"><span class="round">${name[0]}</span>
      <span class="who"><b>${name}</b><small>${email}</small></span></button>`).join('');
  Steps.show('email');
}

async function signIn() {
  try {
    await Steps.busy(async () => {
      const { user } = await API.withDemoFallback(() => API.login(form.email.value, form.password.value));
      if (!CHOICES[chosen].roles.includes(user.role)) {
        await API.logout();
        const right = Object.values(CHOICES).find(c => c.roles.includes(user.role));
        throw new Error(`This is ${/^[AEIOU]/.test(user.role) ? 'an' : 'a'} ${user.role} account. Go back and choose ${right.label}.`);
      }
      Session.set(user);
      window.location.href = `pages/${homePage(user)}`;
    });
  } catch (err) {
    Steps.error('password', err.message);
    form.password.select();
  }
}

Steps.init(form, ['role', 'email', 'password'], step => ({
  role: ['Sign in', 'Choose your type of account'],
  email: ['Sign in', `Continue as ${CHOICES[chosen].label}`],
  password: ['Welcome', ''],
}[step]), step => {
  if (step === 'password') { signIn(); return; }
  form.password.value = '';
  Steps.show('password');
});
document.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => choose(b.dataset.role)));
document.getElementById('sampleBtns').addEventListener('click', e => {
  const sample = e.target.closest('[data-sample]');
  if (!sample) return;
  form.email.value = sample.dataset.sample;
  Steps.show('password');
  form.password.value = SAMPLE_PASSWORD;
  signIn();
});
// signin.html#Admin opens that choice directly.
if (Object.hasOwn(CHOICES, location.hash.slice(1))) choose(location.hash.slice(1));
