/** Settings: effects and comfort, sound, game numbers, quest templates, TODO placeholders, data and vault. */
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import type { Settings as SettingsT, Status, StatCode } from '../api/types';
import { STAT_CODES } from '../api/types';
import { applyFx, resolveTier } from '../fx/fx';
import { setSoundEnabled } from '../sound/synth';
import { refresh, replaceStatus, toast } from '../state/store';
import { SystemWindow } from '../ui/kit';

interface FullSettings extends SettingsT { vault_default: string; vault_effective: string; data_dir: string }
interface ConfigRow { key: string; default: unknown; value: unknown; overridden: boolean }
interface Template { id: string; kind: string; title: string; flavour: string; xp: number; crystals: number; stat: StatCode | null; active: boolean; modified_fields: string[] }
interface Todo { kind: string; id: string; label: string; fields: string[]; row: Record<string, unknown> }
interface Backup { file: string; bytes: number }

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.');

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <SystemWindow id={id} title={title}>{children}</SystemWindow>;
}

function Display({ s, onChange }: { s: FullSettings; onChange: (p: Partial<SettingsT>) => void }) {
  const tiers: Array<SettingsT['effects']> = ['auto', 'full', 'lite', 'minimal'];
  return (
    <Section id="display" title="DISPLAY & SOUND">
      <fieldset className="mb-4">
        <legend className="mb-2 font-px text-px-s text-text-2">Effects</legend>
        <div className="flex flex-wrap gap-2">
          {tiers.map((t) => (
            <button key={t} type="button" aria-pressed={s.effects === t} onClick={() => onChange({ effects: t })} className={`btn ${s.effects === t ? 'btn-primary' : ''}`}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <p className="mt-2 font-mono text-xs text-text-2">Auto picks Lite on the iPhone 6s and Minimal when the device asks for reduced motion.</p>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={s.comfort} onClick={() => onChange({ comfort: !s.comfort })} className={`btn ${s.comfort ? 'btn-primary' : ''}`}>
          Comfort mode: {s.comfort ? 'on' : 'off'}
        </button>
        <button type="button" aria-pressed={s.sound} onClick={() => onChange({ sound: !s.sound })} className={`btn ${s.sound ? 'btn-primary' : ''}`}>
          Sound: {s.sound ? 'on' : 'off'}
        </button>
      </div>
      <p className="mt-2 font-mono text-xs text-text-2">Comfort lowers glow and brightness for night use.</p>
    </Section>
  );
}

function ConfigEditor() {
  const [rows, setRows] = useState<ConfigRow[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => { void api<ConfigRow[]>('/api/config').then(setRows); }, []);
  const save = async (key: string) => {
    const raw = draft[key];
    if (raw === undefined) return;
    let value: unknown = raw;
    if (raw === 'true' || raw === 'false') value = raw === 'true';
    else if (raw.trim() !== '' && !Number.isNaN(Number(raw))) value = Number(raw);
    try {
      setRows(await api<ConfigRow[]>('/api/config', { method: 'PUT', json: { key, value } }));
      setDraft((d) => { const n = { ...d }; delete n[key]; return n; });
      toast(`[ SYSTEM ] ${key} updated.`);
      await refresh();
    } catch (e) { toast(`[ SYSTEM ] ${errMsg(e)}`, 'warn'); }
  };
  const reset = async (key: string) => {
    setRows(await api<ConfigRow[]>(`/api/config/${encodeURIComponent(key)}`, { method: 'DELETE' }));
    await refresh();
  };
  return (
    <Section id="config" title="GAME NUMBERS">
      <p className="mb-3 font-mono text-xs text-text-2">Changes apply immediately. Past XP is recalculated from the ledger.</p>
      <ul className="flex max-h-[28rem] flex-col gap-1 overflow-y-auto">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-2 border-b border-line py-1">
            <label htmlFor={`cfg-${r.key}`} className="min-w-[14rem] flex-1 font-mono text-sm text-text">{r.key}</label>
            <input id={`cfg-${r.key}`} className="field w-28 py-1" value={draft[r.key] ?? String(r.value)}
              onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && void save(r.key)} />
            {draft[r.key] !== undefined && <button type="button" className="btn" onClick={() => void save(r.key)}>Save</button>}
            {r.overridden && <button type="button" className="btn" onClick={() => void reset(r.key)} title={`Default: ${String(r.default)}`}>Reset</button>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function TemplateEditor() {
  const [rows, setRows] = useState<Template[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Template>>({});
  const load = () => api<Template[]>('/api/content/templates').then(setRows);
  useEffect(() => { void load(); }, []);
  const save = async (t: Template) => {
    try {
      await api(`/api/content/template/${encodeURIComponent(t.id)}`, { method: 'PATCH', json: { fields: draft } });
      toast(`[ SYSTEM ] ${draft.title ?? t.title} saved.`);
      setOpen(null);
      setDraft({});
      await load();
      await refresh();
    } catch (e) { toast(`[ SYSTEM ] ${errMsg(e)}`, 'warn'); }
  };
  return (
    <Section id="templates" title="QUEST TEMPLATES">
      <ul className="flex flex-col gap-1">
        {rows.map((t) => (
          <li key={t.id} className="tile">
            <button type="button" className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left" aria-expanded={open === t.id}
              onClick={() => { setOpen(open === t.id ? null : t.id); setDraft({}); }}>
              <span className="w-16 flex-none font-mono text-xs text-text-2">{t.kind}</span>
              <span className={`flex-1 font-px text-px-s ${t.active ? 'text-text' : 'text-muted line-through'}`}>{t.title}</span>
              <span className="font-px num text-px-s text-xp">+{t.xp}</span>
            </button>
            {open === t.id && (
              <form className="grid gap-2 border-t border-line p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(t); }}>
                <label className="flex flex-col gap-1 sm:col-span-2"><span className="font-mono text-xs text-text-2">Title</span>
                  <input className="field" defaultValue={t.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} /></label>
                <label className="flex flex-col gap-1 sm:col-span-2"><span className="font-mono text-xs text-text-2">Flavour</span>
                  <input className="field" defaultValue={t.flavour} onChange={(e) => setDraft((d) => ({ ...d, flavour: e.target.value }))} /></label>
                <label className="flex flex-col gap-1"><span className="font-mono text-xs text-text-2">XP</span>
                  <input className="field" type="number" min={0} defaultValue={t.xp} onChange={(e) => setDraft((d) => ({ ...d, xp: Math.max(0, Math.round(Number(e.target.value))) }))} /></label>
                <label className="flex flex-col gap-1"><span className="font-mono text-xs text-text-2">Crystals</span>
                  <input className="field" type="number" min={0} defaultValue={t.crystals} onChange={(e) => setDraft((d) => ({ ...d, crystals: Math.max(0, Math.round(Number(e.target.value))) }))} /></label>
                <label className="flex flex-col gap-1"><span className="font-mono text-xs text-text-2">Stat</span>
                  <select className="field" defaultValue={t.stat ?? ''} onChange={(e) => setDraft((d) => ({ ...d, stat: (e.target.value || null) as StatCode | null }))}>
                    {STAT_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select></label>
                <label className="flex items-center gap-2 self-end"><input type="checkbox" className="h-5 w-5" defaultChecked={t.active} onChange={(e) => setDraft((d) => ({ ...d, active: e.target.checked }))} />
                  <span className="font-mono text-sm text-text">Active</span></label>
                <div className="sm:col-span-2"><button className="btn btn-primary" type="submit">Save</button></div>
              </form>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Todos() {
  const [rows, setRows] = useState<Todo[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const load = () => api<Todo[]>('/api/content/todos').then(setRows);
  useEffect(() => { void load(); }, []);
  const save = async (t: Todo) => {
    const field = t.fields.includes('value') ? 'value' : t.fields.includes('date') ? 'date' : t.fields[0];
    const raw = draft[`${t.kind}:${t.id}`] ?? '';
    const value = ['xp', 'crystals', 'price'].includes(field) ? Number(raw) : field === 'value' && raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
    try {
      await api(`/api/content/${t.kind}/${encodeURIComponent(t.id)}`, { method: 'PATCH', json: { fields: { [field]: value } } });
      toast('[ SYSTEM ] Saved.');
      await load();
      await refresh();
    } catch (e) { toast(`[ SYSTEM ] ${errMsg(e)}`, 'warn'); }
  };
  return (
    <Section id="todos" title="TODO PLACEHOLDERS">
      {rows.length === 0 ? <p className="font-mono text-sm text-text-2">Nothing missing.</p> : (
        <ul className="flex flex-col gap-2">
          {rows.map((t) => (
            <li key={`${t.kind}:${t.id}`} className="flex flex-wrap items-center gap-2">
              <label htmlFor={`todo-${t.id}`} className="todo-chip min-w-[12rem] flex-1 px-2 py-1 font-mono text-sm">TODO · {t.kind} · {t.label}</label>
              <input id={`todo-${t.id}`} className="field w-48 py-1" placeholder="Value"
                onChange={(e) => setDraft((d) => ({ ...d, [`${t.kind}:${t.id}`]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && void save(t)} />
              <button type="button" className="btn" onClick={() => void save(t)}>Set</button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function DataPanel({ s, onSettings }: { s: FullSettings; onSettings: (p: Partial<SettingsT>) => void }) {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [confirm, setConfirm] = useState('');
  const [vaultPath, setVaultPath] = useState(s.vault_export_dir ?? '');
  const [busy, setBusy] = useState(false);
  const load = () => api<Backup[]>('/api/data/backups').then(setBackups);
  useEffect(() => { void load(); }, []);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast(`[ SYSTEM ] ${errMsg(e)}`, 'warn'); } finally { setBusy(false); }
  };
  const importFile = (f: File) => run(async () => {
    const fd = new FormData();
    fd.append('file', f);
    await api('/api/data/import', { method: 'POST', body: fd });
    toast('[ SYSTEM ] Import complete. A backup was taken first.');
    await refresh();
    await load();
  });
  const newGame = () => run(async () => {
    const r = await api<{ status: Status }>('/api/data/new-game', { method: 'POST', json: { confirm } });
    setConfirm('');
    replaceStatus(r.status);
    toast('[ SYSTEM ] New Game started. Your old save is in data/backups and data/archive.');
    await load();
  });
  return (
    <Section id="data" title="DATA & VAULT">
      <div className="flex flex-wrap gap-2">
        <a className="btn inline-flex items-center" href="/api/data/export" download>Export JSON</a>
        <label className="btn inline-flex cursor-pointer items-center">
          Import JSON
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
        </label>
        <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => { await api('/api/data/backup', { method: 'POST' }); toast('[ SYSTEM ] Backup saved.'); await load(); })}>Back up now</button>
      </div>
      <h3 className="mt-4 font-px text-px-s text-text-2">Backups ({backups.length})</h3>
      <ul className="mt-1 max-h-40 overflow-y-auto font-mono text-xs text-text">
        {backups.map((b) => <li key={b.file}>{b.file} · {Math.round(b.bytes / 1024)} KB</li>)}
      </ul>
      <p className="mt-1 font-mono text-xs text-text-2">Restore: stop the server, then run <code>python tasks.py restore FILE</code>.</p>

      <h3 className="mt-5 font-px text-px-s text-text-2">Obsidian vault</h3>
      <p className="font-mono text-xs text-text-2">Writing to: {s.vault_effective}</p>
      <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onSettings({ vault_export_dir: vaultPath }); }}>
        <input className="field min-w-[16rem] flex-1" value={vaultPath} placeholder={s.vault_default} onChange={(e) => setVaultPath(e.target.value)} aria-label="Vault export folder" />
        <button className="btn" type="submit">Save path</button>
      </form>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => {
          const r = await api<{ written: number; unchanged: number }>('/api/vault/export-all', { method: 'POST' });
          toast(`[ SYSTEM ] Vault: ${r.written} written, ${r.unchanged} unchanged.`);
        })}>Export all days</button>
        <a className="btn inline-flex items-center" href="/api/vault/zip" download>Download zip</a>
      </div>

      <h3 className="mt-6 font-px text-px-s text-debuff">New Game</h3>
      <p className="font-body text-sm text-text-2">Takes a backup and a full export, then resets the hero to Level 0. Lore and your edits stay.</p>
      <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void newGame(); }}>
        <input className="field w-56" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type NEW GAME" aria-label="Type NEW GAME to confirm" autoComplete="off" />
        <button className="btn btn-danger" type="submit" disabled={confirm !== 'NEW GAME' || busy}>Start New Game</button>
      </form>
    </Section>
  );
}

export default function SettingsPage() {
  const [s, setS] = useState<FullSettings | null>(null);
  useEffect(() => { void api<FullSettings>('/api/settings').then(setS); }, []);
  const update = async (patch: Partial<SettingsT>) => {
    try {
      const next = await api<FullSettings>('/api/settings', { method: 'PUT', json: patch });
      setS(next);
      applyFx(resolveTier(next.effects), next.comfort);
      setSoundEnabled(next.sound);
      await refresh();
    } catch (e) { toast(`[ SYSTEM ] ${errMsg(e)}`, 'warn'); }
  };
  const rerunIntro = async () => {
    await api('/api/onboarding/reset', { method: 'POST' });
    await refresh();
  };
  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    window.location.assign('/');
  };
  if (!s) return null;
  return (
    <div className="grid gap-3 xl:grid-cols-2 xl:gap-4">
      <div className="flex flex-col gap-3 xl:gap-4">
        <Display s={s} onChange={(p) => void update(p)} />
        <Todos />
        <DataPanel s={s} onSettings={(p) => void update(p)} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => void rerunIntro()}>Run the intro again</button>
          <button type="button" className="btn" onClick={() => void logout()}>Log out</button>
        </div>
      </div>
      <div className="flex flex-col gap-3 xl:gap-4">
        <TemplateEditor />
        <ConfigEditor />
      </div>
    </div>
  );
}
