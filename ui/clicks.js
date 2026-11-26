// Buttons and wheel. A worn switch bounces and registers two presses a few
// milliseconds apart; no finger is that fast, so anything under the limit
// gets flagged.

const Clicks = (() => {
  const NAMES = ['Left', 'Middle', 'Right', 'Back', 'Forward'];
  const ORDER = [0, 2, 1, 3, 4];
  const pad = $('#clk-pad');
  const thr = $('#clk-thr');

  let buttons, wheel, log, saveTimer;

  function fresh() {
    buttons = NAMES.map(() => ({ count: 0, last: 0, fastest: Infinity, doubles: 0 }));
    wheel = { up: 0, down: 0, flips: 0, lastDir: 0, lastAt: 0 };
    log = [];
  }

  function part(b) { return $(`#clk-art .part[data-b="${b}"]`); }

  pad.addEventListener('mousedown', e => {
    if (e.button > 4) return;
    e.preventDefault();
    const b = buttons[e.button];
    const gap = b.last ? e.timeStamp - b.last : Infinity;
    b.last = e.timeStamp;
    b.count++;
    if (gap < b.fastest) b.fastest = gap;
    const bad = gap < +thr.value;
    if (bad) b.doubles++;

    const el = part(e.button);
    el.classList.add('down', 'seen');
    el.classList.toggle('bad', b.doubles > 0);
    log.unshift({ name: NAMES[e.button], gap, bad });
    if (log.length > 9) log.pop();
    render();
  });

  window.addEventListener('mouseup', e => {
    if (e.button <= 4) part(e.button).classList.remove('down');
    // back/forward would otherwise navigate the page
    if (e.button === 3 || e.button === 4) e.preventDefault();
  });
  pad.addEventListener('contextmenu', e => e.preventDefault());
  pad.addEventListener('auxclick', e => e.preventDefault());

  pad.addEventListener('wheel', e => {
    e.preventDefault();
    if (!e.deltaY) return;
    const dir = Math.sign(e.deltaY);
    // a wheel that jumps the wrong way for a single tick is a failing encoder
    if (wheel.lastDir && dir !== wheel.lastDir && e.timeStamp - wheel.lastAt < 60) wheel.flips++;
    wheel.lastDir = dir;
    wheel.lastAt = e.timeStamp;
    dir < 0 ? wheel.up++ : wheel.down++;
    const arrow = $(dir < 0 ? '#clk-up' : '#clk-down');
    arrow.classList.add('flash');
    clearTimeout(arrow._t);
    arrow._t = setTimeout(() => arrow.classList.remove('flash'), 90);
    render();
  }, { passive: false });

  function render() {
    const rows = ORDER.map(i => {
      const b = buttons[i];
      return `<tr class="${b.count ? '' : 'idle'}"><td>${NAMES[i]}</td><td>${b.count}</td>` +
        `<td>${isFinite(b.fastest) ? Math.round(b.fastest) + ' ms' : '–'}</td>` +
        `<td class="${b.doubles ? 'bad' : ''}">${b.doubles}</td></tr>`;
    });
    rows.push(`<tr class="${wheel.up + wheel.down ? '' : 'idle'}"><td>Wheel</td><td>↑${wheel.up} ↓${wheel.down}</td>` +
      `<td>–</td><td class="${wheel.flips ? 'bad' : ''}">${wheel.flips}</td></tr>`);
    $('#clk-rows').innerHTML = rows.join('');

    $('#clk-log').innerHTML = log.map(l =>
      `<li class="${l.bad ? 'bad' : ''}"><span>${l.name}</span><span>${isFinite(l.gap) ? Math.round(l.gap) + ' ms' : 'first'}${l.bad ? '  double!' : ''}</span></li>`
    ).join('');

    const total = buttons.reduce((a, b) => a + b.count, 0);
    const bad = buttons.map((b, i) => [NAMES[i], b.doubles]).filter(x => x[1]);
    let html;
    if (bad.length) html = chip('bad', `Double-click on ${bad.map(x => `${x[0]} (${x[1]}×)`).join(', ')}`);
    else if (wheel.flips) html = chip('warn', `Wheel skipped ${wheel.flips}×`);
    else if (total >= 20) html = chip('ok', `No double-clicks in ${total} clicks`);
    else html = chip('', total ? `${total} clicks – keep going` : 'Click away');
    $('#clk-verdict').innerHTML = html;
    $('#clk-hint').style.visibility = total || wheel.up + wheel.down ? 'hidden' : '';

    clearTimeout(saveTimer);
    if (total || wheel.up + wheel.down) saveTimer = setTimeout(() => store.result('clicks', {
        total,
        doubles: Object.fromEntries(bad),
        wheel: wheel.up + wheel.down,
        flips: wheel.flips,
        tested: buttons.map((b, i) => b.count ? NAMES[i] : null).filter(Boolean),
      }), 500);
  }

  function reset() {
    fresh();
    $$('#clk-art .part').forEach(p => p.classList.remove('seen', 'bad', 'down'));
    render();
  }

  thr.addEventListener('input', () => {
    $('#clk-thr-out').textContent = thr.value + ' ms';
    rangeFill(thr);
    store.set('clickLimit', +thr.value);
  });
  $('#clk-reset').addEventListener('click', reset);

  fresh();

  return {
    reset,
    state: () => ({
      counts: buttons.map(b => b.count),
      doubles: buttons.map(b => b.doubles),
      up: wheel.up, down: wheel.down, flips: wheel.flips,
      names: NAMES,
    }),
    sync() {
      thr.value = store.get('clickLimit', 80);
      $('#clk-thr-out').textContent = thr.value + ' ms';
      rangeFill(thr);
      $('#clk-rows').innerHTML || render();
    },
  };
})();
