// The barcode scanner sheet: a live camera picture read by the browser's own BarcodeDetector, or by
// the vendored barcode-detector ponyfill (zxing-wasm) where the browser has none (iPhone, Firefox).
// Camera frames never leave the device: only the number is passed on. A typed number always works.

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const EVERY_MS = 200;
const VENDOR = 'vendor/barcode-detector/';
const NO_CAMERA = 'The camera isn’t available here. You can type the number under the barcode.';
const BAD_NUMBER = 'That number doesn’t look right';

// The GS1 check digit, as the server checks it (api/src/bloom/barcode.py).
export function gtinOk(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop();
  const total = digits.reverse().reduce((sum, digit, i) => sum + digit * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (total % 10)) % 10 === check;
}

// A short UPC-E is valid when it expands to a valid UPC-A; the server does the same.
function upceOk(code) {
  if (!/^[01]\d{7}$/.test(code)) return false;
  const [system, d, check] = [code[0], code.slice(1, 7), code[7]];
  const last = d[5];
  const middle = '012'.includes(last) ? d.slice(0, 2) + last + '0000' + d.slice(2, 5)
    : last === '3' ? d.slice(0, 3) + '00000' + d.slice(3, 5)
      : last === '4' ? d.slice(0, 4) + '00000' + d[4]
        : d.slice(0, 5) + '0000' + last;
  return gtinOk(system + middle + check);
}

const codeOk = code => gtinOk(code) || (code.length === 8 && upceOk(code));

let ponyfill = null;
function loadPonyfill() {
  ponyfill ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${VENDOR}ponyfill.js`;
    script.onload = () => {
      const api = window.BarcodeDetectionAPI;
      // The reader's .wasm comes from our own server, never from its default CDN.
      api.prepareZXingModule({
        overrides: {
          locateFile: (path, prefix) => (path.endsWith('.wasm') ? new URL(VENDOR + path, document.baseURI).href : prefix + path),
        },
      });
      resolve(api.BarcodeDetector);
    };
    script.onerror = () => { ponyfill = null; reject(new Error('The barcode reader could not be loaded.')); };
    document.head.append(script);
  });
  return ponyfill;
}

async function makeDetector() {
  if ('BarcodeDetector' in window) {
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats();
      if (supported.includes('ean_13')) return new window.BarcodeDetector({ formats: FORMATS });
    } catch { /* fall through to the ponyfill */ }
  }
  const Detector = await loadPonyfill();
  return new Detector({ formats: FORMATS });
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// Opens the sheet; calls onCode(code, format) at most once, with a code read twice in a row (format
// as the reader reported it, which settles 8-digit codes valid as EAN-8 and UPC-E) or typed and
// checked (format null). Every camera track stops whenever the sheet closes, however it closes,
// and the sheet closes when the page is hidden (another tab, a locked screen).
export function openScanner({ openDialog, opener, onCode }) {
  const dialog = document.getElementById('barcode-dialog');
  const body = document.getElementById('barcode-content');
  let stream = null;
  let timer = null;
  let done = false;

  const video = node('video', 'barcode-video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  const frame = node('div', 'barcode-frame');
  const viewer = node('div', 'barcode-viewer');
  viewer.append(video, frame);
  const hint = node('p', 'barcode-hint', 'Point at the barcode');
  hint.setAttribute('role', 'status');

  const form = node('form', 'barcode-form');
  form.noValidate = true;
  const label = node('label', '', 'Or type the number');
  label.htmlFor = 'barcode-number';
  const input = node('input');
  Object.assign(input, { id: 'barcode-number', type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 14 });
  input.setAttribute('aria-describedby', 'barcode-note');
  const go = node('button', 'primary', 'Look up');
  go.type = 'submit';
  const row = node('div', 'meal-form-row');
  row.append(input, go);
  const note = node('p', 'meal-form-note');
  note.id = 'barcode-note';
  note.setAttribute('role', 'status');
  form.append(label, row, note);
  const cancel = node('button', 'quiet-link', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', () => dialog.close());
  const title = node('h2', '', 'Scan a barcode');
  title.id = 'barcode-title';
  body.replaceChildren(node('p', 'eyebrow', 'A packaged food'), title, viewer, hint, form, cancel);

  function stop() {
    clearTimeout(timer);
    timer = null;
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
  }
  function finish(code, format = null) {
    if (done) return;
    done = true;
    stop();
    navigator.vibrate?.(60);
    dialog.close();
    onCode(code, format);
  }
  const hidden = () => { if (document.hidden) dialog.close(); };
  document.addEventListener('visibilitychange', hidden);
  function noCamera() {
    stop();
    viewer.hidden = true;
    hint.textContent = NO_CAMERA;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const code = input.value.replace(/\s/g, '');
    if (!codeOk(code)) { note.textContent = BAD_NUMBER; input.focus(); return; }
    finish(code);
  });
  dialog.addEventListener('close', () => {
    done = true;
    stop();
    document.removeEventListener('visibilitychange', hidden);
  }, { once: true });

  openDialog('barcode-dialog', opener);
  start();

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) { noCamera(); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch { noCamera(); return; }
    // The sheet may have closed while the browser asked for the camera.
    if (done) { stop(); return; }
    video.srcObject = stream;
    let detector;
    try {
      await video.play();
      detector = await makeDetector();
    } catch { noCamera(); return; }
    let previous = null;
    const tick = async () => {
      if (done || !stream) return;
      try {
        const [found] = await detector.detect(video);
        const code = found?.rawValue?.replace(/\s/g, '');
        // The same valid value twice in a row: a misread rarely repeats.
        if (code && codeOk(code) && code === previous) { finish(code, FORMATS.includes(found.format) ? found.format : null); return; }
        previous = code ?? null;
      } catch { /* a frame that isn't ready yet */ }
      if (!done) timer = setTimeout(tick, EVERY_MS);
    };
    tick();
  }
}
