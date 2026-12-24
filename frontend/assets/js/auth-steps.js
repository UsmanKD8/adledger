// Sign-in and sign-up show one question at a time. This moves between the
// steps, checks the fields of the open step and shows errors under them.
const Steps = {
  // order: step names from first to last. titles: step => [title, subtitle].
  init(form, order, titles, onNext) {
    Object.assign(this, { form, order, titles });
    document.querySelectorAll('[data-role]').forEach(b => {
      b.insertAdjacentHTML('afterbegin', `<span class="round">${icon(b.dataset.icon)}</span>`);
      b.insertAdjacentHTML('beforeend', icon('right'));
    });
    document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => this.back()));
    document.getElementById('chip').addEventListener('click', () => this.show('email'));
    document.querySelectorAll('[data-show]').forEach(c => c.addEventListener('change', () => {
      form.querySelectorAll('[name=password], [name=confirm]').forEach(i => { i.type = c.checked ? 'text' : 'password'; });
    }));
    form.addEventListener('input', e => this.error(e.target.name, ''));
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!this.waiting && this.check()) onNext(this.current);
    });
    this.show(order[0], false);
  },

  section(step) { return document.querySelector(`[data-step="${step}"]`); },

  show(step, animate = true) {
    const back = this.order.indexOf(step) < this.order.indexOf(this.current);
    this.current = step;
    document.querySelectorAll('[data-step]').forEach(s => { s.hidden = s.dataset.step !== step; });
    const [title, subtitle] = this.titles(step);
    document.getElementById('title').textContent = title;
    document.getElementById('subtitle').textContent = subtitle;
    const chip = document.getElementById('chip');
    chip.hidden = step !== 'password';
    chip.querySelector('span').textContent = this.form.elements.email.value;
    if (!animate) return;
    [this.section(step), document.getElementById('title').parentElement].forEach(el => {
      el.classList.remove('from-left', 'from-right');
      void el.offsetWidth; // restarts the animation
      el.classList.add(back ? 'from-left' : 'from-right');
    });
    this.section(step).querySelector('input, .account, .btn')?.focus({ preventScroll: true });
  },
  back() { this.show(this.order[this.order.indexOf(this.current) - 1]); },

  // The fields of the open step that are in use.
  fields() { return [...this.section(this.current).querySelectorAll('input[name]')].filter(i => i.offsetParent); },
  check() {
    const wrong = this.fields().filter(i => {
      if (i.type === 'email' || i.name === 'full_name' || i.name === 'company_name') i.value = i.value.trim();
      const label = i.nextElementSibling.textContent.replace('Enter your ', '').toLowerCase();
      const text = i.validity.valueMissing ? `Enter ${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}`
        : i.validity.typeMismatch ? 'Enter a valid email, like name@company.com'
        : i.validity.tooShort || (i.minLength > 0 && i.value.length < i.minLength) ? `Use at least ${i.minLength} characters` : '';
      this.error(i.name, text);
      return text;
    });
    wrong[0]?.focus();
    return !wrong.length;
  },
  error(name, text) {
    const note = document.querySelector(`[data-for="${name}"]`);
    if (!note) return;
    const input = this.form.elements[name];
    note.textContent = text || note.dataset.hint;
    note.classList.toggle('is-error', Boolean(text));
    if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  },

  // Runs a request with the progress line on; the buttons wait until it is done.
  async busy(fn) {
    const set = on => {
      this.waiting = on;
      document.getElementById('progress').hidden = !on;
      document.getElementById('steps').toggleAttribute('inert', on);
    };
    set(true);
    try { return await fn(); } finally { set(false); }
  },
};
