import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  LEGACY_COMPETITOR_TO_REAL_KEY,
  LEGACY_FICTIONAL_ARTIST_NAMES,
  REAL_LABELS_CATALOG,
} from './realLabelsData.ts';
import { computeArtistPopularityProfile } from './valuation.ts';

const dbPath = path.resolve(process.cwd(), 'music_empire.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function createDatabaseBackup(reason = 'market_reform'): string | null {
  if (!fs.existsSync(dbPath)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.resolve(process.cwd(), `music_empire.db.bak-${reason}-${stamp}`);
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // ignore checkpoint errors
  }
  fs.copyFileSync(dbPath, backupPath);
  return backupPath;
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_migrations (
      key TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now')),
      backup_path TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS careers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      current_year INTEGER NOT NULL DEFAULT 2025,
      current_month INTEGER NOT NULL DEFAULT 1,
      cert_gold_streams INTEGER NOT NULL DEFAULT 10000000,
      cert_platinum_streams INTEGER NOT NULL DEFAULT 25000000,
      cert_diamond_streams INTEGER NOT NULL DEFAULT 100000000,
      difficulty TEXT NOT NULL DEFAULT 'normal',
      last_processed_ym INTEGER NOT NULL DEFAULT 0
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
      monthly_fixed_cost REAL NOT NULL DEFAULT 12000,
      size_tier INTEGER NOT NULL DEFAULT 1,
      has_own_distributor INTEGER NOT NULL DEFAULT 0,
      has_agency_division INTEGER NOT NULL DEFAULT 0,
      acquired_labels_json TEXT NOT NULL DEFAULT '[]',
      history_json TEXT NOT NULL DEFAULT '[]'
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
      founded_year INTEGER NOT NULL,
      size_tier INTEGER NOT NULL DEFAULT 3,
      focus_genres_json TEXT NOT NULL DEFAULT '["Pop"]',
      total_revenue REAL NOT NULL DEFAULT 0,
      is_acquired INTEGER NOT NULL DEFAULT 0,
      label_key TEXT NOT NULL DEFAULT '',
      corporate_group TEXT NOT NULL DEFAULT '',
      parent_label_id INTEGER,
      parent_label_name TEXT NOT NULL DEFAULT '',
      label_type TEXT NOT NULL DEFAULT 'major',
      logo_url TEXT NOT NULL DEFAULT '',
      website_url TEXT NOT NULL DEFAULT '',
      market_share REAL,
      catalog_info TEXT NOT NULL DEFAULT '',
      history_json TEXT NOT NULL DEFAULT '[]',
      is_real_label INTEGER NOT NULL DEFAULT 1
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
      is_custom INTEGER NOT NULL DEFAULT 0,
      bio TEXT NOT NULL DEFAULT '',
      artist_type TEXT NOT NULL DEFAULT 'Solo',
      discography_synced_at TEXT NOT NULL DEFAULT '',
      source_attribution TEXT NOT NULL DEFAULT '',
      is_real INTEGER NOT NULL DEFAULT 1,
      satisfaction INTEGER NOT NULL DEFAULT 75,
      relationship_score INTEGER NOT NULL DEFAULT 72,
      cultural_relevance INTEGER NOT NULL DEFAULT 55,
      commercial_potential INTEGER NOT NULL DEFAULT 75,
      hiatus_months INTEGER NOT NULL DEFAULT 0,
      genre_influence_json TEXT NOT NULL DEFAULT '{}',
      raise_requested INTEGER NOT NULL DEFAULT 0,
      contract_status_type TEXT NOT NULL DEFAULT 'unknown',
      current_imprint TEXT NOT NULL DEFAULT '',
      contract_months_remaining INTEGER NOT NULL DEFAULT 0,
      switch_interest INTEGER NOT NULL DEFAULT 50,
      negotiation_status TEXT NOT NULL DEFAULT 'idle',
      chart_rank INTEGER,
      source_updated_at TEXT NOT NULL DEFAULT '',
      label_history_json TEXT NOT NULL DEFAULT '[]',
      popularity_global INTEGER NOT NULL DEFAULT 25,
      popularity_regional INTEGER NOT NULL DEFAULT 30,
      popularity_recent INTEGER NOT NULL DEFAULT 30,
      popularity_historical INTEGER NOT NULL DEFAULT 30,
      public_recognition INTEGER NOT NULL DEFAULT 30,
      commercial_relevance INTEGER NOT NULL DEFAULT 30,
      catalog_strength INTEGER NOT NULL DEFAULT 30,
      trend_score INTEGER NOT NULL DEFAULT 45,
      trend_reason TEXT NOT NULL DEFAULT '',
      market_tier TEXT NOT NULL DEFAULT 'Artista Independente em Desenvolvimento',
      estimated_data_notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      duration_months INTEGER NOT NULL,
      signing_bonus REAL NOT NULL DEFAULT 0,
      advance_amount REAL NOT NULL DEFAULT 0,
      monthly_salary REAL NOT NULL DEFAULT 0,
      royalty_split_artist REAL NOT NULL DEFAULT 0.25,
      projects_required INTEGER NOT NULL DEFAULT 1,
      projects_completed INTEGER NOT NULL DEFAULT 0,
      exclusivity INTEGER NOT NULL DEFAULT 1,
      start_year INTEGER NOT NULL,
      start_month INTEGER NOT NULL,
      end_year INTEGER NOT NULL,
      end_month INTEGER NOT NULL,
      months_remaining INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      renewal_requested INTEGER NOT NULL DEFAULT 0,
      contract_type TEXT NOT NULL DEFAULT 'exclusive',
      master_rights_pct INTEGER NOT NULL DEFAULT 80,
      distribution_rights TEXT NOT NULL DEFAULT 'Exclusiva Global',
      termination_penalty REAL NOT NULL DEFAULT 0,
      auto_renew INTEGER NOT NULL DEFAULT 0,
      marketing_commitment REAL NOT NULL DEFAULT 0,
      production_commitment REAL NOT NULL DEFAULT 0,
      creative_freedom INTEGER NOT NULL DEFAULT 65,
      currency TEXT NOT NULL DEFAULT 'USD'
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
      launch_strategy TEXT NOT NULL DEFAULT 'Campanha Tradicional',
      quality_score INTEGER NOT NULL DEFAULT 60,
      critic_score INTEGER NOT NULL DEFAULT 0,
      hype_score INTEGER NOT NULL DEFAULT 40,
      total_streams INTEGER NOT NULL DEFAULT 0,
      monthly_streams INTEGER NOT NULL DEFAULT 0,
      digital_sales INTEGER NOT NULL DEFAULT 0,
      total_revenue REAL NOT NULL DEFAULT 0,
      certification TEXT NOT NULL DEFAULT 'Nenhuma',
      concept TEXT NOT NULL DEFAULT '',
      songwriters_json TEXT NOT NULL DEFAULT '[]',
      visual_identity TEXT NOT NULL DEFAULT 'Minimalista Contemporâneo',
      review_summary TEXT NOT NULL DEFAULT '',
      collab_terms_json TEXT NOT NULL DEFAULT '{}',
      country_certifications_json TEXT NOT NULL DEFAULT '{}',
      is_simulated INTEGER NOT NULL DEFAULT 1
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
      peak_position INTEGER,
      months_on_chart INTEGER NOT NULL DEFAULT 1,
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
      start_month INTEGER NOT NULL,
      channel_category TEXT NOT NULL DEFAULT 'marketing',
      target_region TEXT NOT NULL DEFAULT 'Nacional'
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
      day_number INTEGER NOT NULL DEFAULT 1,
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
      status TEXT NOT NULL DEFAULT 'planned',
      event_type TEXT NOT NULL DEFAULT 'national_tour',
      setlist_json TEXT NOT NULL DEFAULT '[]'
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

    CREATE TABLE IF NOT EXISTS artist_external_ids (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      external_id TEXT NOT NULL,
      external_url TEXT NOT NULL DEFAULT '',
      UNIQUE(career_id, provider, external_id),
      UNIQUE(artist_id, provider)
    );

    CREATE TABLE IF NOT EXISTS artist_genres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      genre TEXT NOT NULL,
      UNIQUE(artist_id, genre)
    );

    CREATE TABLE IF NOT EXISTS historical_releases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      release_type TEXT NOT NULL DEFAULT 'album',
      release_date TEXT NOT NULL DEFAULT '',
      cover_url TEXT NOT NULL DEFAULT '',
      track_count INTEGER NOT NULL DEFAULT 0,
      label_name TEXT NOT NULL DEFAULT '',
      external_provider TEXT NOT NULL DEFAULT '',
      external_id TEXT NOT NULL DEFAULT '',
      external_url TEXT NOT NULL DEFAULT '',
      musicbrainz_rg_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(artist_id, external_provider, external_id)
    );

    CREATE TABLE IF NOT EXISTS historical_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      historical_release_id INTEGER NOT NULL REFERENCES historical_releases(id) ON DELETE CASCADE,
      disc_number INTEGER NOT NULL DEFAULT 1,
      track_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      duration_sec INTEGER,
      external_id TEXT NOT NULL DEFAULT '',
      external_url TEXT NOT NULL DEFAULT '',
      UNIQUE(historical_release_id, disc_number, track_number, title)
    );

    CREATE TABLE IF NOT EXISTS track_artists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      historical_track_id INTEGER NOT NULL REFERENCES historical_tracks(id) ON DELETE CASCADE,
      artist_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'featured',
      external_id TEXT NOT NULL DEFAULT '',
      UNIQUE(historical_track_id, artist_name, role)
    );

    CREATE TABLE IF NOT EXISTS track_producers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      historical_track_id INTEGER NOT NULL REFERENCES historical_tracks(id) ON DELETE CASCADE,
      producer_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Produtor',
      UNIQUE(historical_track_id, producer_name, role)
    );

    CREATE TABLE IF NOT EXISTS artist_career_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      total_simulated_streams INTEGER NOT NULL DEFAULT 0,
      total_simulated_sales INTEGER NOT NULL DEFAULT 0,
      total_simulated_revenue REAL NOT NULL DEFAULT 0,
      peak_chart_position INTEGER,
      awards_count INTEGER NOT NULL DEFAULT 0,
      popularity_history_json TEXT NOT NULL DEFAULT '[]',
      updated_year INTEGER NOT NULL DEFAULT 2025,
      updated_month INTEGER NOT NULL DEFAULT 1,
      UNIQUE(career_id, artist_id)
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT NOT NULL,
      experience INTEGER NOT NULL DEFAULT 3,
      skill_level INTEGER NOT NULL DEFAULT 65,
      efficiency REAL NOT NULL DEFAULT 1.15,
      monthly_salary REAL NOT NULL DEFAULT 5500,
      history_json TEXT NOT NULL DEFAULT '[]',
      hired_year INTEGER NOT NULL,
      hired_month INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      trend_type TEXT NOT NULL,
      target_genre TEXT NOT NULL DEFAULT '',
      related_artist_id INTEGER,
      related_release_id INTEGER,
      region TEXT NOT NULL DEFAULT 'Global',
      intensity INTEGER NOT NULL DEFAULT 40,
      duration_months INTEGER NOT NULL DEFAULT 3,
      months_remaining INTEGER NOT NULL DEFAULT 3,
      start_year INTEGER NOT NULL,
      start_month INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      playlist_type TEXT NOT NULL,
      genre TEXT NOT NULL DEFAULT 'Pop',
      followers INTEGER NOT NULL DEFAULT 250000,
      min_popularity INTEGER NOT NULL DEFAULT 35,
      entries_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS rivalries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_a_id INTEGER NOT NULL,
      entity_b_id INTEGER NOT NULL,
      entity_a_name TEXT NOT NULL,
      entity_b_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      intensity INTEGER NOT NULL DEFAULT 50,
      started_year INTEGER NOT NULL,
      started_month INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS crises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      severity INTEGER NOT NULL DEFAULT 45,
      reputation_impact INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_choice TEXT NOT NULL DEFAULT '',
      year INTEGER NOT NULL,
      month INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS music_catalogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      owner_type TEXT NOT NULL DEFAULT 'competitor',
      owner_id INTEGER NOT NULL DEFAULT 0,
      owner_name TEXT NOT NULL,
      genre TEXT NOT NULL DEFAULT 'Pop',
      track_count INTEGER NOT NULL DEFAULT 12,
      valuation REAL NOT NULL DEFAULT 400000,
      monthly_royalties REAL NOT NULL DEFAULT 14000,
      for_sale INTEGER NOT NULL DEFAULT 1,
      original_artist_names TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      action_tab TEXT NOT NULL DEFAULT 'dashboard'
    );

    CREATE TABLE IF NOT EXISTS annual_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      year INTEGER NOT NULL,
      summary_json TEXT NOT NULL DEFAULT '{}',
      UNIQUE(career_id, year)
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      unlocked_year INTEGER NOT NULL,
      unlocked_month INTEGER NOT NULL,
      UNIQUE(career_id, code)
    );

    CREATE TABLE IF NOT EXISTS transfer_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      from_competitor_id INTEGER,
      offer_type TEXT NOT NULL DEFAULT 'poach',
      proposed_bonus REAL NOT NULL DEFAULT 0,
      proposed_salary REAL NOT NULL DEFAULT 0,
      proposed_split REAL NOT NULL DEFAULT 0.3,
      status TEXT NOT NULL DEFAULT 'pending',
      expires_year INTEGER NOT NULL,
      expires_month INTEGER NOT NULL
    );

    -- NEW MARKET REFORM TABLES (Phase 4: Real Labels, Negotiations, Transfers, Top 1000 Sync)
    CREATE TABLE IF NOT EXISTS market_negotiations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      direction TEXT NOT NULL DEFAULT 'outgoing',
      negotiation_mode TEXT NOT NULL DEFAULT 'label_buyout',
      from_label_id INTEGER REFERENCES labels(id) ON DELETE SET NULL,
      target_competitor_id INTEGER REFERENCES competitor_labels(id) ON DELETE SET NULL,
      proposed_bonus REAL NOT NULL DEFAULT 0,
      proposed_advance REAL NOT NULL DEFAULT 0,
      proposed_salary REAL NOT NULL DEFAULT 0,
      proposed_split REAL NOT NULL DEFAULT 0.3,
      proposed_duration_months INTEGER NOT NULL DEFAULT 18,
      master_rights_pct INTEGER NOT NULL DEFAULT 75,
      exclusivity INTEGER NOT NULL DEFAULT 1,
      projects_required INTEGER NOT NULL DEFAULT 2,
      performance_bonus REAL NOT NULL DEFAULT 0,
      special_conditions TEXT NOT NULL DEFAULT '',
      buyout_offer REAL NOT NULL DEFAULT 0,
      competitor_counter_buyout REAL,
      competitor_counter_notes TEXT NOT NULL DEFAULT '',
      artist_response_notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_year INTEGER NOT NULL,
      created_month INTEGER NOT NULL,
      expires_year INTEGER NOT NULL,
      expires_month INTEGER NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      marketing_commitment REAL NOT NULL DEFAULT 0,
      production_commitment REAL NOT NULL DEFAULT 0,
      creative_freedom INTEGER NOT NULL DEFAULT 65,
      competing_bids_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS market_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      career_id INTEGER NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
      artist_name TEXT NOT NULL,
      from_label_name TEXT NOT NULL,
      to_label_name TEXT NOT NULL,
      transfer_type TEXT NOT NULL,
      transfer_fee REAL NOT NULL DEFAULT 0,
      contract_summary TEXT NOT NULL DEFAULT '',
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS catalog_sync_state (
      career_id INTEGER PRIMARY KEY REFERENCES careers(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'idle',
      total_target INTEGER NOT NULL DEFAULT 1000,
      processed_count INTEGER NOT NULL DEFAULT 0,
      imported_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      skipped_duplicates INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      current_offset INTEGER NOT NULL DEFAULT 0,
      source_summary TEXT NOT NULL DEFAULT '',
      spotify_configured INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      last_synced_at TEXT NOT NULL DEFAULT ''
    );

    CREATE VIEW IF NOT EXISTS game_releases AS SELECT * FROM releases;
    CREATE VIEW IF NOT EXISTS game_tracks AS SELECT * FROM tracks;
  `);

  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  };

  // Existing safe migrations
  safeAlter("ALTER TABLE releases ADD COLUMN launch_strategy TEXT NOT NULL DEFAULT 'Campanha Tradicional'");
  safeAlter("ALTER TABLE releases ADD COLUMN critic_score INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE rankings ADD COLUMN peak_position INTEGER");
  safeAlter("ALTER TABLE rankings ADD COLUMN months_on_chart INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE festival_lineups ADD COLUMN day_number INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE artists ADD COLUMN bio TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE artists ADD COLUMN artist_type TEXT NOT NULL DEFAULT 'Solo'");
  safeAlter("ALTER TABLE artists ADD COLUMN discography_synced_at TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE artists ADD COLUMN source_attribution TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE artists ADD COLUMN is_real INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE contracts ADD COLUMN exclusivity INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE contracts ADD COLUMN advance_amount REAL NOT NULL DEFAULT 0");

  // Phase 3 safe column migrations
  safeAlter("ALTER TABLE careers ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'normal'");
  safeAlter("ALTER TABLE careers ADD COLUMN last_processed_ym INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE labels ADD COLUMN size_tier INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE labels ADD COLUMN has_own_distributor INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE labels ADD COLUMN has_agency_division INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE labels ADD COLUMN acquired_labels_json TEXT NOT NULL DEFAULT '[]'");
  safeAlter("ALTER TABLE labels ADD COLUMN history_json TEXT NOT NULL DEFAULT '[]'");

  safeAlter("ALTER TABLE competitor_labels ADD COLUMN size_tier INTEGER NOT NULL DEFAULT 3");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN focus_genres_json TEXT NOT NULL DEFAULT '[\"Pop\"]'");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN total_revenue REAL NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN is_acquired INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE artists ADD COLUMN satisfaction INTEGER NOT NULL DEFAULT 75");
  safeAlter("ALTER TABLE artists ADD COLUMN relationship_score INTEGER NOT NULL DEFAULT 72");
  safeAlter("ALTER TABLE artists ADD COLUMN cultural_relevance INTEGER NOT NULL DEFAULT 55");
  safeAlter("ALTER TABLE artists ADD COLUMN commercial_potential INTEGER NOT NULL DEFAULT 75");
  safeAlter("ALTER TABLE artists ADD COLUMN hiatus_months INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE artists ADD COLUMN genre_influence_json TEXT NOT NULL DEFAULT '{}'");
  safeAlter("ALTER TABLE artists ADD COLUMN raise_requested INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE contracts ADD COLUMN contract_type TEXT NOT NULL DEFAULT 'exclusive'");
  safeAlter("ALTER TABLE contracts ADD COLUMN master_rights_pct INTEGER NOT NULL DEFAULT 80");
  safeAlter("ALTER TABLE contracts ADD COLUMN distribution_rights TEXT NOT NULL DEFAULT 'Exclusiva Global'");
  safeAlter("ALTER TABLE contracts ADD COLUMN termination_penalty REAL NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE contracts ADD COLUMN auto_renew INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE releases ADD COLUMN concept TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE releases ADD COLUMN songwriters_json TEXT NOT NULL DEFAULT '[]'");
  safeAlter("ALTER TABLE releases ADD COLUMN visual_identity TEXT NOT NULL DEFAULT 'Minimalista Contemporâneo'");
  safeAlter("ALTER TABLE releases ADD COLUMN review_summary TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE releases ADD COLUMN collab_terms_json TEXT NOT NULL DEFAULT '{}'");
  safeAlter("ALTER TABLE releases ADD COLUMN country_certifications_json TEXT NOT NULL DEFAULT '{}'");
  safeAlter("ALTER TABLE releases ADD COLUMN is_simulated INTEGER NOT NULL DEFAULT 1");

  safeAlter("ALTER TABLE marketing_campaigns ADD COLUMN channel_category TEXT NOT NULL DEFAULT 'marketing'");
  safeAlter("ALTER TABLE marketing_campaigns ADD COLUMN target_region TEXT NOT NULL DEFAULT 'Nacional'");

  safeAlter("ALTER TABLE tours ADD COLUMN event_type TEXT NOT NULL DEFAULT 'national_tour'");
  safeAlter("ALTER TABLE tours ADD COLUMN setlist_json TEXT NOT NULL DEFAULT '[]'");

  // Phase 4 safe column migrations (Real Record Labels Hierarchy & Market Contracts)
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN label_key TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN corporate_group TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN parent_label_id INTEGER");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN parent_label_name TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN label_type TEXT NOT NULL DEFAULT 'major'");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN logo_url TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN website_url TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN market_share REAL");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN catalog_info TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN history_json TEXT NOT NULL DEFAULT '[]'");
  safeAlter("ALTER TABLE competitor_labels ADD COLUMN is_real_label INTEGER NOT NULL DEFAULT 1");

  safeAlter("ALTER TABLE artists ADD COLUMN contract_status_type TEXT NOT NULL DEFAULT 'unknown'");
  safeAlter("ALTER TABLE artists ADD COLUMN current_imprint TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE artists ADD COLUMN contract_months_remaining INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE artists ADD COLUMN switch_interest INTEGER NOT NULL DEFAULT 50");
  safeAlter("ALTER TABLE artists ADD COLUMN negotiation_status TEXT NOT NULL DEFAULT 'idle'");
  safeAlter("ALTER TABLE artists ADD COLUMN chart_rank INTEGER");
  safeAlter("ALTER TABLE artists ADD COLUMN source_updated_at TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE artists ADD COLUMN label_history_json TEXT NOT NULL DEFAULT '[]'");

  // Phase 5 safe column migrations (USD Economy, Granular Popularity, 8 Market Tiers & Competing Bids)
  safeAlter("ALTER TABLE labels ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'");
  safeAlter("ALTER TABLE labels ADD COLUMN original_currency TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE labels ADD COLUMN currency_converted_at TEXT NOT NULL DEFAULT ''");

  safeAlter("ALTER TABLE artists ADD COLUMN popularity_global INTEGER NOT NULL DEFAULT 25");
  safeAlter("ALTER TABLE artists ADD COLUMN popularity_regional INTEGER NOT NULL DEFAULT 30");
  safeAlter("ALTER TABLE artists ADD COLUMN popularity_recent INTEGER NOT NULL DEFAULT 30");
  safeAlter("ALTER TABLE artists ADD COLUMN popularity_historical INTEGER NOT NULL DEFAULT 30");
  safeAlter("ALTER TABLE artists ADD COLUMN public_recognition INTEGER NOT NULL DEFAULT 30");
  safeAlter("ALTER TABLE artists ADD COLUMN commercial_relevance INTEGER NOT NULL DEFAULT 30");
  safeAlter("ALTER TABLE artists ADD COLUMN catalog_strength INTEGER NOT NULL DEFAULT 30");
  safeAlter("ALTER TABLE artists ADD COLUMN trend_score INTEGER NOT NULL DEFAULT 45");
  safeAlter("ALTER TABLE artists ADD COLUMN trend_reason TEXT NOT NULL DEFAULT ''");
  safeAlter("ALTER TABLE artists ADD COLUMN market_tier TEXT NOT NULL DEFAULT 'Artista Independente em Desenvolvimento'");
  safeAlter("ALTER TABLE artists ADD COLUMN estimated_data_notes TEXT NOT NULL DEFAULT ''");

  safeAlter("ALTER TABLE contracts ADD COLUMN marketing_commitment REAL NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE contracts ADD COLUMN production_commitment REAL NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE contracts ADD COLUMN creative_freedom INTEGER NOT NULL DEFAULT 65");
  safeAlter("ALTER TABLE contracts ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'");

  safeAlter("ALTER TABLE market_negotiations ADD COLUMN marketing_commitment REAL NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE market_negotiations ADD COLUMN production_commitment REAL NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE market_negotiations ADD COLUMN creative_freedom INTEGER NOT NULL DEFAULT 65");
  safeAlter("ALTER TABLE market_negotiations ADD COLUMN competing_bids_json TEXT NOT NULL DEFAULT '[]'");

  safeAlter("ALTER TABLE transactions ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'");
  safeAlter("ALTER TABLE monthly_stats ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD'");

  // Performance indexes for 1,000+ artists market queries
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_artists_career_pop ON artists(career_id, popularity_overall DESC);
    CREATE INDEX IF NOT EXISTS idx_artists_career_status ON artists(career_id, status);
    CREATE INDEX IF NOT EXISTS idx_artists_career_comp ON artists(career_id, competitor_label_id);
    CREATE INDEX IF NOT EXISTS idx_artists_career_rank ON artists(career_id, chart_rank ASC);
    CREATE INDEX IF NOT EXISTS idx_artists_career_tier ON artists(career_id, market_tier);
    CREATE INDEX IF NOT EXISTS idx_ext_ids_lookup ON artist_external_ids(career_id, provider, external_id);
    CREATE INDEX IF NOT EXISTS idx_comp_career_key ON competitor_labels(career_id, label_key);
    CREATE INDEX IF NOT EXISTS idx_neg_career_status ON market_negotiations(career_id, status);
  `);

  auditAndMigrateMarketReform();
  auditAndMigrateCurrencyAndValuationV2();
}

