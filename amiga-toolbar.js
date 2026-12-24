/**
 * The adapter that gets Amiga onto the same shared toolbar-dom.js sidebar
 * every other machine uses (see the README's "Architecture rule" section),
 * without touching a single line of vAmigaWeb's own vAmiga_ui.js.
 *
 * vAmigaWeb's real controls (#button_reset, #button_run, #button_settings,
 * etc.) are deeply wired via jQuery to those exact element ids - deleting
 * them and hoping the shared skeleton's own buttons could replace their
 * behaviour would mean reimplementing all of that. Instead: hide the
 * original #navbar (multitude-theme.css - kept in the DOM, not removed, so
 * every jQuery binding still attaches normally), build the shared skeleton
 * as the only VISIBLE ui, and forward each new button's click to the
 * corresponding hidden original. Zero vendor code changes.
 *
 * Two controls are relocated instead of proxied, not click-forwarded:
 * #port1/#port2 (real <select> elements - moving a live DOM node preserves
 * its listeners, and their 5 real options - touch joystick/mouse/pencil/
 * cursor keys - don't fit the shared skeleton's generic 3-option dropdown
 * anyway) and volume (a two-way bridge to the real #volume-slider input,
 * since a range input's value can be driven externally with zero risk,
 * unlike a button where forwarding a click is the only safe option).
 *
 * Canvas sizing is deliberately left alone: vAmigaWeb's own scaleVMCanvas()
 * (vAmiga_canvas.js) + mx_sidebar_reserved_width() (multitude-theme.js)
 * already correctly reserve the sidebar's width - it's driven by a
 * matchMedia width check, not by measuring the sidebar element, so it's
 * unaffected by which DOM occupies that space. Layering the shared
 * module's own watchCanvasSize() on top would just fight it.
 */
import { buildToolbarDom, saveLastDisk, loadLastDisk, forgetLastDisk } from './toolbar-dom.js';

// Reset keeps df0 loaded; this covers page reloads. vAmigaWeb funnels every
// insert through the global wasm_loadfile (assigned once its runtime is up).
const DISK_NAME = /\.(adf|adz|dms|exe|hdf|hdz|st)$/i;
function whenever(test, run, tries = 200) {
  if (test()) run();
  else if (tries) setTimeout(() => whenever(test, run, tries - 1), 150);
}
function keepLastDisk() {
  const load = window.wasm_loadfile;
  const eject = window.wasm_eject_disk;
  window.wasm_loadfile = (name, data, drive = 0) => {
    if (drive === 0 && DISK_NAME.test(name)) saveLastDisk('amiga', name, data);
    return load(name, data, drive);
  };
  window.wasm_eject_disk = (drive) => {
    if (drive === 'df0') forgetLastDisk('amiga');
    return eject(drive);
  };
  const romReady = () => JSON.parse(window.wasm_rom_info()).hasRom === 'true';
  whenever(romReady, async () => {
    const last = await loadLastDisk('amiga');
    // the extension ROM (AROS) arrives just after the main one
    if (last) setTimeout(() => { load(last.name, last.data, 0); window.wasm_reset(); }, 1500);
  });
}
whenever(() => typeof window.wasm_loadfile === 'function' && typeof window.wasm_eject_disk === 'function', keepLastDisk);

// Most of vAmigaWeb's own toolbar buttons are wired via its own add_click()
// helper (js/vAmiga_ui.js), which binds to the 'pointerup' event, NOT
// 'click' - confirmed by reading that helper's source. A plain .click()
// call (which only dispatches a synthetic 'click' event) silently does
// nothing on any of those buttons. button_snapshots is the one exception
// (a Bootstrap data-toggle="modal" trigger on its wrapping <span>, which
// listens for genuine 'click' bubbling up). Dispatching the full realistic
// sequence a real tap produces - pointerdown, pointerup, click, in that
// order - satisfies both binding styles at once rather than needing to
// know which one each button uses.
function proxyClick(realId) {
  return () => {
    const el = document.getElementById(realId);
    if (!el) return;
    const opts = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.click();
  };
}

