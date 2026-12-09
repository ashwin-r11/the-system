/** ?debug=1 overlay (device-compat): viewport, DPR, safe-area insets, effects tier, UA, iOS version, HTTPS,
 * the last 20 errors, and client-only previews of the reward moments (nothing is saved). */
import { useEffect, useReducer, useState } from 'react';
import { iosMajor } from '../fx/fx';
import { previewMoment } from '../state/store';
import { capturedErrors, onErrors } from './debug';

function readInsets(): string {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const out = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map((v) => parseFloat(v) || 0).join(' / ');
  probe.remove();
  return out;
}

function snapshot() {
  const ua = navigator.userAgent;
  const iosFull = /OS (\d+)_(\d+)(?:_(\d+))?/.exec(ua);
  const tier = ['full', 'lite', 'minimal'].find((t) => document.documentElement.classList.contains(`fx-${t}`)) ?? '?';
  return {
    viewport: `${window.innerWidth} × ${window.innerHeight}`,
    screen: `${screen.width} × ${screen.height}`,
    dpr: String(window.devicePixelRatio),
    insets: readInsets(),
    tier: `${tier}${document.documentElement.classList.contains('comfort') ? ' + comfort' : ''}`,
    ios: iosMajor(ua) === null ? '—' : iosFull ? `${iosFull[1]}.${iosFull[2]}${iosFull[3] ? `.${iosFull[3]}` : ''}` : '?',
    https: window.isSecureContext ? 'secure context' : 'plain HTTP',
    standalone: (navigator as unknown as { standalone?: boolean }).standalone || window.matchMedia('(display-mode: standalone)').matches ? 'yes' : 'no',
    pxS: getComputedStyle(document.documentElement).getPropertyValue('--px-s'),
    ua,
  };
}

export default function DebugOverlay() {
  const [open, setOpen] = useState(true);
  const [info, setInfo] = useState(snapshot);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const on = () => setInfo(snapshot());
    window.addEventListener('resize', on);
    const off = onErrors(bump);
    return () => {
      window.removeEventListener('resize', on);
      off();
    };
  }, []);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="fixed left-2 z-[60] border border-warning bg-panel px-2 font-mono text-xs text-warning" style={{ bottom: 'calc(var(--safe-bottom) + 64px)', minHeight: 32 }}>
        debug
      </button>
    );
  }
  const errors = capturedErrors();
  return (
    <aside aria-label="Debug overlay" className="fixed left-2 z-[60] max-h-[60vh] w-[min(360px,calc(100vw-16px))] overflow-y-auto border border-warning bg-well p-2 font-mono text-xs text-text"
      style={{ bottom: 'calc(var(--safe-bottom) + 64px)' }}>
      <div className="mb-1 flex items-center justify-between">
        <strong className="text-warning">DEBUG</strong>
        <button type="button" onClick={() => setOpen(false)} className="px-2 text-text-2" style={{ minHeight: 32 }}>hide</button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2">
        {Object.entries(info).map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-text-2">{k}</dt><dd className="break-all">{v}</dd></div>
        ))}
      </dl>
      <div className="mt-2 flex flex-wrap gap-1">
        <button type="button" className="border border-line px-2" style={{ minHeight: 32 }} onClick={() => previewMoment({ type: 'awakening', from: 0, to: 1, rank: 'E' })}>Preview Awakening</button>
        <button type="button" className="border border-line px-2" style={{ minHeight: 32 }} onClick={() => previewMoment({ type: 'level_up', from: 4, to: 5 })}>Preview level-up</button>
        <button type="button" className="border border-line px-2" style={{ minHeight: 32 }} onClick={() => setInfo(snapshot())}>Refresh</button>
      </div>
      <p className="mt-2 text-text-2">Errors ({errors.length})</p>
      <ol className="text-warning">
        {errors.map((e, i) => <li key={i}>{e.at} {e.message}</li>)}
      </ol>
      <p className="mt-2 text-muted">Previews are client-only. Add ?debug=0 to the URL to turn this off.</p>
    </aside>
  );
}
