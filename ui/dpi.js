// DPI measurement.
// Pointer lock with unadjustedMovement hands us raw sensor counts, untouched
// by Windows pointer speed or acceleration. Counts / inches moved = real DPI.

const Dpi = (() => {
  const pad = $('#dpi-pad');
  let state = 'idle';       // idle | starting | live
  let raw = true;
  let locked = false;
  let dx = 0, dy = 0;
  let distance = '10';
  let tries = [];

  const inches = () => distance.endsWith('in') ? parseFloat(distance) : parseFloat(distance) / 2.54;
  const label = () => distance.endsWith('in') ? `${parseFloat(distance)} in` : `${distance} cm`;
  const claimed = () => +$('#dpi-claimed').value || profile().dpi;

  async function begin() {
    state = 'starting';
    dx = dy = 0;
    try {
      await lock({ unadjustedMovement: true });
      raw = true;
    } catch {
      try {
        await lock();
        raw = false;
      } catch {
        state = 'idle';
        toast('Could not capture the mouse');
        return;
      }
    }
    state = 'live';
    pad.classList.add('live');
    $('#dpi-hint').textContent = `Slide ${label()} to the right, then click`;
    $('#dpi-note').innerHTML = raw
      ? 'Raw input is used, so Windows pointer speed and "Enhance pointer precision" don\'t affect the result. Press <kbd>Esc</kbd> to cancel a try.'
      : 'Raw input isn\'t available here, so turn off "Enhance pointer precision" in Windows and keep pointer speed at the middle notch for a correct result.';
    paint();
  }

  function lock(options) {
    const result = options ? pad.requestPointerLock(options) : pad.requestPointerLock();
    return result && result.then ? result : Promise.resolve();
  }

  function finish() {
    const counts = Math.abs(dx);
    end();
    if (counts < 50) {
      $('#dpi-hint').textContent = 'That was too short – click to try again';
      return;
    }
    const dpi = counts / inches();
    tries.push({ dpi, counts, drift: Math.abs(dy) / counts });
    if (tries.length > 8) tries.shift();
    $('#dpi-hint').textContent = tries.length < 3 ? 'Nice. Move the mouse back to 0 and click for another try' : 'Click to measure again';
    render();
    save();
  }

  function cancel() {
    end();
    $('#dpi-hint').textContent = 'Cancelled – click to start';
    dx = dy = 0;
    paint();
  }

  function end() {
    state = 'idle';
    pad.classList.remove('live');
    if (document.pointerLockElement === pad) document.exitPointerLock();
  }

  pad.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (state === 'idle') begin();
    else if (state === 'live') finish();
  });

  document.addEventListener('mousemove', e => {
    if (state !== 'live') return;
    dx += e.movementX;
    dy += e.movementY;
    paint();
  });

  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === pad;
    if (locked && !now && state === 'live') cancel();
    locked = now;
  });

  function paint() {
    $('#dpi-counts').textContent = fmt(Math.abs(dx));
    // marker position assumes the DPI you set; a sharp sensor stops on the green line
    const p = Math.min(1.08, Math.abs(dx) / (claimed() * inches()));
    $('#dpi-marker').style.left = (p / 1.08 * 100) + '%';
  }

  function render() {
    const c = claimed();
    $('#dpi-tries').innerHTML = tries.map(t => {
      const dev = (t.dpi - c) / c * 100;
      return `<li class="${t.drift > 0.08 ? 'miss' : ''}">${fmt(t.dpi)} DPI<span>${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%</span></li>`;
    }).join('');
    if (!tries.length) {
      $('#dpi-avg').textContent = $('#dpi-dev').textContent = '–';
      $('#dpi-verdict').innerHTML = chip('', 'No measurements yet');
      return;
    }
    const avg = tries.reduce((a, t) => a + t.dpi, 0) / tries.length;
    const dev = (avg - c) / c * 100;
    $('#dpi-avg').textContent = fmt(avg) + ' DPI';
    $('#dpi-dev').textContent = (dev >= 0 ? '+' : '') + dev.toFixed(1) + '%';

    let html;
    if (tries.length < 3) html = chip('', `${3 - tries.length} more ${tries.length === 2 ? 'try' : 'tries'} for a solid result`);
    else if (Math.abs(dev) <= 3) html = chip('ok', 'Accurate – within 3%');
    else if (Math.abs(dev) <= 8) html = chip('warn', `${dev > 0 ? 'Faster' : 'Slower'} than set by ${Math.abs(dev).toFixed(1)}%`);
    else html = chip('bad', `Off by ${Math.abs(dev).toFixed(0)}% – check the DPI in your software`);
    if (tries.some(t => t.drift > 0.08)) html += ' ' + chip('warn', 'Some tries weren\'t straight');
    $('#dpi-verdict').innerHTML = html;
  }

  function save() {
    if (!tries.length) return;
    const avg = tries.reduce((a, t) => a + t.dpi, 0) / tries.length;
    store.result('dpi', { measured: Math.round(avg), claimed: claimed(), tries: tries.length });
  }

  function setDistance(v) {
    distance = v;
    $('#dpi-dist-label').textContent = $('#dpi-goal-label').textContent = label();
    paint();
  }

  segment($('#dpi-dist'), v => { if (state === 'idle') setDistance(v); });
  $('#dpi-claimed').addEventListener('input', () => { render(); paint(); });
  $('#dpi-claimed').addEventListener('change', () => {
    const v = +$('#dpi-claimed').value;
    if (v >= 50) store.set('profile', { ...store.get('profile', {}), dpi: v });
    save();
  });
  function clear() {
    tries = []; dx = dy = 0;
    render(); paint();
    $('#dpi-hint').textContent = 'Click to start';
  }
  $('#dpi-reset').addEventListener('click', clear);

  return {
    clear,
    state: () => ({
      tries: tries.length,
      avg: tries.length ? tries.reduce((a, t) => a + t.dpi, 0) / tries.length : 0,
      claimed: claimed(),
    }),
    sync() {
      if (document.activeElement !== $('#dpi-claimed')) $('#dpi-claimed').value = profile().dpi;
      render(); paint();
    },
    stop() { if (state !== 'idle') cancel(); },
  };
})();
