import { Link } from 'react-router';
import { Icon, type IconName } from '../ui/Icon';
import { SystemWindow } from '../ui/kit';

const ITEMS: Array<{ to: string; label: string; icon: IconName; note?: string }> = [
  { to: '/settings', label: 'Settings', icon: 'gear', note: 'Effects, sound, game numbers, data' },
  { to: '/dev/type', label: 'Font test', icon: 'pencil', note: 'Pixel font crispness at this DPR' },
  { to: '/?debug=1', label: 'Debug overlay', icon: 'terminal', note: 'Viewport, DPR, iOS version' },
];

export default function MorePage() {
  return (
    <SystemWindow title="MORE" id="more">
      <ul className="flex flex-col gap-2">
        {ITEMS.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="tile flex min-h-[56px] items-center gap-3 px-3">
              <Icon name={i.icon} />
              <span className="flex-1">
                <span className="block font-px text-px-s text-text">{i.label}</span>
                {i.note && <span className="block font-mono text-xs text-text-2">{i.note}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-mono text-xs text-muted">Arsenal, Vault, Guild, Treasury, Shop, Forge and Save Point arrive in later phases.</p>
    </SystemWindow>
  );
}
