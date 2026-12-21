// Someone who is already signed in gets a way back into the app.
if (Session.get()) {
  document.getElementById('barActs').innerHTML = `<a class="btn btn-primary" href="pages/${homePage(Session.get())}">Open AdLedger</a>`;
}
