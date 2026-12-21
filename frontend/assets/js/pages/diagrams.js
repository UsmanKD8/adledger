Layout.init('diagrams');

const DIAGRAMS = [
  ['dfd-level-0', 'DFD Level 0', 'Context diagram: the whole system as one process, and who exchanges data with it.'],
  ['dfd-level-1', 'DFD Level 1', 'The six main processes and the data stores they read and write.'],
  ['dfd-level-2', 'DFD Level 2', 'Process 4.0 Billing & payments in detail. The numbered steps 4.2 to 4.4 are one database transaction.'],
  ['erd', "ERD: Crow's Foot", 'All tables with their columns and keys. The line ends show how many rows can be linked.'],
  ['erd-chen', 'ERD: Chen', 'Rectangles are entities, diamonds are relationships, ovals are attributes. 1 and N show the cardinality.'],
];

function show(key) {
  const [file, name, text] = DIAGRAMS.find(d => d[0] === key) || DIAGRAMS[0];
  const src = `../assets/diagrams/${file}.svg`;
  document.getElementById('content').innerHTML = `
    <div class="page-head">
      <div><h1>ERD & DFD</h1><p class="muted">${text}</p></div>
      <a class="btn" href="${src}" target="_blank" rel="noopener">Open full size</a>
    </div>
    <div class="tabs" role="tablist">${DIAGRAMS.map(([k, label]) =>
      `<button role="tab" aria-selected="${k === file}" data-tab="${k}">${label}</button>`).join('')}</div>
    <div class="card diagram"><img src="${src}" alt="${name}. ${text}"></div>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    history.replaceState(null, '', `#${b.dataset.tab}`);
    show(b.dataset.tab);
  }));
}
show(location.hash.slice(1));
