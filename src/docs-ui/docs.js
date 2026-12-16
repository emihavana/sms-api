const origin = window.location.origin;

document.querySelectorAll('code').forEach((code) => {
  const text = code.textContent;
  if (!text.includes('[BASE_URL]')) return;
  code.textContent = text.replaceAll('[BASE_URL]', origin);
});

document.querySelectorAll('.copy-button').forEach((button) => {
  button.addEventListener('click', async () => {
    const code = button.parentElement.querySelector('code');
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy failed';
    }
    window.setTimeout(() => {
      button.textContent = 'Copy';
    }, 1500);
  });
});

const menuButton = document.getElementById('menuButton');
const sidebar = document.getElementById('sidebar');
menuButton.addEventListener('click', () => {
  const open = sidebar.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
});

sidebar.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', (event) => {
    const targetId = link.getAttribute('href');
    if (!targetId || !targetId.startsWith('#')) return;
    const target = document.querySelector(targetId);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.history.replaceState(null, '', targetId);
    sidebar.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
  });
});

const tabButtons = document.querySelectorAll('[data-tab]');
const exampleElements = {
  curl: document.getElementById('exampleCurl').closest('.code-wrap'),
  javascript: document.getElementById('exampleJavascript').closest('.code-wrap'),
  php: document.getElementById('examplePhp').closest('.code-wrap'),
  python: document.getElementById('examplePython').closest('.code-wrap'),
};

tabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    tabButtons.forEach((tab) => tab.setAttribute('aria-selected', String(tab === button)));
    Object.entries(exampleElements).forEach(([name, element]) => {
      element.hidden = name !== button.dataset.tab;
    });
  });
});
