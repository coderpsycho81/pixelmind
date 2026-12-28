import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles.css';

const missing = [
  ['IndexedDB', 'indexedDB' in window], ['Web Workers', 'Worker' in window], ['createImageBitmap', 'createImageBitmap' in window],
  ['Canvas roundRect', 'roundRect' in CanvasRenderingContext2D.prototype],
].filter(([, supported]) => !supported).map(([name]) => name);

const root = document.getElementById('root')!;
if (missing.length) {
  root.textContent = `PIXELMIND needs a newer browser. This one is missing: ${missing.join(', ')}.`;
  root.style.padding = '2rem';
} else {
  createRoot(root).render(<StrictMode><App /></StrictMode>);
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('./sw.js').catch(() => { /* Offline use is optional, for example on plain http hosts. */ });
  }
}
