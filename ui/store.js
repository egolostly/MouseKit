// Shared helpers and settings storage.
// Inside the app everything goes to ~/.mousekit.json through pywebview,
// in a plain browser it falls back to localStorage.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const store = {
  data: {},
  native: false,

  async init() {
    const api = await waitForApi(1500);
    if (api) {
      this.native = true;
      try { this.data = (await api.load()) || {}; } catch { this.data = {}; }
    } else {
      try { this.data = JSON.parse(localStorage.getItem('mousekit') || '{}'); } catch { this.data = {}; }
    }
  },

  get(key, fallback) {
    return key in this.data ? this.data[key] : fallback;
  },

  set(key, value) {
    if (value === null || value === undefined) delete this.data[key];
    else this.data[key] = value;
    if (this.native) window.pywebview.api.set_pref(key, value ?? null);
    else localStorage.setItem('mousekit', JSON.stringify(this.data));
    document.dispatchEvent(new CustomEvent('store', { detail: key }));
  },

  result(name, value) {
    const all = { ...this.get('results', {}) };
    all[name] = { ...value, at: Date.now() };
    this.set('results', all);
  },
};

function waitForApi(ms) {
  return new Promise(resolve => {
    if (window.pywebview?.api?.load) return resolve(window.pywebview.api);
    const done = () => resolve(window.pywebview?.api?.load ? window.pywebview.api : null);
    window.addEventListener('pywebviewready', done, { once: true });
    setTimeout(done, ms);
  });
}

function profile() {
  const p = store.get('profile', {});
  return { name: p.name || '', dpi: +p.dpi || 800, hz: +p.hz || 1000 };
}

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
}

async function copyText(text, label = 'Copied') {
  let ok = false;
  if (store.native) {
    try { ok = await window.pywebview.api.copy(text); } catch {}
  }
  if (!ok) {
    try { await navigator.clipboard.writeText(text); ok = true; } catch {}
  }
  toast(ok ? label : 'Copy failed');
}

function segment(el, onPick) {
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('button', el).forEach(x => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  });
}

function pickSegment(el, value) {
  $$('button', el).forEach(x => x.classList.toggle('on', x.dataset.v === String(value)));
}

function chip(kind, text) {
  const icon = kind === 'ok' ? 'i-check' : kind === 'warn' || kind === 'bad' ? 'i-alert' : '';
  return `<span class="chip ${kind}">${icon ? `<svg><use href="#${icon}"/></svg>` : ''}${text}</span>`;
}

function fmt(n, digits = 0) {
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function rangeFill(input) {
  const p = (input.value - input.min) / (input.max - input.min) * 100;
  input.style.setProperty('--p', p + '%');
}
