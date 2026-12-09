export type StatCode = 'STR' | 'AGI' | 'VIT' | 'INT' | 'FOC' | 'CHA';
export const STAT_CODES: StatCode[] = ['STR', 'AGI', 'VIT', 'INT', 'FOC', 'CHA'];

export interface LevelInfo { level: number; xp: number; xp_to_next: number; total: number }

export interface Hero {
  name: string; class: string; title: string; rank: string | null; region: string | null;
  level: number; xp: number; xp_to_next: number; xp_total: number;
  stats: Record<StatCode, LevelInfo>;
  crystals: number; day_number: number; journey_start: string;
  hp: number | null; hp_stale: boolean; hp_max: number;
  mp: number; mp_max: number; deep_work_min: number; mp_target_min: number; sleep_last_h: number | null;
}

export interface Completion { kind: 'check' | 'duration' | 'linked_log' | 'number'; log?: string; op?: string; value?: number; unit?: string }

export interface Quest {
  id: string; template_id: string | null; type: string; title: string; flavour: string;
  stat: StatCode | null; secondary_stat: StatCode | null; xp: number; crystals: number;
  completion: Completion; status: 'open' | 'done'; due_date: string | null; day_ist: string | null;
  needs_input: boolean; region?: string | null; region_state?: string | null;
}

export interface FeedItem { id: string; at: string; text: string; key: string }

export interface ProgressEvent {
  type: 'awakening' | 'level_up' | 'level_down' | 'stat_level_up' | 'title_unlock' | 'daily_all_clear';
  from?: number; to?: number; rank?: string; stat?: StatCode; title?: string; title_id?: string;
}

export interface Settings { effects: 'auto' | 'full' | 'lite' | 'minimal'; comfort: boolean; sound: boolean; vault_export_dir: string | null }

export interface TitleCard { id: string; title: string; unlock: string; unlocked: boolean; day_ist: string | null }

export interface Status {
  now_utc: string; now_ist: string; day_ist: string;
  hero: Hero; quests: Quest[]; dailies_done: number; dailies_total: number;
  streak: number; heatmap: Array<{ day: string; ratio: number | null }>;
  countdowns: Array<{ label: string; date: string; kind: 'since' | 'until'; days: number }>;
  next_event: { block: string; time: string; minutes_until: number; progress: number } | null;
  feed: FeedItem[]; buffs: unknown[];
  collection: { titles: TitleCard[] };
  regions: Array<{ id: string; name: string; subtitle: string; state: string; order: number }>;
  oath: string;
  settings: Settings;
  onboarded: boolean;
  timezone: string;
}

export interface CompletionResponse {
  quest: Quest; xp_awarded: number; multiplier: number; stat: StatCode | null; stat_xp: number; crystals: number;
  drops: unknown[]; events: ProgressEvent[]; hero: Hero; system_messages: string[]; replayed?: boolean;
}

export interface LogResponse {
  log: { id: string; kind: string; value: number; unit: string; tag: string | null };
  completions: CompletionResponse[]; hero: Hero; system_messages: string[];
}

export interface CommandResponse extends Partial<LogResponse>, Partial<Omit<CompletionResponse, 'hero' | 'system_messages'>> {
  ok: boolean; open?: string; error?: string; quest_id?: string; system_messages: string[];
}

export interface JournalEntry {
  day_ist: string; energy: number | null; mood: string; happened: string; felt: string; differently: string;
  wins: string; tomorrow_one: string; free_text: string;
}
