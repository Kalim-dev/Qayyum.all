import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

document.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const control = target.closest('button, [role="button"], .crystal-btn');
  if (!control) return;
  if ((control as HTMLButtonElement).disabled) return;
  if (control.getAttribute('aria-disabled') === 'true') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const pop = document.createElement('span');
  pop.className = 'balloon-pop';
  pop.style.left = `${event.clientX}px`;
  pop.style.top = `${event.clientY}px`;
  document.body.appendChild(pop);
  const cleanup = () => pop.remove();
  pop.addEventListener('animationend', cleanup, { once: true });
  window.setTimeout(cleanup, 900);
});

createRoot(document.getElementById('root')!).render(<App />);