function relocateWithLabel(selectId, labelText, statusEl) {
  const select = document.getElementById(selectId);
  if (!select) return;
  const wrapper = select.parentElement;
  // Re-added here since it's the one bit of amiga-toolbar.js duplicating
  // what multitude-theme.js's now-removed mx_label_navbar_buttons() used
  // to do - relocating the wrapper carries an already-added label along
  // for free, but only if one was already added before this runs; adding
  // fresh here means it never depends on that ordering at all.
  if (!wrapper.querySelector('.mx-select-label')) {
    const tag = document.createElement('span');
    tag.className = 'mx-select-label';
    tag.textContent = labelText;
    wrapper.insertBefore(tag, select);
  }
  wrapper.classList.add('mx-field');
  statusEl.insertAdjacentElement('beforebegin', wrapper);
}

// vAmigaWeb's own model presets (Settings > model), offered in the toolbar.
const MODELS = [
  { value: 'A500+_BOOST', label: 'A500+ 4 MB' },
  { value: 'A500_VANILLA', label: 'A500 1 MB' },
  { value: 'A500_UNEXPANDED', label: 'A500 512 KB (needs Kickstart)' },
  { value: 'A1200_STOCK', label: 'A1200 (needs Kickstart)' },
];
function savedModel() {
  const get = (key) => localStorage.getItem('OPT_' + key);
  if (get('AGNUS_REVISION') === 'AGA') return 'A1200_STOCK';
  if (get('CHIP_RAM') === '512') return get('SLOW_RAM') === '0' ? 'A500_UNEXPANDED' : 'A500_VANILLA';
  return 'A500+_BOOST';
}

