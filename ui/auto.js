// Auto test: walks through every single test, notices when a step is
// finished, moves on by itself and ends with a plain-language report.

const Auto = (() => {
  const bar = $('#autobar');
  let running = false;
  let steps = [];
  let index = 0;
  let loop = 0;
  let wait = 0;
  let outcome = {};
  let withDpi = true;

  const STEPS = [
    {
      id: 'polling', page: 'polling', icon: 'i-wave', time: '10 s',
      title: 'Polling rate',
      intro: 'Move the mouse in fast circles for a few seconds.',
      desc: 'Move your mouse in fast circles inside the big box below. Keep going until the bar fills up.',
      enter() { Polling.reset(); },
      check() {
        const s = Polling.state();
        return { progress: s.samples / 180, done: s.samples >= 180 && s.hz > 0 };
      },
      leave() { Polling.save(); },
    },
    {
      id: 'buttons', page: 'clicks', icon: 'i-mouse', time: '20 s',
      title: 'Buttons and wheel',
      intro: 'Click every button a few times and scroll both ways.',
      desc: 'Click each button at a normal pace and scroll up and down inside the box. Don\'t click extra fast.',
      enter() { Clicks.reset(); },
      check() {
        const s = Clicks.state();
        const items = [
          ['Left ×5', s.counts[0] >= 5], ['Right ×3', s.counts[2] >= 3], ['Middle ×2', s.counts[1] >= 2],
          ['Scroll up ×3', s.up >= 3], ['Scroll down ×3', s.down >= 3],
          ['Back', s.counts[3] >= 1], ['Forward', s.counts[4] >= 1],
        ];
        const core = items.slice(0, 5).every(i => i[1]);
        return {
          items,
          progress: items.filter(i => i[1]).length / items.length,
          done: items.every(i => i[1]),
          next: core ? 'No side buttons? Next' : null,
        };
      },
    },
    {
      id: 'dpi', page: 'dpi', icon: 'i-ruler', time: '40 s', optional: true,
      title: 'DPI',
      intro: 'Slide the mouse along a ruler, three times.',
      desc: 'Put a ruler next to the mouse. Click the box, slide exactly the distance shown to the right, click again. Three times.',
      enter() { Dpi.clear(); },
      check() {
        const s = Dpi.state();
        return { progress: s.tries / 3, done: s.tries >= 3, items: [1, 2, 3].map(n => [`Try ${n}`, s.tries >= n]) };
      },
    },
    {
      id: 'reaction', page: 'reaction', icon: 'i-bolt', time: '20 s',
      title: 'Reaction time',
      intro: 'Click as soon as the box turns green. Five tries.',
      desc: 'Click the box, wait until it turns green, then click as fast as you can. Five tries.',
      enter() { Reaction.mode('reaction'); this.base = Reaction.state().rounds; },
      check() {
        const s = Reaction.state();
        const done = s.rounds > this.base;
        return { progress: done ? 1 : s.tries / 5, done, delay: 1800 };
      },
    },
    {
      id: 'cps', page: 'reaction', icon: 'i-bolt', time: '5 s',
      title: 'Click speed',
      intro: 'Click as fast as you can for five seconds.',
      desc: 'Click inside the box as fast as you can. The 5 second timer starts with your first click.',
      enter() { Reaction.mode('cps', 5); this.base = Reaction.state().cpsRuns; },
      check() {
        const s = Reaction.state();
        const done = s.cpsRuns > this.base;
        return { progress: done ? 1 : s.running ? 0.5 : 0, done, delay: 1500 };
      },
    },
  ];

  // ---------------------------------------------------------------- intro

  function renderIntro() {
    $('#auto-steps').innerHTML = STEPS.map((s, i) => `
      <li class="${s.optional && !withDpi ? 'off' : ''}">
        <span class="n"><svg><use href="#${s.icon}"/></svg></span>
        <div><b>${i + 1}. ${s.title}${s.optional ? ' <span class="faint">(optional)</span>' : ''}</b><p>${s.intro}</p></div>
        <span class="t">${s.time}</span>
      </li>`).join('');
  }

  $('#auto-dpi').addEventListener('click', () => {
    withDpi = !withDpi;
    $('#auto-dpi .switch').classList.toggle('on', withDpi);
    renderIntro();
  });

  // ---------------------------------------------------------------- run

  function start() {
    steps = STEPS.filter(s => withDpi || !s.optional);
    outcome = {};
    STEPS.forEach(s => { if (!steps.includes(s)) outcome[s.id] = 'skipped'; });
    index = -1;
    running = true;
    bar.hidden = false;
    $('.auto-nav').classList.add('running');
    document.body.classList.add('auto-running');
    next();
    loop = setInterval(update, 150);
  }

  function next() {
    clearTimeout(wait);
    const prev = steps[index];
    if (prev?.leave) prev.leave();
    index++;
    if (index >= steps.length) return finish();
    const step = steps[index];
    go(step.page, true);
    step.enter();
    bar.classList.remove('done');
    $('#ab-step').textContent = `${index + 1}/${steps.length}`;
    $('#ab-title').textContent = step.title;
    $('#ab-desc').textContent = step.desc;
    $('#ab-skip').textContent = 'Skip';
    $('#ab-skip').classList.remove('next');
    update();
  }

  function update() {
    if (!running || bar.classList.contains('done')) return;
    const step = steps[index];
    const st = step.check();
    $('#ab-progress').style.width = Math.min(100, st.progress * 100) + '%';
    $('#ab-checks').innerHTML = (st.items || []).map(([label, ok]) => chip(ok ? 'ok' : '', label)).join('');

    const skip = $('#ab-skip');
    skip.textContent = st.next || 'Skip';
    skip.classList.toggle('next', !!st.next);

    if (st.done) {
      outcome[step.id] = 'done';
      bar.classList.add('done');
      $('#ab-step').innerHTML = '<svg style="width:20px;height:20px;stroke-width:2.4"><use href="#i-check"/></svg>';
      $('#ab-desc').textContent = index + 1 < steps.length ? `Done. Next up: ${steps[index + 1].title.toLowerCase()}…` : 'Done. Writing your report…';
      wait = setTimeout(next, st.delay || 900);
    }
  }

  $('#ab-skip').addEventListener('click', () => {
    const step = steps[index];
    outcome[step.id] = $('#ab-skip').classList.contains('next') ? 'done' : 'skipped';
    next();
  });

  $('#ab-stop').addEventListener('click', () => stop(true));

  function stop(back) {
    if (!running) return;
    running = false;
    clearInterval(loop);
    clearTimeout(wait);
    bar.hidden = true;
    $('.auto-nav').classList.remove('running');
    document.body.classList.remove('auto-running');
    if (back) { go('auto'); toast('Auto test stopped'); }
  }

  function finish() {
    const result = snapshot();
    store.set('autoReport', result);
    stop(false);
    go('auto');
  }

  // ---------------------------------------------------------------- verdicts

  function snapshot() {
    const p = profile();
    const items = [];
    const skipped = id => outcome[id] !== 'done';

    // polling
    const pr = Polling.state();
    if (skipped('polling') || !pr.hz) {
      items.push({ id: 'polling', level: 'skip' });
    } else if (pr.hz === p.hz) {
      items.push({ id: 'polling', level: 'ok', label: 'As set', value: `${fmt(pr.hz)} Hz`,
        text: `Your mouse reports ${fmt(pr.hz)} times a second (every ${(1000 / pr.hz).toFixed(2).replace(/\.?0+$/, '')} ms) – exactly what your software is set to.` });
    } else if (pr.hz < p.hz) {
      items.push({ id: 'polling', level: 'warn', label: 'Lower than set', value: `${fmt(pr.hz)} Hz`,
        text: `Measured ${fmt(pr.hz)} Hz, but you entered ${fmt(p.hz)} Hz. Plug the mouse or its receiver straight into a USB port on the back of the PC, and check the setting in your mouse software.` });
    } else {
      items.push({ id: 'polling', level: 'info', label: 'Higher than set', value: `${fmt(pr.hz)} Hz`,
        text: `Measured ${fmt(pr.hz)} Hz – more than the ${fmt(p.hz)} Hz entered on the Overview page. If you changed it, update that field.` });
    }

    // buttons
    const c = Clicks.state();
    const total = c.counts.reduce((a, b) => a + b, 0);
    if (skipped('buttons') && !total) {
      items.push({ id: 'buttons', level: 'skip' });
    } else {
      const bad = c.names.map((n, i) => [n, c.doubles[i]]).filter(x => x[1]);
      const untested = c.names.filter((n, i) => !c.counts[i]);
      const note = untested.length ? ` Not tested: ${untested.join(', ')}.` : '';
      if (bad.length) {
        items.push({ id: 'buttons', level: 'bad', label: 'Double-click', value: `${bad.reduce((a, x) => a + x[1], 0)} doubles`,
          text: `${bad.map(x => `${x[0]} (${x[1]}×)`).join(', ')} sent two clicks from a single press. That's the classic sign of a worn switch and it usually gets worse. A warranty claim or a switch replacement fixes it.${note}` });
      } else if (c.flips) {
        items.push({ id: 'buttons', level: 'warn', label: 'Wheel skips', value: `${c.flips} skips`,
          text: `The wheel jumped the wrong way ${c.flips}× while scrolling. Often it's dust in the wheel sensor – compressed air can help.${note}` });
      } else {
        items.push({ id: 'buttons', level: 'ok', label: 'Healthy', value: `${total} clicks`,
          text: `${total} clicks without a single double-click, and the wheel scrolled cleanly.${note}` });
      }
    }

    // dpi
    const d = Dpi.state();
    if (skipped('dpi') && !d.tries) {
      items.push({ id: 'dpi', level: 'skip' });
    } else if (d.tries) {
      const dev = (d.avg - d.claimed) / d.claimed * 100;
      const fix = Math.round(d.claimed * d.claimed / d.avg / 10) * 10;
      const level = Math.abs(dev) <= 3 ? 'ok' : Math.abs(dev) <= 8 ? 'warn' : 'bad';
      const base = `Real DPI is ${fmt(d.avg)} against ${fmt(d.claimed)} set (${dev >= 0 ? '+' : ''}${dev.toFixed(1)}%).`;
      items.push({ id: 'dpi', level, label: level === 'ok' ? 'Accurate' : dev > 0 ? 'Faster than set' : 'Slower than set', value: `${fmt(d.avg)} DPI`,
        text: level === 'ok' ? `${base} That's accurate – most sensors are within a few percent.`
          : `${base} Your aim feels ${Math.abs(dev).toFixed(0)}% ${dev > 0 ? 'faster' : 'slower'} than it should. Setting about ${fmt(fix)} DPI in your software gets you close to a true ${fmt(d.claimed)}.` });
    }

    // reaction
    const r = Reaction.state();
    if (skipped('reaction') || !r.lastAvg) items.push({ id: 'reaction', level: 'skip' });
    else {
      const ms = Math.round(r.lastAvg);
      const label = ms < 180 ? 'Outstanding' : ms < 220 ? 'Very fast' : ms < 270 ? 'Above average' : ms < 330 ? 'Average' : 'Slow';
      items.push({ id: 'reaction', level: 'info', label, value: `${ms} ms`,
        text: `Average of five tries. Most people land between 200 and 280 ms. The time includes your monitor and mouse delay.` });
    }

    // click speed
    if (skipped('cps') || !r.lastCps) items.push({ id: 'cps', level: 'skip' });
    else items.push({ id: 'cps', level: 'info', label: r.lastCps >= 9 ? 'Fast' : r.lastCps >= 6.5 ? 'Average' : 'Relaxed', value: `${r.lastCps.toFixed(1)} CPS`,
      text: `${Math.round(r.lastCps * 5)} clicks in 5 seconds. Most people manage 6 to 8 clicks per second.` });

    return { at: Date.now(), name: p.name, items };
  }

  const TITLES = { polling: ['Polling rate', 'i-wave'], buttons: ['Buttons and wheel', 'i-mouse'], dpi: ['DPI', 'i-ruler'], reaction: ['Reaction time', 'i-bolt'], cps: ['Click speed', 'i-bolt'] };

  function summary(res) {
    const bad = res.items.filter(i => i.level === 'bad').length;
    const warn = res.items.filter(i => i.level === 'warn').length;
    const tested = res.items.filter(i => i.level !== 'skip').length;
    if (bad) return ['bad', 'i-alert', bad === 1 ? 'Problem found' : `${bad} problems found`, 'Read the red card below – it tells you what\'s wrong and what to do about it.'];
    if (warn) return ['warn', 'i-alert', `Mostly fine – ${warn} thing${warn > 1 ? 's' : ''} to check`, 'Nothing is broken, but one result is off. The yellow card explains why.'];
    if (!tested) return ['warn', 'i-alert', 'Nothing was tested', 'Every step was skipped. Run the test again and follow the bar at the top.'];
    return ['ok', 'i-check', 'Your mouse looks healthy', `All ${tested} tested parts work as they should.`];
  }

  function renderResult() {
    const res = store.get('autoReport', null);
    $('#auto-intro').hidden = !!res;
    $('#auto-result').hidden = !res;
    if (!res) return renderIntro();

    const [level, icon, title, text] = summary(res);
    const when = new Date(res.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const v = $('#auto-verdict');
    v.className = 'card verdict-card ' + level;
    v.innerHTML = `<span class="ring"><svg><use href="#${icon}"/></svg></span>
      <div><h2>${title}</h2><p>${text}</p><p class="faint">${res.name ? res.name + ' · ' : ''}tested ${when}</p></div>`;

    $('#auto-rows').innerHTML = res.items.map(i => {
      const [name, ico] = TITLES[i.id];
      if (i.level === 'skip') return `<div class="card auto-row"><div class="top"><b><svg><use href="#${ico}"/></svg>${name}</b>${chip('', 'Skipped')}</div><div class="val none">Not tested</div><p>Run it from the sidebar whenever you like.</p></div>`;
      return `<div class="card auto-row"><div class="top"><b><svg><use href="#${ico}"/></svg>${name}</b>${chip(i.level, i.label)}</div>
        <div class="val mono">${i.value}</div><p>${i.text}</p></div>`;
    }).join('');
  }

  function reportText() {
    const res = store.get('autoReport', null);
    if (!res) return '';
    const [, , title] = summary(res);
    const lines = [`MouseKit auto test${res.name ? ' – ' + res.name : ''}`, new Date(res.at).toLocaleString('en-GB'), '', `Result: ${title}`, ''];
    for (const i of res.items) {
      const name = TITLES[i.id][0];
      if (i.level === 'skip') { lines.push(`${name.padEnd(18)}skipped`); continue; }
      lines.push(`${name.padEnd(18)}${i.value} – ${i.label}`);
      lines.push(`${''.padEnd(18)}${i.text}`);
    }
    lines.push('', 'github.com/egolostly/MouseKit');
    return lines.join('\n');
  }

  async function save() {
    const text = reportText();
    if (store.native) {
      try {
        const path = await window.pywebview.api.save_report(text);
        if (path) return toast('Saved to ' + path);
      } catch {}
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'MouseKit-report.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  $('#auto-go').addEventListener('click', start);
  $('#auto-again').addEventListener('click', () => {
    $('#auto-result').hidden = true;
    $('#auto-intro').hidden = false;
    renderIntro();
  });
  $('#auto-copy').addEventListener('click', () => copyText(reportText(), 'Report copied'));
  $('#auto-save').addEventListener('click', save);

  return {
    running: () => running,
    stop,
    show: renderResult,
    _snapshot: snapshot,
  };
})();
