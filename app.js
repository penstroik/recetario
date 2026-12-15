(() => {
  'use strict';

  const STORAGE_KEYS = {
    API_KEY: 'menu_byok_api_key',
    MODEL: 'menu_byok_model',
    APP_DATA: 'menu_byok_data_v1'
  };

  const DEFAULT_PANTRY = 'aceite, sal, pimienta, ajo, cebolla, orégano, comino, limón';

  const DEFAULT_DATA = {
    inventory: [],
    pantry: DEFAULT_PANTRY,
    preferences: {
      days: '5',
      meals: 'almuerzo y cena',
      batch: true,
      notes: ''
    },
    lastMenu: null,
    checkedShopping: {}
  };

  // Referencias DOM
  const els = {
    keyStatus: document.getElementById('key-status'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    inputApiKey: document.getElementById('input-api-key'),
    selectModel: document.getElementById('select-model'),
    btnSaveKey: document.getElementById('btn-save-key'),
    btnDeleteKey: document.getElementById('btn-delete-key'),
    settingsFeedback: document.getElementById('settings-feedback'),

    formIngredient: document.getElementById('form-ingredient'),
    inputIngredient: document.getElementById('input-ingredient'),
    inventoryTags: document.getElementById('inventory-tags'),
    btnClearInventory: document.getElementById('btn-clear-inventory'),
    inputPantry: document.getElementById('input-pantry'),

    selectDays: document.getElementById('select-days'),
    selectMeals: document.getElementById('select-meals'),
    checkBatch: document.getElementById('check-batch'),
    inputNotes: document.getElementById('input-notes'),

    btnGenerate: document.getElementById('btn-generate'),
    statusMessage: document.getElementById('status-message'),
    btnExportJson: document.getElementById('btn-export-json'),
    btnImportJson: document.getElementById('btn-import-json'),
    inputImportFile: document.getElementById('input-import-file'),

    resultsSection: document.getElementById('results-section'),
    balanceSummary: document.getElementById('balance-summary'),
    menuContainer: document.getElementById('menu-container'),
    shoppingContainer: document.getElementById('shopping-list-container'),
    btnCopyShopping: document.getElementById('btn-copy-shopping')
  };

  let state = loadState();

  // --- Persistencia ---

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.APP_DATA);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        preferences: { ...DEFAULT_DATA.preferences, ...(parsed.preferences || {}) },
        checkedShopping: parsed.checkedShopping || {}
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEYS.APP_DATA, JSON.stringify(state));
  }

  function getApiKey() {
    return localStorage.getItem(STORAGE_KEYS.API_KEY) || '';
  }

  function getModel() {
  return localStorage.getItem(STORAGE_KEYS.MODEL) || 'gemini-3.5-flash-lite';
  }


  // --- Estado de API Key ---

  function updateKeyBadge() {
    const hasKey = Boolean(getApiKey());
    els.keyStatus.textContent = hasKey ? 'API Key guardada' : 'Sin API Key';
    els.keyStatus.className = hasKey ? 'badge badge-ok' : 'badge badge-warn';
  }

  // --- Renderizado seguro (sin innerHTML) ---

  function renderInventory() {
    els.inventoryTags.replaceChildren();

    if (state.inventory.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'hint';
      empty.textContent = 'Agrega los ingredientes que tienes en casa para comenzar.';
      els.inventoryTags.appendChild(empty);
      return;
    }

    state.inventory.forEach((item, index) => {
      const tag = document.createElement('span');
      tag.className = 'tag';

      const text = document.createElement('span');
      text.textContent = item;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.setAttribute('aria-label', `Eliminar ${item}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        state.inventory.splice(index, 1);
        saveState();
        renderInventory();
      });

      tag.append(text, removeBtn);
      els.inventoryTags.appendChild(tag);
    });
  }

  function renderResults() {
    if (!state.lastMenu) {
      els.resultsSection.classList.add('hidden');
      return;
    }

    const menu = state.lastMenu;
    els.resultsSection.classList.remove('hidden');
    els.balanceSummary.textContent = menu.resumen_equilibrio || '';

    // Renderizar menú por día
    els.menuContainer.replaceChildren();
    (menu.dias || []).forEach((diaObj) => {
      const dayBlock = document.createElement('article');
      dayBlock.className = 'day-block';

      const dayTitle = document.createElement('h3');
      dayTitle.className = 'day-title';
      dayTitle.textContent = diaObj.dia;
      dayBlock.appendChild(dayTitle);

      (diaObj.comidas || []).forEach((comida) => {
        const mealDiv = document.createElement('div');
        mealDiv.className = 'meal-item';

        const header = document.createElement('div');
        header.className = 'meal-header';

        const typeSpan = document.createElement('span');
        typeSpan.className = 'meal-type';
        typeSpan.textContent = comida.tipo;

        const timeSpan = document.createElement('span');
        timeSpan.className = 'meal-time';
        timeSpan.textContent = `${comida.tiempo_min} min`;

        header.append(typeSpan, timeSpan);

        const nameEl = document.createElement('h4');
        nameEl.className = 'meal-name';
        nameEl.textContent = comida.nombre;

        const balanceEl = document.createElement('p');
        balanceEl.className = 'meal-meta';
        balanceEl.textContent = `Balance: ${comida.balance}`;

        const ingEl = document.createElement('p');
        ingEl.className = 'meal-meta';
        ingEl.textContent = `Ingredientes: ${(comida.ingredientes_usados || []).join(', ')}`;

        const prepEl = document.createElement('p');
        prepEl.className = 'meal-meta';
        prepEl.textContent = comida.preparacion_breve;

        mealDiv.append(header, nameEl, balanceEl, ingEl, prepEl);

        if (comida.nota_batch && comida.nota_batch.trim()) {
          const batchBadge = document.createElement('span');
          batchBadge.className = 'meal-batch';
          batchBadge.textContent = comida.nota_batch;
          mealDiv.appendChild(batchBadge);
        }

        dayBlock.appendChild(mealDiv);
      });

      els.menuContainer.appendChild(dayBlock);
    });

    // Renderizar lista de compras
    els.shoppingContainer.replaceChildren();
    const list = menu.lista_compras || [];

    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = 'Tienes todo lo necesario para este menú.';
      els.shoppingContainer.appendChild(empty);
      return;
    }

    list.forEach((entry, idx) => {
      const key = `${idx}_${entry.item}`;
      const isChecked = Boolean(state.checkedShopping[key]);

      const label = document.createElement('label');
      label.className = `shopping-item${isChecked ? ' checked' : ''}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = isChecked;
      checkbox.addEventListener('change', () => {
        state.checkedShopping[key] = checkbox.checked;
        label.classList.toggle('checked', checkbox.checked);
        saveState();
      });

      const text = document.createElement('span');
      text.textContent = `${entry.item} (${entry.cantidad}) — ${entry.categoria}`;

      label.append(checkbox, text);
      els.shoppingContainer.appendChild(label);
    });
  }

  function setStatus(message, isError = false) {
    if (!message) {
      els.statusMessage.classList.add('hidden');
      els.statusMessage.textContent = '';
      return;
    }
    els.statusMessage.textContent = message;
    els.statusMessage.className = isError ? 'status-box error' : 'status-box';
  }

  // --- Comunicación con Gemini API ---

  const RESPONSE_SCHEMA = {
    type: 'OBJECT',
    properties: {
      resumen_equilibrio: { type: 'STRING' },
      dias: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            dia: { type: 'STRING' },
            comidas: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  tipo: { type: 'STRING' },
                  nombre: { type: 'STRING' },
                  balance: { type: 'STRING' },
                  tiempo_min: { type: 'INTEGER' },
                  nota_batch: { type: 'STRING' },
                  ingredientes_usados: {
                    type: 'ARRAY',
                    items: { type: 'STRING' }
                  },
                  preparacion_breve: { type: 'STRING' }
                },
                required: [
                  'tipo',
                  'nombre',
                  'balance',
                  'tiempo_min',
                  'nota_batch',
                  'ingredientes_usados',
                  'preparacion_breve'
                ]
              }
            }
          },
          required: ['dia', 'comidas']
        }
      },
      lista_compras: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            item: { type: 'STRING' },
            cantidad: { type: 'STRING' },
            categoria: { type: 'STRING' }
          },
          required: ['item', 'cantidad', 'categoria']
        }
      }
    },
    required: ['resumen_equilibrio', 'dias', 'lista_compras']
  };

  async function generateMenu() {
    const apiKey = getApiKey();
    if (!apiKey) {
      setStatus('Configura tu API Key en el botón superior antes de generar el menú.', true);
      els.settingsModal.showModal();
      return;
    }

    if (state.inventory.length === 0) {
      setStatus('Agrega al menos un ingrediente a tu inventario.', true);
      return;
    }

    const model = getModel();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const prompt = [
      'Actúa como un planificador culinario práctico y nutricionalmente equilibrado.',
      `Planifica un menú para ${state.preferences.days} días considerando: ${state.preferences.meals}.`,
      `Ingredientes disponibles en casa (prioridad máxima): ${state.inventory.join(', ')}.`,
      `Básicos de despensa ya disponibles: ${state.pantry}.`,
      `Batch cooking / porciones dobles: ${state.preferences.batch ? 'Sí, sugiere platos que rindan para 2 días e indícalo en nota_batch' : 'No, platos distintos cada comida; deja nota_batch vacío'}.`,
      state.preferences.notes ? `Objetivo o notas adicionales: ${state.preferences.notes}.` : '',
      'Reglas estrictas:',
      '1. Cada comida principal debe equilibrar proteína, carbohidrato complejo y vegetales.',
      '2. Varía las fuentes de proteína a lo largo de la semana y aprovecha al máximo el inventario para evitar desperdicios.',
      '3. En lista_compras incluye únicamente los ingredientes que faltan comprar (nunca incluyas lo que ya está en el inventario ni en básicos de despensa).',
      '4. Responde en español natural, directo y sin adornos innecesarios.'
    ].filter(Boolean).join('\n');

    els.btnGenerate.disabled = true;
    setStatus('Generando menú equilibrado...');

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0.6
          }
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const msg = errData.error?.message || `Error HTTP ${response.status}`;
        throw new Error(msg);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!rawText) {
        throw new Error('La API devolvió una respuesta vacía.');
      }

      state.lastMenu = JSON.parse(rawText);
      state.checkedShopping = {};
      saveState();
      renderResults();
      setStatus('');
    } catch (err) {
      setStatus(`No se pudo generar el menú: ${err.message}`, true);
    } finally {
      els.btnGenerate.disabled = false;
    }
  }

  // --- Eventos ---

  els.formIngredient.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = els.inputIngredient.value.trim();
    if (!raw) return;

    // Permite ingresar varios separados por coma de una sola vez
    const items = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    items.forEach((item) => {
      const exists = state.inventory.some((x) => x.toLowerCase() === item.toLowerCase());
      if (!exists) state.inventory.push(item);
    });

    els.inputIngredient.value = '';
    saveState();
    renderInventory();
  });

  els.btnClearInventory.addEventListener('click', () => {
    if (state.inventory.length === 0) return;
    state.inventory = [];
    saveState();
    renderInventory();
  });

  els.inputPantry.addEventListener('input', () => {
    state.pantry = els.inputPantry.value;
    saveState();
  });

  els.selectDays.addEventListener('change', () => {
    state.preferences.days = els.selectDays.value;
    saveState();
  });

  els.selectMeals.addEventListener('change', () => {
    state.preferences.meals = els.selectMeals.value;
    saveState();
  });

  els.checkBatch.addEventListener('change', () => {
    state.preferences.batch = els.checkBatch.checked;
    saveState();
  });

  els.inputNotes.addEventListener('input', () => {
    state.preferences.notes = els.inputNotes.value;
    saveState();
  });

  els.btnGenerate.addEventListener('click', generateMenu);

  // Modal BYOK
  els.btnOpenSettings.addEventListener('click', () => {
    els.inputApiKey.value = getApiKey();
    els.selectModel.value = getModel();
    els.settingsFeedback.textContent = '';
    els.settingsModal.showModal();
  });

  els.btnCloseSettings.addEventListener('click', () => {
    els.settingsModal.close();
  });

  els.btnSaveKey.addEventListener('click', () => {
    const key = els.inputApiKey.value.trim();
    if (!key) {
      els.settingsFeedback.textContent = 'Ingresa una clave válida antes de guardar.';
      return;
    }
    localStorage.setItem(STORAGE_KEYS.API_KEY, key);
    localStorage.setItem(STORAGE_KEYS.MODEL, els.selectModel.value);
    updateKeyBadge();
    els.settingsFeedback.textContent = 'Clave guardada localmente.';
    setTimeout(() => els.settingsModal.close(), 500);
  });

  els.btnDeleteKey.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.API_KEY);
    els.inputApiKey.value = '';
    updateKeyBadge();
    els.settingsFeedback.textContent = 'Clave eliminada de este navegador.';
  });

  // Copiar lista de compras
  els.btnCopyShopping.addEventListener('click', async () => {
    const list = state.lastMenu?.lista_compras || [];
    if (list.length === 0) return;

    const pending = list.filter((entry, idx) => !state.checkedShopping[`${idx}_${entry.item}`]);
    const text = pending.map((e) => `- ${e.item} (${e.cantidad})`).join('\n');

    try {
      await navigator.clipboard.writeText(text || 'Lista completada.');
      els.btnCopyShopping.textContent = 'Copiado';
      setTimeout(() => {
        els.btnCopyShopping.textContent = 'Copiar texto';
      }, 1500);
    } catch {
      setStatus('No se pudo copiar al portapapeles.', true);
    }
  });

  // Exportar / Importar respaldo (sin incluir la API Key)
  els.btnExportJson.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'menu-semanal-respaldo.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  els.btnImportJson.addEventListener('click', () => {
    els.inputImportFile.click();
  });

  els.inputImportFile.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const parsed = JSON.parse(await file.text());
      state = {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        preferences: { ...DEFAULT_DATA.preferences, ...(parsed.preferences || {}) }
      };
      saveState();
      syncFormFromState();
      renderInventory();
      renderResults();
      setStatus('Respaldo importado correctamente.');
    } catch {
      setStatus('El archivo JSON seleccionado no es válido.', true);
    } finally {
      els.inputImportFile.value = '';
    }
  });

  // --- Inicialización ---

  function syncFormFromState() {
    els.inputPantry.value = state.pantry;
    els.selectDays.value = state.preferences.days;
    els.selectMeals.value = state.preferences.meals;
    els.checkBatch.checked = state.preferences.batch;
    els.inputNotes.value = state.preferences.notes;
  }

  updateKeyBadge();
  syncFormFromState();
  renderInventory();
  renderResults();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('No se pudo registrar el Service Worker:', err);
      });
    });
  }

})();
