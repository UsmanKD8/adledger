// Global frontend settings.
// USE_MOCK = false -> pages call the Flask REST API at API_BASE (normal mode).
// USE_MOCK = true  -> pages run on sample data saved in this browser. Login turns
//                    this on by itself when the database cannot be reached
//                    (demo mode), and Logout turns it off again.
const CONFIG = {
  APP_NAME: Site.name(),
  // Port 5500 = local static server, so call the local Flask API directly.
  // Everywhere else (Flask on :5000, Vercel) the API is on the same origin at /api;
  // on Vercel, vercel.json forwards /api/* to the backend project (adledger-api).
  API_BASE: location.port === '5500' ? 'http://localhost:5000/api' : '/api',
  USE_MOCK: localStorage.getItem('adledger_demo') === '1',
  CURRENCY: 'Rs',
};
