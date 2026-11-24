'use strict';
(async () => {
  const toggle = document.querySelector('#site-edit-toggle');
  const toolbar = document.querySelector('#inline-editor-toolbar');
  const status = document.querySelector('#inline-editor-status');
  const fields = [...document.querySelectorAll('[data-cms-text]')];
  const original = new Map(fields.map(node => [node.dataset.cmsText, node.textContent.trim()]));
  const hasChanges = () => fields.some(field => field.textContent.trim() !== original.get(field.dataset.cmsText));
  window.addEventListener('beforeunload', event => {
    if (hasChanges()) { event.preventDefault(); event.returnValue = ''; }
  });
  let session;
  try {
    const response = await fetch('/api/admin/session');
    if (!response.ok) throw new Error('Нет доступа к редактору');
    session = await response.json();
  } catch (error) { toggle.hidden = true; status.textContent = error.message; return; }
  toggle.addEventListener('click', () => {
    toggle.hidden = true; toolbar.hidden = false;
    for (const field of fields) { field.contentEditable = 'true'; field.setAttribute('role', 'textbox'); field.setAttribute('aria-multiline', 'true'); field.setAttribute('aria-label', `Редактировать: ${field.dataset.cmsText}`); }
    status.textContent = 'Нажми на выделенный текст и измени его прямо на странице';
  });
  document.addEventListener('click', event => {
    if (event.target.closest('[data-cms-text][contenteditable=true]')?.closest('a')) event.preventDefault();
  }, true);
  const dialog = document.querySelector('#inline-draft-conflict');
  const changes = () => ({ pageText: Object.fromEntries(fields.filter(field => field.textContent.trim() !== original.get(field.dataset.cmsText))
    .map(field => [field.dataset.cmsText, field.textContent.trim()])), images: {}, tricks: {} });
  const baseline = () => ({ pageText: Object.fromEntries(fields.map(field => [field.dataset.cmsText, original.get(field.dataset.cmsText)])), images: {}, tricks: {} });
  const putDraft = async (revision, pageText) => {
    const response = await fetch('/api/admin/draft', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf },
      body: JSON.stringify({ revision, content: { pageText } }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
    session.draft.revision = result.revision; session.draft.content.pageText = pageText;
    for (const field of fields) original.set(field.dataset.cmsText, pageText[field.dataset.cmsText] ?? field.textContent.trim());
    status.textContent = `Сохранено · ревизия ${result.revision}`;
    return result;
  };
  let pending;
  const saveMerged = async (base, local, latest, merged) => {
    try {
      await putDraft(latest.revision, merged.pageText);
      for (const field of fields) field.textContent = original.get(field.dataset.cmsText);
      dialog.close();
    } catch (error) {
      if (error.message === 'REVISION_CONFLICT') return showConflict(base, local);
      document.querySelector('#inline-conflict-status').textContent = error.message;
    }
  };
  const showConflict = async (base, local) => {
    try {
      const response = await fetch('/api/admin/session');
      if (!response.ok) throw new Error('Не удалось загрузить новый черновик');
      const latest = (await response.json()).draft;
      const { merged, conflicts } = reconcileDraft(base, local, latest.content);
      if (!conflicts.length) return saveMerged(base, local, latest, merged);
      pending = { base, local, latest };
      const root = document.querySelector('#inline-conflict-fields'); root.replaceChildren();
      for (const [index, field] of conflicts.entries()) {
        const group = document.createElement('fieldset'); group.className = 'inline-conflict-field';
        const legend = document.createElement('legend');
        legend.textContent = ({ title: 'Заголовок', lead: 'Основной текст', tagline: 'Короткое описание', heroLead: 'Текст на главной' })[field.key.split('.').at(-1)] || 'Текст';
        group.append(legend);
        for (const [choice, title, value] of [['mine', 'Моя редакция', field.mine], ['theirs', 'Новая редакция черновика', field.theirs]]) {
          const label = document.createElement('label'), input = document.createElement('input');
          input.type = 'radio'; input.name = `inline-conflict-${index}`; input.value = choice; input.dataset.choiceKey = `${field.kind}:${field.key}`;
          const text = document.createElement('span'), detail = document.createElement('small');
          text.textContent = title; detail.textContent = value ?? 'Не задано'; text.append(detail); label.append(input, text); group.append(label);
        }
        root.append(group);
      }
      document.querySelector('#inline-conflict-status').textContent = 'Выбери вариант для каждого спорного поля.';
      if (!dialog.open) dialog.showModal();
      document.querySelector('#inline-conflict-title').focus();
    } catch (error) { status.textContent = error.message; }
  };
  document.querySelector('#inline-conflict-cancel').addEventListener('click', () => dialog.close());
  document.querySelector('#inline-conflict-apply').addEventListener('click', async () => {
    const { base, local, latest } = pending;
    const choices = Object.fromEntries([...document.querySelectorAll('#inline-conflict-fields input:checked')].map(input => [input.dataset.choiceKey, input.value]));
    const { merged, conflicts } = reconcileDraft(base, local, latest.content, choices);
    if (conflicts.length) {
      document.querySelector('#inline-conflict-status').textContent = 'Выбери вариант для каждого спорного поля.';
      document.querySelector('#inline-conflict-fields input:not(:checked)')?.focus(); return;
    }
    const button = document.querySelector('#inline-conflict-apply'); button.disabled = true;
    try { await saveMerged(base, local, latest, merged); } finally { button.disabled = false; }
  });
  document.querySelector('#inline-editor-save').addEventListener('click', async () => {
    const base = baseline(), local = changes();
    const pageText = { ...session.draft.content.pageText, ...local.pageText };
    try { await putDraft(session.draft.revision, pageText); }
    catch (error) {
      if (error.message === 'REVISION_CONFLICT') return showConflict(base, local);
      status.textContent = error.message;
    }
  });
  document.querySelector('#inline-editor-done').addEventListener('click', () => {
    if (hasChanges() && !confirm('Есть несохранённый текст. Завершить без сохранения?')) return;
    for (const field of fields) { field.textContent = original.get(field.dataset.cmsText); field.contentEditable = 'false'; field.removeAttribute('role'); field.removeAttribute('aria-multiline'); field.removeAttribute('aria-label'); }
    toolbar.hidden = true; toggle.hidden = false;
  });
})();