export function ensureRealCompetitorLabelsForCareer(careerId: number): Map<string, number> {
  const existing = db.prepare('SELECT * FROM competitor_labels WHERE career_id = ?').all(careerId) as any[];
  const byKey = new Map<string, any>();
  const byName = new Map<string, any>();
  for (const c of existing) {
    if (c.label_key) byKey.set(c.label_key, c);
    byName.set(String(c.name).toLowerCase(), c);
  }

  // Step 1: Migrate legacy fictional competitor labels in place to preserve existing FKs
  for (const row of existing) {
    const lower = String(row.name).toLowerCase();
    const mappedKey = LEGACY_COMPETITOR_TO_REAL_KEY[lower];
    if (mappedKey) {
      const def = REAL_LABELS_CATALOG.find((l) => l.key === mappedKey);
      if (def) {
        db.prepare(`
          UPDATE competitor_labels
          SET name = ?, country = ?, city = ?, strategy = ?, budget = ?, reputation = ?, prestige = ?,
              color = ?, founded_year = ?, size_tier = ?, focus_genres_json = ?,
              label_key = ?, corporate_group = ?, parent_label_name = ?, label_type = ?,
              website_url = ?, market_share = ?, catalog_info = ?, history_json = ?, is_real_label = 1
          WHERE id = ?
        `).run(
          def.name,
          def.country,
          def.city,
          def.strategy,
          def.budget,
          def.reputation,
          def.prestige,
          def.color,
          def.founded_year,
          def.size_tier,
          JSON.stringify(def.focus_genres),
          def.key,
          def.corporate_group,
          def.parent_label_name,
          def.label_type,
          def.website_url,
          def.market_share,
          def.catalog_info,
          JSON.stringify(def.history),
          row.id
        );
        byKey.set(def.key, { ...row, name: def.name, label_key: def.key });
        // Also update music_catalogs owner_name where it previously referenced the fictional name
        db.prepare('UPDATE music_catalogs SET owner_name = ? WHERE career_id = ? AND owner_id = ? AND owner_type = ?')
          .run(def.name, careerId, row.id, 'competitor');
      }
    }
  }

  // Step 2: Insert any missing real labels from catalog
  const insertComp = db.prepare(`
    INSERT INTO competitor_labels (
      career_id, name, country, city, strategy, budget, reputation, prestige, color, founded_year,
      size_tier, focus_genres_json, label_key, corporate_group, parent_label_id, parent_label_name,
      label_type, logo_url, website_url, market_share, catalog_info, history_json, is_real_label
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, '', ?, ?, ?, ?, 1)
  `);

  const idMap = new Map<string, number>();
  for (const def of REAL_LABELS_CATALOG) {
    const found = byKey.get(def.key) || byName.get(def.name.toLowerCase());
    if (found) {
      db.prepare(`
        UPDATE competitor_labels
        SET label_key = ?, corporate_group = ?, parent_label_name = ?, label_type = ?,
            website_url = ?, catalog_info = ?, history_json = ?, is_real_label = 1
        WHERE id = ?
      `).run(
        def.key,
        def.corporate_group,
        def.parent_label_name,
        def.label_type,
        def.website_url,
        def.catalog_info,
        JSON.stringify(def.history),
        found.id
      );
      idMap.set(def.key, Number(found.id));
    } else {
      const res = insertComp.run(
        careerId,
        def.name,
        def.country,
        def.city,
        def.strategy,
        def.budget,
        def.reputation,
        def.prestige,
        def.color,
        def.founded_year,
        def.size_tier,
        JSON.stringify(def.focus_genres),
        def.key,
        def.corporate_group,
        def.parent_label_name,
        def.label_type,
        def.website_url,
        def.market_share,
        def.catalog_info,
        JSON.stringify(def.history)
      );
      idMap.set(def.key, Number(res.lastInsertRowid));
    }
  }

  // Step 3: Resolve parent_label_id references inside this career
  for (const def of REAL_LABELS_CATALOG) {
    if (def.parent_key) {
      const childId = idMap.get(def.key);
      const parentId = idMap.get(def.parent_key);
      if (childId && parentId) {
        db.prepare('UPDATE competitor_labels SET parent_label_id = ? WHERE id = ?').run(parentId, childId);
      }
    }
  }

  return idMap;
}

