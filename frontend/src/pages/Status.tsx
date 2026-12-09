/** Status Window (home): laid out like design/mockups/status-window-target.webp, with fresh-start empty states. */
import { useNavigate } from 'react-router';
import { paintVillage, W as VW, H as VH } from '../art/village';
import type { Quest, Status as StatusT } from '../api/types';
import { STAT_CODES } from '../api/types';
import { completeQuest, undoQuest, useStore } from '../state/store';
import { Icon, STAT_ICON } from '../ui/Icon';
import { Bar, Gem, PixelCanvas, RankBadge, Sprite, StatTile, STAT_COLOR, SystemWindow } from '../ui/kit';

function HeroPanel({ s }: { s: StatusT }) {
  const h = s.hero;
  const hpLabel = h.hp === null ? '— / 100' : `${h.hp} / 100`;
  return (
    <section className="sys-window sprite-glow flex gap-3 p-3 lg:gap-5 lg:p-4" style={{ gridArea: 'hero' }} aria-label="Hero">
      <div className="flex-none self-center border border-line bg-well p-1">
        <Sprite />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-px glow truncate text-px-m leading-none text-phosphor sm:text-px-l">{h.name}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 font-mono text-xs leading-snug sm:font-px sm:text-px-s">
              <dt className="text-text-2">Class :</dt><dd className="truncate text-text">{h.class.toUpperCase()}</dd>
              <dt className="text-text-2">Title :</dt><dd className="truncate text-text">{h.title}</dd>
            </dl>
          </div>
          <RankBadge rank={h.rank} size="m" />
        </div>
        <div>
          <div className="flex items-end justify-between gap-2 font-px text-px-s">
            <span className="flex items-end gap-2">
              <span className="text-text-2">Level</span>
              <span className="font-px glow num text-px-l leading-none text-phosphor sm:text-px-xl">{String(h.level).padStart(2, '0')}</span>
            </span>
            <span className="num whitespace-nowrap font-mono text-xs text-text sm:font-px sm:text-px-s">XP {h.xp} / {h.xp_to_next}</span>
          </div>
          <div className="mt-1"><Bar value={h.xp} max={h.xp_to_next} color="var(--xp)" label="Experience" /></div>
          <p className="mt-1 font-mono text-xs text-text-2">
            {h.level === 0 ? `${h.xp_to_next - h.xp} XP to Awakening` : `${h.xp_to_next - h.xp} XP to Level ${h.level + 1}`}
          </p>
        </div>
        <div className="grid grid-cols-[auto_auto_1fr_auto] items-center gap-x-2 gap-y-1.5 font-px text-px-s">
          <Icon name="heart" size={20} className="text-hp" />
          <span className="text-text">HP</span>
          <Bar value={h.hp} max={100} color="var(--hp)" label="HP" stale={h.hp_stale} />
          <span className={`num text-right ${h.hp_stale ? 'text-muted' : 'text-text'}`} title={h.hp_stale ? 'Log sleep to refresh HP' : undefined}>{hpLabel}</span>
          <Icon name="diamond" size={20} className="text-mp" />
          <span className="text-text">MP</span>
          <Bar value={h.mp} max={100} color="var(--mp)" label="MP" />
          <span className="num text-right text-text">{h.mp} / 100</span>
        </div>
        {h.hp_stale && <p className="font-mono text-xs text-text-2">HP needs today&apos;s sleep · tap Restoration</p>}
      </div>
    </section>
  );
}

const LOG_ICON: Record<string, 'bed' | 'clock' | 'notebook'> = { sleep: 'bed', deep_work: 'clock', journal_entry: 'notebook' };

