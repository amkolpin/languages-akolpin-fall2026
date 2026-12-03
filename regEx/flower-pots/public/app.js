const potsEl = document.getElementById('pots');
const statusEl = document.getElementById('status');
const errorEl = document.getElementById('error');

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatNumber = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

async function api(path, method = 'GET', body) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function potSvg(pot) {
  const ratio = pot.capacity ? pot.level / pot.capacity : 0;
  const top = 32;
  const bottom = 96;
  const soilHeight = (bottom - top) * ratio;
  const bloom = pot.isFull
    ? `<line x1="50" y1="22" x2="50" y2="6" stroke="var(--stem)" stroke-width="3" stroke-linecap="round"/>
       <circle cx="50" cy="6" r="6" fill="var(--bloom)"/>`
    : '';
  const body = 'M15 32 L85 32 L77 92 Q76 96 72 96 L28 96 Q24 96 23 92 Z';
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><clipPath id="clip-${pot.id}"><path d="${body}"/></clipPath></defs>
    ${bloom}
    <path d="${body}" fill="var(--bg)" stroke="var(--glaze)" stroke-width="3"/>
    <rect clip-path="url(#clip-${pot.id})" x="0" y="${bottom - soilHeight}" width="100" height="${soilHeight}" fill="var(--soil)"/>
    <rect x="10" y="22" width="80" height="11" rx="3" fill="var(--glaze)"/>
  </svg>`;
}

function renderStatus(summary) {
  if (summary.total === 0) {
    statusEl.className = '';
    statusEl.textContent = 'No pots yet. Add one below.';
  } else if (summary.allFull) {
    statusEl.className = 'all-full';
    statusEl.textContent = `Yes, all ${summary.total} ${summary.total === 1 ? 'pot is' : 'pots are'} full.`;
  } else {
    const needFilling = summary.total - summary.full;
    statusEl.className = '';
    statusEl.innerHTML =
      `No. ${needFilling} of ${summary.total} ${needFilling === 1 ? 'pot needs' : 'pots need'} filling.` +
      `<small>Still to fill: ${summary.notFull.map(escapeHtml).join(', ')}</small>`;
  }
}

function renderPots(pots) {
  if (pots.length === 0) {
    potsEl.innerHTML = '<li class="empty">Nothing here yet.</li>';
    return;
  }
  potsEl.innerHTML = pots
    .map((p) => {
      const name = escapeHtml(p.name);
      return `
    <li class="pot ${p.isFull ? 'full' : ''}" data-testid="pot">
      ${potSvg(p)}
      <h2>${name}</h2>
      <div class="amount">${formatNumber(p.level)} of ${formatNumber(p.capacity)} cups</div>
      <span class="badge">${p.isFull ? 'Full' : 'Not full'}</span>
      <div class="controls">
        <button data-id="${p.id}" data-delta="-1" aria-label="Remove one cup from ${name}">−1</button>
        <button data-id="${p.id}" data-delta="1" aria-label="Add one cup to ${name}">+1</button>
        <button data-id="${p.id}" data-level="${p.capacity}">Fill</button>
        <button data-id="${p.id}" data-level="0">Empty</button>
      </div>
      <button class="remove" data-id="${p.id}" data-remove>Remove pot</button>
    </li>`;
    })
    .join('');
}

function render({ pots, summary }) {
  renderStatus(summary);
  renderPots(pots);
}

async function run(action) {
  errorEl.textContent = '';
  try {
    render(await action());
  } catch (err) {
    errorEl.textContent = err.message;
  }
}

potsEl.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { id, delta, level } = button.dataset;
  if ('remove' in button.dataset) return run(() => api(`/api/pots/${id}`, 'DELETE'));
  if (delta) return run(() => api(`/api/pots/${id}`, 'PATCH', { delta: Number(delta) }));
  if (level) return run(() => api(`/api/pots/${id}`, 'PATCH', { level: Number(level) }));
});

const addForm = document.getElementById('add');
const nameInput = addForm.elements['name'];
const capacityInput = addForm.elements['capacity'];

// Sets (or clears) each field's validation message using the shared regexes in rules.js.
// The same rules run again on the server, so this is for feedback, not security.
function checkFields() {
  nameInput.setCustomValidity(PotRules.nameError(PotRules.normalizeName(nameInput.value)));
  capacityInput.setCustomValidity(PotRules.capacityError(capacityInput.value.trim()));
}

addForm.addEventListener('input', checkFields);

addForm.addEventListener('submit', (event) => {
  event.preventDefault();
  checkFields();
  if (!addForm.reportValidity()) return;
  const body = {
    name: PotRules.normalizeName(nameInput.value),
    capacity: Number(capacityInput.value),
  };
  run(async () => {
    const data = await api('/api/pots', 'POST', body);
    nameInput.value = '';
    return data;
  });
});

checkFields();

run(() => api('/api/pots'));
