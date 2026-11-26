// Sensitivity converter. Every game turns the camera by a fixed number of
// degrees per mouse count at sensitivity 1 (its yaw). Keep
// DPI x sens x yaw the same and the aim feels identical.

const GAMES = [
  { id: 'cs2', name: 'Counter-Strike 2', yaw: 0.022 },
  { id: 'valorant', name: 'Valorant', yaw: 0.07 },
  { id: 'apex', name: 'Apex Legends', yaw: 0.022 },
  { id: 'ow2', name: 'Overwatch 2', yaw: 0.0066 },
  { id: 'cod', name: 'Call of Duty', yaw: 0.0066 },
  { id: 'fortnite', name: 'Fortnite', yaw: 0.005555, unit: '%' },
  { id: 'r6', name: 'Rainbow Six Siege', yaw: 0.00572958 },
  { id: 'rivals', name: 'Marvel Rivals', yaw: 0.0175 },
  { id: 'deadlock', name: 'Deadlock', yaw: 0.044 },
  { id: 'finals', name: 'The Finals', yaw: 0.001 },
  { id: 'tarkov', name: 'Escape from Tarkov', yaw: 0.125 },
  { id: 'rust', name: 'Rust', yaw: 0.1125 },
  { id: 'tf2', name: 'Team Fortress 2', yaw: 0.022 },
  { id: 'quake', name: 'Quake Champions', yaw: 0.022 },
  { id: 'custom', name: 'Custom yaw…', yaw: 0.022 },
];

const Sens = (() => {
  const from = $('#sv-from'), to = $('#sv-to');
  const options = GAMES.map(g => `<option value="${g.id}">${g.name}</option>`).join('');
  from.innerHTML = to.innerHTML = options;

  const game = id => GAMES.find(g => g.id === id) || GAMES[0];
  const yawOf = (select, input) => select.value === 'custom' ? (+input.value || 0) : game(select.value).yaw;

  const cm360 = (sens, dpi, yaw) => 360 * 2.54 / (dpi * sens * yaw);

  function shown(v, g) {
    if (!isFinite(v) || v <= 0) return '–';
    const digits = v >= 100 ? 1 : v >= 10 ? 2 : 3;
    return v.toFixed(digits).replace(/\.?0+$/, '') + (g?.unit || '');
  }

  function read() {
    return {
      from: from.value, to: to.value,
      sens: +$('#sv-sens').value, dpi: +$('#sv-dpi').value, toDpi: +$('#sv-to-dpi').value,
      fromYaw: +$('#sv-from-yaw').value, toYaw: +$('#sv-to-yaw').value,
    };
  }

  function update(save = true) {
    $('#sv-from-yaw-wrap').hidden = from.value !== 'custom';
    $('#sv-to-yaw-wrap').hidden = to.value !== 'custom';

    const s = read();
    const yawA = yawOf(from, $('#sv-from-yaw'));
    const yawB = yawOf(to, $('#sv-to-yaw'));
    const toDpi = s.toDpi || s.dpi;
    const ok = s.sens > 0 && s.dpi > 0 && yawA > 0 && yawB > 0;

    const result = ok ? s.sens * yawA * s.dpi / (yawB * toDpi) : NaN;
    const cm = ok ? cm360(s.sens, s.dpi, yawA) : NaN;
    $('#sv-result').textContent = shown(result, game(to.value));
    $('#sv-cm').textContent = ok ? `${cm.toFixed(1)} cm/360` : '–';
    $('#sv-in').textContent = ok ? `${(cm / 2.54).toFixed(1)} in/360` : '–';
    $('#sv-table-note').textContent = ok ? `${cm.toFixed(1)} cm per full turn, at ${fmt(toDpi)} DPI` : 'Enter your sensitivity and DPI';

    $('#sv-rows').innerHTML = GAMES.filter(g => g.id !== 'custom').map(g => {
      const v = ok ? s.sens * yawA * s.dpi / (g.yaw * toDpi) : NaN;
      const mult = yawA / g.yaw;
      return `<tr data-id="${g.id}" class="${g.id === to.value ? 'target' : ''}"><td>${g.name}</td>` +
        `<td class="num">${shown(v, g)}</td><td class="num dim">×${mult.toFixed(4).replace(/\.?0+$/, '')}</td>` +
        `<td class="num dim">${g.yaw}</td><td><svg class="copy-ico"><use href="#i-copy"/></svg></td></tr>`;
    }).join('');

    if (save) store.set('sens', s);
  }

  ['#sv-sens', '#sv-dpi', '#sv-to-dpi', '#sv-from-yaw', '#sv-to-yaw'].forEach(sel => $(sel).addEventListener('input', () => update()));
  from.addEventListener('change', () => update());
  to.addEventListener('change', () => update());

  $('#sv-swap').addEventListener('click', () => {
    const s = read();
    const result = parseFloat($('#sv-result').textContent);
    [from.value, to.value] = [s.to, s.from];
    [$('#sv-from-yaw').value, $('#sv-to-yaw').value] = [s.toYaw, s.fromYaw];
    if (isFinite(result)) $('#sv-sens').value = result;
    [$('#sv-dpi').value, $('#sv-to-dpi').value] = [s.toDpi || s.dpi, s.dpi];
    update();
  });

  $('#sv-copy').addEventListener('click', () => {
    const v = $('#sv-result').textContent;
    if (v !== '–') copyText(v.replace('%', ''), `Copied ${v} for ${game(to.value).name}`);
  });

  $('#sv-rows').addEventListener('click', e => {
    const row = e.target.closest('tr');
    if (!row) return;
    const g = game(row.dataset.id);
    const v = row.children[1].textContent;
    if (v !== '–') copyText(v.replace('%', ''), `Copied ${v} for ${g.name}`);
  });

  return {
    sync() {
      const s = store.get('sens', null);
      const dpi = profile().dpi;
      from.value = s?.from || 'cs2';
      to.value = s?.to || 'valorant';
      $('#sv-sens').value = s?.sens || 1.6;
      $('#sv-dpi').value = s?.dpi || dpi;
      $('#sv-to-dpi').value = s?.toDpi || s?.dpi || dpi;
      $('#sv-from-yaw').value = s?.fromYaw || 0.022;
      $('#sv-to-yaw').value = s?.toYaw || 0.022;
      update(false);
    },
    summary() {
      const s = store.get('sens', null);
      if (!s || !(s.sens > 0 && s.dpi > 0)) return null;
      const yaw = s.from === 'custom' ? s.fromYaw : game(s.from).yaw;
      if (!(yaw > 0)) return null;
      return { cm: cm360(s.sens, s.dpi, yaw), game: game(s.from).name, sens: s.sens, dpi: s.dpi, unit: game(s.from).unit || '' };
    },
  };
})();
