// Reaction time and click speed.

const Reaction = (() => {
  const ROUND = 5;
  const pad = $('#rx-pad');
  let mode = 'reaction';

  // reaction state
  let state = 'idle';     // idle | wait | go | shown | early | done
  let timer = 0;
  let goAt = 0;
  let round = [];

  // click speed state
  let cpsLen = 5;
  let cpsClicks = 0;
  let cpsStart = 0;
  let cpsFrame = 0;
  let cpsLocked = false;

  let rounds = 0, lastAvg = 0, cpsRuns = 0, lastCps = 0;

  function set(st, title, big = '', hint = null) {
    state = st;
    pad.dataset.state = st;
    $('#rx-title').textContent = title;
    $('#rx-big').textContent = big;
    if (hint !== null) $('#rx-hint').textContent = hint;
  }

  // ---- reaction time

  function arm() {
    set('wait', 'Wait for green…');
    timer = setTimeout(() => {
      set('go', 'Click!');
      // the colour reaches the screen with the next frame
      requestAnimationFrame(t => { goAt = t; });
    }, 1200 + Math.random() * 2600);
  }

  function hit(e) {
    if (state === 'idle' || state === 'shown' || state === 'early') {
      if (state === 'idle' || round.length >= ROUND) round = [];
      arm();
      renderRound();
      return;
    }
    if (state === 'done') {
      round = [];
      renderRound();
      arm();
      return;
    }
    if (state === 'wait') {
      clearTimeout(timer);
      set('early', 'Too soon!', '', 'Wait for the green screen. Click to try again.');
      return;
    }
    if (state === 'go') {
      const ms = Math.max(0, e.timeStamp - (goAt || e.timeStamp));
      round.push(ms);
      saveBest(ms);
      renderRound();
      if (round.length < ROUND) {
        set('shown', `${round.length} of ${ROUND}`, `${Math.round(ms)} ms`, 'Click to keep going');
      } else {
        const avg = round.reduce((a, b) => a + b, 0) / ROUND;
        saveRound(avg);
        renderRound();
        rounds++; lastAvg = avg;
        set('done', 'Round average', `${Math.round(avg)} ms`, rating(avg) + ' Click for another round.');
      }
    }
  }

  function rating(ms) {
    if (ms < 180) return 'Outstanding.';
    if (ms < 220) return 'Very fast.';
    if (ms < 270) return 'Above average.';
    if (ms < 330) return 'About average.';
    return 'Warm up and try again.';
  }

  function saveBest(ms) {
    const r = store.get('results', {}).reaction || {};
    if (!r.best || ms < r.best) store.result('reaction', { ...r, best: Math.round(ms) });
  }

  function saveRound(avg) {
    const r = store.get('results', {}).reaction || {};
    store.result('reaction', { ...r, last: Math.round(avg), bestAvg: Math.min(r.bestAvg || Infinity, Math.round(avg)) });
  }

  function renderRound() {
    $('#rx-tries').innerHTML = round.map(ms => `<li>${Math.round(ms)} ms</li>`).join('');
    const avg = round.length ? round.reduce((a, b) => a + b, 0) / round.length : 0;
    $('#rx-avg').textContent = avg ? `${Math.round(avg)} ms` : '–';
    const r = store.get('results', {}).reaction || {};
    $('#rx-best').textContent = r.best ? `${r.best} ms` : '–';
    $('#rx-best-avg').textContent = r.bestAvg ? `${r.bestAvg} ms` : '–';
  }

  // ---- click speed

  function cpsHit() {
    if (cpsLocked) return;
    if (!cpsStart) {
      cpsStart = performance.now();
      cpsClicks = 0;
      pad.dataset.state = 'run';
      cpsFrame = requestAnimationFrame(cpsTick);
    }
    cpsClicks++;
  }

  function cpsTick(now) {
    const t = (now - cpsStart) / 1000;
    if (t >= cpsLen) return cpsEnd();
    $('#rx-big').textContent = cpsClicks;
    $('#rx-title').textContent = `${(cpsLen - t).toFixed(1)} s`;
    $('#rx-hint').textContent = `${(cpsClicks / Math.max(t, 0.25)).toFixed(1)} clicks per second`;
    cpsFrame = requestAnimationFrame(cpsTick);
  }

  function cpsEnd() {
    const cps = cpsClicks / cpsLen;
    cpsRuns++; lastCps = cps;
    cpsStart = 0;
    cpsLocked = true;
    pad.dataset.state = 'done';
    $('#rx-big').textContent = cps.toFixed(1);
    $('#rx-title').textContent = 'clicks per second';
    $('#rx-hint').textContent = `${cpsClicks} clicks in ${cpsLen} s. Click to go again.`;
    setTimeout(() => { cpsLocked = false; }, 900);

    const r = store.get('results', {}).cps || {};
    const key = 'best' + cpsLen;
    if (!r[key] || cps > r[key]) {
      store.result('cps', { ...r, [key]: +cps.toFixed(2) });
      toast('New best!');
    }
    renderCps();
  }

  function renderCps() {
    const r = store.get('results', {}).cps || {};
    $('#cps-best5').textContent = r.best5 ? `${r.best5.toFixed(1)} CPS` : '–';
    $('#cps-best10').textContent = r.best10 ? `${r.best10.toFixed(1)} CPS` : '–';
  }

  function cpsIdle() {
    cancelAnimationFrame(cpsFrame);
    cpsStart = 0;
    pad.dataset.state = 'idle';
    $('#rx-big').textContent = '';
    $('#rx-title').textContent = 'Click to start';
    $('#rx-hint').textContent = `Click as many times as you can in ${cpsLen} seconds.`;
  }

  // ---- shared

  pad.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    mode === 'reaction' ? hit(e) : cpsHit();
  });

  function setMode(m) {
    stop();
    mode = m;
    $('.mode-reaction').hidden = m !== 'reaction';
    $('.mode-cps').hidden = m !== 'cps';
    if (m === 'reaction') { round = []; renderRound(); set('idle', 'Click to start', '', 'When the screen turns green, click as fast as you can.'); }
    else { renderCps(); cpsIdle(); }
  }

  function stop() {
    clearTimeout(timer);
    cancelAnimationFrame(cpsFrame);
    if (mode === 'reaction' && (state === 'wait' || state === 'go')) set('idle', 'Click to start', '', 'When the screen turns green, click as fast as you can.');
    if (mode === 'cps' && cpsStart) cpsIdle();
  }

  segment($('#rx-mode'), setMode);
  segment($('#cps-len'), v => { cpsLen = +v; cpsIdle(); });

  return {
    mode(m, len) {
      pickSegment($('#rx-mode'), m);
      if (len) { cpsLen = len; pickSegment($('#cps-len'), len); }
      setMode(m);
    },
    state: () => ({ rounds, lastAvg, cpsRuns, lastCps, cpsLen, tries: round.length, running: !!cpsStart }),
    sync() { mode === 'reaction' ? renderRound() : renderCps(); },
    stop,
  };
})();
