(() => {
  'use strict';

  const STORAGE_KEYS = {
    API_KEY: 'menu_byok_api_key',
    MODEL: 'menu_byok_model',
    APP_DATA: 'menu_byok_data_v1'
  };

  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const DEFAULT_PANTRY = 'aceite, sal, pimienta, ajo, cebolla, orégano, comino, limón';

  const QUICK_INGREDIENTS = [
    'Pechuga de pollo',
    'Huevos',
    'Carne molida',
    'Atún en lata',
    'Salmón',
    'Lentejas',
    'Porotos',
    'Arroz',
    'Papas',
    'Fideos',
    'Zapallo italiano',
    'Tomate',
    'Zanahoria',
    'Brócoli',
    'Espinaca',
    'Lechuga'
  ];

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
    lastUsage: null,
    checkedShopping: {}
  };

  const els = {
    keyStatusDot: document.getElementById('key-status-dot'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    inputApiKey: document.getElementById('input-api-key'),
    inputModel: document.getElementById('input-model'),
    btnSaveKey: document.getElementById('btn-save-key'),
    btnDeleteKey: document.getElementById('btn-delete-key'),
    settingsFeedback: document.getElementById('settings-feedback'),

    tabBtns: document.querySelectorAll('.tab-btn'),
    tabPanels: {
      despensa: document.getElementById('panel-despensa'),
      menu: document.getElementById('panel-menu'),
      compras: document.getElementById('panel-compras')
    },
    badgeInventory: document.getElementById('badge-inventory'),
    badgeShopping: document.getElementById('badge-shopping'),

    formIngredient: document.getElementById('form-ingredient'),
    inputIngredient: document.getElementById('input-ingredient'),
    inventoryTags: document.getElementById('inventory-tags'),
    quickChips: document.getElementById('quick-chips'),
    btnClearInventory: document.getElementById('btn-clear-inventory'),
    inputPantry: document.getElementById('input-pantry'),

    daysBtns: document.querySelectorAll('.seg-btn[data-days]'),
    mealsBtns: document.querySelectorAll('.seg-btn[data-meals]'),
    checkBatch: document.getElementById('check-batch'),
    inputNotes: document.getElementById('input-notes'),

    btnGenerate: document.getElementById('btn-generate'),
    generateSpinner: document.getElementById('generate-spinner'),
    generateLabel: document.getElementById('generate-label'),
    statusMessage: document.getElementById('status-message'),

    menuEmpty: document.getElementById('menu-empty'),
    menuContent: document.getElementById('menu-content'),
    btnGoDespensa: document.getElementById('btn-go-despensa'),
    balanceSummary: document.getElementById('balance-summary'),
    dayFilters: document.getElementById('day-filters'),
    menuContainer: document.getElementById('menu-container'),
    tokenUsage: document.getElementById('token-usage'),
    btnRegenerate: document.getElementById('btn-regenerate'),

    shoppingEmpty: document.getElementById('shopping-empty'),
    shoppingContent: document.getElementById('shopping-content'),
    shoppingProgressText: document.getElementById('shopping-progress-text'),
    shoppingProgressFill: document.getElementById('shopping-progress-fill'),
    btnCopyShopping: document.getElementById('btn-copy-shopping'),
    btnResetShopping: document.getElementById('btn-reset-shopping'),
    shoppingContainer: document.getElementById('shopping-list-container'),

    btnExportJson: document.getElementById('btn-export-json'),
    btnImportJson: document.getElementById('btn-import-json'),
    inputImportFile: document.getElementById('input-import-file')
  };

  let state = loadState();
  let selectedDayFilter = 'ALL';

  // --- Persistencia y migración automática de modelo ---

  function loadState() {
    // Migrar modelo retirado automáticamente si existía en localStorage
    const savedModel = localStorage.getItem(STORAGE_KEYS.MODEL);
    if (savedModel === 'gemini-2.5-flash') {
      localStorage.setItem(STORAGE_KEYS.MODEL, DEFAULT_MODEL);
    }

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
    return (localStorage.getItem(STORAGE_KEYS.MODEL) || DEFAULT_MODEL).trim();
  }

  // --- Navegación por pestañas ---

  function switchTab(tabName) {
    els.tabBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    Object.entries(els.tabPanels).forEach(([key, panel]) => {
      panel.classList.toggle('active', key === tabName);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Actualización de estado visual ---

  function updateKeyIndicator() {
    const hasKey = Boolean(getApiKey());
    els.keyStatusDot.className = hasKey ? 'status-dot dot-ok' : 'status-dot dot-warn';
    els.keyStatusDot.title = hasKey ? 'API Key guardada' : 'Sin API Key configurada';
  }

  function hasIngredient(name) {
    return state.inventory.some((x) => x.toLowerCase() === name.toLowerCase());
  }

  function toggleIngredient(name) {
    const idx = state.inventory.findIndex((x) => x.toLowerCase() === name.toLowerCase());
    if (idx >= 0) {
      state.inventory.splice(idx, 1);
    } else {
      state.inventory.push(name);
    }
    saveState();
    renderInventory();
  }

  function renderInventory() {
    els.badgeInventory.textContent = String(state.inventory.length);
    els.inventoryTags.replaceChildren();

    if (state.inventory.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'hint';
      empty.textContent = 'Tu lista está vacía. Agrega ingredientes arriba o toca las sugerencias.';
      els.inventoryTags.appendChild(empty);
    } else {
      state.inventory.forEach((item, index) => {
        const tag = document.createElement('span');
        tag.className = 'tag';

        const text = document.createElement('span');
        text.textContent = item;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.setAttribute('aria-label', `Quitar ${item}`);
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

    renderQuickChips();
  }

  function renderQuickChips() {
    els.quickChips.replaceChildren();
    QUICK_INGREDIENTS.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-chip${hasIngredient(item) ? ' selected' : ''}`;
      btn.textContent = hasIngredient(item) ? `✓ ${item}` : `+ ${item}`;
      btn.addEventListener('click', () => toggleIngredient(item));
      els.quickChips.appendChild(btn);
    });
  }

  function syncPreferencesUI() {
    els.inputPantry.value = state.pantry;
    els.checkBatch.checked = state.preferences.batch;
    els.inputNotes.value = state.preferences.notes;

    els.daysBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.days === String(state.preferences.days));
    });

    els.mealsBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.meals === state.preferences.meals);
    });
  }

  // --- Renderizado de Menú ---

  function renderMenu() {
    if (!state.lastMenu) {
      els.menuEmpty.classList.remove('hidden');
      els.menuContent.classList.add('hidden');
      return;
    }

    const menu = state.lastMenu;
    const days = menu.dias || [];

    els.menuEmpty.classList.add('hidden');
    els.menuContent.classList.remove('hidden');
    els.balanceSummary.textContent = menu.resumen_equilibrio || '';

    // Filtros por día
    els.dayFilters.replaceChildren();
    const filterOptions = [{ key: 'ALL', label: 'Todos' }, ...days.map((d) => ({ key: d.dia, label: d.dia }))];

    if (selectedDayFilter !== 'ALL' && !days.some((d) => d.dia === selectedDayFilter)) {
      selectedDayFilter = 'ALL';
    }

    filterOptions.forEach((opt) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `filter-pill${selectedDayFilter === opt.key ? ' active' : ''}`;
      pill.textContent = opt.label;
      pill.addEventListener('click', () => {
        selectedDayFilter = opt.key;
        renderMenu();
      });
      els.dayFilters.appendChild(pill);
    });

    // Tarjetas de días y comidas
    els.menuContainer.replaceChildren();
    const visibleDays = selectedDayFilter === 'ALL'
      ? days
      : days.filter((d) => d.dia === selectedDayFilter);

    visibleDays.forEach((diaObj) => {
      const dayCard = document.createElement('article');
      dayCard.className = 'day-card';

      const dayHeader = document.createElement('h3');
      dayHeader.className = 'day-header';
      dayHeader.textContent = diaObj.dia;
      dayCard.appendChild(dayHeader);

      const mealsWrapper = document.createElement('div');
      mealsWrapper.className = 'meals-wrapper';

      (diaObj.comidas || []).forEach((comida) => {
        const mealCard = document.createElement('div');
        mealCard.className = 'meal-card';

        const badges = document.createElement('div');
        badges.className = 'meal-badges';

        const typeSpan = document.createElement('span');
        typeSpan.className = 'meal-type';
        typeSpan.textContent = comida.tipo;

        const timeSpan = document.createElement('span');
        timeSpan.className = 'meal-time';
        timeSpan.textContent = `${comida.tiempo_min} min`;

        badges.append(typeSpan, timeSpan);

        const title = document.createElement('h4');
        title.className = 'meal-title';
        title.textContent = comida.nombre;

        const balance = document.createElement('p');
        balance.className = 'meal-balance';
        balance.textContent = comida.balance;

        mealCard.append(badges, title, balance);

        if (comida.nota_batch && comida.nota_batch.trim()) {
          const batchTag = document.createElement('span');
          batchTag.className = 'meal-batch';
          batchTag.textContent = comida.nota_batch;
          mealCard.appendChild(batchTag);
        }

        // Detalles desplegables para mantener limpia la vista general
        const details = document.createElement('details');
        details.className = 'recipe-details';
        if (selectedDayFilter !== 'ALL') details.open = true;

        const summary = document.createElement('summary');
        summary.textContent = 'Ingredientes y preparación';

        const body = document.createElement('div');
        body.className = 'recipe-body';

        const ingWrap = document.createElement('div');
        ingWrap.className = 'recipe-ing-list';
        (comida.ingredientes_usados || []).forEach((ing) => {
          const pill = document.createElement('span');
          pill.className = 'recipe-ing';
          pill.textContent = ing;
          ingWrap.appendChild(pill);
        });

        const prep = document.createElement('p');
        prep.className = 'recipe-prep';
        prep.textContent = comida.preparacion_breve;

        body.append(ingWrap, prep);
        details.append(summary, body);
        mealCard.appendChild(details);

        mealsWrapper.appendChild(mealCard);
      });

      dayCard.appendChild(mealsWrapper);
      els.menuContainer.appendChild(dayCard);
    });

    // Consumo real de tokens
    if (state.lastUsage?.totalTokenCount) {
      const { promptTokenCount = 0, candidatesTokenCount = 0, totalTokenCount = 0 } = state.lastUsage;
      els.tokenUsage.textContent = `Última generación: ${totalTokenCount} tokens (${promptTokenCount} entrada · ${candidatesTokenCount} salida)`;
    } else {
      els.tokenUsage.textContent = '';
    }
  }

  // --- Renderizado de Lista de Compras agrupada ---

  function getShoppingKey(entry) {
    return `${(entry.categoria || 'Otros').toLowerCase()}__${entry.item.toLowerCase()}`;
  }

  function renderShopping() {
    const list = state.lastMenu?.lista_compras || [];

    if (!state.lastMenu || list.length === 0) {
      els.shoppingEmpty.classList.remove('hidden');
      els.shoppingContent.classList.add('hidden');
      els.badgeShopping.classList.add('hidden');
      return;
    }

    els.shoppingEmpty.classList.add('hidden');
    els.shoppingContent.classList.remove('hidden');

    const total = list.length;
    const completed = list.filter((entry) => Boolean(state.checkedShopping[getShoppingKey(entry)])).length;
    const pending = total - completed;

    els.badgeShopping.textContent = String(pending);
    els.badgeShopping.classList.toggle('hidden', pending === 0);

    els.shoppingProgressText.textContent = `${completed} de ${total} marcados`;
    els.shoppingProgressFill.style.width = `${Math.round((completed / total) * 100)}%`;

    // Agrupar por categoría
    const grouped = new Map();
    list.forEach((entry) => {
      const cat = (entry.categoria || 'Otros').trim();
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(entry);
    });

    els.shoppingContainer.replaceChildren();
    grouped.forEach((items, category) => {
      const groupEl = document.createElement('div');
      groupEl.className = 'shopping-group';

      const heading = document.createElement('h3');
      heading.textContent = category;

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'shopping-items';

      items.forEach((entry) => {
        const key = getShoppingKey(entry);
        const isChecked = Boolean(state.checkedShopping[key]);

        const row = document.createElement('label');
        row.className = `shopping-row${isChecked ? ' checked' : ''}`;

        const left = document.createElement('div');
        left.className = 'shopping-left';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = isChecked;
        checkbox.addEventListener('change', () => {
          state.checkedShopping[key] = checkbox.checked;
          saveState();
          renderShopping();
        });

        const nameSpan = document.createElement('span');
        nameSpan.className = 'shopping-name';
        nameSpan.textContent = entry.item;

        left.append(checkbox, nameSpan);

        const qtySpan = document.createElement('span');
        qtySpan.className = 'shopping-qty';
        qtySpan.textContent = entry.cantidad;

        row.append(left, qtySpan);
        itemsWrap.appendChild(row);
      });

      groupEl.append(heading, itemsWrap);
      els.shoppingContainer.appendChild(groupEl);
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

  function setLoading(isLoading) {
    els.btnGenerate.disabled = isLoading;
    els.btnRegenerate.disabled = isLoading;
    els.generateSpinner.classList.toggle('hidden', !isLoading);
    els.generateLabel.textContent = isLoading ? 'Armando menú equilibrado...' : 'Generar menú semanal';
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
      switchTab('despensa');
      setStatus('Configura tu API Key en Ajustes antes de generar el menú.', true);
      els.settingsModal.showModal();
      return;
    }

    if (state.inventory.length === 0) {
      switchTab('despensa');
      setStatus('Agrega al menos un ingrediente a tu despensa.', true);
      return;
    }

    const model = getModel();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const prompt = [
      'Actúa como un planificador culinario práctico y nutricionalmente equilibrado.',
      `Planifica un menú para ${state.preferences.days} días considerando: ${state.preferences.meals}.`,
      `Ingredientes disponibles en casa (prioridad máxima): ${state.inventory.join(', ')}.`,
      `Básicos de despensa ya disponibles: ${state.pantry}.`,
      `Batch cooking / porciones dobles: ${state.preferences.batch ? 'Sí, sugiere platos que rindan para 2 días e indícalo brevemente en nota_batch' : 'No, platos distintos cada comida; deja nota_batch vacío'}.`,
      state.preferences.notes ? `Objetivo o notas adicionales: ${state.preferences.notes}.` : '',
      'Reglas estrictas:',
      '1. Cada comida principal debe equilibrar proteína, carbohidrato complejo y vegetales.',
      '2. Varía las fuentes de proteína durante la semana y aprovecha al máximo el inventario para evitar desperdicios.',
      '3. En lista_compras incluye únicamente lo que falta comprar (nunca incluyas lo que ya está en el inventario ni en básicos de despensa) y usa categorías claras como Verduras, Proteínas, Abarrotes o Lácteos.',
      '4. Responde en español natural, directo y conciso.'
    ].filter(Boolean).join('\n');

    setLoading(true);
    setStatus('');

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
        throw new Error(errData.error?.message || `Error HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('La API devolvió una respuesta vacía.');

      state.lastMenu = JSON.parse(rawText);
      state.lastUsage = data.usageMetadata || null;
      state.checkedShopping = {};
      selectedDayFilter = 'ALL';
      saveState();

      renderMenu();
      renderShopping();
      switchTab('menu');
    } catch (err) {
      switchTab('despensa');
      setStatus(`No se pudo generar el menú: ${err.message}`, true);
    } finally {
      setLoading(false);
    }
  }

  // --- Eventos ---

  els.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  els.btnGoDespensa.addEventListener('click', () => switchTab('despensa'));

  els.formIngredient.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = els.inputIngredient.value.trim();
    if (!raw) return;

    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((item) => {
        if (!hasIngredient(item)) state.inventory.push(item);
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

  els.daysBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.preferences.days = btn.dataset.days;
      saveState();
      syncPreferencesUI();
    });
  });

  els.mealsBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.preferences.meals = btn.dataset.meals;
      saveState();
      syncPreferencesUI();
    });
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
  els.btnRegenerate.addEventListener('click', generateMenu);

  // Lista de compras
  els.btnCopyShopping.addEventListener('click', async () => {
    const list = state.lastMenu?.lista_compras || [];
    const pending = list.filter((entry) => !state.checkedShopping[getShoppingKey(entry)]);
    const text = pending.map((e) => `- ${e.item} (${e.cantidad})`).join('\n');

    try {
      await navigator.clipboard.writeText(text || 'Lista completada.');
      els.btnCopyShopping.textContent = 'Copiado';
      setTimeout(() => {
        els.btnCopyShopping.textContent = 'Copiar pendientes';
      }, 1400);
    } catch {
      setStatus('No se pudo copiar al portapapeles.', true);
    }
  });

  els.btnResetShopping.addEventListener('click', () => {
    state.checkedShopping = {};
    saveState();
    renderShopping();
  });

  // Modal de configuración
  els.btnOpenSettings.addEventListener('click', () => {
    els.inputApiKey.value = getApiKey();
    els.inputModel.value = getModel();
    els.settingsFeedback.textContent = '';
    els.settingsModal.showModal();
  });

  els.btnCloseSettings.addEventListener('click', () => els.settingsModal.close());

  els.settingsModal.addEventListener('click', (e) => {
    if (e.target === els.settingsModal) els.settingsModal.close();
  });

  els.btnSaveKey.addEventListener('click', () => {
    const key = els.inputApiKey.value.trim();
    const model = els.inputModel.value.trim() || DEFAULT_MODEL;
    if (!key) {
      els.settingsFeedback.textContent = 'Ingresa una clave válida antes de guardar.';
      return;
    }
    localStorage.setItem(STORAGE_KEYS.API_KEY, key);
    localStorage.setItem(STORAGE_KEYS.MODEL, model);
    updateKeyIndicator();
    els.settingsFeedback.textContent = 'Configuración guardada en este navegador.';
    setTimeout(() => els.settingsModal.close(), 450);
  });

  els.btnDeleteKey.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.API_KEY);
    els.inputApiKey.value = '';
    updateKeyIndicator();
    els.settingsFeedback.textContent = 'Clave eliminada.';
  });

  // Exportar / Importar respaldo
  els.btnExportJson.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'menu-semanal-respaldo.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  els.btnImportJson.addEventListener('click', () => els.inputImportFile.click());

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
      syncPreferencesUI();
      renderInventory();
      renderMenu();
      renderShopping();
      els.settingsFeedback.textContent = 'Respaldo cargado correctamente.';
    } catch {
      els.settingsFeedback.textContent = 'El archivo JSON no es válido.';
    } finally {
      els.inputImportFile.value = '';
    }
  });

  // --- Inicialización ---

  updateKeyIndicator();
  syncPreferencesUI();
  renderInventory();
  renderMenu();
  renderShopping();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('No se pudo registrar el Service Worker:', err);
      });
    });
  }
})();
