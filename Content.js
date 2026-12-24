const STORAGE_KEY = 'geminiWidth';
const MIN_WIDTH = 160;
const WIDTH_STEP = 10;
const FULL_WIDTH = 'full';

const getBounds = () => {
  const max = Math.max(1, Math.floor(window.innerWidth));
  const min = Math.min(MIN_WIDTH, max);
  return { min, max };
};

const clampWidth = (value) => {
  const { min, max } = getBounds();
  return Math.min(Math.max(value, min), max);
};

const readSavedWidth = () => {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === FULL_WIDTH) return FULL_WIDTH;
  const width = Number(saved);
  return Number.isFinite(width) && width > 0 ? width : null;
};

// What the user chose: a number of pixels, FULL_WIDTH, or null for the default.
let chosenWidth = readSavedWidth();
let rafId = null;

// What fits right now. A narrow window only limits this, never the saved choice, so the
// chosen width comes back when the window grows again.
const getWidth = () => {
  const { max } = getBounds();
  if (chosenWidth === FULL_WIDTH) return max;
  return clampWidth(chosenWidth ?? Math.min(Math.floor(max * 0.8), 1200));
};

const chooseWidth = (value) => {
  chosenWidth = value;
  if (value === null) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, String(value));
  }
};

let widthStyle = null;

const applyStyles = () => {
  const w = getWidth();
  if (!widthStyle) {
    widthStyle = document.createElement('style');
    widthStyle.id = 'gwide-width';
    document.head.appendChild(widthStyle);
  }
  // One stylesheet, rewritten on every change. Unlike inline styles this also
  // covers messages that are added after the slider moved.
  widthStyle.textContent = `
    /* Gemini reads its column width from these variables in a few places
       (thinking overlay, image cards, new-chat input). */
    chat-window,
    chat-window-content,
    .enable-luminous-content-width-update {
      --bard-chat-window-content-width-default: ${w}px !important;
      --bard-chat-window-max-width-default: ${w + 16}px !important;
    }
    /* Most of the layout ignores the variables and hard-codes 708px (or 660px
       for the input) per element, using an ID-specificity hack, so !important
       is the only way to override it. The .md-content rule mirrors Gemini's
       own: every markdown block is clamped except tables/carousels. */
    .conversation-container user-query,
    .conversation-container model-response-disclaimers,
    .conversation-container .response-container-header,
    .conversation-container .response-container-footer,
    .conversation-container .response-footer,
    .conversation-container message-actions,
    .md-content > :not(table):not(:has(base-carousel, compare-table, table-block, product-list)),
    .input-area-container,
    .initial-input-area-container,
    .bottom-container {
      max-width: ${w}px !important;
    }
    /* Gemini centres the action buttons with a formula that bakes in 708/2. */
    .conversation-container message-actions {
      margin-inline-start: calc(-6px + max(0px, 50% - ${w / 2}px)) !important;
    }
  `;
};

const scheduleApply = () => {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = null;
    applyStyles();
  });
};

(function initUI() {
  const styleElement = document.createElement('style');
  styleElement.textContent = `
    .gwide-wrapper {
      position: fixed;
      bottom: 16px;
      right: 16px;
      z-index: 1000;
      font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #dce0e6;
    }
    .gwide-toggle {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.05);
      background: rgba(16, 17, 19, 0.9);
      color: #c4c7c5;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.25);
      padding: 0;
    }
    .gwide-toggle:focus-visible,
    .gwide-slider:focus-visible,
    .gwide-action:focus-visible {
      outline: 2px solid #a8c7fa;
      outline-offset: 2px;
    }
    .gwide-toggle svg {
      width: 18px;
      height: 18px;
    }
    .gwide-panel {
      margin-top: 8px;
      padding: 10px 12px;
      width: 240px;
      background: rgba(18, 19, 21, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 12px;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    }
    .gwide-panel.hidden {
      display: none;
    }
    .gwide-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      margin-bottom: 6px;
      color: #9aa0a6;
    }
    .gwide-row strong {
      color: #dce0e6;
      font-weight: 600;
    }
    .gwide-slider {
      width: 100%;
      accent-color: #6f7a86;
    }
    .gwide-actions {
      display: flex;
      justify-content: space-between;
      margin-top: 8px;
    }
    .gwide-action {
      font-size: 11px;
      color: #9aa0a6;
      cursor: pointer;
      text-decoration: underline;
      background: none;
      border: none;
      padding: 0;
    }
  `;
  document.head.appendChild(styleElement);

  const wrapper = document.createElement('div');
  wrapper.className = 'gwide-wrapper';
  wrapper.innerHTML = `
    <button class="gwide-toggle" type="button" title="Adjust Gemini width" aria-label="Adjust Gemini width" aria-expanded="false" aria-controls="gwide-panel">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 12h16"/>
        <path d="M8 8l-4 4 4 4"/>
        <path d="M16 8l4 4-4 4"/>
      </svg>
    </button>
    <div class="gwide-panel hidden" id="gwide-panel">
      <div class="gwide-row">
        <span>Width</span>
        <strong id="gwide-value"></strong>
      </div>
      <input
        type="range"
        class="gwide-slider"
        step="${WIDTH_STEP}"
        aria-label="Gemini width"
      />
      <div class="gwide-actions">
        <button class="gwide-action gwide-reset" type="button">Reset to default</button>
        <button class="gwide-action gwide-full" type="button">Full width</button>
      </div>
    </div>
  `;

  document.body.appendChild(wrapper);

  const valueEl = wrapper.querySelector('#gwide-value');
  const slider = wrapper.querySelector('.gwide-slider');
  const panel = wrapper.querySelector('.gwide-panel');
  const toggleBtn = wrapper.querySelector('.gwide-toggle');
  const resetBtn = wrapper.querySelector('.gwide-reset');
  const fullBtn = wrapper.querySelector('.gwide-full');

  const updateControls = () => {
    const { min, max } = getBounds();
    const width = getWidth();
    slider.min = min;
    slider.max = max;
    slider.value = width;
    valueEl.textContent = chosenWidth === FULL_WIDTH ? 'Full' : `${width}px`;
  };

  const setWidth = (value) => {
    chooseWidth(value);
    updateControls();
    scheduleApply();
  };

  const setPanelOpen = (open) => {
    panel.classList.toggle('hidden', !open);
    toggleBtn.setAttribute('aria-expanded', String(open));
  };

  slider.addEventListener('input', () => setWidth(clampWidth(Number(slider.value))));
  resetBtn.addEventListener('click', () => setWidth(null));
  fullBtn.addEventListener('click', () => setWidth(FULL_WIDTH));

  toggleBtn.addEventListener('click', () => {
    setPanelOpen(panel.classList.contains('hidden'));
  });

  wrapper.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.classList.contains('hidden')) return;
    event.stopPropagation();
    setPanelOpen(false);
    toggleBtn.focus();
  });

  document.addEventListener('pointerdown', (event) => {
    if (!wrapper.contains(event.target)) setPanelOpen(false);
  });

  window.addEventListener('resize', () => {
    updateControls();
    scheduleApply();
  });

  // Keep other open Gemini tabs in step with the one where the width was changed.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    chosenWidth = readSavedWidth();
    updateControls();
    scheduleApply();
  });

  updateControls();
})();

applyStyles();
