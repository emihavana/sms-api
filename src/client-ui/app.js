const $ = (id) => document.getElementById(id);
const API_BASE = '/api';
let pollTimer = null;
let polling = false;

async function request(method, path, body, authenticated = false) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated) {
    const key = sessionStorage.getItem('apiKey');
    if (key) headers.Authorization = `Bearer ${key}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The server returned an invalid response');
  }
  if (!response.ok) {
    if (response.status === 401 && authenticated) signOut();
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

function showSignedOut() {
  $('signedOutView').hidden = false;
  $('appView').hidden = true;
  $('signOutButton').hidden = true;
}

function showSignedIn() {
  $('signedOutView').hidden = true;
  $('appView').hidden = false;
  $('signOutButton').hidden = false;
  clearInterval(pollTimer);
  pollConnection();
  pollTimer = setInterval(pollConnection, 3000);
}

function signOut() {
  sessionStorage.removeItem('apiKey');
  clearInterval(pollTimer);
  pollTimer = null;
  $('newApiKey').textContent = '';
  $('keyView').hidden = true;
  showSignedOut();
}

async function pollConnection() {
  if (polling || !sessionStorage.getItem('apiKey')) return;
  polling = true;
  try {
    const [instance, qr] = await Promise.all([
      request('GET', '/v2/instance', undefined, true),
      request('GET', '/v2/qr', undefined, true),
    ]);
    $('connectionStatus').textContent = instance.connected
      ? `Connected${instance.phone ? `: ${instance.phone}` : ''}`
      : `Status: ${instance.status}`;
    $('appError').textContent = '';
    if (!instance.connected && qr.qr && qr.qr.startsWith('data:image/')) {
      $('qrCode').src = qr.qr;
      $('qrCode').hidden = false;
      $('qrHelp').hidden = false;
    } else {
      $('qrCode').removeAttribute('src');
      $('qrCode').hidden = true;
      $('qrHelp').hidden = true;
    }
  } catch (error) {
    $('appError').textContent = error.message;
  } finally {
    polling = false;
  }
}

async function initialize() {
  try {
    const signupConfig = await request('GET', '/signup/config');
    if (signupConfig.enabled) {
      $('signupForm').hidden = false;
      $('inviteCodeField').hidden = !signupConfig.requiresCode;
      $('inviteCode').required = signupConfig.requiresCode;
    }
  } catch (error) {
    $('signInError').textContent = `Could not load signup options: ${error.message}`;
  }

  if (sessionStorage.getItem('apiKey')) showSignedIn();
  else showSignedOut();
}

$('signInForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const key = $('apiKeyInput').value.trim();
  if (!key) return;
  sessionStorage.setItem('apiKey', key);
  $('apiKeyInput').value = '';
  $('signInError').textContent = '';
  showSignedIn();
});

$('signupForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('signupForm').querySelector('button[type="submit"]');
  button.disabled = true;
  $('signupError').textContent = '';
  try {
    const body = {
      name: $('signupName').value,
      accept: $('signupAccept').checked,
    };
    if (!$('inviteCodeField').hidden) body.code = $('inviteCode').value;
    const { apiKey } = await request('POST', '/signup', body);
    $('newApiKey').textContent = apiKey;
    $('keyView').hidden = false;
    sessionStorage.setItem('apiKey', apiKey);
    showSignedIn();
    $('keyView').scrollIntoView({ behavior: 'smooth' });
  } catch (error) {
    $('signupError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('copyKeyButton').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('newApiKey').textContent);
    $('keyMessage').textContent = 'Key copied.';
  } catch {
    $('keyMessage').textContent = 'Copy was blocked. Select the key above and copy it manually.';
  }
});

$('savedKeyButton').addEventListener('click', () => {
  $('newApiKey').textContent = '';
  $('keyView').hidden = true;
});

$('signOutButton').addEventListener('click', signOut);

$('sendForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('sendForm').querySelector('button[type="submit"]');
  button.disabled = true;
  $('sendResult').textContent = '';
  try {
    const result = await request('POST', '/v2/send-text', {
      to: $('recipient').value,
      message: $('message').value,
    }, true);
    $('sendResult').textContent = `Message sent. ID: ${result.id}`;
  } catch (error) {
    $('sendResult').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('unlinkButton').addEventListener('click', async () => {
  if (!confirm('Unlink your WhatsApp number? You will need to scan a QR code to link it again.')) return;
  try {
    await request('POST', '/v2/logout', {}, true);
    $('appError').textContent = '';
    $('connectionStatus').textContent = 'Unlinked. Waiting for a new QR code.';
    await pollConnection();
  } catch (error) {
    $('appError').textContent = error.message;
  }
});

$('deleteAccountButton').addEventListener('click', async () => {
  if (!confirm('Delete your account, WhatsApp session, and message log? This cannot be undone.')) return;
  const button = $('deleteAccountButton');
  button.disabled = true;
  try {
    await request('DELETE', '/v2/instance', undefined, true);
    signOut();
  } catch (error) {
    $('appError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

initialize();
