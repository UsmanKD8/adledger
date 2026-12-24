// Someone who is already signed in gets a way back into the app.
if (Session.get()) {
  document.getElementById('barActs').innerHTML = `<a class="btn btn-primary" href="pages/${homePage(Session.get())}">Open AdLedger</a>`;
}

// The two views of the app: the agency's and one company's.
const VIEWS = {
  admin: ['The agency sees the totals of every company.', 'Open the Admin view', 'signin.html#Admin'],
  customer: ['A company sees only its own campaigns, leads and invoices.', 'Open a company view', 'signin.html#Customer'],
};
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
  const view = b.dataset.view;
  document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b));
  document.querySelectorAll('[data-shot]').forEach(f => { f.hidden = f.dataset.shot !== view; });
  const link = document.getElementById('viewLink');
  [document.getElementById('viewText').textContent, link.textContent, link.href] = VIEWS[view];
}));
