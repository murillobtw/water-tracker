'use strict';

const KEYS = {
  GOAL:    'hydra_goal_ml',      
  BOTTLE:  'hydra_bottle_ml',    
  LOG:     'hydra_log_',         
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function formatML(ml) {
  if (ml >= 1000) {
    const l = ml / 1000;
    return (Number.isInteger(l) ? l : l.toFixed(2).replace(/\.?0+$/, '')) + ' L';
  }
  return ml + ' mL';
}

function toML(value, unit) {
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return null;
  return unit === 'l' ? Math.round(n * 1000) : Math.round(n);
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function formatTime(timestamp) {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

function loadGoal() {
  const v = localStorage.getItem(KEYS.GOAL);
  return v ? parseInt(v, 10) : null;
}

function saveGoal(ml) {
  localStorage.setItem(KEYS.GOAL, ml);
}

function loadBottle() {
  const v = localStorage.getItem(KEYS.BOTTLE);
  return v ? parseInt(v, 10) : null;
}

function saveBottle(ml) {
  localStorage.setItem(KEYS.BOTTLE, ml);
}

function loadLog() {
  const raw = localStorage.getItem(KEYS.LOG + todayKey());
  return raw ? JSON.parse(raw) : [];
}

function saveLog(log) {
  localStorage.setItem(KEYS.LOG + todayKey(), JSON.stringify(log));
}

let log    = loadLog();      
let goalML = loadGoal();     
let bottleML = loadBottle(); 
let editingId = null;        

const $  = id => document.getElementById(id);

const els = {
  headerDate:    $('header-date'),
  totalDisplay:  $('total-display'),
  remainDisp:    $('remaining-display'),
  bottlesDisp:   $('bottles-display'),
  goalDisp:      $('goal-display'),
  ringWrapper:   $('ring-wrapper'),
  ringFill:      $('ring-fill'),
  ringPct:       $('ring-pct'),
  progressFill:  $('progress-bar-fill'),
  progressLabel: $('progress-label'),

  goalInput:     $('goal-input'),
  goalUnit:      $('goal-unit'),
  btnSaveGoal:   $('btn-save-goal'),

  bottleInput:   $('bottle-input'),
  bottleUnit:    $('bottle-unit'),
  btnSaveBottle: $('btn-save-bottle'),

  amountInput:   $('amount-input'),
  amountUnit:    $('amount-unit'),
  noteInput:     $('note-input'),
  btnAdd:        $('btn-add'),

  logList:       $('log-list'),
  logEmpty:      $('log-empty'),
  btnClearAll:   $('btn-clear-all'),

  editModal:     $('edit-modal'),
  editAmount:    $('edit-amount-input'),
  editUnit:      $('edit-amount-unit'),
  editNote:      $('edit-note-input'),
  btnCancelEdit: $('btn-cancel-edit'),
  btnConfirmEdit:$('btn-confirm-edit'),

  toast:         $('toast'),
};

function injectSvgDefs() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const defs  = document.createElementNS(svgNS, 'defs');
  const grad  = document.createElementNS(svgNS, 'linearGradient');
  grad.setAttribute('id', 'ringGradient');
  grad.setAttribute('gradientTransform', 'rotate(90)');

  [['0%','#38d9e8'], ['100%','#10e6a8']].forEach(([offset, color]) => {
    const stop = document.createElementNS(svgNS, 'stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('stop-color', color);
    grad.appendChild(stop);
  });

  defs.appendChild(grad);
  document.querySelector('.ring-svg').prepend(defs);

  
  document.getElementById('ring-fill').setAttribute('stroke', 'url(#ringGradient)');
}

let toastTimer = null;

function showToast(msg, type = '') {
  const t = els.toast;
  t.textContent = msg;
  t.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
  }, 2600);
}

function render() {
  
  const totalML  = log.reduce((sum, item) => sum + item.ml, 0);
  const pct      = goalML ? Math.min(100, (totalML / goalML) * 100) : 0;
  const remainML = goalML ? Math.max(0, goalML - totalML) : null;
  const bottles  = (bottleML && goalML)
    ? Math.ceil(Math.max(0, goalML - totalML) / bottleML)
    : null;

  
  els.totalDisplay.textContent = formatML(totalML);
  els.remainDisp.textContent   = remainML !== null ? formatML(remainML) : '—';
  els.goalDisp.textContent     = goalML   ? formatML(goalML)   : '—';
  els.bottlesDisp.textContent  = bottles  !== null ? `${bottles}x` : '—';

  
  const circumference = 2 * Math.PI * 52; 
  const offset = circumference - (pct / 100) * circumference;
  els.ringFill.style.strokeDashoffset = offset.toFixed(2);
  els.ringPct.textContent = Math.round(pct) + '%';
  els.ringWrapper.setAttribute('aria-valuenow', Math.round(pct));

  
  els.progressFill.style.width  = pct.toFixed(1) + '%';
  els.progressLabel.textContent = Math.round(pct) + '%';

  
  renderLog();
}

function renderLog() {
  const list = els.logList;
  list.innerHTML = '';

  if (log.length === 0) {
    els.logEmpty.style.display = 'block';
    return;
  }
  els.logEmpty.style.display = 'none';

  
  [...log].reverse().forEach(item => {
    const li = document.createElement('li');
    li.className = 'log-item';
    li.dataset.id = item.id;

    li.innerHTML = `
      <span class="log-icon" aria-hidden="true">💧</span>
      <div class="log-body">
        <span class="log-amount">${formatML(item.ml)}</span>
        ${item.note ? `<p class="log-note">${escapeHtml(item.note)}</p>` : ''}
      </div>
      <span class="log-time">${formatTime(item.timestamp)}</span>
      <div class="log-actions">
        <button class="icon-btn edit"   data-id="${item.id}" title="Editar" aria-label="Editar registro de ${formatML(item.ml)}">✏️</button>
        <button class="icon-btn delete" data-id="${item.id}" title="Excluir" aria-label="Excluir registro de ${formatML(item.ml)}">🗑️</button>
      </div>
    `;
    list.appendChild(li);
  });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function addEntry(ml, note) {
  const entry = {
    id:        genId(),
    ml:        ml,
    note:      note.trim(),
    timestamp: Date.now(),
  };
  log.push(entry);
  saveLog(log);
  render();
  showToast(`✅ ${formatML(ml)} registrados!`, 'success');
}

function deleteEntry(id) {
  log = log.filter(item => item.id !== id);
  saveLog(log);
  render();
  showToast('🗑️ Registro removido.', 'warn');
}

function updateEntry(id, newML, newNote) {
  const idx = log.findIndex(item => item.id === id);
  if (idx === -1) return;
  log[idx].ml   = newML;
  log[idx].note = newNote.trim();
  saveLog(log);
  render();
  showToast('✏️ Registro atualizado!', 'success');
}

function openEditModal(id) {
  const item = log.find(i => i.id === id);
  if (!item) return;
  editingId = id;

  
  if (item.ml >= 1000 && item.ml % 1000 === 0) {
    els.editAmount.value = item.ml / 1000;
    els.editUnit.value   = 'l';
  } else {
    els.editAmount.value = item.ml;
    els.editUnit.value   = 'ml';
  }
  els.editNote.value = item.note || '';

  els.editModal.hidden = false;
  els.editAmount.focus();
}

function closeEditModal() {
  els.editModal.hidden = true;
  editingId = null;
}

els.btnSaveGoal.addEventListener('click', () => {
  const ml = toML(els.goalInput.value, els.goalUnit.value);
  if (!ml) {
    showToast('⚠️ Insira um valor válido para a meta.', 'error');
    els.goalInput.focus();
    return;
  }
  goalML = ml;
  saveGoal(ml);
  render();
  showToast(`🎯 Meta definida: ${formatML(ml)}`, 'success');
});

els.goalInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') els.btnSaveGoal.click();
});

