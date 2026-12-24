if (Session.get()) window.location.replace(`pages/${homePage(Session.get())}`);

const form = document.getElementById('signupForm');
let role = 'Customer';

function choose(next) {
  role = next;
  document.getElementById('companyField').hidden = role !== 'Customer';
  Steps.show('name');
}

async function createAccount() {
  if (form.password.value !== form.confirm.value) {
    Steps.error('confirm', 'The two passwords do not match');
    form.confirm.select();
    return;
  }
  try {
    await Steps.busy(async () => {
      const { user, pending } = await API.withDemoFallback(() => API.signup({
        role, full_name: form.full_name.value, company_name: role === 'Customer' ? form.company_name.value : '',
        email: form.email.value, password: form.password.value,
      }));
      if (pending) { form.reset(); return; }
      Session.set(user);
      window.location.href = `pages/${homePage(user)}`;
    });
    if (!Session.get()) Steps.show('done');
  } catch (err) {
    // Show the message at the field it is about.
    const field = /company/i.test(err.message) ? 'company_name' : /email/i.test(err.message) ? 'email' : 'password';
    if (field !== 'password') Steps.show(field === 'email' ? 'email' : 'name');
    Steps.error(field, err.message);
    form.elements[field].focus();
  }
}

Steps.init(form, ['role', 'name', 'email', 'password', 'done'], step => ({
  role: ['Create an AdLedger account', 'Who is the account for?'],
  name: ['Create an AdLedger account', role === 'Customer' ? 'Enter your name and company' : 'Enter your name. An Admin approves this account before you can sign in'],
  email: ['Your email', 'It must not be in use on AdLedger yet'],
  password: ['Create a password', 'Use one that you do not use anywhere else'],
  done: ['Waiting for approval', 'Your account is saved'],
}[step]), step => {
  if (step === 'password') createAccount();
  else Steps.show(step === 'name' ? 'email' : 'password');
});
document.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => choose(b.dataset.role)));
// signup.html#Customer opens that choice directly.
if (['Customer', 'Admin', 'Developer'].includes(location.hash.slice(1))) choose(location.hash.slice(1));