export function QuestRow({ q, compact = false }: { q: Quest; compact?: boolean }) {
  const navigate = useNavigate();
  const floats = useStore((s) => s.floats).filter((f) => f.questId === q.id);
  const done = q.status === 'done';
  const linked = q.completion.kind === 'linked_log' ? q.completion.log : undefined;
  const onTap = () => {
    if (done) return void undoQuest(q);
    if (linked === 'journal_entry') return void navigate('/chronicle');
    void completeQuest(q);
  };
  const label = done ? `Undo ${q.title}` : linked === 'journal_entry' ? `${q.title}: write today's Chronicle` : linked ? `${q.title}: log it` : `Complete ${q.title}`;
  return (
    <li className="relative">
      <button type="button" onClick={onTap} aria-pressed={done} aria-label={label} title={q.flavour}
        className={`flex min-h-[44px] w-full items-center gap-3 px-1 py-1 text-left hover:bg-tile ${done ? 'opacity-70' : ''}`}>
        <span className={`check ${done ? 'check-done' : ''}`} aria-hidden>
          {done && <Icon name="check" size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-px text-px-s ${done ? 'text-text-2' : 'text-text'}`}>{q.title}</span>
          {!compact && <span className="block truncate font-body text-sm text-text-2">{q.flavour}</span>}
        </span>
        {linked && !done && <Icon name={LOG_ICON[linked] ?? 'clock'} size={18} className="text-text-2" />}
        <span className="flex-none font-px num text-px-s" style={{ color: q.stat ? STAT_COLOR[q.stat] : undefined }}>+{q.xp} XP</span>
      </button>
      {floats.map((f) => (
        <span key={f.id} className="anim-float pointer-events-none absolute right-2 top-0 font-px text-px-s text-xp glow" aria-hidden>{f.text}</span>
      ))}
    </li>
  );
}

function DailyPanel({ s }: { s: StatusT }) {
  const quests = [...s.quests].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'));
  return (
    <SystemWindow id="daily" title="DAILY QUESTS" className="[grid-area:daily]" right={<span className="font-px num text-px-s text-text-2">{s.dailies_done}/{s.dailies_total}</span>}>
      {quests.length === 0 ? (
        <p className="font-mono text-sm text-text-2">No dailies today.</p>
      ) : (
        <ul className="flex flex-col">{quests.map((q) => <QuestRow key={q.id} q={q} compact />)}</ul>
      )}
    </SystemWindow>
  );
}

function StatsStrip({ s }: { s: StatusT }) {
  return (
    <section className="grid grid-cols-3 gap-2 lg:gap-3 3xl:grid-cols-6" style={{ gridArea: 'stats' }} aria-label="Stats">
      {STAT_CODES.map((c) => {
        const st = s.hero.stats[c];
        return <StatTile key={c} code={c} level={st.level} xp={st.xp} xpToNext={st.xp_to_next} />;
      })}
    </section>
  );
}

function timeOf(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}

function tint(text: string) {
  const body = text.replace(/^\[ SYSTEM \]\s*/, '');
  const parts = body.split(/(\+\d+ XP|Rank [A-S]\b|Lv \d+|Awakening)/g);
  return parts.map((p, i) =>
    /^\+\d+ XP$/.test(p) ? <span key={i} className="text-xp">{p}</span>
      : /^(Rank [A-S]|Awakening)$/.test(p) ? <span key={i} className="text-gold">{p}</span>
        : /^Lv \d+$/.test(p) ? <span key={i} className="text-phosphor">{p}</span> : <span key={i}>{p}</span>);
}

function FeedPanel({ s }: { s: StatusT }) {
  return (
    <SystemWindow id="feed" title="SYSTEM FEED" className="[grid-area:feed]">
      <ol className="flex max-h-72 flex-col gap-1.5 overflow-y-auto font-mono text-sm" aria-live="polite">
        {s.feed.length === 0 && <li className="text-text-2">[ SYSTEM ] Waiting for your first action.</li>}
        {s.feed.slice(0, 12).map((f) => (
          <li key={f.id} className="flex gap-2 text-text">
            <span className="num flex-none text-text-2">{timeOf(f.at, s.timezone)}</span>
            <span className="text-text-2" aria-hidden>&gt;</span>
            <span className="min-w-0">{tint(f.text)}</span>
          </li>
        ))}
      </ol>
    </SystemWindow>
  );
}

function StreakPanel({ s }: { s: StatusT }) {
  return (
    <SystemWindow id="streak" title="STREAK" className="[grid-area:streak]">
      <div className="flex items-center gap-4">
        <div className="grid flex-1 grid-cols-7 gap-1" role="img" aria-label={`Last 28 days of daily quests; current streak ${s.streak} days`}>
          {s.heatmap.map((d) => (
            <span key={d.day} className="aspect-square" title={`${d.day}: ${d.ratio === null ? 'no dailies' : `${Math.round(d.ratio * 100)}%`}`}
              style={{ background: d.ratio === null ? 'var(--well)' : d.ratio >= 0.7 ? 'var(--xp)' : d.ratio > 0 ? 'var(--line)' : 'var(--tile)' }} />
          ))}
        </div>
        <div className="flex flex-none flex-col items-center">
          <Icon name="fire" size={24} className={s.streak ? 'text-warning' : 'text-muted'} />
          <span className="font-px num text-px-l leading-none text-phosphor">{s.streak}</span>
          <span className="font-px text-px-s text-text-2">Day Streak</span>
        </div>
      </div>
      <p className="mt-2 font-mono text-xs text-text-2">A day counts at 70% of dailies.</p>
    </SystemWindow>
  );
}

function BuffsPanel() {
  return (
    <SystemWindow id="buffs" title="ACTIVE BUFFS" className="[grid-area:buffs]">
      <p className="font-mono text-sm text-text-2">No active effects.</p>
      <p className="mt-1 font-mono text-xs text-muted">Buffs and debuffs arrive in Phase 2.</p>
    </SystemWindow>
  );
}

function fmtMinutes(m: number): string {
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}

function NextEventPanel({ s }: { s: StatusT }) {
  const n = s.next_event;
  return (
    <SystemWindow id="next" title="NEXT EVENT" className="[grid-area:next]">
      {n ? (
        <div className="flex items-start gap-3">
          <Icon name={/sleep/i.test(n.block) ? 'moon' : 'clock'} size={28} className="text-phosphor" />
          <div className="min-w-0 flex-1">
            <p className="font-px text-px-s text-text">{n.block}</p>
            <p className="font-px num text-px-s text-text-2">at {n.time} · in {fmtMinutes(n.minutes_until)}</p>
            <div className="mt-2"><Bar value={n.progress * 100} max={100} color="var(--xp)" label="Time until next block" /></div>
          </div>
        </div>
      ) : (
        <p className="font-mono text-sm text-text-2">Nothing scheduled for the rest of today. Rest well.</p>
      )}
      <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-2 font-px text-px-s">
        {s.countdowns.map((c) => (
          <li key={c.label} className="flex justify-between gap-2">
            <span className="truncate text-text-2">{c.label}</span>
            <span className="num flex-none text-text">{c.kind === 'since' ? `day ${c.days}` : `${c.days}d`}</span>
          </li>
        ))}
      </ul>
    </SystemWindow>
  );
}

function MapPanel({ s }: { s: StatusT }) {
  const navigate = useNavigate();
  return (
    <SystemWindow id="map" title="WORLD MAP" className="[grid-area:map]">
      <button type="button" onClick={() => navigate('/map')} className="block w-full border border-line bg-well" aria-label="Open the world map">
        <PixelCanvas paint={paintVillage} w={VW} h={VH} k={3} fill />
      </button>
      <ol className="mt-2 flex flex-col gap-0.5 font-px text-px-s">
        {s.regions.map((r) => (
          <li key={r.id} className={`flex items-center gap-2 ${r.state === 'active' ? 'text-phosphor' : 'text-muted'}`}>
            <Icon name={r.state === 'active' ? 'play' : 'lock'} size={16} />
            <span className="truncate">{r.state === 'locked' ? '???' : r.name}</span>
          </li>
        ))}
      </ol>
    </SystemWindow>
  );
}

const RARITIES: Array<[string, string]> = [['Common', 'var(--rarity-common)'], ['Rare', 'var(--rarity-rare)'], ['Epic', 'var(--rarity-epic)'], ['Legendary', 'var(--rarity-legendary)']];

function RewardsPanel({ s }: { s: StatusT }) {
  const unlocked = s.collection.titles.filter((t) => t.unlocked);
  const slots = Math.max(0, 3 - unlocked.length);
  return (
    <SystemWindow id="rewards" title="REWARDS & COLLECTIONS" className="[grid-area:rewards]">
      <div className="flex flex-col gap-4 sm:flex-row">
        <ul className="flex flex-row flex-wrap gap-x-4 gap-y-2 sm:w-40 sm:flex-col" aria-label="Rarity tiers">
          {RARITIES.map(([n, c]) => (
            <li key={n} className="flex items-center gap-2 font-px text-px-s text-text"><Gem color={c} />{n}</li>
          ))}
        </ul>
        <ul className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-3">
          {unlocked.slice(-6).reverse().map((t) => (
            <li key={t.id} className="dither-card flex flex-col items-center gap-2 px-3 py-3 text-center" style={{ borderColor: 'var(--rarity-legendary)' }}>
              <span className="rivet left-1 top-1" /><span className="rivet right-1 top-1" /><span className="rivet bottom-1 left-1" /><span className="rivet bottom-1 right-1" />
              <span className="font-px text-px-s" style={{ color: 'var(--ink-legendary)' }}>◆ TITLE ◆</span>
              <Icon name="crown" size={48} className="text-ink" />
              <span className="font-px text-px-s leading-tight">{t.title}</span>
              <span className="font-body text-xs" style={{ color: 'var(--ink-common)' }}>{t.unlock}</span>
            </li>
          ))}
          {Array.from({ length: slots }).map((_, i) => (
            <li key={`slot-${i}`} className="slot-empty grid min-h-[160px] place-items-center p-3 text-center font-mono text-xs text-muted">
              Empty slot
            </li>
          ))}
        </ul>
      </div>
    </SystemWindow>
  );
}

function CollectionPanel({ s }: { s: StatusT }) {
  const total = s.collection.titles.length;
  const got = s.collection.titles.filter((t) => t.unlocked).length;
  const pct = total ? Math.round((got / total) * 100) : 0;
  return (
    <SystemWindow id="collect" title="COLLECTION PROGRESS" className="[grid-area:collect]">
      <div className="flex items-center gap-3">
        <div className="flex-1"><Bar value={pct} max={100} color="var(--xp)" label="Collection progress" /></div>
        <span className="font-px num text-px-s text-text">{pct}%</span>
      </div>
      <p className="mt-1 font-mono text-xs text-text-2">Titles {got}/{total}</p>
      <blockquote className="mt-4 text-center font-px text-px-s text-text">“{s.oath.replace('[ SYSTEM ] ', '')}”</blockquote>
    </SystemWindow>
  );
}

export default function StatusPage() {
  const s = useStore((st) => st.status);
  if (!s) return null;
  return (
    <div className="status-grid">
      <HeroPanel s={s} />
      <DailyPanel s={s} />
      <StatsStrip s={s} />
      <NextEventPanel s={s} />
      <StreakPanel s={s} />
      <BuffsPanel />
      <FeedPanel s={s} />
      <MapPanel s={s} />
      <RewardsPanel s={s} />
      <CollectionPanel s={s} />
    </div>
  );
}

export { STAT_ICON };
