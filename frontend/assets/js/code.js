// Source code viewer: opens over the current page, so nobody has to leave the app.
// Any element with data-code="path" opens that file (an empty path opens the list).
// The files come from assets/code.json, which frontend/make_code.py writes.
const CodeViewer = (() => {
  const assets = new URL('..', document.currentScript.src);
  const IMAGES = {
    'database/erd-chen.png': 'erd-chen', 'database/erd.png': 'erd',
    'database/diagrams/dfd-level-0.svg': 'dfd-level-0', 'database/diagrams/dfd-level-1.svg': 'dfd-level-1', 'database/diagrams/dfd-level-2.svg': 'dfd-level-2',
  };
  const WORDS = {
    sql: 'select|from|where|and|or|not|null|insert|into|values|update|set|delete|create|table|view|trigger|procedure|index|drop|if|exists|replace|as|join|left|on|group|by|having|order|limit|primary|foreign|key|references|unique|check|default|constraint|enum|int|varchar|decimal|date|datetime|timestamp|text|char|begin|end|then|else|elseif|declare|signal|sqlstate|message_text|call|for|each|row|after|before|delimiter|start|transaction|commit|rollback|savepoint|to|in|is|case|when|with|over|partition|distinct|auto_increment|cascade|restrict|between|like|union|all|use|explain|old|new|exit|handler|resignal',
    py: 'def|class|return|if|elif|else|for|while|in|not|and|or|is|None|True|False|import|from|as|with|try|except|finally|raise|pass|lambda|yield|global|break|continue|assert|del',
    js: 'const|let|var|function|return|if|else|for|while|of|in|new|class|async|await|try|catch|finally|throw|typeof|null|undefined|true|false|this|break|continue|switch|case|default|delete',
  };
  const COMMENT = { sql: '--[^\\n]*|/\\*[\\s\\S]*?\\*/', py: '#[^\\n]*', js: '//[^\\n]*|/\\*[\\s\\S]*?\\*/', css: '/\\*[\\s\\S]*?\\*/', html: '<!--[\\s\\S]*?-->' };
  const STRING = { py: '"""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'', js: '`(?:\\\\.|[^`\\\\])*`|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'' };
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let files; // path -> text
  let dialog;
  let current;
  const find = s => dialog.querySelector(s);

  function highlight(text, lang) {
    if (!COMMENT[lang]) return esc(text);
    const strings = STRING[lang] || '"[^"\\n]*"|\'[^\'\\n]*\'';
    // Python strings come first because they may contain a #.
    const parts = lang === 'py' ? `(?<s>${strings})|(?<c>${COMMENT.py})` : `(?<c>${COMMENT[lang]})|(?<s>${strings})`;
    const pattern = new RegExp(`${parts}${WORDS[lang] ? `|\\b(?<k>${WORDS[lang]})\\b` : ''}`, lang === 'sql' ? 'gi' : 'g');
    let html = '';
    let at = 0;
    for (const m of text.matchAll(pattern)) {
      const kind = Object.keys(m.groups).find(k => m.groups[k] !== undefined);
      html += `${esc(text.slice(at, m.index))}<span class="tok-${kind}">${esc(m[0])}</span>`;
      at = m.index + m[0].length;
    }
    return html + esc(text.slice(at));
  }

  function show(path, line) {
    current = path;
    find('.code-path').textContent = path;
    find('.code-files').querySelectorAll('button').forEach(b => {
      const active = b.dataset.file === path;
      b.setAttribute('aria-current', active);
      if (active) { b.closest('details').open = true; b.scrollIntoView({ block: 'nearest' }); }
    });
    const body = find('.code-body');
    if (IMAGES[path]) {
      body.innerHTML = `<img src="${assets}diagrams/${IMAGES[path]}.svg" alt="${esc(path)}">`;
      find('.code-lines').textContent = '';
      return;
    }
    const text = files[path];
    const count = text.split('\n').length;
    find('.code-lines').textContent = `${count} lines`;
    body.innerHTML = `<pre class="code-gutter" aria-hidden="true">${Array.from({ length: count }, (_, i) => i + 1).join('\n')}</pre><pre class="code-text">${line ? '<i class="code-mark"></i>' : ''}${highlight(text, path.split('.').pop())}</pre>`;
    body.scrollTo(0, 0);
    if (line) {
      const height = body.querySelector('.code-gutter').getBoundingClientRect().height / count;
      body.querySelector('.code-mark').style.cssText = `top:${(line - 1) * height}px;height:${height}px`;
      body.scrollTo(0, Math.max(0, (line - 4) * height));
    }
  }

  function listFiles(search = '') {
    const words = search.trim().toLowerCase();
    const folders = {};
    for (const path of [...Object.keys(files), ...Object.keys(IMAGES)].sort()) {
      if (words && !path.toLowerCase().includes(words) && !(files[path] || '').toLowerCase().includes(words)) continue;
      const cut = path.lastIndexOf('/');
      (folders[cut < 0 ? 'project' : path.slice(0, cut)] ??= []).push(path);
    }
    find('.code-files').innerHTML = Object.entries(folders).map(([folder, paths]) =>
      `<details ${words || paths.includes(current) ? 'open' : ''}><summary>${folder}</summary>${paths.map(p =>
        `<button type="button" data-file="${p}" aria-current="${p === current}">${p.split('/').pop()}</button>`).join('')}</details>`).join('')
      || '<p>No file contains this text.</p>';
  }

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'code-viewer';
    dialog.setAttribute('aria-label', 'Source code');
    dialog.innerHTML = `<header><b>Source code</b><span class="code-path"></span><span class="code-lines"></span>
        <button type="button" class="btn btn-sm" data-close>Close</button></header>
      <aside><input type="search" placeholder="Search in all files" aria-label="Search in all files"><div class="code-files"></div></aside>
      <div class="code-body" tabindex="0"></div>`;
    document.body.append(dialog);
    dialog.addEventListener('click', e => {
      if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
      const file = e.target.closest('[data-file]')?.dataset.file;
      if (!file) return;
      // After a search, go to the first line that contains the text.
      const words = find('input').value.trim().toLowerCase();
      const line = words && files[file] ? files[file].split('\n').findIndex(l => l.toLowerCase().includes(words)) + 1 : 0;
      show(file, line);
    });
    find('input').addEventListener('input', e => listFiles(e.target.value));
  }

  // snippet: code from the tour; the first of its lines found in the file is marked.
  async function open(path = '', snippet = '') {
    try {
      if (!files) {
        const res = await fetch(`${assets}code.json`);
        if (!res.ok) throw new Error(res.status);
        files = await res.json();
      }
    } catch {
      alert('The source code could not be loaded. Check your connection and try again.');
      return;
    }
    if (!dialog) build();
    const all = [...Object.keys(files), ...Object.keys(IMAGES)];
    current = all.includes(path) ? path : all.find(p => path && p.startsWith(`${path}/`)) || 'database/01_schema.sql';
    find('input').value = '';
    listFiles();
    if (!dialog.open) dialog.showModal();
    const lines = (files[current] || '').split('\n').map(l => l.trim());
    const wanted = snippet.split('\n').map(l => l.trim()).filter(l => l.length > 8);
    show(current, (wanted.map(w => lines.findIndex(l => l.includes(w)) + 1).find(Boolean)) || 0);
  }

  document.addEventListener('click', e => {
    const link = e.target.closest('[data-code]');
    if (!link) return;
    e.preventDefault();
    open(link.dataset.code, link.dataset.snippet);
  });
  return { open };
})();
