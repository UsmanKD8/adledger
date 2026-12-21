Layout.init('account');

const input = (key, label, value, extra = '') =>
  `<label class="field"><span>${label}</span><input name="${key}" value="${UI.esc(value)}" ${extra}></label>`;

UI.loadPage(async () => {
  const user = Session.get();
  const company = user.role === 'Customer' ? (await API.customerDashboard()).company : null;
  document.getElementById('content').innerHTML = `
    <div class="page-head"><div><h1>My account</h1><p class="muted">${UI.esc(user.email)} · ${UI.esc(user.role)}</p></div></div>
    <div class="settings">
      <section class="card"><h2>Your details</h2>
        <form id="nameForm"><div class="form-grid">${input('full_name', 'Full name', user.full_name, 'maxlength="100" autocomplete="name" required')}</div>
        <button class="btn btn-primary">Save name</button></form></section>
      ${company ? `
      <section class="card"><h2>${UI.esc(company.company_name)}</h2>
        <form id="companyForm"><div class="form-grid">
          ${input('contact_person', 'Contact person', company.contact_person, 'maxlength="100"')}
          ${input('email', 'Company email', company.email, 'type="email" maxlength="120" required')}
          ${input('phone', 'Phone', company.phone, 'maxlength="20"')}
          ${input('industry', 'Industry', company.industry, 'maxlength="60"')}
        </div><button class="btn btn-primary">Save company</button></form></section>` : ''}
      <section class="card"><h2>Password</h2>
        <form id="passwordForm"><div class="form-grid">
          ${input('current_password', 'Current password', '', 'type="password" autocomplete="current-password" required')}<span></span>
          ${input('new_password', 'New password (at least 8 characters)', '', 'type="password" minlength="8" autocomplete="new-password" required')}
          ${input('confirm', 'New password again', '', 'type="password" minlength="8" autocomplete="new-password" required')}
        </div><button class="btn btn-primary">Change password</button></form></section>
    </div>`;

  const onSave = (id, save) => document.getElementById(id)?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try { UI.toast(await save(Object.fromEntries(new FormData(e.target)), e.target)); } catch (err) { UI.toast(err.message, 'err'); }
    btn.disabled = false;
  });
  onSave('nameForm', async form => {
    const { user: saved } = await API.updateMe(form);
    Session.set(saved);
    document.getElementById('userName').firstChild.textContent = saved.full_name;
    return 'Name saved';
  });
  onSave('companyForm', async form => { await API.customerCompany(form); return 'Company saved'; });
  onSave('passwordForm', async (form, el) => {
    if (form.new_password !== form.confirm) throw new Error('The two new passwords do not match');
    await API.updateMe({ ...form, full_name: Session.get().full_name });
    el.reset();
    return 'Password changed';
  });
});