function auditAndMigrateMarketReform(): void {
  const migrationKey = 'market_reform_real_labels_and_cleanup_v1';
  const alreadyDone = db.prepare('SELECT key FROM system_migrations WHERE key = ?').get(migrationKey);

  // Check if any fictional artists or fictional competitor labels exist in DB
  const careers = db.prepare('SELECT id FROM careers').all() as Array<{ id: number }>;
  if (careers.length === 0) {
    if (!alreadyDone) {
      db.prepare('INSERT OR IGNORE INTO system_migrations (key, backup_path, details_json) VALUES (?, ?, ?)')
        .run(migrationKey, '', JSON.stringify({ note: 'fresh_database' }));
    }
    return;
  }

  const allArtists = db.prepare('SELECT id, career_id, stage_name, is_real, is_custom, label_id FROM artists').all() as Array<{
    id: number;
    career_id: number;
    stage_name: string;
    is_real: number;
    is_custom: number;
    label_id: number | null;
  }>;

  const fictionalArtistIds: number[] = [];
  for (const a of allArtists) {
    const lower = a.stage_name.trim().toLowerCase();
    const isLegacyFictional = LEGACY_FICTIONAL_ARTIST_NAMES.has(lower);
    if (isLegacyFictional || a.is_real === 0 || a.is_custom === 1) {
      fictionalArtistIds.push(a.id);
    }
  }

  const fictionalCompetitors = db.prepare('SELECT id, name FROM competitor_labels').all() as Array<{ id: number; name: string }>;
  const hasLegacyCompetitors = fictionalCompetitors.some((c) => Boolean(LEGACY_COMPETITOR_TO_REAL_KEY[c.name.toLowerCase()]));

  if (alreadyDone && fictionalArtistIds.length === 0 && !hasLegacyCompetitors) {
    return;
  }

  // Create physical database backup BEFORE performing cleanup/migration
  const backupPath = createDatabaseBackup('market_reform') || '';

  db.exec('BEGIN TRANSACTION;');
  try {
    let removedArtists = 0;
    let removedReleases = 0;

    if (fictionalArtistIds.length > 0) {
      for (const artId of fictionalArtistIds) {
        // Delete simulated releases/rankings/offers tied directly to this fictional artist
        const relDel = db.prepare('DELETE FROM releases WHERE main_artist_id = ?').run(artId);
        removedReleases += Number(relDel.changes || 0);
        db.prepare("DELETE FROM rankings WHERE entity_type = 'artist' AND entity_id = ?").run(artId);
        db.prepare('DELETE FROM artists WHERE id = ?').run(artId);
        removedArtists++;
      }
    }

    for (const c of careers) {
      ensureRealCompetitorLabelsForCareer(c.id);
    }

    db.prepare(`
      INSERT INTO system_migrations (key, backup_path, details_json)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET backup_path = excluded.backup_path, details_json = excluded.details_json
    `).run(
      migrationKey,
      backupPath,
      JSON.stringify({
        removedArtists,
        removedReleases,
        migratedCareers: careers.length,
      })
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function auditAndMigrateCurrencyAndValuationV2(): void {
  const migrationKey = 'usd_and_popularity_valuation_v2';
  const alreadyDone = db.prepare('SELECT key FROM system_migrations WHERE key = ?').get(migrationKey);
  if (alreadyDone) return;

  const careers = db.prepare('SELECT id FROM careers').all() as Array<{ id: number }>;
  if (careers.length === 0) {
    db.prepare('INSERT OR IGNORE INTO system_migrations (key, backup_path, details_json) VALUES (?, ?, ?)')
      .run(migrationKey, '', JSON.stringify({ note: 'fresh_usd_database', currency: 'USD' }));
    return;
  }

  const BRL_TO_USD = 0.2; // 1 USD = 5.00 BRL historical save baseline
  const backupPath = createDatabaseBackup('usd_popularity_v2') || '';

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Safely convert legacy BRL balances/history once while preserving active obligations
    db.prepare(`
      UPDATE labels
      SET balance = ROUND(balance * ?),
          equity = ROUND(equity * ?),
          monthly_fixed_cost = MAX(2500, ROUND(monthly_fixed_cost * ?)),
          currency = 'USD',
          original_currency = CASE WHEN original_currency = '' THEN 'BRL' ELSE original_currency END,
          currency_converted_at = datetime('now')
      WHERE currency != 'USD' OR original_currency = ''
    `).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);

    db.prepare(`
      UPDATE contracts
      SET signing_bonus = ROUND(signing_bonus * ?),
          advance_amount = ROUND(advance_amount * ?),
          monthly_salary = MAX(400, ROUND(monthly_salary * ?)),
          termination_penalty = ROUND(termination_penalty * ?),
          currency = 'USD'
      WHERE currency != 'USD' OR marketing_commitment = 0
    `).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);

    db.prepare(`
      UPDATE transactions SET amount = ROUND(amount * ?), currency = 'USD' WHERE currency != 'USD'
    `).run(BRL_TO_USD);
    // Note: freshly added currency column defaults to 'USD', so for pre-existing legacy rows we convert if label had no currency_converted_at before now:
    // Actually because safeAlter defaulted existing rows to 'USD', convert legacy transactions/stats/events for careers created before this migration:
    db.prepare(`UPDATE transactions SET amount = ROUND(amount * ?), currency = 'USD'`).run(BRL_TO_USD);
    db.prepare(`UPDATE monthly_stats SET label_balance = ROUND(label_balance * ?), label_equity = ROUND(label_equity * ?), revenue = ROUND(revenue * ?), expenses = ROUND(expenses * ?), profit = ROUND(profit * ?), currency = 'USD'`).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE releases SET production_budget = ROUND(production_budget * ?), marketing_budget = ROUND(marketing_budget * ?), total_revenue = ROUND(total_revenue * ?)`).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE tracks SET revenue = ROUND(revenue * ?)`).run(BRL_TO_USD);
    db.prepare(`UPDATE marketing_campaigns SET budget = ROUND(budget * ?)`).run(BRL_TO_USD);
    db.prepare(`UPDATE festivals SET budget = ROUND(budget * ?), ticket_price = MAX(15, ROUND(ticket_price * ?)), sponsorship_revenue = ROUND(sponsorship_revenue * ?), merch_food_revenue = ROUND(merch_food_revenue * ?), security_infra_cost = ROUND(security_infra_cost * ?), artist_fees_total = ROUND(artist_fees_total * ?), total_revenue = ROUND(total_revenue * ?), net_profit = ROUND(net_profit * ?)`).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE festival_lineups SET fee = ROUND(fee * ?)`).run(BRL_TO_USD);
    db.prepare(`UPDATE tours SET budget = ROUND(budget * ?), ticket_price = CASE WHEN ticket_price > 0 THEN MAX(15, ROUND(ticket_price * ?)) ELSE 0 END, gross_revenue = ROUND(gross_revenue * ?), net_profit = ROUND(net_profit * ?)`).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE tour_shows SET ticket_price = CASE WHEN ticket_price > 0 THEN MAX(15, ROUND(ticket_price * ?)) ELSE 0 END, revenue = ROUND(revenue * ?)`).run(BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE employees SET monthly_salary = MAX(2500, ROUND(monthly_salary * 0.6))`).run();
    db.prepare(`UPDATE sublabels SET investment = ROUND(investment * ?)`).run(BRL_TO_USD);
    db.prepare(`UPDATE sync_offers SET payout = ROUND(payout * ?)`).run(BRL_TO_USD);
    db.prepare(`UPDATE transfer_offers SET proposed_bonus = ROUND(proposed_bonus * ?), proposed_salary = MAX(500, ROUND(proposed_salary * ?))`).run(BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE market_negotiations SET proposed_bonus = ROUND(proposed_bonus * ?), proposed_advance = ROUND(proposed_advance * ?), proposed_salary = MAX(500, ROUND(proposed_salary * ?)), performance_bonus = ROUND(performance_bonus * ?), buyout_offer = ROUND(buyout_offer * ?), competitor_counter_buyout = CASE WHEN competitor_counter_buyout IS NOT NULL THEN ROUND(competitor_counter_buyout * ?) ELSE NULL END`).run(BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD, BRL_TO_USD);
    db.prepare(`UPDATE market_transfers SET transfer_fee = ROUND(transfer_fee * ?)`).run(BRL_TO_USD);

    // 2. Rescale competitor label budgets to realistic USD catalog targets
    const catalogByKey = new Map(REAL_LABELS_CATALOG.map((l) => [l.key, l]));
    const compRows = db.prepare('SELECT id, label_key, size_tier FROM competitor_labels').all() as Array<{
      id: number;
      label_key: string;
      size_tier: number;
    }>;
    const updCompBudget = db.prepare('UPDATE competitor_labels SET budget = ?, total_revenue = ROUND(total_revenue * ?) WHERE id = ?');
    for (const c of compRows) {
      const def = catalogByKey.get(c.label_key);
      const usdBudget = def ? def.budget : (c.size_tier >= 5 ? 140000000 : c.size_tier === 4 ? 65000000 : 18000000);
      updCompBudget.run(usdBudget, BRL_TO_USD, c.id);
    }

    // 3. Recompute 10 popularity indicators, consolidated popularity, trend, 8-tier classification & proportional USD market_value
    const artists = db.prepare(`
      SELECT a.*, c.size_tier as comp_size_tier,
             (SELECT COUNT(*) FROM historical_releases hr WHERE hr.artist_id = a.id) as hr_cnt,
             (SELECT COUNT(*) FROM artist_external_ids ae WHERE ae.artist_id = a.id) as ext_cnt
      FROM artists a
      LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    `).all() as any[];

    const updArtist = db.prepare(`
      UPDATE artists
      SET popularity_overall = ?,
          popularity_global = ?,
          popularity_international = ?,
          popularity_national = ?,
          popularity_regional = ?,
          popularity_recent = ?,
          popularity_historical = ?,
          fan_engagement = ?,
          public_recognition = ?,
          commercial_relevance = ?,
          cultural_relevance = ?,
          catalog_strength = ?,
          trend_score = ?,
          trend_reason = ?,
          market_tier = ?,
          market_value = ?,
          career_earnings = ROUND(career_earnings * ?),
          estimated_data_notes = ?
      WHERE id = ?
    `);

    for (const a of artists) {
      const genres = safeJsonParse<string[]>(a.genres_json, []);
      const profile = computeArtistPopularityProfile({
        stageName: a.stage_name,
        nationality: a.nationality,
        genres,
        chartRank: a.chart_rank,
        historicalReleaseCount: a.hr_cnt,
        seedOverall: a.popularity_overall,
        seedNational: a.popularity_national,
        seedInternational: a.popularity_international,
        talent: a.talent,
        potential: a.potential,
        reputation: a.reputation,
        engagement: a.fan_engagement,
        culturalRelevance: a.cultural_relevance,
        hasRealLabel: Boolean(a.competitor_label_id),
        labelSizeTier: a.comp_size_tier || 0,
        sourcesCount: a.ext_cnt,
      });

      updArtist.run(
        profile.popularity_overall,
        profile.popularity_global,
        profile.popularity_international,
        profile.popularity_national,
        profile.popularity_regional,
        profile.popularity_recent,
        profile.popularity_historical,
        profile.fan_engagement,
        profile.public_recognition,
        profile.commercial_relevance,
        profile.cultural_relevance,
        profile.catalog_strength,
        profile.trend_score,
        profile.trend_reason,
        profile.market_tier,
        profile.market_value,
        BRL_TO_USD,
        profile.estimated_data_notes,
        a.id
      );
    }

    // 4. Refresh label equity to accurately reflect USD roster valuations
    for (const c of careers) {
      const lbl = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(c.id) as any;
      if (!lbl) continue;
      const rosterVal = (db.prepare('SELECT COALESCE(SUM(market_value), 0) as v FROM artists WHERE career_id = ? AND label_id = ?').get(c.id, lbl.id) as any).v;
      const catsVal = (db.prepare("SELECT COALESCE(SUM(valuation), 0) as v FROM music_catalogs WHERE career_id = ? AND owner_type = 'player'").get(c.id) as any).v;
      const newEq = Math.round(
        lbl.balance +
        rosterVal * 0.45 +
        catsVal +
        lbl.studio_level * 90000 +
        lbl.marketing_dept_level * 70000
      );
      db.prepare('UPDATE labels SET equity = ? WHERE id = ?').run(newEq, lbl.id);
    }

    db.prepare(`
      INSERT INTO system_migrations (key, backup_path, details_json)
      VALUES (?, ?, ?)
    `).run(
      migrationKey,
      backupPath,
      JSON.stringify({
        currency: 'USD',
        original_currency: 'BRL',
        fx_rate_brl_to_usd: BRL_TO_USD,
        migratedCareers: careers.length,
        revaluedArtists: artists.length,
      })
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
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