function init() {
  const hamburger = document.createElement('button');
  hamburger.id = 'hamburger';
  const toolbarEl = document.createElement('div');
  toolbarEl.id = 'toolbar';
  document.body.prepend(toolbarEl);
  document.body.prepend(hamburger);

  const dom = buildToolbarDom(toolbarEl, hamburger, {
    models: MODELS,
    defaultModel: savedModel(),
    hasKeyboard: true,
    hasPause: true,
    hasSnapshot: true,
    hasSettings: true,
    hasActivityMonitor: true,
    // vAmigaWeb's own "+" Actions button - see toolbar-dom.js's own comment
    // on extraActions, written with exactly this machine in mind. Browser
    // = the snapshot/workspace browser, RetroShell = the debug console.
    extraActions: ['Advanced', 'Browser', 'Actions', 'Memory', 'RetroShell'],
  });

  // Reset at once like every other machine: press the confirm button inside
  // vAmigaWeb's "are you sure?" dialog without opening it.
  dom.resetBtn.addEventListener('click', proxyClick('button_reset_confirmed'));
  dom.snapshotBtn.addEventListener('click', proxyClick('button_take_snapshot'));
  dom.settingsBtn.addEventListener('click', proxyClick('button_settings'));
  dom.activityBtn.addEventListener('click', proxyClick('btn_activity_monitor'));
  dom.modelSelect.addEventListener('change', () => {
    document.querySelector('#choose_OPT_AMIGA_MODEL a[data-model="' + dom.modelSelect.value + '"]')?.click();
    dom.modelSelect.value = savedModel(); // vAmiga refuses models its current ROM cannot run
    proxyClick('button_reset_confirmed')();
  });
  dom.keyboardBtn.addEventListener('click', proxyClick('button_keyboard'));
  dom.fullscreenBtn.addEventListener('click', proxyClick('button_fullscreen'));
  // The "file slot" drop zone is both a drag-drop target and (per its own
  // tooltip: "...or just click the file slot") a click target that opens
  // the real file dialog.
  dom.loadBtn.addEventListener('click', proxyClick('drop_zone'));

  dom.extraButtons['Browser'].addEventListener('click', proxyClick('button_snapshots'));
  dom.extraButtons['Actions'].addEventListener('click', proxyClick('button_custom_key'));
  dom.extraButtons['Memory'].addEventListener('click', proxyClick('button_memview'));
  dom.extraButtons['RetroShell'].addEventListener('click', proxyClick('button_retro_shell'));

  // Pause/Run: proxy the click, but also mirror the REAL button's state
  // back onto our own visible one, since vAmiga_ui.js swaps #button_run's
  // inner SVG between a pause-icon (running - click to pause) and a
  // play-icon (paused - click to resume) on its own, via jQuery .html() -
  // our proxy button has no way to know that happened unless told.
  const realPauseBtn = document.getElementById('button_run');
  dom.pauseBtn.addEventListener('click', proxyClick('button_run'));
  function syncPauseLabel() {
    const paused = realPauseBtn.innerHTML.includes('bi-play-fill');
    dom.pauseBtn.textContent = paused ? '▶ Resume' : '⏸ Pause';
  }
  if (realPauseBtn) {
    new MutationObserver(syncPauseLabel).observe(realPauseBtn, { childList: true });
    syncPauseLabel();
  }

  // Volume/mute: a two-way bridge to the real #volume-slider input rather
  // than a relocation (it lives inside the Settings modal's markup, and
  // moving a node out of a Bootstrap modal's body is untested territory -
  // not worth the risk for a slider). Same mute bookkeeping every other
  // machine's shell already uses (store the pre-mute value, restore it).
  // Scales differ - the shared slider is 0-100 (toolbar-dom.js's own
  // markup), the real one is 0-1 (confirmed: min=0 max=1 step=0.01) - every
  // read/write between them converts, or "50%" silently becomes "0.5%".
  const realVolumeSlider = document.getElementById('volume-slider');
  if (realVolumeSlider && dom.volumeSlider) {
    dom.volumeSlider.value = realVolumeSlider.value * 100;
    // vAmigaWeb sets the real slider's actual startup volume later, once
    // audio actually connects, via a direct `.value =` assignment that
    // never dispatches an 'input'/'change' event - our listener below
    // can't catch that. Poll briefly instead (same pattern as this
    // project's other post-boot settling polls, e.g. toolbar-dom.js's
    // watchCanvasSize) rather than guess a single delay.
    let volumePollCount = 0;
    const volumePollId = setInterval(() => {
      dom.volumeSlider.value = realVolumeSlider.value * 100;
      if (++volumePollCount >= 10) clearInterval(volumePollId);
    }, 300);
    let muted = false;
    let volumeBeforeMute = dom.volumeSlider.value;
    function pushVolume(sharedValue) {
      realVolumeSlider.value = sharedValue / 100;
      realVolumeSlider.dispatchEvent(new Event('input', { bubbles: true }));
    }
    dom.volumeSlider.addEventListener('input', () => {
      if (muted && dom.volumeSlider.value != 0) {
        muted = false;
        dom.muteBtn.textContent = '🔊';
      }
      pushVolume(dom.volumeSlider.value);
    });
    dom.muteBtn.addEventListener('click', () => {
      muted = !muted;
      dom.muteBtn.textContent = muted ? '🔇' : '🔊';
      if (muted) {
        volumeBeforeMute = dom.volumeSlider.value;
        dom.volumeSlider.value = 0;
      } else {
        dom.volumeSlider.value = volumeBeforeMute > 0 ? volumeBeforeMute : 100;
      }
      pushVolume(dom.volumeSlider.value);
    });
    // The real slider also lives in the Settings modal, reachable via the
    // proxied Settings button above - mirror a change made there back
    // onto our own slider so the two never visibly disagree.
    realVolumeSlider.addEventListener('input', () => {
      dom.volumeSlider.value = realVolumeSlider.value * 100;
    });
  }

  // The case changes height (Advanced, window width) - refit the screen.
  new ResizeObserver(() => window.scaleVMCanvas?.()).observe(toolbarEl);

  relocateWithLabel('port1', 'Port 1', dom.statusEl);
  relocateWithLabel('port2', 'Port 2', dom.statusEl);

  // Amiga-only extras live behind one button so the rest matches other machines.
  const advanced = document.createElement('div');
  advanced.className = 'mx-advanced';
  advanced.hidden = true;
  advanced.append(
    dom.snapshotBtn,
    dom.extraButtons['Browser'],
    dom.extraButtons['Actions'],
    dom.extraButtons['Memory'],
    dom.activityBtn,
    dom.extraButtons['RetroShell'],
  );
  const advancedBtn = dom.extraButtons['Advanced'];
  advancedBtn.textContent = 'Advanced ▸';
  advancedBtn.addEventListener('click', () => {
    advanced.hidden = !advanced.hidden;
    advancedBtn.textContent = advanced.hidden ? 'Advanced ▸' : 'Advanced ▾';
  });
  dom.statusEl.before(dom.settingsBtn, advancedBtn, advanced);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