els.btnSaveBottle.addEventListener('click', () => {
  const ml = toML(els.bottleInput.value, els.bottleUnit.value);
  if (!ml) {
    showToast('⚠️ Insira um valor válido para a garrafa.', 'error');
    els.bottleInput.focus();
    return;
  }
  bottleML = ml;
  saveBottle(ml);
  render();
  showToast(`🍶 Garrafa definida: ${formatML(ml)}`, 'success');
});

els.bottleInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') els.btnSaveBottle.click();
});

els.btnAdd.addEventListener('click', () => {
  const ml = toML(els.amountInput.value, els.amountUnit.value);
  if (!ml) {
    showToast('⚠️ Insira uma quantidade válida.', 'error');
    els.amountInput.focus();
    return;
  }
  const note = els.noteInput.value;
  addEntry(ml, note);
  
  els.amountInput.value = '';
  els.noteInput.value   = '';
  els.amountInput.focus();
});

[els.amountInput, els.noteInput].forEach(el => {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') els.btnAdd.click();
  });
});

document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const ml = parseInt(btn.dataset.ml, 10);
    if (ml > 0) {
      addEntry(ml, '');
    }
  });
});

els.btnClearAll.addEventListener('click', () => {
  if (log.length === 0) {
    showToast('Nenhum registro para apagar.', 'warn');
    return;
  }
  
  if (!confirm('Apagar todos os registros de hoje?')) return;
  log = [];
  saveLog(log);
  render();
  showToast('🧹 Todos os registros removidos.', 'warn');
});

