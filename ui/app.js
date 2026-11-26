// Navigation, overview and the shareable report.

const PAGES = ['overview', 'auto', 'polling', 'dpi', 'clicks', 'reaction', 'sens'];
let page = 'overview';

function go(name, fromAuto = false) {
  if (!PAGES.includes(name)) return;
  if (!fromAuto && Auto.running()) Auto.stop(false);
  if (page === 'polling') Polling.stop();
  if (page === 'dpi') Dpi.stop();
  if (page === 'reaction') Reaction.stop();
  page = name;
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.page === name));
  $$('.page').forEach(p => p.classList.toggle('on', p.id === 'page-' + name));
  ({
    overview: renderOverview,
    auto: () => Auto.show(),
    polling: () => Polling.start(),
    dpi: () => Dpi.sync(),
    clicks: () => Clicks.sync(),
    reaction: () => Reaction.sync(),
    sens: () => Sens.sync(),
  })[name]();
}

$$('.nav button').forEach(b => b.addEventListener('click', () => {
  if (Auto.running() && b.dataset.page !== page) toast('Auto test stopped');
  go(b.dataset.page);
}));

// explanations: hidden everywhere with one click, back with the ? button
function setTips(on) {
  document.body.classList.toggle('no-tips', !on);
  store.set('tips', on);
}
$$('.explain-close').forEach(b => b.addEventListener('click', () => { setTips(false); toast('Explanations hidden – press ? to bring them back'); }));
$$('.help-btn').forEach(b => b.addEventListener('click', () => setTips(true)));

document.addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea') || e.ctrlKey || e.altKey || e.metaKey) return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= PAGES.length && !Auto.running()) go(PAGES[n - 1]);
});

// ---------------------------------------------------------------- overview

