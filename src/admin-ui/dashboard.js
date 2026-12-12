const $ = (id) => document.getElementById(id);

// Builds elements without innerHTML. Names and URLs come from the database,
// and this way they can never run as HTML or script (XSS).
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node[key] = value;
  }
  node.append(...children);
  return node;
}

// Every request goes through here. A 401 anywhere sends the user to the login.
async function api(method, path, body) {
  const res = await fetch('/admin/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') {
    showLogin();
    throw new Error('Please log in again');
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function setMessage(text, isError = false) {
  const box = $('message');
  box.textContent = text;
  box.className = isError ? 'error' : 'muted';
}

// Wraps a button handler: disables the button while it runs, shows errors
function action(fn) {
  return async (event) => {
    const button = event.currentTarget; // must be read before any await
    button.disabled = true;
    try {
      await fn();
    } catch (err) {
      setMessage(err.message, true);
    } finally {
      button.disabled = false;
    }
  };
}

// Which cards currently have their QR or message panel open
const openQr = new Set();
const openLog = new Set();
let timer = null;
let busy = false;

// ---------- views ----------

function showLogin() {
  clearInterval(timer);
  $('appView').hidden = true;
  $('logoutBtn').hidden = true;
  $('loginView').hidden = false;
}

function showApp() {
  $('loginView').hidden = true;
  $('appView').hidden = false;
  $('logoutBtn').hidden = false;
  refresh(true);
  // Status and QR change on their own, so poll every 4 seconds
  clearInterval(timer);
  timer = setInterval(() => refresh(false), 4000);
}

// ---------- instance list ----------

async function refresh(force) {
  const active = document.activeElement;
  // Don't rebuild the list while the user is typing in a field
  if (!force && active?.tagName === 'INPUT' && $('list').contains(active)) return;
  if (busy) return;
  busy = true;
  try {
    const { instances } = await api('GET', '/instances');
    const cards = await Promise.all(instances.map(buildCard));
    $('list').replaceChildren(...cards);
    if (!instances.length) {
      $('list').append(el('p', { class: 'muted', textContent: 'No instances yet. Add one above.' }));
    }
  } catch (err) {
    setMessage(err.message, true);
  } finally {
    busy = false;
  }
}

async function buildCard(inst) {
  const badge = inst.connected ? 'ok' : inst.status === 'waiting_qr' ? 'warn' : 'bad';
  const label = inst.connected ? `connected${inst.phone ? ' · ' + inst.phone : ''}` : inst.status.replace('_', ' ');

  // The number is linked now, so a leftover QR panel is no longer needed
  if (inst.connected) openQr.delete(inst.id);

  const webhook = el('input', {
    placeholder: 'Webhook URL (optional, for incoming messages)',
    value: inst.webhookUrl || '',
    maxLength: 500,
  });

  const buttons = [
    el('button', {
      textContent: 'Save webhook',
      onclick: action(async () => {
        await api('PATCH', `/instances/${inst.id}`, { webhookUrl: webhook.value });
        setMessage('Webhook saved');
      }),
    }),
  ];
  const actions = [
    !inst.connected && el('button', {
      class: 'secondary',
      textContent: openQr.has(inst.id) ? 'Hide QR' : 'Show QR',
      onclick: action(async () => {
        openQr.has(inst.id) ? openQr.delete(inst.id) : openQr.add(inst.id);
        await refresh(true);
      }),
    }),
    el('button', {
      class: 'secondary',
      textContent: openLog.has(inst.id) ? 'Hide messages' : 'Messages',
      onclick: action(async () => {
        openLog.has(inst.id) ? openLog.delete(inst.id) : openLog.add(inst.id);
        await refresh(true);
      }),
    }),
    inst.connected && el('button', {
      class: 'secondary',
      textContent: 'Unlink number',
      onclick: action(async () => {
        if (!confirm(`Unlink the number from "${inst.name}"? You will need to scan a QR again.`)) return;
        await api('POST', `/instances/${inst.id}/unlink`);
        setMessage('Number unlinked');
        await refresh(true);
      }),
    }),
    el('button', {
      class: 'secondary',
      textContent: 'New API key',
      onclick: action(async () => {
        if (!confirm(`Replace the API key of "${inst.name}"? The old key stops working immediately.`)) return;
        const data = await api('POST', `/instances/${inst.id}/regenerate-key`);
        showKey(data.id, data.apiKey);
      }),
    }),
    el('button', {
      class: 'danger',
      textContent: 'Delete',
      onclick: action(async () => {
        if (!confirm(`Delete "${inst.name}"? This unlinks the number and removes its session and message log.`)) return;
        await api('DELETE', `/instances/${inst.id}`);
        openQr.delete(inst.id);
        openLog.delete(inst.id);
        setMessage('Instance deleted');
        await refresh(true);
      }),
    }),
  ].filter(Boolean);

  const card = el('div', { class: 'card' },
    el('div', { class: 'head' },
      el('h3', { textContent: inst.name }),
      el('span', { class: `badge ${badge}`, textContent: label })),
    el('div', { class: 'muted', textContent: `id: ${inst.id}` }),
    el('div', { class: 'muted', textContent: `Last 24h: ${inst.stats.sent} sent, ${inst.stats.failed} failed, ${inst.stats.received} received` }),
    el('div', { class: 'row actions' }, webhook, ...buttons),
    el('div', { class: 'row actions' }, ...actions),
  );

  if (openQr.has(inst.id)) card.append(await buildQrPanel(inst.id));
  if (openLog.has(inst.id)) card.append(await buildLogPanel(inst.id));
  return card;
}

async function buildQrPanel(id) {
  const box = el('div', { class: 'qr' });
  try {
    const data = await api('GET', `/instances/${id}/qr`);
    // Only accept an image data URL from our own server
    if (data.qr?.startsWith('data:image/')) {
      box.append(
        el('img', { src: data.qr, alt: 'WhatsApp QR code', width: 240, height: 240 }),
        el('p', { class: 'muted', textContent: 'WhatsApp → Linked devices → Link a device' }),
      );
    } else {
      box.append(el('p', { class: 'muted', textContent: 'Waiting for a QR code…' }));
    }
  } catch (err) {
    box.append(el('p', { class: 'error', textContent: err.message }));
  }
  return box;
}

async function buildLogPanel(id) {
  const wrap = el('div', { class: 'scroll' });
  try {
    const { messages } = await api('GET', `/instances/${id}/messages`);
    if (!messages.length) {
      wrap.append(el('p', { class: 'muted', textContent: 'No messages yet.' }));
      return wrap;
    }
    const header = el('tr', {}, ...['Time', 'Direction', 'Phone', 'Type', 'Status'].map((t) => el('th', { textContent: t })));
    const rows = messages.map((m) =>
      el('tr', {},
        el('td', { textContent: new Date(m.createdAt).toLocaleString() }),
        el('td', { textContent: m.direction === 'in' ? 'received' : 'sent' }),
        el('td', { textContent: m.phone }),
        el('td', { textContent: m.type }),
        el('td', { textContent: m.status })));
    wrap.append(el('table', {}, el('thead', {}, header), el('tbody', {}, ...rows)));
  } catch (err) {
    wrap.append(el('p', { class: 'error', textContent: err.message }));
  }
  return wrap;
}

// ---------- API key box ----------

function showKey(id, apiKey) {
  $('keyId').textContent = id;
  $('keyValue').textContent = apiKey;
  $('keyBox').hidden = false;
  $('keyBox').scrollIntoView({ behavior: 'smooth' });
}

$('copyKey').addEventListener('click', async () => {
  try {
    // Needs HTTPS or localhost. If it fails, the key is selectable by hand.
    await navigator.clipboard.writeText($('keyValue').textContent);
    setMessage('Key copied');
  } catch {
    setMessage('Could not copy automatically. Select the key and copy it by hand.', true);
  }
});

$('hideKey').addEventListener('click', () => {
  $('keyValue').textContent = '';
  $('keyBox').hidden = true;
});

// ---------- forms ----------

$('createForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = { name: $('newName').value };
  if ($('newId').value.trim()) body.id = $('newId').value.trim();
  try {
    const data = await api('POST', '/instances', body);
    $('createForm').reset();
    showKey(data.id, data.apiKey);
    openQr.add(data.id); // show the QR straight away, ready to scan
    setMessage(`Instance "${data.name}" created`);
    await refresh(true);
  } catch (err) {
    setMessage(err.message, true);
  }
});

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('loginError').textContent = '';
  try {
    await api('POST', '/login', { password: $('password').value });
    $('password').value = '';
    showApp();
  } catch (err) {
    $('loginError').textContent = err.message;
  }
});

$('logoutBtn').addEventListener('click', async () => {
  await api('POST', '/logout').catch(() => {});
  showLogin();
});

// ---------- start ----------

// Already logged in (valid cookie)? Go straight to the dashboard.
api('GET', '/session').then(showApp).catch(showLogin);