els.logList.addEventListener('click', e => {
  const editBtn   = e.target.closest('.icon-btn.edit');
  const deleteBtn = e.target.closest('.icon-btn.delete');

  if (editBtn)   openEditModal(editBtn.dataset.id);
  if (deleteBtn) deleteEntry(deleteBtn.dataset.id);
});

els.btnCancelEdit.addEventListener('click', closeEditModal);

els.editModal.addEventListener('click', e => {
  if (e.target === els.editModal) closeEditModal();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !els.editModal.hidden) closeEditModal();
});

els.btnConfirmEdit.addEventListener('click', () => {
  const ml = toML(els.editAmount.value, els.editUnit.value);
  if (!ml) {
    showToast('⚠️ Insira uma quantidade válida.', 'error');
    els.editAmount.focus();
    return;
  }
  updateEntry(editingId, ml, els.editNote.value);
  closeEditModal();
});

els.editAmount.addEventListener('keydown', e => {
  if (e.key === 'Enter') els.btnConfirmEdit.click();
});

function updateHeaderDate() {
  const now = new Date();
  els.headerDate.textContent = now.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function restoreConfigFields() {
  if (goalML) {
    if (goalML >= 1000 && goalML % 1000 === 0) {
      els.goalInput.value = goalML / 1000;
      els.goalUnit.value  = 'l';
    } else {
      els.goalInput.value = goalML;
      els.goalUnit.value  = 'ml';
    }
  }

  if (bottleML) {
    if (bottleML >= 1000 && bottleML % 1000 === 0) {
      els.bottleInput.value = bottleML / 1000;
      els.bottleUnit.value  = 'l';
    } else {
      els.bottleInput.value = bottleML;
      els.bottleUnit.value  = 'ml';
    }
  }
}

function cleanOldLogs() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);

  Object.keys(localStorage)
    .filter(k => k.startsWith(KEYS.LOG))
    .forEach(k => {
      const dateStr = k.replace(KEYS.LOG, ''); 
      if (new Date(dateStr) < cutoff) {
        localStorage.removeItem(k);
      }
    });
}

function init() {
  injectSvgDefs();
  updateHeaderDate();
  restoreConfigFields();
  cleanOldLogs();
  render(); 
}

document.addEventListener('DOMContentLoaded', init);
