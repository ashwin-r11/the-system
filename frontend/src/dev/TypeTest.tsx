/** /dev/type — the font rendering test (STYLE_GUIDE §4.2). Open it on each device and zoom level: every pixel-font
 * row should show hard square pixels with no grey fringes. The table lists what this device computed. */
import { useEffect, useState } from 'react';
import { crispSize, devicePxPerUnit, PX_TOKENS } from '../fx/fx';
import { SystemWindow } from '../ui/kit';

const SAMPLE = 'LEVEL 07 · XP 340/528 · Restoration +40';

export default function TypeTest() {
  const [dpr, setDpr] = useState(window.devicePixelRatio || 1);
  useEffect(() => {
    const on = () => setDpr(window.devicePixelRatio || 1);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <SystemWindow title={`FONT TEST · DPR ${dpr}`} id="type">
        <table className="w-full font-mono text-xs">
          <thead><tr className="text-left text-text-2"><th>token</th><th>k</th><th>device px / font px</th><th>CSS size</th></tr></thead>
          <tbody>
            {Object.entries(PX_TOKENS).map(([name, k]) => (
              <tr key={name}><td>--px-{name}</td><td>{k}</td><td>{devicePxPerUnit(k, dpr)}</td><td>{crispSize(k, dpr).toFixed(2)} px</td></tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-4 flex flex-col gap-3 overflow-x-auto">
          {Object.keys(PX_TOKENS).map((name) => (
            <li key={name}>
              <span className="font-mono text-xs text-text-2">--px-{name}</span>
              <p className="font-px whitespace-nowrap text-phosphor" style={{ fontSize: `var(--px-${name})`, lineHeight: 1.2 }}>{name === 'xxl' ? 'LEVEL UP' : SAMPLE}</p>
            </li>
          ))}
        </ul>
      </SystemWindow>
      <SystemWindow title="BODY FONTS" id="body">
        <p className="font-body text-base text-text">IBM Plex Sans 16: Log every rupee you spend for 30 days.</p>
        <p className="font-body text-sm italic text-text-2">IBM Plex Sans 14 italic: No conquerors. Only guarantees.</p>
        <p className="font-mono text-sm text-text">JetBrains Mono 14: 15:26 &gt; Quest cleared: Restoration. +40 XP</p>
        <p className="font-mono text-xs text-text">JetBrains Mono 12: 254 XP to Level 3 · 0123456789</p>
      </SystemWindow>
    </div>
  );
}
