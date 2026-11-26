// Polling rate.
// Browsers deliver pointer events once per frame, but each event carries the
// individual reports it merged (getCoalescedEvents) with their own timestamps,
// and pointerrawupdate fires for every report. The rate comes from those.

const Polling = (() => {
  const NOMINAL = [125, 250, 500, 1000, 2000, 4000, 8000];
  const GAP = 40;        // ms without a report = the mouse stopped
  const WINDOW = 160;    // ms of reports per measurement

  const pad = $('#poll-pad');
  const canvas = $('#poll-graph');
  const ctx = canvas.getContext('2d');

  let run = [];          // timestamps of the current uninterrupted movement
  let lastStamp = -1;
  let rawSeen = false;
  let samples = [];      // one rate per frame while moving
  let graph = [];
  let peak = 0;
  let reports = 0;
  let active = false;
  let frame = 0;
  let saveTimer;

  function nominal(hz) {
    let best = NOMINAL[0];
    for (const n of NOMINAL) if (Math.abs(n - hz) < Math.abs(best - hz)) best = n;
    return Math.abs(best - hz) / best < 0.2 ? best : 0;
  }

  // rate of a list of timestamps, or 0 when there isn't enough to say
  function rate(stamps) {
    if (stamps.length < 6) return 0;
    const span = stamps[stamps.length - 1] - stamps[0];
    return span > 0 ? (stamps.length - 1) * 1000 / span : 0;
  }

  function intervalSpread(stamps) {
    const gaps = [];
    for (let i = 1; i < stamps.length; i++) gaps.push(stamps[i] - stamps[i - 1]);
    if (!gaps.length) return null;
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
    return { mean, sd };
  }

  function take(t) {
    if (t < lastStamp) return;
    if (t - lastStamp > GAP) run = [];
    lastStamp = t;
    run.push(t);
    reports++;
    while (run.length > 2 && t - run[0] > WINDOW) run.shift();
  }

  function onEvent(e) {
    if (e.type === 'pointerrawupdate') rawSeen = true;
    else if (rawSeen) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (list.length) list.forEach(c => take(c.timeStamp));
    else take(e.timeStamp);
  }

  pad.addEventListener('pointermove', onEvent);
  pad.addEventListener('pointerrawupdate', onEvent);

  function current() {
    if (!run.length || performance.now() - lastStamp > GAP * 2) return 0;
    return run[run.length - 1] - run[0] >= WINDOW * 0.6 ? rate(run) : 0;
  }

  // the setting the mouse is most likely on: the top end of what we've seen
  function detected() {
    if (samples.length < 20) return 0;
    const sorted = [...samples].sort((a, b) => a - b);
    return nominal(sorted[Math.floor(sorted.length * 0.9)]);
  }

  function average() {
    if (!samples.length) return 0;
    // ignore the slow tail of each movement, it says more about the hand than the mouse
    const sorted = [...samples].sort((a, b) => a - b);
    const top = sorted.slice(Math.floor(sorted.length * 0.25));
    return top.reduce((a, b) => a + b, 0) / top.length;
  }

  function tick() {
    if (!active) return;
    const hz = current();
    if (hz) {
      samples.push(hz);
      if (samples.length > 3000) samples.shift();
      peak = Math.max(peak, hz);
    }
    graph.push(hz);
    if (graph.length > 480) graph.shift();
    draw();
    show(hz);
    frame = requestAnimationFrame(tick);
  }

  function show(hz) {
    const now = $('#poll-now');
    now.textContent = fmt(hz);
    now.style.color = hz ? '' : 'var(--faint)';
    $('#poll-count').textContent = fmt(reports);
    if (!samples.length) return;

    $('#poll-avg').textContent = fmt(average()) + ' Hz';
    $('#poll-peak').textContent = fmt(peak) + ' Hz';
    const spread = intervalSpread(run);
    if (spread && hz) $('#poll-int').textContent = `${spread.mean.toFixed(2)} ±${spread.sd.toFixed(2)} ms`;

    const found = detected();
    const set = profile().hz;
    let html;
    if (!found) html = chip('', 'Keep moving…');
    else if (found === set) html = chip('ok', `${fmt(found)} Hz – matches your setting`);
    else if (found < set) html = chip('warn', `${fmt(found)} Hz – you set ${fmt(set)} Hz`);
    else html = chip('info', `${fmt(found)} Hz detected`);
    $('#poll-verdict').innerHTML = html;
    $('#poll-hint').style.visibility = samples.length > 60 ? 'hidden' : '';

    clearTimeout(saveTimer);
    if (found) saveTimer = setTimeout(save, 600);
  }

  function save() {
    store.result('polling', { hz: detected(), avg: Math.round(average()), peak: Math.round(peak) });
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const top = Math.max(peak, profile().hz) * 1.25;
    const y = v => h - 24 - (v / top) * (h - 70);

    ctx.font = '11px Consolas, monospace';
    ctx.textAlign = 'right';
    for (const n of NOMINAL) {
      if (n > top) break;
      ctx.strokeStyle = '#141416';
      ctx.beginPath(); ctx.moveTo(0, y(n) + .5); ctx.lineTo(w, y(n) + .5); ctx.stroke();
      ctx.fillStyle = '#3f3f46';
      ctx.fillText(n, w - 10, y(n) - 5);
    }

    if (graph.length < 2) return;
    const step = w / 479;
    const x0 = w - (graph.length - 1) * step;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#4cc2ff40');
    grad.addColorStop(1, '#4cc2ff00');

    ctx.beginPath();
    graph.forEach((v, i) => i ? ctx.lineTo(x0 + i * step, y(v)) : ctx.moveTo(x0, y(v)));
    ctx.lineTo(w, h); ctx.lineTo(x0, h); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    ctx.beginPath();
    graph.forEach((v, i) => i ? ctx.lineTo(x0 + i * step, y(v)) : ctx.moveTo(x0, y(v)));
    ctx.strokeStyle = '#4cc2ff'; ctx.lineWidth = 1.6; ctx.stroke();
  }

  function reset() {
    run = []; samples = []; graph = []; peak = 0; reports = 0; lastStamp = -1;
    ['#poll-avg', '#poll-peak', '#poll-int'].forEach(s => $(s).textContent = '–');
    $('#poll-verdict').innerHTML = chip('', 'Waiting for movement');
    $('#poll-hint').style.visibility = '';
    show(0);
    draw();
  }

  $('#poll-reset').addEventListener('click', reset);

  return {
    start() { if (!active) { active = true; frame = requestAnimationFrame(tick); } },
    stop() { active = false; cancelAnimationFrame(frame); },
    reset,
    save,
    state: () => ({ samples: samples.length, hz: detected(), avg: Math.round(average()), peak: Math.round(peak) }),
    _rate: rate, _nominal: nominal,
  };
})();
