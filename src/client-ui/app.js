const $ = (id) => document.getElementById(id);
const API_BASE = '/api';
let pollTimer = null;
let polling = false;

async function request(method, path, body) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The server returned an invalid response');
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return data;
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

function showSignedOut() {
  stopPolling();
  $('signedOutView').hidden = false;
  $('instanceSetupView').hidden = true;
  $('appView').hidden = true;
  $('signOutButton').hidden = true;
}

function showSignedIn(account) {
  $('signedOutView').hidden = true;
  $('signOutButton').hidden = false;
  if (!account.instance) {
    stopPolling();
    $('instanceSetupView').hidden = false;
    $('appView').hidden = true;
    return;
  }

  $('instanceSetupView').hidden = true;
  $('instanceSetupError').textContent = '';
  $('appView').hidden = false;
  stopPolling();
  pollConnection();
  pollTimer = setInterval(pollConnection, 3000);
}

async function loadAccount() {
  const account = await request('GET', '/account/session');
  showSignedIn(account);
  return account;
}

async function signOut() {
  try {
    await request('POST', '/account/logout');
    $('newApiKey').textContent = '';
    $('keyView').hidden = true;
    $('signInPassword').value = '';
    showSignedOut();
  } catch (error) {
    $('signInError').textContent = error.message;
  }
}

async function pollConnection() {
  if (polling) return;
  polling = true;
  try {
    const [instance, qr] = await Promise.all([
      request('GET', '/v2/instance'),
      request('GET', '/v2/qr'),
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
    if (error.status === 401) {
      $('newApiKey').textContent = '';
      $('keyView').hidden = true;
      showSignedOut();
      $('signInError').textContent = 'Your session expired. Sign in again.';
    }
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

  try {
    await loadAccount();
  } catch (error) {
    showSignedOut();
    if (!error.message.includes('Sign in required')) {
      $('signInError').textContent = error.message;
    }
  }
}

$('signInForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('signInForm').querySelector('button[type="submit"]');
  button.disabled = true;
  $('signInError').textContent = '';
  try {
    await request('POST', '/account/login', {
      email: $('signInEmail').value,
      password: $('signInPassword').value,
    });
    $('signInPassword').value = '';
    await loadAccount();
  } catch (error) {
    $('signInError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('signupForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('signupForm').querySelector('button[type="submit"]');
  button.disabled = true;
  $('signupError').textContent = '';
  try {
    const body = {
      name: $('signupName').value,
      email: $('signupEmail').value,
      password: $('signupPassword').value,
      accept: $('signupAccept').checked,
    };
    if (!$('inviteCodeField').hidden) body.code = $('inviteCode').value;
    await request('POST', '/signup', body);
    $('signupPassword').value = '';
    await loadAccount();
  } catch (error) {
    $('signupError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('createInstanceForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('createInstanceForm').querySelector('button[type="submit"]');
  button.disabled = true;
  $('instanceSetupError').textContent = '';
  try {
    const result = await request('POST', '/account/instance', { name: $('instanceName').value });
    $('newApiKey').textContent = result.apiKey;
    $('keyView').hidden = false;
    $('instanceName').value = '';
    await loadAccount();
    $('keyView').scrollIntoView({ behavior: 'smooth' });
  } catch (error) {
    $('instanceSetupError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('claimInstanceForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('claimInstanceForm').querySelector('button[type="submit"]');
  button.disabled = true;
  $('instanceSetupError').textContent = '';
  try {
    await request('POST', '/account/claim-instance', { apiKey: $('claimApiKey').value });
    $('claimApiKey').value = '';
    await loadAccount();
  } catch (error) {
    $('instanceSetupError').textContent = error.message;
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
    });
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
    await request('POST', '/v2/logout', {});
    $('appError').textContent = '';
    $('connectionStatus').textContent = 'Unlinked. Waiting for a new QR code.';
    await pollConnection();
  } catch (error) {
    $('appError').textContent = error.message;
  }
});

$('deleteAccountButton').addEventListener('click', async () => {
  if (!confirm('Delete this WhatsApp instance, linked session, and message log? Your sign-in remains active.')) return;
  const button = $('deleteAccountButton');
  button.disabled = true;
  try {
    await request('DELETE', '/v2/instance');
    await loadAccount();
  } catch (error) {
    $('appError').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

initialize();
