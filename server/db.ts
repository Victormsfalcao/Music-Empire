import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const dbPath = path.resolve(process.cwd(), 'music_empire.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS careers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      current_year INTEGER NOT NULL DEFAULT 2025,
      current_month INTEGER NOT NULL DEFAULT 1,
      cert_gold_streams INTEGER NOT NULL DEFAULT 10000000,
      cert_platinum_streams INTEGER NOT NULL DEFAULT 25000000,
      cert_diamond_streams INTEGER NOT NULL DEFAULT 100000000
    );

    CREATE TABLE IF NOT EXISTS labels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      logo_style TEXT NOT NULL DEFAULT 'vinyl',
      logo_color TEXT NOT NULL DEFAULT '#7C3AED',
      country TEXT NOT NULL,
      city TEXT NOT NULL,
      founded_year INTEGER NOT NULL,
      balance REAL NOT NULL DEFAULT 500000,
      equity REAL NOT NULL DEFAULT 500000,
      reputation INTEGER NOT NULL DEFAULT 20,
      prestige_tier TEXT NOT NULL DEFAULT 'Independente Emergente',
      genres_json TEXT NOT NULL DEFAULT '[]',
      staff_count INTEGER NOT NULL DEFAULT 6,
      studio_level INTEGER NOT NULL DEFAULT 1,
      marketing_dept_level INTEGER NOT NULL DEFAULT 1,
      international_reach INTEGER NOT NULL DEFAULT 15,
      active_distributor TEXT NOT NULL DEFAULT 'IndiStream Digital',
      unlocked_territories_json TEXT NOT NULL DEFAULT '["Mercado Nacional"]',
      partnerships_json TEXT NOT NULL DEFAULT '[]',
      monthly_fixed_cost REAL NOT NULL DEFAULT 12000
    );

    CREATE TABLE IF NOT EXISTS competitor_labels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      country TEXT NOT NULL,
      city TEXT NOT NULL,
      strategy TEXT NOT NULL,
      budget REAL NOT NULL,
      reputation INTEGER NOT NULL,
      prestige INTEGER NOT NULL,
      color TEXT NOT NULL,
      founded_year INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS artists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      stage_name TEXT NOT NULL,
      real_name TEXT NOT NULL DEFAULT '',
      photo_url TEXT NOT NULL DEFAULT '',
      nationality TEXT NOT NULL,
      genres_json TEXT NOT NULL DEFAULT '[]',
      popularity_overall INTEGER NOT NULL DEFAULT 30,
      popularity_national INTEGER NOT NULL DEFAULT 35,
      popularity_international INTEGER NOT NULL DEFAULT 20,
      talent INTEGER NOT NULL DEFAULT 65,
      potential INTEGER NOT NULL DEFAULT 80,
      reputation INTEGER NOT NULL DEFAULT 40,
      fan_engagement INTEGER NOT NULL DEFAULT 50,
      market_value REAL NOT NULL DEFAULT 100000,
      career_earnings REAL NOT NULL DEFAULT 0,
      career_history_json TEXT NOT NULL DEFAULT '[]',
      label_id INTEGER REFERENCES labels(id) ON DELETE SET NULL,
      competitor_label_id INTEGER REFERENCES competitor_labels(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'free_agent',
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      duration_months INTEGER NOT NULL,
      signing_bonus REAL NOT NULL DEFAULT 0,
      monthly_salary REAL NOT NULL DEFAULT 0,
      royalty_split_artist REAL NOT NULL DEFAULT 0.25,
      projects_required INTEGER NOT NULL DEFAULT 1,
      projects_completed INTEGER NOT NULL DEFAULT 0,
      start_year INTEGER NOT NULL,
      start_month INTEGER NOT NULL,
      end_year INTEGER NOT NULL,
      end_month INTEGER NOT NULL,
      months_remaining INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      renewal_requested INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS releases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      main_artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      featured_artists_json TEXT NOT NULL DEFAULT '[]',
      label_id INTEGER REFERENCES labels(id) ON DELETE SET NULL,
      competitor_label_id INTEGER REFERENCES competitor_labels(id) ON DELETE SET NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL,
      track_count INTEGER NOT NULL DEFAULT 1,
      producers_json TEXT NOT NULL DEFAULT '[]',
      release_year INTEGER NOT NULL,
      release_month INTEGER NOT NULL,
      production_budget REAL NOT NULL DEFAULT 0,
      marketing_budget REAL NOT NULL DEFAULT 0,
      distributor TEXT NOT NULL DEFAULT 'IndiStream Digital',
      status TEXT NOT NULL DEFAULT 'planning',
      quality_score INTEGER NOT NULL DEFAULT 60,
      hype_score INTEGER NOT NULL DEFAULT 40,
      total_streams INTEGER NOT NULL DEFAULT 0,
      monthly_streams INTEGER NOT NULL DEFAULT 0,
      digital_sales INTEGER NOT NULL DEFAULT 0,
      total_revenue REAL NOT NULL DEFAULT 0,
      certification TEXT NOT NULL DEFAULT 'Nenhuma'
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      release_id INTEGER NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
      track_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      duration_sec INTEGER NOT NULL DEFAULT 195,
      feat_artist_name TEXT NOT NULL DEFAULT '',
      quality_score INTEGER NOT NULL DEFAULT 60,
      popularity INTEGER NOT NULL DEFAULT 25,
      monthly_streams INTEGER NOT NULL DEFAULT 0,
      total_streams INTEGER NOT NULL DEFAULT 0,
      digital_sales INTEGER NOT NULL DEFAULT 0,
      revenue REAL NOT NULL DEFAULT 0,
      is_single INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS monthly_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      label_balance REAL NOT NULL,
      label_equity REAL NOT NULL,
      revenue REAL NOT NULL,
      expenses REAL NOT NULL,
      profit REAL NOT NULL,
      total_streams INTEGER NOT NULL,
      digital_sales INTEGER NOT NULL,
      contracted_artists INTEGER NOT NULL,
      releases_count INTEGER NOT NULL,
      reputation INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rankings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      chart_name TEXT NOT NULL,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      position INTEGER NOT NULL,
      prev_position INTEGER,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      entity_name TEXT NOT NULL,
      artist_name TEXT NOT NULL,
      label_name TEXT NOT NULL,
      score REAL NOT NULL,
      streams_or_sales INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marketing_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      release_id INTEGER REFERENCES releases(id) ON DELETE SET NULL,
      campaign_type TEXT NOT NULL,
      title TEXT NOT NULL,
      budget REAL NOT NULL,
      duration_months INTEGER NOT NULL,
      months_remaining INTEGER NOT NULL,
      impact_score INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      start_year INTEGER NOT NULL,
      start_month INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS festivals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      organizer_type TEXT NOT NULL DEFAULT 'player',
      organizer_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      logo_color TEXT NOT NULL DEFAULT '#7C3AED',
      location TEXT NOT NULL,
      event_year INTEGER NOT NULL,
      event_month INTEGER NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 2,
      capacity INTEGER NOT NULL DEFAULT 15000,
      stages_count INTEGER NOT NULL DEFAULT 2,
      budget REAL NOT NULL DEFAULT 0,
      ticket_price REAL NOT NULL DEFAULT 120,
      sponsors_json TEXT NOT NULL DEFAULT '[]',
      sponsorship_revenue REAL NOT NULL DEFAULT 0,
      tickets_sold INTEGER NOT NULL DEFAULT 0,
      attendance INTEGER NOT NULL DEFAULT 0,
      merch_food_revenue REAL NOT NULL DEFAULT 0,
      security_infra_cost REAL NOT NULL DEFAULT 0,
      artist_fees_total REAL NOT NULL DEFAULT 0,
      total_revenue REAL NOT NULL DEFAULT 0,
      net_profit REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'planned'
    );

    CREATE TABLE IF NOT EXISTS festival_lineups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      festival_id INTEGER NOT NULL REFERENCES festivals(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      stage_name TEXT NOT NULL,
      slot_order INTEGER NOT NULL DEFAULT 1,
      is_headliner INTEGER NOT NULL DEFAULT 0,
      fee REAL NOT NULL DEFAULT 0,
      performance_time TEXT NOT NULL DEFAULT '21:00'
    );

    CREATE TABLE IF NOT EXISTS tours (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      countries_json TEXT NOT NULL DEFAULT '[]',
      cities_json TEXT NOT NULL DEFAULT '[]',
      start_year INTEGER NOT NULL,
      start_month INTEGER NOT NULL,
      duration_months INTEGER NOT NULL DEFAULT 2,
      total_shows INTEGER NOT NULL DEFAULT 6,
      venue_capacity INTEGER NOT NULL DEFAULT 4000,
      ticket_price REAL NOT NULL DEFAULT 95,
      show_structure TEXT NOT NULL DEFAULT 'Padrão',
      budget REAL NOT NULL DEFAULT 60000,
      tickets_sold INTEGER NOT NULL DEFAULT 0,
      gross_revenue REAL NOT NULL DEFAULT 0,
      net_profit REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'planned'
    );

    CREATE TABLE IF NOT EXISTS tour_shows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      tour_id INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
      city TEXT NOT NULL,
      country TEXT NOT NULL,
      venue_name TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      ticket_price REAL NOT NULL,
      tickets_sold INTEGER NOT NULL DEFAULT 0,
      revenue REAL NOT NULL DEFAULT 0,
      show_month INTEGER NOT NULL,
      show_year INTEGER NOT NULL,
      regional_multiplier REAL NOT NULL DEFAULT 1.0
    );

    CREATE TABLE IF NOT EXISTS awards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      award_year INTEGER NOT NULL,
      ceremony_name TEXT NOT NULL,
      category TEXT NOT NULL,
      winner_entity_id INTEGER NOT NULL,
      winner_name TEXT NOT NULL,
      artist_name TEXT NOT NULL,
      label_name TEXT NOT NULL,
      nominees_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      artist_id INTEGER,
      release_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      headline TEXT NOT NULL,
      summary TEXT NOT NULL,
      category TEXT NOT NULL,
      impact_type TEXT NOT NULL DEFAULT 'neutral',
      related_artist_id INTEGER,
      related_release_id INTEGER
    );

    CREATE TABLE IF NOT EXISTS sync_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
      client_name TEXT NOT NULL,
      media_type TEXT NOT NULL,
      payout REAL NOT NULL,
      popularity_boost INTEGER NOT NULL DEFAULT 2,
      expires_year INTEGER NOT NULL,
      expires_month INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS sublabels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      parent_label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      focus_genre TEXT NOT NULL,
      investment REAL NOT NULL,
      reputation_bonus INTEGER NOT NULL DEFAULT 3,
      created_year INTEGER NOT NULL,
      created_month INTEGER NOT NULL
    );
  `);

  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  };
  safeAlter("ALTER TABLE releases ADD COLUMN launch_strategy TEXT NOT NULL DEFAULT 'Campanha Tradicional'");
  safeAlter("ALTER TABLE releases ADD COLUMN critic_score INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE rankings ADD COLUMN peak_position INTEGER");
  safeAlter("ALTER TABLE rankings ADD COLUMN months_on_chart INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE festival_lineups ADD COLUMN day_number INTEGER NOT NULL DEFAULT 1");
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const total = (year * 12 + (month - 1)) + delta;
  return {
    year: Math.floor(total / 12),
    month: (total % 12) + 1,
  };
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