function ago(ts) {
  if (!ts) return '';
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

function tiles() {
  const r = store.get('results', {});
  const p = profile();
  const out = [];

  const pr = r.polling;
  out.push({
    page: 'polling', icon: 'i-wave', title: 'Polling rate',
    value: pr?.hz ? `${fmt(pr.hz)}<small>Hz</small>` : null,
    sub: pr?.hz ? `avg ${fmt(pr.avg)} · peak ${fmt(pr.peak)}` : 'Move the mouse in circles',
    state: !pr?.hz ? null : pr.hz === p.hz ? ['ok', 'Matches'] : pr.hz < p.hz ? ['warn', `Set ${fmt(p.hz)}`] : ['info', 'Higher'],
    at: pr?.at,
  });

  const d = r.dpi;
  const dev = d ? (d.measured - d.claimed) / d.claimed * 100 : 0;
  out.push({
    page: 'dpi', icon: 'i-ruler', title: 'DPI',
    value: d ? `${fmt(d.measured)}<small>DPI</small>` : null,
    sub: d ? `set to ${fmt(d.claimed)} · ${d.tries} ${d.tries === 1 ? 'try' : 'tries'}` : 'Measure with a ruler',
    state: !d ? null : Math.abs(dev) <= 3 ? ['ok', `${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%`] : ['warn', `${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%`],
    at: d?.at,
  });

  const c = r.clicks;
  const doubles = c ? Object.values(c.doubles || {}).reduce((a, b) => a + b, 0) : 0;
  out.push({
    page: 'clicks', icon: 'i-mouse', title: 'Buttons',
    value: c ? (doubles ? `${doubles}<small>double${doubles > 1 ? 's' : ''}</small>` : `${fmt(c.total)}<small>clicks</small>`) : null,
    sub: c ? `${c.tested.length} of 5 buttons · wheel ${c.wheel} ticks` : 'Find a worn switch',
    state: !c ? null : doubles ? ['bad', 'Double-click'] : c.flips ? ['warn', 'Wheel skips'] : c.total >= 20 ? ['ok', 'Healthy'] : ['', 'Short test'],
    at: c?.at,
  });

  const rx = r.reaction;
  out.push({
    page: 'reaction', icon: 'i-bolt', title: 'Reaction time',
    value: rx?.best ? `${rx.best}<small>ms</small>` : null,
    sub: rx?.best ? `best try${rx.bestAvg ? ` · best round ${rx.bestAvg} ms` : ''}` : 'Click when it turns green',
    state: rx?.best ? ['info', 'Best'] : null,
    at: rx?.at,
  });

  const cps = r.cps;
  out.push({
    page: 'reaction', icon: 'i-bolt', title: 'Click speed', mode: 'cps',
    value: cps ? `${(cps.best5 || cps.best10).toFixed(1)}<small>CPS</small>` : null,
    sub: cps ? [cps.best5 && '5 s', cps.best10 && `10 s ${cps.best10.toFixed(1)}`].filter(Boolean).join(' · ') : 'Clicks per second',
    state: null,
    at: cps?.at,
  });

  const s = Sens.summary();
  out.push({
    page: 'sens', icon: 'i-sliders', title: 'Sensitivity',
    value: s ? `${s.cm.toFixed(1)}<small>cm/360</small>` : null,
    sub: s ? `${s.game} ${s.sens}${s.unit} @ ${fmt(s.dpi)} DPI` : 'Convert between games',
    state: null,
  });
  return out;
}

function renderOverview() {
  const p = profile();
  if (document.activeElement !== $('#pf-name')) $('#pf-name').value = p.name;
  if (document.activeElement !== $('#pf-dpi')) $('#pf-dpi').value = p.dpi;
  $('#pf-hz').value = String(p.hz);

  $('#tiles').innerHTML = tiles().map(t => `
    <div class="card tile" data-page="${t.page}" ${t.mode ? `data-mode="${t.mode}"` : ''}>
      <div class="tile-top"><span class="left"><svg><use href="#${t.icon}"/></svg>${t.title}</span>${t.state ? chip(t.state[0], t.state[1]) : ''}</div>
      <div class="tile-value mono ${t.value ? '' : 'none'}">${t.value || 'Not tested'}</div>
      <div class="tile-sub">${t.sub}${t.at ? ` · ${ago(t.at)}` : ''}</div>
      <div class="go">${t.value ? 'Test again' : 'Run test'}<svg><use href="#i-arrow"/></svg></div>
    </div>`).join('');

  $('#report').textContent = report();
}

$('#tiles').addEventListener('click', e => {
  const t = e.target.closest('.tile');
  if (!t) return;
  go(t.dataset.page);
  if (t.dataset.mode) $(`#rx-mode button[data-v="${t.dataset.mode}"]`).click();
  else if (t.dataset.page === 'reaction') $('#rx-mode button[data-v="reaction"]').click();
});

function report() {
  const r = store.get('results', {});
  const p = profile();
  const pad = s => s.padEnd(14);
  const lines = [`MouseKit report${p.name ? ' – ' + p.name : ''}`, ''];

  if (r.polling?.hz) lines.push(pad('Polling rate') + `${fmt(r.polling.hz)} Hz (set ${fmt(p.hz)}, avg ${fmt(r.polling.avg)}, peak ${fmt(r.polling.peak)})`);
  else lines.push(pad('Polling rate') + 'not tested');

  if (r.dpi) {
    const dev = (r.dpi.measured - r.dpi.claimed) / r.dpi.claimed * 100;
    lines.push(pad('DPI') + `${fmt(r.dpi.claimed)} set, ${fmt(r.dpi.measured)} measured (${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%)`);
  } else lines.push(pad('DPI') + 'not tested');

  if (r.clicks) {
    const bad = Object.entries(r.clicks.doubles || {});
    lines.push(pad('Buttons') + (bad.length
      ? `double-clicks on ${bad.map(([k, v]) => `${k} (${v}×)`).join(', ')} in ${r.clicks.total} clicks`
      : `no double-clicks in ${r.clicks.total} clicks (${r.clicks.tested.join(', ') || 'none'})`));
    if (r.clicks.wheel) lines.push(pad('Scroll wheel') + (r.clicks.flips ? `${r.clicks.flips} skips in ${r.clicks.wheel} ticks` : `no skips in ${r.clicks.wheel} ticks`));
  } else lines.push(pad('Buttons') + 'not tested');

  if (r.reaction?.best) lines.push(pad('Reaction') + `best ${r.reaction.best} ms` + (r.reaction.bestAvg ? `, best round ${r.reaction.bestAvg} ms` : ''));
  if (r.cps) lines.push(pad('Click speed') + [r.cps.best5 && `${r.cps.best5.toFixed(1)} CPS (5 s)`, r.cps.best10 && `${r.cps.best10.toFixed(1)} CPS (10 s)`].filter(Boolean).join(', '));

  const s = Sens.summary();
  if (s) lines.push(pad('Sensitivity') + `${s.cm.toFixed(1)} cm/360 (${s.game} ${s.sens}${s.unit} @ ${fmt(s.dpi)} DPI)`);

  lines.push('', 'github.com/egolostly/MouseKit');
  return lines.join('\n');
}

function saveProfile() {
  store.set('profile', {
    name: $('#pf-name').value.trim(),
    dpi: Math.max(50, Math.min(64000, +$('#pf-dpi').value || 800)),
    hz: +$('#pf-hz').value,
  });
}

$('#pf-name').addEventListener('change', saveProfile);
$('#pf-dpi').addEventListener('change', saveProfile);
$('#pf-hz').addEventListener('change', saveProfile);
$('#copy-report').addEventListener('click', () => copyText(report(), 'Report copied'));

document.addEventListener('store', () => {
  if (page === 'overview') renderOverview();
});

// ---------------------------------------------------------------- start

(async () => {
  await store.init();
  const v = store.get('version');
  if (v) $('#version').textContent = 'v' + v;
  document.body.classList.toggle('no-tips', store.get('tips', true) === false);
  Clicks.sync();
  renderOverview();
})();
