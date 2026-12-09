import { paintVillage, W, H } from '../art/village';
import { useStore } from '../state/store';
import { Icon } from '../ui/Icon';
import { PixelCanvas, SystemWindow } from '../ui/kit';

const TRAPS = [
  ['Comfort grinding', 'An easy routine with no pressure can quietly become years. The gate protects you.'],
  ['Side-quest sprawl', 'While in the village, only start a new project if it feeds the main quest.'],
  ['Doing everything at once', 'If a week collapses, keep three things: sleep, work and one learning block.'],
];

export default function MapPage() {
  const s = useStore((st) => st.status);
  if (!s) return null;
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-4">
      <SystemWindow title="WORLD MAP" id="worldmap">
        <div className="border border-line bg-well"><PixelCanvas paint={paintVillage} w={W} h={H} k={6} fill /></div>
        <p className="mt-3 font-mono text-sm text-text-2">[ SYSTEM ] The full map, gates and rank-ups unlock in Phase 2. Fog covers what lies beyond the village.</p>
      </SystemWindow>
      <div className="flex flex-col gap-3 lg:gap-4">
        <SystemWindow title="REGIONS" id="regions">
          <ol className="flex flex-col gap-2">
            {s.regions.map((r) => (
              <li key={r.id} className={`tile flex items-center gap-3 p-2 ${r.state === 'locked' ? 'opacity-60' : ''}`}>
                <Icon name={r.state === 'active' ? 'play' : 'lock'} className={r.state === 'active' ? 'text-phosphor' : 'text-muted'} />
                <div className="min-w-0">
                  <p className="font-px text-px-s text-text">{r.state === 'locked' ? `${r.order}. ${r.name}` : r.name}</p>
                  <p className="font-mono text-xs text-text-2">{r.state === 'locked' ? 'Fogged' : r.subtitle}</p>
                </div>
              </li>
            ))}
          </ol>
        </SystemWindow>
        <SystemWindow title="VILLAGE TRAPS" id="traps">
          <ul className="flex flex-col gap-2">
            {TRAPS.map(([t, d]) => (
              <li key={t}><p className="font-px text-px-s text-warning">{t}</p><p className="font-body text-sm text-text-2">{d}</p></li>
            ))}
          </ul>
        </SystemWindow>
      </div>
    </div>
  );
}
