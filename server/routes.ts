import { Router } from 'express';
import { db, addMonths, safeJsonParse } from './db.ts';
import { seedCareerWorld, ensureExpansionWorldData } from './seed.ts';
import { advanceCareerMonth, evaluateAchievements } from './simulation.ts';
import { EMPLOYEE_CANDIDATE_POOL, computeDepartmentBonuses } from './expansionData.ts';
import {
  fetchRealArtistFullData,
  searchRealArtists,
  syncHistoricalDiscographyToDb,
} from './musicApis.ts';
import { getCatalogSyncState, syncTop1000Batch } from './topCatalogSync.ts';
import {
  calculateArtistEconomicsBreakdown,
  computeArtistPopularityProfile,
  formatUSD,
  generateCompetingBidsForArtist,
  getTierConfig,
  MARKET_TIERS,
  scoreContractPackage,
} from './valuation.ts';
import type { ArtistProfileResponse, CareerState } from '../src/types.ts';

export const apiRouter = Router();

function getHydratedCareerState(careerId: number): CareerState | null {
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) return null;

  const labelRow = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!labelRow) return null;

  ensureExpansionWorldData(careerId);

  const label = {
    ...labelRow,
    genres: safeJsonParse<string[]>(labelRow.genres_json, []),
    unlocked_territories: safeJsonParse<string[]>(labelRow.unlocked_territories_json, ['Mercado Nacional']),
    partnerships: safeJsonParse<string[]>(labelRow.partnerships_json, []),
    acquired_labels: safeJsonParse<string[]>(labelRow.acquired_labels_json, []),
    history: safeJsonParse<any[]>(labelRow.history_json, []),
  };

  const competitorsRaw = db.prepare(`
    SELECT * FROM competitor_labels
    WHERE career_id = ?
    ORDER BY is_acquired ASC, prestige DESC, size_tier DESC
  `).all(careerId) as any[];

  const compArtistCounts = db.prepare(`
    SELECT competitor_label_id, COUNT(*) as cnt, COALESCE(AVG(popularity_overall), 0) as avg_pop
    FROM artists
    WHERE career_id = ? AND competitor_label_id IS NOT NULL
    GROUP BY competitor_label_id
  `).all(careerId) as Array<{ competitor_label_id: number; cnt: number; avg_pop: number }>;
  const compArtMap = new Map(compArtistCounts.map((r) => [r.competitor_label_id, r]));

  const compRelStats = db.prepare(`
    SELECT competitor_label_id, COUNT(*) as cnt, COALESCE(SUM(total_streams), 0) as streams
    FROM releases
    WHERE career_id = ? AND competitor_label_id IS NOT NULL
    GROUP BY competitor_label_id
  `).all(careerId) as Array<{ competitor_label_id: number; cnt: number; streams: number }>;
  const compRelMap = new Map(compRelStats.map((r) => [r.competitor_label_id, r]));

  const competitors = competitorsRaw.map((c) => {
    const artS = compArtMap.get(c.id);
    const relS = compRelMap.get(c.id);
    return {
      ...c,
      focus_genres: safeJsonParse<string[]>(c.focus_genres_json, ['Pop']),
      history: safeJsonParse<string[]>(c.history_json, []),
      artist_count: artS?.cnt || 0,
      avg_popularity: Math.round(artS?.avg_pop || 0),
      release_count: relS?.cnt || 0,
      total_streams: relS?.streams || 0,
    };
  });

  // Always include 100% of player's roster + artists in active negotiations/offers + top 180 market artists
  const artistsRaw = db.prepare(`
    SELECT a.*, c.name as competitor_label_name, c.corporate_group as competitor_corporate_group
    FROM artists a
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
      AND (
        a.label_id IS NOT NULL
        OR a.id IN (SELECT artist_id FROM market_negotiations WHERE career_id = ? AND status IN ('pending', 'counter_offer'))
        OR a.id IN (SELECT artist_id FROM transfer_offers WHERE career_id = ? AND status = 'pending')
        OR a.id IN (
          SELECT id FROM artists WHERE career_id = ?
          ORDER BY popularity_overall DESC, COALESCE(chart_rank, 9999) ASC, id ASC LIMIT 220
        )
      )
    ORDER BY CASE WHEN a.label_id IS NOT NULL THEN 0 ELSE 1 END, a.popularity_overall DESC, a.id ASC
  `).all(careerId, careerId, careerId, careerId) as any[];

  const shownIds = artistsRaw.map((a) => a.id);
  const histCountMap = new Map<number, number>();
  const extByArtist = new Map<number, any[]>();
  if (shownIds.length > 0) {
    const ph = shownIds.map(() => '?').join(',');
    const hrCounts = db
      .prepare(`SELECT artist_id, COUNT(*) as cnt FROM historical_releases WHERE career_id = ? AND artist_id IN (${ph}) GROUP BY artist_id`)
      .all(careerId, ...shownIds) as Array<{ artist_id: number; cnt: number }>;
    for (const r of hrCounts) histCountMap.set(r.artist_id, r.cnt);

    const extRows = db
      .prepare(`SELECT * FROM artist_external_ids WHERE career_id = ? AND artist_id IN (${ph})`)
      .all(careerId, ...shownIds) as any[];
    for (const e of extRows) {
      const arr = extByArtist.get(e.artist_id) || [];
      arr.push(e);
      extByArtist.set(e.artist_id, arr);
    }
  }

  const artists = artistsRaw.map((a) => ({
    ...a,
    genres: safeJsonParse<string[]>(a.genres_json, []),
    career_history: safeJsonParse<any[]>(a.career_history_json, []),
    genre_influence: safeJsonParse<Record<string, number>>(a.genre_influence_json, {}),
    label_history: safeJsonParse<any[]>(a.label_history_json, []),
    external_ids: extByArtist.get(a.id) || [],
    historical_release_count: histCountMap.get(a.id) || 0,
  }));

  const contracts = db.prepare(`
    SELECT * FROM contracts WHERE career_id = ? ORDER BY id DESC
  `).all(careerId) as any[];

  const releasesRaw = db.prepare(`
    SELECT r.*, a.stage_name as main_artist_name,
           COALESCE(l.name, c.name, 'Independente') as owner_label_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ?
    ORDER BY r.release_year DESC, r.release_month DESC, r.id DESC
  `).all(careerId) as any[];

  const allTracks = db.prepare('SELECT * FROM tracks WHERE career_id = ? ORDER BY track_number ASC').all(careerId) as any[];
  const tracksByRel = new Map<number, any[]>();
  for (const t of allTracks) {
    const arr = tracksByRel.get(t.release_id) || [];
    arr.push(t);
    tracksByRel.set(t.release_id, arr);
  }

  const releases = releasesRaw.map((r) => ({
    ...r,
    featured_artists: safeJsonParse<string[]>(r.featured_artists_json, []),
    producers: safeJsonParse<string[]>(r.producers_json, []),
    songwriters: safeJsonParse<string[]>(r.songwriters_json, []),
    collab_terms: safeJsonParse<any>(r.collab_terms_json, {}),
    country_certifications: safeJsonParse<Record<string, string>>(r.country_certifications_json, {}),
    tracks: tracksByRel.get(r.id) || [],
  }));

  const monthlyStats = db.prepare(`
    SELECT * FROM monthly_stats WHERE career_id = ? ORDER BY year ASC, month ASC
  `).all(careerId) as any[];

  // Latest rankings & available ranking periods
  const rankingPeriods = db.prepare(`
    SELECT DISTINCT year, month FROM rankings WHERE career_id = ? ORDER BY year DESC, month DESC
  `).all(careerId) as Array<{ year: number; month: number }>;

  const latestRankPeriod = rankingPeriods[0];

  const rankings = latestRankPeriod
    ? (db.prepare(`
        SELECT * FROM rankings WHERE career_id = ? AND year = ? AND month = ?
        ORDER BY chart_name ASC, position ASC
      `).all(careerId, latestRankPeriod.year, latestRankPeriod.month) as any[])
    : [];

  const campaigns = db.prepare(`
    SELECT mc.*, a.stage_name as artist_name, r.title as release_title
    FROM marketing_campaigns mc
    JOIN artists a ON a.id = mc.artist_id
    LEFT JOIN releases r ON r.id = mc.release_id
    WHERE mc.career_id = ?
    ORDER BY mc.id DESC
  `).all(careerId) as any[];

  const festivalsRaw = db.prepare(`
    SELECT f.*,
      CASE WHEN f.organizer_type = 'player' THEN (SELECT name FROM labels WHERE id = f.organizer_id)
           ELSE (SELECT name FROM competitor_labels WHERE id = f.organizer_id) END as organizer_name
    FROM festivals f
    WHERE f.career_id = ?
    ORDER BY f.event_year DESC, f.event_month DESC, f.id DESC
  `).all(careerId) as any[];

  const allSlots = db.prepare(`
    SELECT fl.*, a.stage_name as artist_name, a.popularity_overall as artist_popularity
    FROM festival_lineups fl
    JOIN artists a ON a.id = fl.artist_id
    WHERE fl.career_id = ?
    ORDER BY fl.is_headliner DESC, fl.slot_order ASC
  `).all(careerId) as any[];
  const slotsByFest = new Map<number, any[]>();
  for (const s of allSlots) {
    const arr = slotsByFest.get(s.festival_id) || [];
    arr.push(s);
    slotsByFest.set(s.festival_id, arr);
  }

  const festivals = festivalsRaw.map((f) => ({
    ...f,
    sponsors: safeJsonParse<any[]>(f.sponsors_json, []),
    lineup: slotsByFest.get(f.id) || [],
  }));

  const toursRaw = db.prepare(`
    SELECT t.*, a.stage_name as artist_name
    FROM tours t
    JOIN artists a ON a.id = t.artist_id
    WHERE t.career_id = ?
    ORDER BY t.id DESC
  `).all(careerId) as any[];

  const allShows = db.prepare('SELECT * FROM tour_shows WHERE career_id = ? ORDER BY show_year ASC, show_month ASC, id ASC').all(careerId) as any[];
  const showsByTour = new Map<number, any[]>();
  for (const sh of allShows) {
    const arr = showsByTour.get(sh.tour_id) || [];
    arr.push(sh);
    showsByTour.set(sh.tour_id, arr);
  }

  const tours = toursRaw.map((t) => ({
    ...t,
    countries: safeJsonParse<string[]>(t.countries_json, []),
    cities: safeJsonParse<string[]>(t.cities_json, []),
    setlist: safeJsonParse<string[]>(t.setlist_json, []),
    shows: showsByTour.get(t.id) || [],
  }));

  const awardsRaw = db.prepare(`
    SELECT * FROM awards WHERE career_id = ? ORDER BY award_year DESC, id ASC
  `).all(careerId) as any[];
  const awards = awardsRaw.map((aw) => ({
    ...aw,
    nominees: safeJsonParse<any[]>(aw.nominees_json, []),
  }));

  const transactions = db.prepare(`
    SELECT * FROM transactions WHERE career_id = ? ORDER BY id DESC LIMIT 150
  `).all(careerId) as any[];

  const news = db.prepare(`
    SELECT * FROM news WHERE career_id = ? ORDER BY year DESC, month DESC, id DESC LIMIT 60
  `).all(careerId) as any[];

  const syncOffers = db.prepare(`
    SELECT so.*, t.title as track_title, a.stage_name as artist_name
    FROM sync_offers so
    JOIN tracks t ON t.id = so.track_id
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    WHERE so.career_id = ?
    ORDER BY CASE WHEN so.status = 'pending' THEN 0 ELSE 1 END, so.id DESC
    LIMIT 20
  `).all(careerId) as any[];

  const sublabels = db.prepare(`
    SELECT * FROM sublabels WHERE career_id = ? ORDER BY id DESC
  `).all(careerId) as any[];

  const employeesRaw = db.prepare(`
    SELECT * FROM employees WHERE career_id = ? AND label_id = ? ORDER BY department ASC, skill_level DESC
  `).all(careerId, label.id) as any[];
  const employees = employeesRaw.map((e) => ({
    ...e,
    history: safeJsonParse<string[]>(e.history_json, []),
  }));

  const trends = db.prepare(`
    SELECT t.*, a.stage_name as related_artist_name, r.title as related_release_title
    FROM trends t
    LEFT JOIN artists a ON a.id = t.related_artist_id
    LEFT JOIN releases r ON r.id = t.related_release_id
    WHERE t.career_id = ?
    ORDER BY CASE WHEN t.status = 'active' THEN 0 ELSE 1 END, t.id DESC
    LIMIT 24
  `).all(careerId) as any[];

  const playlistsRaw = db.prepare(`
    SELECT * FROM playlists WHERE career_id = ? ORDER BY followers DESC
  `).all(careerId) as any[];
  const playlists = playlistsRaw.map((p) => ({
    ...p,
    entries: safeJsonParse<any[]>(p.entries_json, []),
  }));

  const rivalries = db.prepare(`
    SELECT * FROM rivalries WHERE career_id = ? ORDER BY id DESC LIMIT 20
  `).all(careerId) as any[];

  const crises = db.prepare(`
    SELECT c.*, a.stage_name as artist_name
    FROM crises c
    LEFT JOIN artists a ON a.id = c.artist_id
    WHERE c.career_id = ?
    ORDER BY CASE WHEN c.status = 'open' THEN 0 ELSE 1 END, c.id DESC
    LIMIT 25
  `).all(careerId) as any[];

  const catalogs = db.prepare(`
    SELECT * FROM music_catalogs WHERE career_id = ? ORDER BY owner_type = 'player' DESC, valuation ASC
  `).all(careerId) as any[];

  const notifications = db.prepare(`
    SELECT * FROM notifications WHERE career_id = ? ORDER BY id DESC LIMIT 40
  `).all(careerId) as any[];

  const annualReportsRaw = db.prepare(`
    SELECT * FROM annual_reports WHERE career_id = ? ORDER BY year DESC
  `).all(careerId) as any[];
  const annualReports = annualReportsRaw.map((ar) => ({
    ...ar,
    summary: safeJsonParse<any>(ar.summary_json, {}),
  }));

  const achievements = db.prepare(`
    SELECT * FROM achievements WHERE career_id = ? ORDER BY unlocked_year DESC, unlocked_month DESC, id DESC
  `).all(careerId) as any[];

  const transferOffers = db.prepare(`
    SELECT toff.*, a.stage_name as artist_name, c.name as competitor_name
    FROM transfer_offers toff
    JOIN artists a ON a.id = toff.artist_id
    LEFT JOIN competitor_labels c ON c.id = toff.from_competitor_id
    WHERE toff.career_id = ?
    ORDER BY CASE WHEN toff.status = 'pending' THEN 0 ELSE 1 END, toff.id DESC
    LIMIT 20
  `).all(careerId) as any[];

  const marketNegotiationsRaw = db.prepare(`
    SELECT mn.*, a.stage_name as artist_name, a.photo_url as artist_photo, a.popularity_overall as artist_popularity,
           a.market_value as artist_market_value, a.contract_status_type as artist_contract_status_type,
           a.market_tier as artist_market_tier,
           c.name as competitor_label_name, c.corporate_group as competitor_corporate_group
    FROM market_negotiations mn
    JOIN artists a ON a.id = mn.artist_id
    LEFT JOIN competitor_labels c ON c.id = mn.target_competitor_id
    WHERE mn.career_id = ?
    ORDER BY CASE WHEN mn.status IN ('pending', 'counter_offer') THEN 0 ELSE 1 END, mn.id DESC
    LIMIT 40
  `).all(careerId) as any[];
  const marketNegotiations = marketNegotiationsRaw.map((mn) => ({
    ...mn,
    competing_bids: safeJsonParse<any[]>(mn.competing_bids_json, []),
  }));

  const marketTransfers = db.prepare(`
    SELECT * FROM market_transfers WHERE career_id = ? ORDER BY year DESC, month DESC, id DESC LIMIT 40
  `).all(careerId) as any[];

  const summaryRow = db.prepare(`
    SELECT
      COUNT(*) as total_artists,
      SUM(CASE WHEN status = 'signed_player' THEN 1 ELSE 0 END) as signed_player,
      SUM(CASE WHEN status = 'free_agent' THEN 1 ELSE 0 END) as free_agents,
      SUM(CASE WHEN status = 'free_agent' AND contract_status_type = 'independent' THEN 1 ELSE 0 END) as independent_artists,
      SUM(CASE WHEN status = 'signed_competitor' THEN 1 ELSE 0 END) as signed_competitor,
      SUM(CASE WHEN contract_status_type = 'unknown' THEN 1 ELSE 0 END) as unknown_affiliation,
      SUM(CASE WHEN status = 'signed_competitor' AND contract_months_remaining > 0 AND contract_months_remaining <= 6 THEN 1 ELSE 0 END) as expiring_contracts
    FROM artists
    WHERE career_id = ?
  `).get(careerId) as any;

  const activeNegCount = (db.prepare(`
    SELECT COUNT(*) as cnt FROM market_negotiations WHERE career_id = ? AND status IN ('pending', 'counter_offer')
  `).get(careerId) as { cnt: number }).cnt;

  const marketSummary = {
    total_artists: summaryRow?.total_artists || 0,
    signed_player: summaryRow?.signed_player || 0,
    free_agents: summaryRow?.free_agents || 0,
    independent_artists: summaryRow?.independent_artists || 0,
    signed_competitor: summaryRow?.signed_competitor || 0,
    unknown_affiliation: summaryRow?.unknown_affiliation || 0,
    expiring_contracts: summaryRow?.expiring_contracts || 0,
    active_negotiations: activeNegCount,
    recent_transfers_count: marketTransfers.length,
    real_labels_count: competitors.length,
  };

  const catalogSyncState = getCatalogSyncState(careerId);

  return {
    career,
    label,
    competitors,
    artists,
    contracts,
    releases,
    monthlyStats,
    rankings,
    rankingPeriods,
    campaigns,
    festivals,
    tours,
    awards,
    transactions,
    news,
    syncOffers,
    sublabels,
    employees,
    trends,
    playlists,
    rivalries,
    crises,
    catalogs,
    notifications,
    annualReports,
    achievements,
    transferOffers,
    marketNegotiations,
    marketTransfers,
    marketSummary,
    catalogSyncState,
  };
}

// List all careers
apiRouter.get('/careers', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*, l.name as label_name, l.logo_color, l.logo_style, l.country, l.city, l.balance, l.equity, l.reputation, l.prestige_tier
    FROM careers c
    JOIN labels l ON l.career_id = c.id
    ORDER BY c.updated_at DESC, c.id DESC
  `).all();
  res.json(rows);
});

// Create a new career & label
apiRouter.post('/careers', (req, res) => {
  const {
    careerName,
    labelName,
    logoStyle = 'vinyl',
    logoColor = '#7C3AED',
    country = 'Brasil',
    city = 'São Paulo',
    foundedYear = 2025,
    startingCapital = 500000,
    genres = ['Pop', 'Hip-Hop/Rap'],
    difficulty = 'normal',
  } = req.body;

  if (!labelName || String(labelName).trim().length < 2) {
    res.status(400).json({ error: 'Informe um nome válido para a gravadora.' });
    return;
  }

  const capital = Math.max(100000, Math.min(5000000, Number(startingCapital) || 500000));
  const year = Math.max(1980, Math.min(2035, Number(foundedYear) || 2025));
  const safeDiff = ['easy', 'normal', 'hard'].includes(difficulty) ? difficulty : 'normal';
  const startingFixedCost = capital <= 300000 ? 5500 : capital <= 700000 ? 7500 : 10500;

  db.exec('BEGIN TRANSACTION;');
  try {
    const careerRes = db.prepare(`
      INSERT INTO careers (name, current_year, current_month, difficulty)
      VALUES (?, ?, 1, ?)
    `).run(careerName || `${labelName} — CEO`, year, safeDiff);
    const careerId = Number(careerRes.lastInsertRowid);

    const labelRes = db.prepare(`
      INSERT INTO labels (
        career_id, name, logo_style, logo_color, country, city, founded_year,
        balance, equity, reputation, prestige_tier, monthly_fixed_cost, currency,
        genres_json, unlocked_territories_json, partnerships_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 20, 'Independente Emergente', ?, 'USD', ?, ?, '[]')
    `).run(
      careerId,
      String(labelName).trim(),
      logoStyle,
      logoColor,
      country,
      city,
      year,
      capital,
      capital,
      startingFixedCost,
      JSON.stringify(Array.isArray(genres) && genres.length > 0 ? genres : ['Pop']),
      JSON.stringify([`Mercado Nacional (${country})`])
    );
    const labelId = Number(labelRes.lastInsertRowid);

    seedCareerWorld(careerId, labelId, year, 1, String(labelName).trim(), capital, country);
    db.exec('COMMIT;');

    const state = getHydratedCareerState(careerId);
    res.status(201).json(state);
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message || 'Erro ao criar carreira.' });
  }
});

// Get full career state
apiRouter.get('/careers/:id/state', (req, res) => {
  const careerId = Number(req.params.id);
  const state = getHydratedCareerState(careerId);
  if (!state) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }
  res.json(state);
});

// Delete a career
apiRouter.delete('/careers/:id', (req, res) => {
  const careerId = Number(req.params.id);
  db.prepare('DELETE FROM careers WHERE id = ?').run(careerId);
  res.json({ ok: true });
});

// Search real artists across Spotify / MusicBrainz / Deezer / Apple Music
apiRouter.get('/music/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const careerId = Number(req.query.careerId || 0);
  if (q.length < 2) {
    res.json([]);
    return;
  }
  try {
    const results = await searchRealArtists(q);
    if (careerId > 0) {
      const existingArtists = db
        .prepare('SELECT id, LOWER(stage_name) as lower_name FROM artists WHERE career_id = ?')
        .all(careerId) as Array<{ id: number; lower_name: string }>;
      const existingExts = db
        .prepare('SELECT artist_id, provider, external_id FROM artist_external_ids WHERE career_id = ?')
        .all(careerId) as Array<{ artist_id: number; provider: string; external_id: string }>;

      const nameMap = new Map(existingArtists.map((a) => [a.lower_name, a.id]));
      const extMap = new Map(existingExts.map((e) => [`${e.provider}:${e.external_id}`, e.artist_id]));

      for (const r of results) {
        let matchedId = nameMap.get(r.stage_name.toLowerCase());
        if (!matchedId) {
          for (const ext of r.external_ids) {
            const hit = extMap.get(`${ext.provider}:${ext.external_id}`);
            if (hit) {
              matchedId = hit;
              break;
            }
          }
        }
        if (matchedId) {
          r.already_imported = true;
          r.existing_artist_id = matchedId;
        }
      }
    }
    res.json(results);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Falha ao consultar APIs musicais.' });
  }
});

// Block fictional manual artist creation — enforce real artist import
apiRouter.post('/careers/:id/artists', (_req, res) => {
  res.status(400).json({
    error: 'Criação manual desativada: utilize "Importar Artista" para cadastrar apenas artistas reais via APIs musicais.',
  });
});

// Import a real artist and automatically fetch & store full historical discography
apiRouter.post('/careers/:id/artists/import', async (req, res) => {
  const careerId = Number(req.params.id);
  const {
    stageName,
    realName = '',
    nationality = '',
    genres = [],
    photoUrl = '',
    description = '',
    artistType = 'Artista',
    popularityHint = 55,
    externalIds = [],
  } = req.body;

  const career = db.prepare('SELECT current_year, current_month FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }
  if (!stageName || String(stageName).trim().length < 1) {
    res.status(400).json({ error: 'Selecione um artista real válido para importar.' });
    return;
  }

  const extList: Array<{ provider: string; external_id: string; external_url?: string }> = Array.isArray(externalIds)
    ? externalIds.filter((e: any) => e?.provider && e?.external_id)
    : [];

  // Duplicate guard by external IDs and normalized stage name
  for (const ext of extList) {
    const dup = db
      .prepare('SELECT artist_id FROM artist_external_ids WHERE career_id = ? AND provider = ? AND external_id = ?')
      .get(careerId, ext.provider, ext.external_id) as { artist_id: number } | undefined;
    if (dup) {
      res.status(409).json({
        error: `${stageName} já está cadastrado no catálogo desta carreira.`,
        existingArtistId: dup.artist_id,
      });
      return;
    }
  }
  const dupByName = db
    .prepare('SELECT id FROM artists WHERE career_id = ? AND LOWER(stage_name) = LOWER(?)')
    .get(careerId, String(stageName).trim()) as { id: number } | undefined;
  if (dupByName) {
    res.status(409).json({
      error: `${stageName} já faz parte do catálogo desta carreira.`,
      existingArtistId: dupByName.id,
    });
    return;
  }

  try {
    const fullData = await fetchRealArtistFullData({
      stageName: String(stageName).trim(),
      externalIds: extList,
      realName: String(realName || '').trim(),
      nationality: String(nationality || '').trim(),
      photoUrl: String(photoUrl || '').trim(),
      bio: String(description || '').trim(),
    });

    const rawPop = Math.max(20, Math.min(96, Number(fullData.popularity_hint || popularityHint) || 55));
    const tal = Math.max(54, Math.min(96, Math.round(58 + rawPop * 0.36)));
    const pot = Math.max(tal, Math.min(98, tal + 6));
    const finalGenres =
      fullData.genres.length > 0
        ? fullData.genres
        : Array.isArray(genres) && genres.length > 0
          ? genres
          : [];

    const profile = computeArtistPopularityProfile({
      stageName: fullData.stage_name,
      nationality: fullData.nationality || '',
      genres: finalGenres,
      spotifyPopularity: rawPop,
      historicalReleaseCount: fullData.releases?.length || 0,
      talent: tal,
      potential: pot,
      hasRealLabel: false,
      sourcesCount: fullData.sources_used.length,
    });

    db.exec('BEGIN TRANSACTION;');
    let newArtistId = 0;
    try {
      const ins = db.prepare(`
        INSERT INTO artists (
          career_id, stage_name, real_name, photo_url, nationality, genres_json,
          popularity_overall, popularity_global, popularity_national, popularity_international,
          popularity_regional, popularity_recent, popularity_historical,
          talent, potential, reputation, fan_engagement,
          public_recognition, commercial_relevance, catalog_strength,
          trend_score, trend_reason, market_tier, market_value,
          career_earnings, career_history_json, status, is_custom,
          bio, artist_type, source_attribution, estimated_data_notes, is_real,
          cultural_relevance, commercial_potential
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'free_agent', 0, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        careerId,
        fullData.stage_name,
        fullData.real_name || '',
        fullData.photo_url || '',
        fullData.nationality || '',
        JSON.stringify(finalGenres),
        profile.popularity_overall,
        profile.popularity_global,
        profile.popularity_national,
        profile.popularity_international,
        profile.popularity_regional,
        profile.popularity_recent,
        profile.popularity_historical,
        tal,
        pot,
        Math.round((profile.popularity_overall + tal) / 2),
        profile.fan_engagement,
        profile.public_recognition,
        profile.commercial_relevance,
        profile.catalog_strength,
        profile.trend_score,
        profile.trend_reason,
        profile.market_tier,
        profile.market_value,
        JSON.stringify([
          {
            year: career.current_year,
            month: career.current_month,
            event: `Artista real importado para o catálogo (${fullData.sources_used.join(', ') || 'APIs musicais'})`,
          },
        ]),
        fullData.bio || '',
        fullData.artist_type || artistType || 'Artista',
        fullData.sources_used.join(' · '),
        profile.estimated_data_notes,
        profile.cultural_relevance,
        profile.commercial_relevance
      );
      newArtistId = Number(ins.lastInsertRowid);

      db.prepare(`
        INSERT OR IGNORE INTO artist_career_stats (
          career_id, artist_id, total_simulated_streams, total_simulated_sales, total_simulated_revenue,
          peak_chart_position, awards_count, popularity_history_json, updated_year, updated_month
        ) VALUES (?, ?, 0, 0, 0, NULL, 0, ?, ?, ?)
      `).run(
        careerId,
        newArtistId,
        JSON.stringify([{ year: career.current_year, month: career.current_month, popularity: profile.popularity_overall, trend: profile.trend_score }]),
        career.current_year,
        career.current_month
      );

      const summary = syncHistoricalDiscographyToDb(careerId, newArtistId, fullData);
      db.exec('COMMIT;');

      res.status(201).json({
        state: getHydratedCareerState(careerId),
        importedArtistId: newArtistId,
        discographySummary: summary,
      });
    } catch (txErr) {
      db.exec('ROLLBACK;');
      throw txErr;
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Erro ao importar artista e discografia.' });
  }
});

function buildArtistProfilePayload(
  careerId: number,
  artistId: number,
  page = 1,
  pageSize = 10,
  releaseType = 'all'
): ArtistProfileResponse | null {
  const artistRaw = db.prepare(`
    SELECT a.*, c.name as competitor_label_name, c.corporate_group as competitor_corporate_group
    FROM artists a
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.id = ? AND a.career_id = ?
  `).get(artistId, careerId) as any;

  if (!artistRaw) return null;

  const externalIds = db
    .prepare('SELECT * FROM artist_external_ids WHERE career_id = ? AND artist_id = ? ORDER BY id ASC')
    .all(careerId, artistId) as any[];

  const normalizedGenres = safeJsonParse<string[]>(artistRaw.genres_json, []);
  const tableGenres = (
    db.prepare('SELECT genre FROM artist_genres WHERE artist_id = ?').all(artistId) as Array<{ genre: string }>
  ).map((g) => g.genre);
  const mergedGenres = Array.from(new Set([...normalizedGenres, ...tableGenres])).filter(Boolean);

  const typeFilterSql = releaseType && releaseType !== 'all' ? 'AND release_type = ?' : '';
  const countParams: any[] = [careerId, artistId];
  if (typeFilterSql) countParams.push(releaseType);

  const totalRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM historical_releases WHERE career_id = ? AND artist_id = ? ${typeFilterSql}`)
    .get(...countParams) as { cnt: number };

  const safePageSize = Math.max(5, Math.min(30, pageSize));
  const totalPages = Math.max(1, Math.ceil(totalRow.cnt / safePageSize));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const offset = (safePage - 1) * safePageSize;

  const relParams: any[] = [careerId, artistId];
  if (typeFilterSql) relParams.push(releaseType);
  relParams.push(safePageSize, offset);

  const histReleasesRaw = db.prepare(`
    SELECT * FROM historical_releases
    WHERE career_id = ? AND artist_id = ? ${typeFilterSql}
    ORDER BY
      CASE WHEN release_date = '' THEN 1 ELSE 0 END ASC,
      release_date DESC,
      id DESC
    LIMIT ? OFFSET ?
  `).all(...relParams) as any[];

  const histIds = histReleasesRaw.map((r) => r.id);
  const tracksByHistRel = new Map<number, any[]>();
  if (histIds.length > 0) {
    const placeholders = histIds.map(() => '?').join(',');
    const tracksRaw = db
      .prepare(
        `SELECT * FROM historical_tracks WHERE historical_release_id IN (${placeholders}) ORDER BY disc_number ASC, track_number ASC`
      )
      .all(...histIds) as any[];

    const trIds = tracksRaw.map((t) => t.id);
    const artistsByTrack = new Map<number, any[]>();
    const producersByTrack = new Map<number, any[]>();

    if (trIds.length > 0) {
      const trPh = trIds.map(() => '?').join(',');
      const taRows = db
        .prepare(`SELECT * FROM track_artists WHERE historical_track_id IN (${trPh}) ORDER BY CASE WHEN role = 'main' THEN 0 ELSE 1 END, id ASC`)
        .all(...trIds) as any[];
      for (const ta of taRows) {
        const arr = artistsByTrack.get(ta.historical_track_id) || [];
        arr.push({ artist_name: ta.artist_name, role: ta.role });
        artistsByTrack.set(ta.historical_track_id, arr);
      }

      const tpRows = db
        .prepare(`SELECT * FROM track_producers WHERE historical_track_id IN (${trPh}) ORDER BY id ASC`)
        .all(...trIds) as any[];
      for (const tp of tpRows) {
        const arr = producersByTrack.get(tp.historical_track_id) || [];
        arr.push({ producer_name: tp.producer_name, role: tp.role });
        producersByTrack.set(tp.historical_track_id, arr);
      }
    }

    for (const tr of tracksRaw) {
      const arr = tracksByHistRel.get(tr.historical_release_id) || [];
      arr.push({
        ...tr,
        artists: artistsByTrack.get(tr.id) || [],
        producers: producersByTrack.get(tr.id) || [],
      });
      tracksByHistRel.set(tr.historical_release_id, arr);
    }
  }

  const historicalReleases = histReleasesRaw.map((r) => ({
    ...r,
    tracks: tracksByHistRel.get(r.id) || [],
  }));

  // Game Releases (Music Empire simulated discography only)
  const gameReleasesRaw = db.prepare(`
    SELECT r.*, a.stage_name as main_artist_name,
           COALESCE(l.name, c.name, 'Independente') as owner_label_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ? AND r.main_artist_id = ?
    ORDER BY r.release_year DESC, r.release_month DESC, r.id DESC
  `).all(careerId, artistId) as any[];

  const gameTracks = db.prepare(`
    SELECT t.* FROM tracks t
    JOIN releases r ON r.id = t.release_id
    WHERE r.career_id = ? AND r.main_artist_id = ?
    ORDER BY t.track_number ASC
  `).all(careerId, artistId) as any[];
  const gtMap = new Map<number, any[]>();
  for (const gt of gameTracks) {
    const arr = gtMap.get(gt.release_id) || [];
    arr.push(gt);
    gtMap.set(gt.release_id, arr);
  }
  const gameReleases = gameReleasesRaw.map((r) => ({
    ...r,
    featured_artists: safeJsonParse<string[]>(r.featured_artists_json, []),
    producers: safeJsonParse<string[]>(r.producers_json, []),
    tracks: gtMap.get(r.id) || [],
  }));

  const contracts = db
    .prepare('SELECT * FROM contracts WHERE career_id = ? AND artist_id = ? ORDER BY id DESC')
    .all(careerId, artistId) as any[];

  const statsRow = db
    .prepare('SELECT * FROM artist_career_stats WHERE career_id = ? AND artist_id = ?')
    .get(careerId, artistId) as any;

  const careerStats = statsRow
    ? {
        total_simulated_streams: statsRow.total_simulated_streams,
        total_simulated_sales: statsRow.total_simulated_sales,
        total_simulated_revenue: statsRow.total_simulated_revenue,
        peak_chart_position: statsRow.peak_chart_position,
        awards_count: statsRow.awards_count,
        popularity_history: safeJsonParse<any[]>(statsRow.popularity_history_json, []),
      }
    : {
        total_simulated_streams: gameReleases.reduce((s, r) => s + (r.total_streams || 0), 0),
        total_simulated_sales: gameReleases.reduce((s, r) => s + (r.digital_sales || 0), 0),
        total_simulated_revenue: gameReleases.reduce((s, r) => s + (r.total_revenue || 0), 0),
        peak_chart_position: null,
        awards_count: 0,
        popularity_history: [],
      };

  const awardsRaw = db
    .prepare('SELECT * FROM awards WHERE career_id = ? AND artist_name = ? ORDER BY award_year DESC, id ASC')
    .all(careerId, artistRaw.stage_name) as any[];
  const awards = awardsRaw.map((aw) => ({
    ...aw,
    nominees: safeJsonParse<any[]>(aw.nominees_json, []),
  }));

  const latestPeriod = db
    .prepare('SELECT year, month FROM rankings WHERE career_id = ? ORDER BY year DESC, month DESC LIMIT 1')
    .get(careerId) as { year: number; month: number } | undefined;

  const rankings = latestPeriod
    ? (db
        .prepare(
          `SELECT * FROM rankings WHERE career_id = ? AND year = ? AND month = ? AND artist_name = ? ORDER BY position ASC`
        )
        .all(careerId, latestPeriod.year, latestPeriod.month, artistRaw.stage_name) as any[])
    : [];

  const artistNegotiationsRaw = db.prepare(`
    SELECT mn.*, a.stage_name as artist_name, c.name as competitor_label_name, c.corporate_group as competitor_corporate_group
    FROM market_negotiations mn
    JOIN artists a ON a.id = mn.artist_id
    LEFT JOIN competitor_labels c ON c.id = mn.target_competitor_id
    WHERE mn.career_id = ? AND mn.artist_id = ?
    ORDER BY mn.id DESC LIMIT 10
  `).all(careerId, artistId) as any[];
  const artistNegotiations = artistNegotiationsRaw.map((mn) => ({
    ...mn,
    competing_bids: safeJsonParse<any[]>(mn.competing_bids_json, []),
  }));

  const playerLabel = db.prepare('SELECT id, name, balance, equity, reputation, size_tier FROM labels WHERE career_id = ?').get(careerId) as any;
  const holdingCompetitor = artistRaw.competitor_label_id
    ? (db.prepare('SELECT id, name, budget, reputation, prestige, size_tier FROM competitor_labels WHERE id = ? AND career_id = ?').get(artistRaw.competitor_label_id, careerId) as any)
    : null;
  const compRosterValues = holdingCompetitor
    ? (db.prepare('SELECT market_value FROM artists WHERE career_id = ? AND competitor_label_id = ?').all(careerId, holdingCompetitor.id) as Array<{ market_value: number }>).map((r) => r.market_value)
    : [];
  const activeContract = contracts.find((c) => c.status === 'active' || c.status === 'expiring') || null;
  const economicsBreakdown = playerLabel
    ? calculateArtistEconomicsBreakdown({
        artist: artistRaw,
        playerLabel,
        holdingCompetitor,
        competitorRosterValues: compRosterValues,
        activeContract,
      })
    : undefined;

  return {
    artist: {
      ...artistRaw,
      genres: mergedGenres,
      career_history: safeJsonParse<any[]>(artistRaw.career_history_json, []),
      label_history: safeJsonParse<any[]>(artistRaw.label_history_json, []),
      external_ids: externalIds,
      historical_release_count: totalRow.cnt,
    },
    externalIds,
    historicalReleases,
    historicalTotal: totalRow.cnt,
    historicalPage: safePage,
    historicalPageSize: safePageSize,
    historicalTotalPages: totalPages,
    gameReleases,
    contracts,
    careerStats,
    awards,
    rankings,
    negotiations: artistNegotiations,
    economicsBreakdown,
  };
}

// Get individual real artist profile (with paginated real discography + simulated career)
apiRouter.get('/careers/:id/artists/:artistId', async (req, res) => {
  const careerId = Number(req.params.id);
  const artistId = Number(req.params.artistId);
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 10);
  const releaseType = String(req.query.releaseType || 'all');

  const artistRow = db
    .prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?')
    .get(artistId, careerId) as any;
  if (!artistRow) {
    res.status(404).json({ error: 'Artista não encontrado.' });
    return;
  }

  // Auto-sync real discography on first view if this seeded real artist has never synced yet
  if (!artistRow.discography_synced_at) {
    try {
      const extIds = db
        .prepare('SELECT provider, external_id, external_url FROM artist_external_ids WHERE artist_id = ?')
        .all(artistId) as Array<{ provider: string; external_id: string; external_url: string }>;
      const fullData = await fetchRealArtistFullData({
        stageName: artistRow.stage_name,
        externalIds: extIds,
        realName: artistRow.real_name,
        nationality: artistRow.nationality,
        photoUrl: artistRow.photo_url,
        bio: artistRow.bio,
      });
      db.exec('BEGIN TRANSACTION;');
      try {
        syncHistoricalDiscographyToDb(careerId, artistId, fullData);
        db.exec('COMMIT;');
      } catch (e) {
        db.exec('ROLLBACK;');
        throw e;
      }
    } catch {
      // Non-fatal on first auto-view; user can click Atualizar Discografia manually
    }
  }

  const profile = buildArtistProfilePayload(careerId, artistId, page, pageSize, releaseType);
  if (!profile) {
    res.status(404).json({ error: 'Artista não encontrado.' });
    return;
  }
  res.json(profile);
});

// Refresh real historical discography from APIs without duplicating or deleting old history
apiRouter.post('/careers/:id/artists/:artistId/refresh-discography', async (req, res) => {
  const careerId = Number(req.params.id);
  const artistId = Number(req.params.artistId);
  const artistRow = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(artistId, careerId) as any;
  if (!artistRow) {
    res.status(404).json({ error: 'Artista não encontrado.' });
    return;
  }

  try {
    const extIds = db
      .prepare('SELECT provider, external_id, external_url FROM artist_external_ids WHERE artist_id = ?')
      .all(artistId) as Array<{ provider: string; external_id: string; external_url: string }>;

    const fullData = await fetchRealArtistFullData({
      stageName: artistRow.stage_name,
      externalIds: extIds,
      realName: artistRow.real_name,
      nationality: artistRow.nationality,
      photoUrl: artistRow.photo_url,
      bio: artistRow.bio,
    });

    db.exec('BEGIN TRANSACTION;');
    let summary;
    try {
      summary = syncHistoricalDiscographyToDb(careerId, artistId, fullData);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const profile = buildArtistProfilePayload(careerId, artistId, 1, 10, 'all');
    res.json({
      profile,
      summary,
      state: getHydratedCareerState(careerId),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Não foi possível atualizar a discografia nas APIs.' });
  }
});

// Sign contract with an artist
apiRouter.post('/careers/:id/contracts/sign', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    artistId,
    durationMonths = 12,
    signingBonus = 50000,
    advanceAmount = 0,
    monthlySalary = 3500,
    royaltySplitArtist = 0.25,
    projectsRequired = 2,
    exclusivity = true,
    contractType = 'exclusive',
    masterRightsPct = 80,
    distributionRights = 'Exclusiva Global',
    autoRenew = false,
    marketingCommitment = 0,
    productionCommitment = 0,
    creativeFreedom = 65,
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(Number(artistId), careerId) as any;

  if (!career || !label || !artist) {
    res.status(404).json({ error: 'Registro não encontrado.' });
    return;
  }
  if (artist.status !== 'free_agent') {
    res.status(400).json({ error: 'Este artista já possui contrato ativo com outra gravadora.' });
    return;
  }

  const dur = Math.max(6, Math.min(60, Number(durationMonths)));
  const proj = Math.max(1, Number(projectsRequired));
  const maxFeasibleProjects = Math.max(1, Math.floor(dur / 3));
  if (proj > maxFeasibleProjects) {
    res.status(400).json({
      error: `Prazo incompatível: um contrato de ${dur} meses comporta no máximo ${maxFeasibleProjects} projeto(s) obrigatório(s).`,
    });
    return;
  }

  const econ = calculateArtistEconomicsBreakdown({ artist, playerLabel: label });
  if (!econ.can_afford_signing) {
    res.status(400).json({ error: econ.affordability_reason || 'Capacidade financeira/estrutura insuficiente para este nível de artista.' });
    return;
  }

  const emps = db.prepare('SELECT * FROM employees WHERE career_id = ? AND label_id = ?').all(careerId, label.id) as any[];
  const deptBonus = computeDepartmentBonuses(emps);

  const bonus = Math.max(0, Number(signingBonus));
  const advance = Math.max(0, Number(advanceAmount));
  const upfrontTotal = bonus + advance;
  const salary = Math.max(0, Number(monthlySalary));
  const split = Math.max(0.1, Math.min(0.75, Number(royaltySplitArtist)));
  const isExclusive = contractType === 'distribution' ? 0 : exclusivity ? 1 : 0;
  const masterPct = Math.max(20, Math.min(100, Number(masterRightsPct) || (contractType === 'distribution' ? 35 : 80)));
  const mktCommit = Math.max(0, Number(marketingCommitment) || econ.recommended_marketing_commitment);
  const prodCommit = Math.max(0, Number(productionCommitment) || econ.recommended_production_budget);
  const freedom = Math.max(20, Math.min(100, Number(creativeFreedom) || 65));

  if (label.balance < upfrontTotal) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(upfrontTotal)} necessários) para pagar o valor de contratação e adiantamento.` });
    return;
  }

  const pkgScore = scoreContractPackage({
    marketValue: artist.market_value,
    artistGenres: safeJsonParse<string[]>(artist.genres_json, ['Pop']),
    artistPopularity: artist.popularity_overall,
    artistCulturalRelevance: artist.cultural_relevance || 55,
    signingBonus: bonus,
    advanceAmount: advance,
    monthlySalary: salary,
    durationMonths: dur,
    royaltySplit: split,
    marketingCommitment: mktCommit,
    productionCommitment: prodCommit,
    creativeFreedom: freedom,
    masterRightsPct: masterPct,
    exclusivity: isExclusive,
    labelReputation: label.reputation || 20,
    labelSizeTier: label.size_tier || 1,
    labelGenres: safeJsonParse<string[]>(label.genres_json, ['Pop']),
    arBonus: deptBonus.arBonus,
    relationshipScore: artist.relationship_score || 60,
  });

  const tierCfg = getTierConfig(artist.market_tier);
  const requiredPkgScore = (contractType === 'distribution' ? 36 : 44) + (tierCfg.rankOrder - 1) * 4.2;
  if (pkgScore.totalScore < requiredPkgScore) {
    res.status(400).json({
      error: `${artist.stage_name} recusou a proposta (Nota do pacote: ${pkgScore.totalScore.toFixed(0)}/${requiredPkgScore.toFixed(0)}). Ajuste luvas, adiantamento, salário, marketing ou liberdade criativa (Valor de mercado: ${formatUSD(artist.market_value)}).`,
    });
    return;
  }

  const end = addMonths(career.current_year, career.current_month, dur);
  const termPenalty = Math.max(2500, Math.round(salary * 3 + artist.market_value * 0.12));

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO contracts (
        career_id, artist_id, label_id, duration_months, signing_bonus, advance_amount, monthly_salary,
        royalty_split_artist, projects_required, projects_completed, exclusivity,
        start_year, start_month, end_year, end_month, months_remaining, status,
        contract_type, master_rights_pct, distribution_rights, termination_penalty, auto_renew,
        marketing_commitment, production_commitment, creative_freedom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      careerId, artist.id, label.id, dur, bonus, advance, salary, split, proj, isExclusive,
      career.current_year, career.current_month, end.year, end.month, dur,
      contractType, masterPct, distributionRights, termPenalty, autoRenew ? 1 : 0,
      mktCommit, prodCommit, freedom
    );

    const hist = safeJsonParse<any[]>(artist.career_history_json, []);
    hist.unshift({ year: career.current_year, month: career.current_month, event: `Assinou contrato de ${dur} meses com ${label.name}` });

    const labelHist = safeJsonParse<any[]>(artist.label_history_json, []);
    labelHist.unshift({
      label_name: label.name,
      imprint: label.name,
      period: `Desde ${String(career.current_month).padStart(2, '0')}/${career.current_year}`,
      contract_type: contractType,
      note: 'Contrato firmado diretamente com a gravadora do jogador.',
    });

    db.prepare(`
      UPDATE artists
      SET label_id = ?, competitor_label_id = NULL, status = 'signed_player',
          contract_status_type = ?, current_imprint = ?, contract_months_remaining = ?,
          negotiation_status = 'idle', career_history_json = ?, label_history_json = ?
      WHERE id = ?
    `).run(
      label.id,
      contractType === 'distribution' ? 'distribution' : 'signed',
      label.name,
      dur,
      JSON.stringify(hist.slice(0, 20)),
      JSON.stringify(labelHist.slice(0, 12)),
      artist.id
    );

    db.prepare(`
      INSERT INTO market_transfers (
        career_id, artist_id, artist_name, from_label_name, to_label_name,
        transfer_type, transfer_fee, contract_summary, year, month
      ) VALUES (?, ?, ?, ?, ?, 'signing', ?, ?, ?, ?)
    `).run(
      careerId,
      artist.id,
      artist.stage_name,
      artist.contract_status_type === 'independent' ? 'Independente' : 'Mercado Livre',
      label.name,
      upfrontTotal,
      `${dur} meses · ${Math.round(split * 100)}% split artista · ${masterPct}% masters`,
      career.current_year,
      career.current_month
    );

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(upfrontTotal, label.id);

    if (upfrontTotal > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Contratos', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Contratação e adiantamento — ${artist.stage_name}`, upfrontTotal, artist.id);
    }

    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id)
      VALUES (?, ?, ?, ?, ?, 'Contratos', 'positive', ?)
    `).run(
      careerId, career.current_year, career.current_month,
      `${label.name} anuncia contratação de ${artist.stage_name}`,
      `O acordo de ${dur} meses reforça o elenco da gravadora com previsão de ${proj} projeto(s).`,
      artist.id
    );

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Renew contract
apiRouter.post('/careers/:id/contracts/:contractId/renew', (req, res) => {
  const careerId = Number(req.params.id);
  const contractId = Number(req.params.contractId);
  const { additionalMonths = 12, renewalBonus = 40000, monthlySalary, royaltySplitArtist, projectsRequired = 1 } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const contract = db.prepare('SELECT * FROM contracts WHERE id = ? AND career_id = ?').get(contractId, careerId) as any;
  if (!career || !label || !contract) {
    res.status(404).json({ error: 'Contrato não encontrado.' });
    return;
  }

  const addDur = Math.max(6, Math.min(48, Number(additionalMonths)));
  const newTotalRem = contract.months_remaining + addDur;
  const proj = Math.max(1, Number(projectsRequired));
  if (proj > Math.floor(newTotalRem / 3)) {
    res.status(400).json({ error: `O tempo total restante (${newTotalRem} meses) não comporta ${proj} novos projetos.` });
    return;
  }

  const bonus = Math.max(0, Number(renewalBonus));
  if (label.balance < bonus) {
    res.status(400).json({ error: 'Saldo insuficiente para o bônus de renovação.' });
    return;
  }

  const newEnd = addMonths(career.current_year, career.current_month, newTotalRem);
  const salary = monthlySalary !== undefined ? Math.max(0, Number(monthlySalary)) : contract.monthly_salary;
  const split = royaltySplitArtist !== undefined ? Math.max(0.1, Math.min(0.75, Number(royaltySplitArtist))) : contract.royalty_split_artist;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE contracts
      SET duration_months = duration_months + ?,
          months_remaining = ?,
          monthly_salary = ?,
          royalty_split_artist = ?,
          projects_required = projects_required + ?,
          end_year = ?, end_month = ?,
          status = 'active', renewal_requested = 0
      WHERE id = ?
    `).run(addDur, newTotalRem, salary, split, proj, newEnd.year, newEnd.month, contract.id);

    if (bonus > 0) {
      db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(bonus, label.id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Contratos', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, 'Bônus de renovação contratual', bonus, contract.artist_id);
    }

    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Terminate contract early
apiRouter.post('/careers/:id/contracts/:contractId/terminate', (req, res) => {
  const careerId = Number(req.params.id);
  const contractId = Number(req.params.contractId);
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const contract = db.prepare('SELECT * FROM contracts WHERE id = ? AND career_id = ?').get(contractId, careerId) as any;

  if (!career || !label || !contract) {
    res.status(404).json({ error: 'Contrato não encontrado.' });
    return;
  }

  const penalty = Math.round(contract.monthly_salary * Math.min(6, contract.months_remaining) * 0.5);
  if (label.balance < penalty) {
    res.status(400).json({ error: `Saldo insuficiente para multa rescisória (${formatUSD(penalty)}).` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE contracts SET status = ?, months_remaining = 0 WHERE id = ?').run('terminated', contract.id);
    db.prepare('UPDATE artists SET label_id = NULL, status = ? WHERE id = ?').run('free_agent', contract.artist_id);
    if (penalty > 0) {
      db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(penalty, label.id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Contratos', 'Rescisão contratual antecipada', ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, penalty, contract.artist_id);
    }
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create musical release (single, ep, album, deluxe, live, compilation)
apiRouter.post('/careers/:id/releases', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    title,
    type = 'single',
    mainArtistId,
    featuredArtists = [],
    coverUrl = '/src/assets/images/album_cover_neon_noir_1796931289841.jpg',
    genre = 'Pop',
    tracks = [],
    producers = ['Produção Interna'],
    songwriters = [],
    concept = '',
    visualIdentity = 'Minimalista Contemporâneo',
    collabTerms = {},
    releaseYear,
    releaseMonth,
    productionBudget = 25000,
    marketingBudget = 15000,
    distributor,
    initialStatus = 'production',
    launchStrategy = 'Lançamento Completo Tradicional',
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ? AND label_id = ?').get(Number(mainArtistId), careerId, label?.id) as any;

  if (!career || !label || !artist) {
    res.status(400).json({ error: 'Selecione um artista contratado pela sua gravadora.' });
    return;
  }
  if (!title || String(title).trim().length < 2) {
    res.status(400).json({ error: 'Informe o título do lançamento.' });
    return;
  }

  const collabFee = Number(collabTerms?.fee || 0);
  const prodBudget = Math.max(5000, Number(productionBudget));
  const mktBudget = Math.max(0, Number(marketingBudget));
  const totalCost = prodBudget + mktBudget + collabFee;

  if (label.balance < totalCost) {
    res.status(400).json({ error: 'Saldo insuficiente para cobrir produção, marketing e cachê de colaboração.' });
    return;
  }

  const trackList: Array<{ title: string; feat_artist_name?: string; is_single?: boolean }> =
    Array.isArray(tracks) && tracks.length > 0
      ? tracks
      : [{ title: String(title).trim(), is_single: true }];

  const relYear = Number(releaseYear) || career.current_year;
  const relMonth = Number(releaseMonth) || (career.current_month === 12 ? 1 : career.current_month + 1);
  const actualYear = (relYear < career.current_year || (relYear === career.current_year && relMonth < career.current_month))
    ? career.current_year
    : relYear;
  const actualMonth = (relYear === career.current_year && relMonth < career.current_month)
    ? career.current_month
    : relMonth;

  db.exec('BEGIN TRANSACTION;');
  try {
    const resRel = db.prepare(`
      INSERT INTO releases (
        career_id, title, type, main_artist_id, featured_artists_json, label_id, competitor_label_id,
        cover_url, genre, track_count, producers_json, release_year, release_month,
        production_budget, marketing_budget, distributor, status, launch_strategy, quality_score, hype_score,
        concept, songwriters_json, visual_identity, collab_terms_json, is_simulated
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      careerId,
      String(title).trim(),
      type,
      artist.id,
      JSON.stringify(featuredArtists),
      label.id,
      coverUrl,
      genre,
      trackList.length,
      JSON.stringify(producers),
      actualYear,
      actualMonth,
      prodBudget,
      mktBudget,
      distributor || label.active_distributor,
      initialStatus,
      launchStrategy,
      Math.min(95, Math.round(artist.talent * 0.72 + label.studio_level * 3)),
      Math.min(90, Math.round(artist.popularity_overall * 0.6 + Math.sqrt(mktBudget / 1000) * 2)),
      concept,
      JSON.stringify(Array.isArray(songwriters) ? songwriters : []),
      visualIdentity,
      JSON.stringify(collabTerms || {})
    );
    const releaseId = Number(resRel.lastInsertRowid);

    const insTrack = db.prepare(`
      INSERT INTO tracks (career_id, release_id, track_number, title, duration_sec, feat_artist_name, quality_score, popularity, is_single)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    trackList.forEach((tr, idx) => {
      insTrack.run(
        careerId,
        releaseId,
        idx + 1,
        tr.title || `Faixa ${idx + 1}`,
        175 + ((idx * 19) % 70),
        tr.feat_artist_name || '',
        Math.min(95, Math.round(artist.talent * 0.7 + (tr.is_single ? 5 : 0))),
        artist.popularity_overall,
        tr.is_single || idx === 0 ? 1 : 0
      );
    });

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(totalCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
      VALUES (?, ?, ?, ?, 'expense', 'Produção', ?, ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Produção musical — ${title}`, prodBudget, artist.id, releaseId);

    if (mktBudget > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
        VALUES (?, ?, ?, ?, 'expense', 'Marketing', ?, ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Verba inicial de lançamento — ${title}`, mktBudget, artist.id, releaseId);
    }

    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
      VALUES (?, ?, ?, ?, ?, 'Lançamentos', 'positive', ?, ?)
    `).run(
      careerId, career.current_year, career.current_month,
      `${artist.stage_name} anuncia projeto "${title}"`,
      `Previsto para ${String(actualMonth).padStart(2, '0')}/${actualYear} pela ${label.name}.`,
      artist.id, releaseId
    );

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Advance release stage (planning -> production -> promotion)
apiRouter.patch('/careers/:id/releases/:releaseId/status', (req, res) => {
  const careerId = Number(req.params.id);
  const releaseId = Number(req.params.releaseId);
  const { status } = req.body;
  const allowed = ['planning', 'production', 'promotion'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Status inválido.' });
    return;
  }
  db.prepare('UPDATE releases SET status = ? WHERE id = ? AND career_id = ?').run(status, releaseId, careerId);
  res.json(getHydratedCareerState(careerId));
});

// Promote an album track to a focused promotional single
apiRouter.post('/careers/:id/tracks/:trackId/promote-single', (req, res) => {
  const careerId = Number(req.params.id);
  const trackId = Number(req.params.trackId);
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const track = db.prepare(`
    SELECT t.*, r.label_id, r.main_artist_id FROM tracks t
    JOIN releases r ON r.id = t.release_id
    WHERE t.id = ? AND t.career_id = ?
  `).get(trackId, careerId) as any;

  if (!career || !label || !track || track.label_id !== label.id) {
    res.status(404).json({ error: 'Faixa não encontrada no catálogo da sua gravadora.' });
    return;
  }
  const promoCost = 18000;
  if (label.balance < promoCost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(promoCost)}) para promover faixa a single de trabalho.` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE tracks SET is_single = 1, popularity = MIN(100, popularity + 8) WHERE id = ?').run(track.id);
    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(promoCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
      VALUES (?, ?, ?, ?, 'expense', 'Marketing', ?, ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Promoção de Single — ${track.title}`, promoCost, track.main_artist_id, track.release_id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Launch marketing campaign
apiRouter.post('/careers/:id/campaigns', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    artistId,
    releaseId = null,
    campaignType,
    title,
    budget = 25000,
    durationMonths = 2,
    channelCategory = 'marketing',
    targetRegion = 'Nacional',
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }

  const cost = Math.max(5000, Number(budget));
  const dur = Math.max(1, Math.min(6, Number(durationMonths)));
  if (label.balance < cost) {
    res.status(400).json({ error: 'Saldo insuficiente para esta campanha.' });
    return;
  }

  const impact = Math.min(48, Math.round(Math.sqrt(cost / 1000) * 3.8 + (channelCategory === 'radio' ? 7 : channelCategory === 'media' ? 6 : 4)));

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO marketing_campaigns (
        career_id, label_id, artist_id, release_id, campaign_type, title,
        budget, duration_months, months_remaining, impact_score, status, start_year, start_month,
        channel_category, target_region
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `).run(
      careerId, label.id, Number(artistId), releaseId ? Number(releaseId) : null,
      campaignType, title || `${campaignType} Estratégica`, cost, dur, dur, impact,
      career.current_year, career.current_month, channelCategory, targetRegion
    );

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(cost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
      VALUES (?, ?, ?, ?, 'expense', ?, ?, ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, channelCategory === 'radio' ? 'Rádio & Mídia' : 'Marketing', `Campanha: ${title || campaignType}`, cost, Number(artistId), releaseId ? Number(releaseId) : null);

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create Festival
apiRouter.post('/careers/:id/festivals', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    name,
    location = 'São Paulo, Brasil',
    eventYear,
    eventMonth,
    durationDays = 2,
    capacity = 15000,
    stagesCount = 2,
    budget = 120000,
    ticketPrice = 160,
    sponsors = [],
    logoColor = '#7C3AED',
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }

  const festBudget = Math.max(30000, Number(budget));
  if (label.balance < festBudget) {
    res.status(400).json({ error: 'Saldo insuficiente para o orçamento inicial do festival.' });
    return;
  }

  const sponsorArr = Array.isArray(sponsors) ? sponsors : [];
  const sponsorRev = sponsorArr.reduce((sum: number, s: any) => sum + (Number(s.value) || 0), 0);

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO festivals (
        career_id, organizer_type, organizer_id, name, logo_color, location,
        event_year, event_month, duration_days, capacity, stages_count,
        budget, ticket_price, sponsors_json, sponsorship_revenue, status
      ) VALUES (?, 'player', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned')
    `).run(
      careerId, label.id, name || 'Pulse Music Festival', logoColor, location,
      Number(eventYear) || career.current_year,
      Number(eventMonth) || Math.min(12, career.current_month + 2),
      Math.max(1, Number(durationDays)),
      Math.max(1000, Number(capacity)),
      Math.max(1, Number(stagesCount)),
      festBudget,
      Math.max(30, Number(ticketPrice)),
      JSON.stringify(sponsorArr),
      sponsorRev
    );

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(festBudget, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'Festivais', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Produção inicial — ${name || 'Festival'}`, festBudget);

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Add artist to festival lineup
apiRouter.post('/careers/:id/festivals/:festivalId/lineup', (req, res) => {
  const careerId = Number(req.params.id);
  const festivalId = Number(req.params.festivalId);
  const { artistId, stageName = 'Palco Principal', dayNumber = 1, isHeadliner = false, performanceTime = '22:00' } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const fest = db.prepare('SELECT * FROM festivals WHERE id = ? AND career_id = ?').get(festivalId, careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(Number(artistId), careerId) as any;

  if (!career || !label || !fest || !artist) {
    res.status(404).json({ error: 'Festival ou artista não encontrado.' });
    return;
  }

  const isOwnArtist = artist.label_id === label.id;
  const fee = isOwnArtist ? Math.round(artist.market_value * 0.04) : Math.round(artist.market_value * 0.14);

  if (label.balance < fee) {
    res.status(400).json({ error: `Saldo insuficiente para cachê (${formatUSD(fee)}).` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    const slotCount = (db.prepare('SELECT COUNT(*) as cnt FROM festival_lineups WHERE festival_id = ?').get(festivalId) as any).cnt;
    db.prepare(`
      INSERT INTO festival_lineups (career_id, festival_id, artist_id, stage_name, day_number, slot_order, is_headliner, fee, performance_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(careerId, festivalId, artist.id, stageName, Math.max(1, Number(dayNumber)), slotCount + 1, isHeadliner ? 1 : 0, fee, performanceTime);

    db.prepare('UPDATE festivals SET artist_fees_total = artist_fees_total + ? WHERE id = ?').run(fee, festivalId);
    if (fee > 0) {
      db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(fee, label.id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Cachês', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Cachê ${artist.stage_name} — ${fest.name}`, fee, artist.id);
    }

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Remove slot from planned festival lineup
apiRouter.delete('/careers/:id/festivals/:festivalId/lineup/:slotId', (req, res) => {
  const careerId = Number(req.params.id);
  const festivalId = Number(req.params.festivalId);
  const slotId = Number(req.params.slotId);
  const slot = db.prepare('SELECT * FROM festival_lineups WHERE id = ? AND festival_id = ? AND career_id = ?').get(slotId, festivalId, careerId) as any;
  if (!slot) {
    res.status(404).json({ error: 'Atração não encontrada no line-up.' });
    return;
  }
  db.prepare('DELETE FROM festival_lineups WHERE id = ?').run(slotId);
  db.prepare('UPDATE festivals SET artist_fees_total = MAX(0, artist_fees_total - ?) WHERE id = ?').run(slot.fee, festivalId);
  res.json(getHydratedCareerState(careerId));
});

// Submit player artist to perform at a competitor-organized festival
apiRouter.post('/careers/:id/festivals/:festivalId/submit-artist', (req, res) => {
  const careerId = Number(req.params.id);
  const festivalId = Number(req.params.festivalId);
  const { artistId } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const fest = db.prepare("SELECT * FROM festivals WHERE id = ? AND career_id = ? AND organizer_type = 'competitor' AND status = 'planned'").get(festivalId, careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ? AND label_id = ?').get(Number(artistId), careerId, label?.id) as any;

  if (!career || !label || !fest || !artist) {
    res.status(400).json({ error: 'Festival concorrente ou artista próprio inválido.' });
    return;
  }

  const already = db.prepare('SELECT id FROM festival_lineups WHERE festival_id = ? AND artist_id = ?').get(festivalId, artist.id);
  if (already) {
    res.status(400).json({ error: `${artist.stage_name} já está confirmado neste festival.` });
    return;
  }

  const payoutFee = Math.round(artist.market_value * 0.09);
  const labelCut = Math.round(payoutFee * 0.4);
  const artistCut = payoutFee - labelCut;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO festival_lineups (career_id, festival_id, artist_id, stage_name, day_number, slot_order, is_headliner, fee, performance_time)
      VALUES (?, ?, ?, 'Palco Convidados', 2, 3, 0, ?, '20:30')
    `).run(careerId, festivalId, artist.id, payoutFee);
    db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(labelCut, label.id);
    db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, popularity_overall = MIN(100, popularity_overall + 2) WHERE id = ?')
      .run(artistCut, artist.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'income', 'Cachês de Festivais', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Participação de ${artist.stage_name} em ${fest.name}`, labelCut, artist.id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create Artist Tour
apiRouter.post('/careers/:id/tours', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    artistId,
    name,
    countries = ['Brasil'],
    cities = ['São Paulo', 'Rio de Janeiro', 'Belo Horizonte', 'Curitiba'],
    startYear,
    startMonth,
    durationMonths = 2,
    venueCapacity = 4500,
    ticketPrice = 110,
    showStructure = 'Arena',
    budget = 65000,
    eventType = 'national_tour',
    setlist = [],
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ? AND label_id = ?').get(Number(artistId), careerId, label?.id) as any;

  if (!career || !label || !artist) {
    res.status(400).json({ error: 'Selecione um artista contratado pela gravadora.' });
    return;
  }

  const tourBudget = Math.max(8000, Number(budget));
  if (label.balance < tourBudget) {
    res.status(400).json({ error: 'Saldo insuficiente para custear a estrutura do evento/turnê.' });
    return;
  }

  const cityList = Array.isArray(cities) && cities.length > 0 ? cities : ['São Paulo', 'Rio de Janeiro'];
  const countryList = Array.isArray(countries) && countries.length > 0 ? countries : ['Brasil'];
  const dur = Math.max(1, Math.min(12, Number(durationMonths)));
  const sYear = Number(startYear) || career.current_year;
  const sMonth = Number(startMonth) || (career.current_month === 12 ? 1 : career.current_month + 1);
  const cap = Math.max(400, Number(venueCapacity));
  const tPrice = eventType === 'charity' ? 0 : Math.max(25, Number(ticketPrice));

  db.exec('BEGIN TRANSACTION;');
  try {
    const resTour = db.prepare(`
      INSERT INTO tours (
        career_id, artist_id, label_id, name, countries_json, cities_json,
        start_year, start_month, duration_months, total_shows, venue_capacity,
        ticket_price, show_structure, budget, status, event_type, setlist_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?)
    `).run(
      careerId, artist.id, label.id, name || `${artist.stage_name} World Tour`,
      JSON.stringify(countryList), JSON.stringify(cityList),
      sYear, sMonth, dur, cityList.length, cap, tPrice, showStructure, tourBudget,
      eventType, JSON.stringify(Array.isArray(setlist) ? setlist : [])
    );
    const tourId = Number(resTour.lastInsertRowid);

    const insShow = db.prepare(`
      INSERT INTO tour_shows (career_id, tour_id, city, country, venue_name, capacity, ticket_price, show_month, show_year)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    cityList.forEach((city: string, idx: number) => {
      const monthOffset = Math.floor((idx / cityList.length) * dur);
      const d = addMonths(sYear, sMonth, monthOffset);
      const country = countryList[idx % countryList.length];
      insShow.run(careerId, tourId, city, country, `Arena ${city}`, cap, tPrice, d.month, d.year);
    });

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(tourBudget, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'expense', 'Turnês', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Estrutura e logística — ${name || artist.stage_name}`, tourBudget, artist.id);

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Corporate expansion, international markets, distributor & partnerships
apiRouter.post('/careers/:id/expand', (req, res) => {
  const careerId = Number(req.params.id);
  const { action, target } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Gravadora não encontrada.' });
    return;
  }

  let cost = 0;
  let desc = '';

  db.exec('BEGIN TRANSACTION;');
  try {
    if (action === 'upgrade_studio') {
      cost = label.studio_level * 180000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para expandir o estúdio.');
      desc = `Expansão do Estúdio para Nível ${label.studio_level + 1}`;
      db.prepare('UPDATE labels SET balance = balance - ?, studio_level = studio_level + 1, monthly_fixed_cost = monthly_fixed_cost + 4500 WHERE id = ?')
        .run(cost, label.id);
    } else if (action === 'upgrade_marketing') {
      cost = label.marketing_dept_level * 140000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para ampliar o departamento de marketing.');
      desc = `Ampliação do Departamento de Marketing (Nível ${label.marketing_dept_level + 1})`;
      db.prepare('UPDATE labels SET balance = balance - ?, marketing_dept_level = marketing_dept_level + 1, monthly_fixed_cost = monthly_fixed_cost + 3500 WHERE id = ?')
        .run(cost, label.id);
    } else if (action === 'hire_staff') {
      cost = 45000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para contratar equipe.');
      desc = 'Contratação de equipe de A&R e Gestão (+3 profissionais)';
      db.prepare('UPDATE labels SET balance = balance - ?, staff_count = staff_count + 3, monthly_fixed_cost = monthly_fixed_cost + 6000 WHERE id = ?')
        .run(cost, label.id);
    } else if (action === 'unlock_territory') {
      const territories = safeJsonParse<string[]>(label.unlocked_territories_json, []);
      if (territories.includes(target)) throw new Error('Território já desbloqueado.');
      cost = 220000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para abrir filial internacional.');
      territories.push(target);
      desc = `Abertura de operação internacional: ${target}`;
      db.prepare('UPDATE labels SET balance = balance - ?, unlocked_territories_json = ?, international_reach = MIN(100, international_reach + 15) WHERE id = ?')
        .run(cost, JSON.stringify(territories), label.id);
    } else if (action === 'set_distributor') {
      const distroCosts: Record<string, number> = {
        'IndiStream Digital': 0,
        'Pulse Global Distro': 95000,
        'Aether Worldwide': 280000,
        'Sovereign Master Network': 650000,
      };
      cost = distroCosts[target] ?? 100000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para assinar com esta distribuidora.');
      desc = `Contrato de distribuição com ${target}`;
      db.prepare('UPDATE labels SET balance = balance - ?, active_distributor = ? WHERE id = ?')
        .run(cost, target, label.id);
    } else if (action === 'add_partnership') {
      const parts = safeJsonParse<string[]>(label.partnerships_json, []);
      if (parts.includes(target)) throw new Error('Parceria já ativa.');
      cost = 110000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para firmar parceria estratégica.');
      parts.push(target);
      desc = `Parceria estratégica firmada: ${target}`;
      db.prepare('UPDATE labels SET balance = balance - ?, partnerships_json = ?, reputation = MIN(100, reputation + 3) WHERE id = ?')
        .run(cost, JSON.stringify(parts), label.id);
    } else if (action === 'own_distributor') {
      if (label.has_own_distributor) throw new Error('Rede de distribuição própria já está ativa.');
      cost = 850000;
      if (label.balance < cost) throw new Error(`Saldo insuficiente (${formatUSD(cost)}) para construir rede de distribuição própria.`);
      desc = 'Inauguração da Rede Proprietária de Distribuição (98% repasse)';
      db.prepare("UPDATE labels SET balance = balance - ?, has_own_distributor = 1, active_distributor = 'Rede Própria da Gravadora', reputation = MIN(100, reputation + 6) WHERE id = ?")
        .run(cost, label.id);
    } else if (action === 'agency_division') {
      if (label.has_agency_division) throw new Error('Divisão de agenciamento já ativa.');
      cost = 420000;
      if (label.balance < cost) throw new Error(`Saldo insuficiente (${formatUSD(cost)}) para fundar divisão de agenciamento.`);
      desc = 'Abertura da Divisão de Gestão de Carreiras & Agenciamento';
      db.prepare('UPDATE labels SET balance = balance - ?, has_agency_division = 1, reputation = MIN(100, reputation + 4) WHERE id = ?')
        .run(cost, label.id);
    } else {
      throw new Error('Ação de expansão desconhecida.');
    }

    if (cost > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
        VALUES (?, ?, ?, ?, 'expense', 'Expansão & Distribuição', ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, desc, cost);
    }

    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type)
      VALUES (?, ?, ?, ?, ?, 'Expansão', 'positive')
    `).run(careerId, career.current_year, career.current_month, `${label.name}: ${desc}`, `A gravadora amplia sua presença estratégica na indústria.`, );

    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: err.message });
  }
});

// Configure certification criteria
apiRouter.post('/careers/:id/certification-config', (req, res) => {
  const careerId = Number(req.params.id);
  const { goldStreams, platinumStreams, diamondStreams } = req.body;
  const g = Math.max(1000000, Number(goldStreams) || 10000000);
  const p = Math.max(g * 2, Number(platinumStreams) || 25000000);
  const d = Math.max(p * 2, Number(diamondStreams) || 100000000);

  db.prepare(`
    UPDATE careers SET cert_gold_streams = ?, cert_platinum_streams = ?, cert_diamond_streams = ?
    WHERE id = ?
  `).run(g, p, d, careerId);

  res.json(getHydratedCareerState(careerId));
});

// Query historical rankings for any year & month
apiRouter.get('/careers/:id/rankings', (req, res) => {
  const careerId = Number(req.params.id);
  const year = Number(req.query.year);
  const month = Number(req.query.month);
  if (!year || !month) {
    res.status(400).json({ error: 'Informe ano e mês.' });
    return;
  }
  const rows = db.prepare(`
    SELECT * FROM rankings WHERE career_id = ? AND year = ? AND month = ?
    ORDER BY chart_name ASC, position ASC
  `).all(careerId, year, month);
  res.json(rows);
});

// Add extra show date to an active/planned tour
apiRouter.post('/careers/:id/tours/:tourId/add-show', (req, res) => {
  const careerId = Number(req.params.id);
  const tourId = Number(req.params.tourId);
  const { city, country } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const tour = db.prepare("SELECT * FROM tours WHERE id = ? AND career_id = ? AND status != 'completed'").get(tourId, careerId) as any;

  if (!career || !label || !tour) {
    res.status(400).json({ error: 'Turnê não encontrada ou já encerrada.' });
    return;
  }
  const extraCost = 14000;
  if (label.balance < extraCost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(extraCost)}) para adicionar data extra.` });
    return;
  }

  const end = addMonths(tour.start_year, tour.start_month, tour.duration_months);
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO tour_shows (career_id, tour_id, city, country, venue_name, capacity, ticket_price, show_month, show_year)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(careerId, tour.id, city || 'Porto Alegre', country || 'Brasil', `Arena ${city || 'Extra'}`, tour.venue_capacity, tour.ticket_price, end.month, end.year);

    const cities = safeJsonParse<string[]>(tour.cities_json, []);
    cities.push(city || 'Porto Alegre');
    db.prepare('UPDATE tours SET total_shows = total_shows + 1, duration_months = duration_months + 1, budget = budget + ?, cities_json = ? WHERE id = ?')
      .run(extraCost, JSON.stringify(cities), tour.id);
    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(extraCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'expense', 'Turnês', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Data extra (${city}) — ${tour.name}`, extraCost, tour.artist_id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Respond to Sync & Licensing offer
apiRouter.post('/careers/:id/sync/:offerId/respond', (req, res) => {
  const careerId = Number(req.params.id);
  const offerId = Number(req.params.offerId);
  const { accept } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const offer = db.prepare(`
    SELECT so.*, t.title as track_title, r.main_artist_id, r.id as release_id
    FROM sync_offers so
    JOIN tracks t ON t.id = so.track_id
    JOIN releases r ON r.id = t.release_id
    WHERE so.id = ? AND so.career_id = ? AND so.status = 'pending'
  `).get(offerId, careerId) as any;

  if (!career || !label || !offer) {
    res.status(404).json({ error: 'Oferta de licenciamento não encontrada.' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    if (accept) {
      db.prepare("UPDATE sync_offers SET status = 'accepted' WHERE id = ?").run(offer.id);
      const labelCut = Math.round(offer.payout * 0.75);
      const artistCut = offer.payout - labelCut;
      db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(labelCut, label.id);
      db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, popularity_overall = MIN(100, popularity_overall + ?) WHERE id = ?')
        .run(artistCut, offer.popularity_boost, offer.main_artist_id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
        VALUES (?, ?, ?, ?, 'income', 'Licenciamento', ?, ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Sync ${offer.media_type} (${offer.client_name}) — ${offer.track_title}`, labelCut, offer.main_artist_id, offer.release_id);
      db.prepare(`
        INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
        VALUES (?, ?, ?, ?, ?, 'Licenciamento', 'positive', ?, ?)
      `).run(careerId, career.current_year, career.current_month, `"${offer.track_title}" entra em ${offer.media_type} da ${offer.client_name}`, `Acordo de licenciamento rendeu ${formatUSD(offer.payout)} e ampliou a exposição da faixa.`, offer.main_artist_id, offer.release_id);
    } else {
      db.prepare("UPDATE sync_offers SET status = 'declined' WHERE id = ?").run(offer.id);
    }
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create specialized Sublabel (Imprint)
apiRouter.post('/careers/:id/sublabels', (req, res) => {
  const careerId = Number(req.params.id);
  const { name, focusGenre = 'Pop' } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Gravadora não encontrada.' });
    return;
  }
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Informe um nome para o sub-selo.' });
    return;
  }
  const cost = 350000;
  if (label.balance < cost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(cost)}) para fundar um sub-selo.` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO sublabels (career_id, parent_label_id, name, focus_genre, investment, reputation_bonus, created_year, created_month)
      VALUES (?, ?, ?, ?, ?, 4, ?, ?)
    `).run(careerId, label.id, String(name).trim(), focusGenre, cost, career.current_year, career.current_month);
    db.prepare('UPDATE labels SET balance = balance - ?, reputation = MIN(100, reputation + 4) WHERE id = ?').run(cost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'Expansão & Distribuição', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Fundação do sub-selo ${String(name).trim()} (${focusGenre})`, cost);
    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Advance one month
apiRouter.post('/careers/:id/advance-month', (req, res) => {
  const careerId = Number(req.params.id);
  try {
    const report = advanceCareerMonth(careerId);
    const state = getHydratedCareerState(careerId);
    res.json({ report, state });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Erro ao avançar mês.' });
  }
});

// Employee Candidate Pool
apiRouter.get('/employees/candidates', (_req, res) => {
  res.json(EMPLOYEE_CANDIDATE_POOL);
});

// Hire an employee into a department
apiRouter.post('/careers/:id/employees/hire', (req, res) => {
  const careerId = Number(req.params.id);
  const { candidateKey } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const cand = EMPLOYEE_CANDIDATE_POOL.find((c) => c.key === candidateKey);
  if (!career || !label || !cand) {
    res.status(404).json({ error: 'Candidato ou gravadora não encontrado.' });
    return;
  }

  const already = db.prepare('SELECT id FROM employees WHERE career_id = ? AND label_id = ? AND name = ?').get(careerId, label.id, cand.name);
  if (already) {
    res.status(400).json({ error: `${cand.name} já faz parte da sua equipe.` });
    return;
  }
  if (label.balance < cand.hiring_fee) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(cand.hiring_fee)}) para contratar.` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO employees (
        career_id, label_id, name, role, department, experience, skill_level,
        efficiency, monthly_salary, history_json, hired_year, hired_month
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      careerId, label.id, cand.name, cand.role, cand.department, cand.experience,
      cand.skill_level, cand.efficiency, cand.monthly_salary, JSON.stringify(cand.history),
      career.current_year, career.current_month
    );
    db.prepare('UPDATE labels SET balance = balance - ?, staff_count = staff_count + 1 WHERE id = ?').run(cand.hiring_fee, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'RH & Contratações', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Contratação: ${cand.name} (${cand.department})`, cand.hiring_fee);

    const emps = db.prepare('SELECT * FROM employees WHERE career_id = ? AND label_id = ?').all(careerId, label.id) as any[];
    const dummyNotif = db.prepare('INSERT INTO notifications (career_id, year, month, category, title, message, severity, is_read, action_tab) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)');
    evaluateAchievements(careerId, label.id, career.current_year, career.current_month, label.equity, label.size_tier || 1, emps, dummyNotif);
    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Train employee to improve skill & efficiency
apiRouter.post('/careers/:id/employees/:empId/train', (req, res) => {
  const careerId = Number(req.params.id);
  const empId = Number(req.params.empId);
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const emp = db.prepare('SELECT * FROM employees WHERE id = ? AND career_id = ?').get(empId, careerId) as any;
  if (!career || !label || !emp) {
    res.status(404).json({ error: 'Funcionário não encontrado.' });
    return;
  }
  const cost = 18000;
  if (label.balance < cost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(cost)}) para capacitação.` });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE employees SET skill_level = MIN(99, skill_level + 4), efficiency = MIN(1.75, ROUND(efficiency + 0.05, 2)) WHERE id = ?
    `).run(emp.id);
    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(cost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'RH & Capacitação', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Especialização: ${emp.name}`, cost);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Dismiss employee
apiRouter.delete('/careers/:id/employees/:empId', (req, res) => {
  const careerId = Number(req.params.id);
  const empId = Number(req.params.empId);
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const emp = db.prepare('SELECT * FROM employees WHERE id = ? AND career_id = ?').get(empId, careerId) as any;
  if (!label || !emp) {
    res.status(404).json({ error: 'Funcionário não encontrado.' });
    return;
  }
  db.prepare('DELETE FROM employees WHERE id = ?').run(empId);
  db.prepare('UPDATE labels SET staff_count = MAX(1, staff_count - 1) WHERE id = ?').run(label.id);
  res.json(getHydratedCareerState(careerId));
});

// Pitch a player track to a playlist
apiRouter.post('/careers/:id/playlists/:playlistId/pitch', (req, res) => {
  const careerId = Number(req.params.id);
  const playlistId = Number(req.params.playlistId);
  const { trackId } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const pl = db.prepare('SELECT * FROM playlists WHERE id = ? AND career_id = ?').get(playlistId, careerId) as any;
  const track = db.prepare(`
    SELECT t.*, r.label_id, r.genre, a.stage_name, a.popularity_overall
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    WHERE t.id = ? AND t.career_id = ? AND r.label_id = ? AND r.status = 'released'
  `).get(Number(trackId), careerId, label?.id) as any;

  if (!career || !label || !pl || !track) {
    res.status(400).json({ error: 'Selecione uma faixa lançada pela sua gravadora e uma playlist válida.' });
    return;
  }

  const pitchCost = Math.round(8000 + (pl.followers / 1000000) * 6500);
  if (label.balance < pitchCost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(pitchCost)}) para campanha de pitching.` });
    return;
  }

  const entries = safeJsonParse<any[]>(pl.entries_json, []);
  if (entries.some((e) => e.track_id === track.id)) {
    res.status(400).json({ error: `"${track.title}" já está inserida na playlist ${pl.name}.` });
    return;
  }

  entries.unshift({
    track_id: track.id,
    track_title: track.title,
    artist_name: track.stage_name,
    is_player: true,
    pitched: true,
    added_year: career.current_year,
    added_month: career.current_month,
  });

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE playlists SET entries_json = ? WHERE id = ?').run(JSON.stringify(entries.slice(0, 12)), pl.id);
    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(pitchCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, release_id)
      VALUES (?, ?, ?, ?, 'expense', 'Playlists & Curadoria', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Pitching "${track.title}" -> ${pl.name}`, pitchCost, track.release_id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Resolve an open crisis with CEO decision
apiRouter.post('/careers/:id/crises/:crisisId/resolve', (req, res) => {
  const careerId = Number(req.params.id);
  const crisisId = Number(req.params.crisisId);
  const { choice } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const crisis = db.prepare("SELECT * FROM crises WHERE id = ? AND career_id = ? AND status = 'open'").get(crisisId, careerId) as any;

  if (!career || !label || !crisis) {
    res.status(404).json({ error: 'Crise não encontrada ou já resolvida.' });
    return;
  }

  let cost = 0;
  let repChange = 0;
  let labelChoice = '';
  if (choice === 'positive_campaign') {
    cost = 45000;
    repChange = 2;
    labelChoice = 'Campanha Positiva de Imagem (US$ 45,000)';
  } else if (choice === 'pr_statement') {
    cost = 15000;
    repChange = -Math.max(1, Math.floor(crisis.reputation_impact / 2));
    labelChoice = 'Nota Oficial de Relações Públicas (US$ 15,000)';
  } else {
    cost = 0;
    repChange = -crisis.reputation_impact;
    labelChoice = 'Sem Investimento / Absorver Impacto';
  }

  if (label.balance < cost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(cost)}) para executar esta resposta.` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare("UPDATE crises SET status = 'resolved', resolution_choice = ? WHERE id = ?").run(labelChoice, crisis.id);
    db.prepare('UPDATE labels SET balance = balance - ?, reputation = MAX(5, MIN(100, reputation + ?)) WHERE id = ?').run(cost, repChange, label.id);
    if (crisis.artist_id) {
      db.prepare('UPDATE artists SET reputation = MAX(10, MIN(100, reputation + ?)), satisfaction = MIN(100, satisfaction + 4) WHERE id = ?')
        .run(repChange, crisis.artist_id);
    }
    if (cost > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Relações Públicas', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Gestão de Crise: ${crisis.title}`, cost, crisis.artist_id);
    }
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Respond to Artist Raise Request or Competitor Poaching Offer
apiRouter.post('/careers/:id/transfers/:offerId/respond', (req, res) => {
  const careerId = Number(req.params.id);
  const offerId = Number(req.params.offerId);
  const { accept } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const offer = db.prepare("SELECT * FROM transfer_offers WHERE id = ? AND career_id = ? AND status = 'pending'").get(offerId, careerId) as any;

  if (!career || !label || !offer) {
    res.status(404).json({ error: 'Proposta não encontrada.' });
    return;
  }

  const artist = db.prepare('SELECT * FROM artists WHERE id = ?').get(offer.artist_id) as any;
  db.exec('BEGIN TRANSACTION;');
  try {
    if (offer.offer_type === 'raise_request') {
      if (accept) {
        db.prepare("UPDATE transfer_offers SET status = 'accepted' WHERE id = ?").run(offer.id);
        db.prepare(`
          UPDATE contracts SET monthly_salary = ?, royalty_split_artist = ?
          WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')
        `).run(offer.proposed_salary, offer.proposed_split, careerId, offer.artist_id, label.id);
        db.prepare('UPDATE artists SET satisfaction = MIN(100, satisfaction + 18), relationship_score = MIN(100, relationship_score + 12), raise_requested = 0 WHERE id = ?').run(offer.artist_id);
      } else {
        db.prepare("UPDATE transfer_offers SET status = 'declined' WHERE id = ?").run(offer.id);
        db.prepare('UPDATE artists SET satisfaction = MAX(15, satisfaction - 14), relationship_score = MAX(15, relationship_score - 10), raise_requested = 0 WHERE id = ?').run(offer.artist_id);
      }
    } else if (offer.offer_type === 'poach') {
      if (accept) {
        // Accept buyout from competitor
        db.prepare("UPDATE transfer_offers SET status = 'accepted' WHERE id = ?").run(offer.id);
        db.prepare("UPDATE contracts SET status = 'terminated', months_remaining = 0 WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')")
          .run(careerId, offer.artist_id, label.id);
        db.prepare("UPDATE artists SET label_id = NULL, competitor_label_id = ?, status = 'signed_competitor' WHERE id = ?")
          .run(offer.from_competitor_id, offer.artist_id);
        db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(offer.proposed_bonus, label.id);
        db.prepare('UPDATE competitor_labels SET budget = MAX(0, budget - ?) WHERE id = ?').run(offer.proposed_bonus, offer.from_competitor_id);
        db.prepare(`
          INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
          VALUES (?, ?, ?, ?, 'income', 'Transferências', ?, ?, ?)
        `).run(careerId, label.id, career.current_year, career.current_month, `Multa de transferência — ${artist.stage_name}`, offer.proposed_bonus, offer.artist_id);
      } else {
        // Reject poach and keep artist
        db.prepare("UPDATE transfer_offers SET status = 'declined' WHERE id = ?").run(offer.id);
        db.prepare('UPDATE artists SET satisfaction = MAX(20, satisfaction - 5) WHERE id = ?').run(offer.artist_id);
      }
    }
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Buy a musical catalog on the market
apiRouter.post('/careers/:id/catalogs/:catalogId/buy', (req, res) => {
  const careerId = Number(req.params.id);
  const catalogId = Number(req.params.catalogId);
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const cat = db.prepare("SELECT * FROM music_catalogs WHERE id = ? AND career_id = ? AND owner_type != 'player' AND for_sale = 1").get(catalogId, careerId) as any;
  if (!career || !label || !cat) {
    res.status(404).json({ error: 'Catálogo não disponível para compra.' });
    return;
  }
  if (label.balance < cat.valuation) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(cat.valuation)}) para adquirir o catálogo.` });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare("UPDATE music_catalogs SET owner_type = 'player', owner_id = ?, owner_name = ?, for_sale = 0 WHERE id = ?")
      .run(label.id, label.name, cat.id);
    db.prepare('UPDATE labels SET balance = balance - ?, reputation = MIN(100, reputation + 3) WHERE id = ?').run(cat.valuation, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'Aquisição de Catálogo', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Compra de catálogo: ${cat.title}`, cat.valuation);
    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type)
      VALUES (?, ?, ?, ?, ?, 'Expansão', 'positive')
    `).run(careerId, career.current_year, career.current_month, `${label.name} adquire catálogo "${cat.title}"`, `O acervo de ${cat.track_count} faixas passa a gerar royalties mensais recorrentes para a gravadora.`);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Sell rights of a released player project to the catalog market
apiRouter.post('/careers/:id/catalogs/sell-release', (req, res) => {
  const careerId = Number(req.params.id);
  const { releaseId } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const rel = db.prepare(`
    SELECT r.*, a.stage_name FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    WHERE r.id = ? AND r.career_id = ? AND r.label_id = ? AND r.status = 'released'
  `).get(Number(releaseId), careerId, label?.id) as any;
  if (!career || !label || !rel) {
    res.status(404).json({ error: 'Lançamento não elegível para venda de catálogo.' });
    return;
  }

  const salePrice = Math.max(80000, Math.round(rel.total_revenue * 2.1 + rel.quality_score * 1400));
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE releases SET label_id = NULL WHERE id = ?').run(rel.id);
    db.prepare(`
      INSERT INTO music_catalogs (career_id, title, owner_type, owner_id, owner_name, genre, track_count, valuation, monthly_royalties, for_sale, original_artist_names)
      VALUES (?, ?, 'independent', 0, 'Fundo de Catálogos Global', ?, ?, ?, ?, 1, ?)
    `).run(careerId, `Masters: ${rel.title}`, rel.genre, rel.track_count, salePrice, Math.round(salePrice * 0.04), rel.stage_name);
    db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(salePrice, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, release_id)
      VALUES (?, ?, ?, ?, 'income', 'Venda de Catálogo', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Venda de masters: ${rel.title}`, salePrice, rel.id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Acquire / Merge with a competitor label
apiRouter.post('/careers/:id/expand/acquire-competitor', (req, res) => {
  const careerId = Number(req.params.id);
  const { competitorId } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const comp = db.prepare('SELECT * FROM competitor_labels WHERE id = ? AND career_id = ? AND is_acquired = 0').get(Number(competitorId), careerId) as any;
  if (!career || !label || !comp) {
    res.status(404).json({ error: 'Gravadora concorrente não encontrada.' });
    return;
  }

  const acquisitionCost = Math.max(2500000, Math.round(comp.budget * 0.55 + comp.prestige * 28000));
  if (label.balance < acquisitionCost) {
    res.status(400).json({ error: `Saldo insuficiente (${formatUSD(acquisitionCost)}) para adquirir ${comp.name}.` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE competitor_labels SET is_acquired = 1 WHERE id = ?').run(comp.id);
    db.prepare("UPDATE artists SET competitor_label_id = NULL, label_id = ?, status = 'signed_player' WHERE career_id = ? AND competitor_label_id = ?")
      .run(label.id, careerId, comp.id);
    db.prepare('UPDATE releases SET competitor_label_id = NULL, label_id = ? WHERE career_id = ? AND competitor_label_id = ?')
      .run(label.id, careerId, comp.id);

    const acqList = safeJsonParse<string[]>(label.acquired_labels_json, []);
    acqList.push(comp.name);
    const hist = safeJsonParse<any[]>(label.history_json, []);
    hist.unshift({ year: career.current_year, month: career.current_month, event: `Adquiriu a gravadora ${comp.name}`, category: 'Fusão & Aquisição' });

    db.prepare('UPDATE labels SET balance = balance - ?, reputation = MIN(100, reputation + 8), acquired_labels_json = ?, history_json = ? WHERE id = ?')
      .run(acquisitionCost, JSON.stringify(acqList), JSON.stringify(hist.slice(0, 60)), label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'Fusões & Aquisições', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Aquisição corporativa: ${comp.name}`, acquisitionCost);
    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type)
      VALUES (?, ?, ?, ?, ?, 'Expansão', 'positive')
    `).run(careerId, career.current_year, career.current_month, `${label.name} conclui aquisição histórica da ${comp.name}`, `Todo o elenco e catálogo da antiga concorrente passam a integrar o grupo empresarial.`);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Mark all notifications read
apiRouter.post('/careers/:id/notifications/read-all', (req, res) => {
  const careerId = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE career_id = ?').run(careerId);
  res.json(getHydratedCareerState(careerId));
});

// ============================================================================
// MERCADO MUSICAL, TOP 1000 SYNC, REAL RECORD LABELS & NEGOTIATIONS
// ============================================================================

// Paginated & filtered Top 1000 Market Artists catalog
apiRouter.get('/careers/:id/market/artists', (req, res) => {
  const careerId = Number(req.params.id);
  const career = db.prepare('SELECT id FROM careers WHERE id = ?').get(careerId);
  if (!career) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }

  const tab = String(req.query.tab || 'top1000');
  const search = String(req.query.search || '').trim();
  const genre = String(req.query.genre || '').trim();
  const nationality = String(req.query.nationality || '').trim();
  const labelId = req.query.labelId ? Number(req.query.labelId) : 0;
  const corporateGroup = String(req.query.corporateGroup || '').trim();
  const contractStatusType = String(req.query.contractStatusType || '').trim();
  const artistType = String(req.query.artistType || '').trim();
  const marketTier = String(req.query.marketTier || '').trim();
  const minPop = Number(req.query.minPop || 0);
  const maxPop = Number(req.query.maxPop || 100);
  const sort = String(req.query.sort || 'rank');
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.max(12, Math.min(60, Number(req.query.pageSize || 24)));

  const whereParts: string[] = ['a.career_id = ?'];
  const params: any[] = [careerId];

  if (tab === 'independent') {
    whereParts.push("a.status = 'free_agent' AND a.contract_status_type = 'independent'");
  } else if (tab === 'available') {
    whereParts.push("a.status = 'free_agent'");
  } else if (tab === 'signed') {
    whereParts.push("a.status IN ('signed_player', 'signed_competitor')");
  } else if (tab === 'expiring') {
    whereParts.push("a.status = 'signed_competitor' AND a.contract_months_remaining > 0 AND a.contract_months_remaining <= 8");
  }

  if (search) {
    whereParts.push('(LOWER(a.stage_name) LIKE ? OR LOWER(a.real_name) LIKE ? OR LOWER(COALESCE(c.name, \'\')) LIKE ?)');
    const like = `%${search.toLowerCase()}%`;
    params.push(like, like, like);
  }
  if (genre) {
    whereParts.push('LOWER(a.genres_json) LIKE ?');
    params.push(`%${genre.toLowerCase()}%`);
  }
  if (nationality) {
    whereParts.push('LOWER(a.nationality) = ?');
    params.push(nationality.toLowerCase());
  }
  if (labelId > 0) {
    whereParts.push('a.competitor_label_id = ?');
    params.push(labelId);
  }
  if (corporateGroup) {
    whereParts.push('c.corporate_group = ?');
    params.push(corporateGroup);
  }
  if (contractStatusType) {
    whereParts.push('a.contract_status_type = ?');
    params.push(contractStatusType);
  }
  if (artistType) {
    whereParts.push('a.artist_type = ?');
    params.push(artistType);
  }
  if (marketTier) {
    whereParts.push('a.market_tier = ?');
    params.push(marketTier);
  }
  if (minPop > 0) {
    whereParts.push('a.popularity_overall >= ?');
    params.push(minPop);
  }
  if (maxPop < 100) {
    whereParts.push('a.popularity_overall <= ?');
    params.push(maxPop);
  }

  const whereSql = whereParts.join(' AND ');

  let orderSql = 'COALESCE(a.chart_rank, 9999) ASC, a.popularity_overall DESC, a.id ASC';
  if (sort === 'popularity_desc') orderSql = 'a.popularity_overall DESC, COALESCE(a.chart_rank, 9999) ASC';
  else if (sort === 'popularity_asc') orderSql = 'a.popularity_overall ASC, a.id ASC';
  else if (sort === 'trend_desc') orderSql = 'a.trend_score DESC, a.popularity_overall DESC';
  else if (sort === 'market_value_desc') orderSql = 'a.market_value DESC, a.popularity_overall DESC';
  else if (sort === 'market_value_asc') orderSql = 'a.market_value ASC, a.popularity_overall DESC';
  else if (sort === 'expiring_asc') orderSql = 'CASE WHEN a.contract_months_remaining > 0 THEN a.contract_months_remaining ELSE 999 END ASC, a.popularity_overall DESC';
  else if (sort === 'name_asc') orderSql = 'a.stage_name ASC';

  const countRow = db.prepare(`
    SELECT COUNT(*) as total
    FROM artists a
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE ${whereSql}
  `).get(...params) as { total: number };

  const total = countRow?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = db.prepare(`
    SELECT a.*, c.name as competitor_label_name, c.corporate_group as competitor_corporate_group,
           c.color as competitor_label_color
    FROM artists a
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE ${whereSql}
    ORDER BY ${orderSql}
    LIMIT ? OFFSET ?
  `).all(...params, pageSize, offset) as any[];

  const rowIds = rows.map((r) => r.id);
  const extByArtist = new Map<number, any[]>();
  const histByArtist = new Map<number, number>();
  if (rowIds.length > 0) {
    const ph = rowIds.map(() => '?').join(',');
    const extRows = db.prepare(`SELECT * FROM artist_external_ids WHERE career_id = ? AND artist_id IN (${ph})`).all(careerId, ...rowIds) as any[];
    for (const e of extRows) {
      const arr = extByArtist.get(e.artist_id) || [];
      arr.push(e);
      extByArtist.set(e.artist_id, arr);
    }
    const hrCounts = db.prepare(`SELECT artist_id, COUNT(*) as cnt FROM historical_releases WHERE career_id = ? AND artist_id IN (${ph}) GROUP BY artist_id`).all(careerId, ...rowIds) as any[];
    for (const r of hrCounts) histByArtist.set(r.artist_id, r.cnt);
  }

  const items = rows.map((a) => ({
    ...a,
    genres: safeJsonParse<string[]>(a.genres_json, []),
    career_history: safeJsonParse<any[]>(a.career_history_json, []),
    genre_influence: safeJsonParse<Record<string, number>>(a.genre_influence_json, {}),
    label_history: safeJsonParse<any[]>(a.label_history_json, []),
    external_ids: extByArtist.get(a.id) || [],
    historical_release_count: histByArtist.get(a.id) || 0,
  }));

  const genreRows = db.prepare(`SELECT DISTINCT genre FROM artist_genres WHERE career_id = ? ORDER BY genre ASC LIMIT 40`).all(careerId) as Array<{ genre: string }>;
  const natRows = db.prepare(`SELECT DISTINCT nationality FROM artists WHERE career_id = ? AND nationality != '' ORDER BY nationality ASC`).all(careerId) as Array<{ nationality: string }>;
  const groupRows = db.prepare(`SELECT DISTINCT corporate_group FROM competitor_labels WHERE career_id = ? AND corporate_group != '' ORDER BY corporate_group ASC`).all(careerId) as Array<{ corporate_group: string }>;

  res.json({
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
    availableGenres: genreRows.map((g) => g.genre),
    availableNationalities: natRows.map((n) => n.nationality),
    corporateGroups: groupRows.map((g) => g.corporate_group),
    availableTiers: MARKET_TIERS.map((t) => t.tier),
  });
});

// Real Record Labels list & corporate hierarchy
apiRouter.get('/careers/:id/market/labels', (req, res) => {
  const careerId = Number(req.params.id);
  const labelsRaw = db.prepare(`
    SELECT * FROM competitor_labels
    WHERE career_id = ?
    ORDER BY CASE label_type WHEN 'group' THEN 0 WHEN 'major' THEN 1 WHEN 'subsidiary' THEN 2 ELSE 3 END,
             prestige DESC, name ASC
  `).all(careerId) as any[];

  const artStats = db.prepare(`
    SELECT competitor_label_id, COUNT(*) as artist_count, COALESCE(AVG(popularity_overall), 0) as avg_pop
    FROM artists
    WHERE career_id = ? AND competitor_label_id IS NOT NULL
    GROUP BY competitor_label_id
  `).all(careerId) as Array<{ competitor_label_id: number; artist_count: number; avg_pop: number }>;
  const artMap = new Map(artStats.map((s) => [s.competitor_label_id, s]));

  const relStats = db.prepare(`
    SELECT competitor_label_id, COUNT(*) as release_count, COALESCE(SUM(total_streams), 0) as total_streams
    FROM releases
    WHERE career_id = ? AND competitor_label_id IS NOT NULL
    GROUP BY competitor_label_id
  `).all(careerId) as Array<{ competitor_label_id: number; release_count: number; total_streams: number }>;
  const relMap = new Map(relStats.map((s) => [s.competitor_label_id, s]));

  const labels = labelsRaw.map((l) => ({
    ...l,
    focus_genres: safeJsonParse<string[]>(l.focus_genres_json, []),
    history: safeJsonParse<string[]>(l.history_json, []),
    artist_count: artMap.get(l.id)?.artist_count || 0,
    avg_popularity: Math.round(artMap.get(l.id)?.avg_pop || 0),
    release_count: relMap.get(l.id)?.release_count || 0,
    total_streams: relMap.get(l.id)?.total_streams || 0,
  }));

  res.json({ labels });
});

// Detailed real label profile with subsidiaries & linked roster
apiRouter.get('/careers/:id/market/labels/:labelId', (req, res) => {
  const careerId = Number(req.params.id);
  const labelId = Number(req.params.labelId);
  const labelRaw = db.prepare('SELECT * FROM competitor_labels WHERE id = ? AND career_id = ?').get(labelId, careerId) as any;
  if (!labelRaw) {
    res.status(404).json({ error: 'Gravadora não encontrada.' });
    return;
  }

  const subsidiaries = db
    .prepare('SELECT * FROM competitor_labels WHERE career_id = ? AND parent_label_id = ? ORDER BY prestige DESC, name ASC')
    .all(careerId, labelId) as any[];
  const subIds = subsidiaries.map((s) => s.id);
  const rosterLabelIds = [labelId, ...subIds];
  const ph = rosterLabelIds.map(() => '?').join(',');

  const rosterRaw = db.prepare(`
    SELECT a.*, c.name as competitor_label_name
    FROM artists a
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ? AND a.competitor_label_id IN (${ph})
    ORDER BY a.popularity_overall DESC, COALESCE(a.chart_rank, 9999) ASC
  `).all(careerId, ...rosterLabelIds) as any[];

  const roster = rosterRaw.map((a) => ({
    ...a,
    genres: safeJsonParse<string[]>(a.genres_json, []),
    career_history: safeJsonParse<any[]>(a.career_history_json, []),
    label_history: safeJsonParse<any[]>(a.label_history_json, []),
  }));

  const releasesRaw = db.prepare(`
    SELECT r.*, a.stage_name as main_artist_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    WHERE r.career_id = ? AND r.competitor_label_id IN (${ph})
    ORDER BY r.release_year DESC, r.release_month DESC, r.id DESC
    LIMIT 24
  `).all(careerId, ...rosterLabelIds) as any[];

  const relStats = db.prepare(`
    SELECT COUNT(*) as release_count, COALESCE(SUM(total_streams), 0) as total_streams
    FROM releases WHERE career_id = ? AND competitor_label_id IN (${ph})
  `).get(careerId, ...rosterLabelIds) as { release_count: number; total_streams: number };

  const parentLabel = labelRaw.parent_label_id
    ? db.prepare('SELECT id, name, corporate_group, color FROM competitor_labels WHERE id = ?').get(labelRaw.parent_label_id)
    : null;

  res.json({
    label: {
      ...labelRaw,
      focus_genres: safeJsonParse<string[]>(labelRaw.focus_genres_json, []),
      history: safeJsonParse<string[]>(labelRaw.history_json, []),
      artist_count: roster.length,
      release_count: relStats.release_count,
      total_streams: relStats.total_streams,
    },
    parentLabel,
    subsidiaries: subsidiaries.map((s) => ({
      ...s,
      focus_genres: safeJsonParse<string[]>(s.focus_genres_json, []),
    })),
    roster,
    releases: releasesRaw,
  });
});

// Top 1000 Catalog sync status & batch runner
apiRouter.get('/careers/:id/market/sync-status', (req, res) => {
  const careerId = Number(req.params.id);
  const career = db.prepare('SELECT id FROM careers WHERE id = ?').get(careerId);
  if (!career) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }
  res.json(getCatalogSyncState(careerId));
});

apiRouter.post('/careers/:id/market/sync-top-1000', async (req, res) => {
  const careerId = Number(req.params.id);
  const { batchSize = 120, targetTotal = 1000, reset = false } = req.body || {};
  try {
    const syncState = await syncTop1000Batch(careerId, {
      batchSize: Number(batchSize),
      targetTotal: Number(targetTotal),
      reset: Boolean(reset),
    });
    res.json({
      syncState,
      state: getHydratedCareerState(careerId),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Erro ao importar lote Top 1000.' });
  }
});

// Market transfers log
apiRouter.get('/careers/:id/market/transfers', (req, res) => {
  const careerId = Number(req.params.id);
  const transfers = db.prepare(`
    SELECT * FROM market_transfers WHERE career_id = ? ORDER BY year DESC, month DESC, id DESC LIMIT 60
  `).all(careerId);
  res.json(transfers);
});

// List active & historical market negotiations
apiRouter.get('/careers/:id/negotiations', (req, res) => {
  const careerId = Number(req.params.id);
  const rowsRaw = db.prepare(`
    SELECT mn.*, a.stage_name as artist_name, a.photo_url as artist_photo, a.popularity_overall as artist_popularity,
           a.market_value as artist_market_value, a.contract_status_type as artist_contract_status_type,
           a.market_tier as artist_market_tier,
           c.name as competitor_label_name, c.corporate_group as competitor_corporate_group
    FROM market_negotiations mn
    JOIN artists a ON a.id = mn.artist_id
    LEFT JOIN competitor_labels c ON c.id = mn.target_competitor_id
    WHERE mn.career_id = ?
    ORDER BY CASE WHEN mn.status IN ('pending', 'counter_offer') THEN 0 ELSE 1 END, mn.id DESC
    LIMIT 60
  `).all(careerId) as any[];
  const rows = rowsRaw.map((mn) => ({
    ...mn,
    competing_bids: safeJsonParse<any[]>(mn.competing_bids_json, []),
  }));
  res.json(rows);
});

// Helper: execute player signing / buyout transfer inside active DB transaction
function finalizePlayerAcquisitionInTx(params: {
  career: any;
  label: any;
  artist: any;
  competitor: any | null;
  buyoutPaid: number;
  bonus: number;
  advance: number;
  salary: number;
  split: number;
  durationMonths: number;
  masterRightsPct: number;
  exclusivity: boolean;
  projectsRequired: number;
  specialConditions: string;
  marketingCommitment?: number;
  productionCommitment?: number;
  creativeFreedom?: number;
}) {
  const {
    career, label, artist, competitor, buyoutPaid, bonus, advance, salary, split,
    durationMonths, masterRightsPct, exclusivity, projectsRequired, specialConditions,
    marketingCommitment = 0, productionCommitment = 0, creativeFreedom = 65,
  } = params;

  const upfrontTotal = bonus + advance + buyoutPaid;
  const end = addMonths(career.current_year, career.current_month, durationMonths);
  const termPenalty = Math.max(2500, Math.round(salary * 3 + artist.market_value * 0.12));

  // Close any previous open negotiations for this artist
  db.prepare(`
    UPDATE market_negotiations SET status = 'rejected', updated_at = datetime('now')
    WHERE career_id = ? AND artist_id = ? AND status IN ('pending', 'counter_offer')
  `).run(career.id, artist.id);

  db.prepare(`
    INSERT INTO contracts (
      career_id, artist_id, label_id, duration_months, signing_bonus, advance_amount, monthly_salary,
      royalty_split_artist, projects_required, projects_completed, exclusivity,
      start_year, start_month, end_year, end_month, months_remaining, status,
      contract_type, master_rights_pct, distribution_rights, termination_penalty, auto_renew,
      marketing_commitment, production_commitment, creative_freedom
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    career.id,
    artist.id,
    label.id,
    durationMonths,
    bonus,
    advance,
    salary,
    split,
    projectsRequired,
    exclusivity ? 1 : 0,
    career.current_year,
    career.current_month,
    end.year,
    end.month,
    durationMonths,
    exclusivity ? 'exclusive' : 'distribution',
    masterRightsPct,
    specialConditions || (exclusivity ? 'Exclusiva Global' : 'Distribuição & Parceria'),
    termPenalty,
    marketingCommitment,
    productionCommitment,
    creativeFreedom
  );

  const cHist = safeJsonParse<any[]>(artist.career_history_json, []);
  cHist.unshift({
    year: career.current_year,
    month: career.current_month,
    event: competitor
      ? `Transferido de ${competitor.name} para ${label.name} (multa ${formatUSD(buyoutPaid)})`
      : `Assinou contrato de ${durationMonths} meses com ${label.name}`,
  });

  const lHist = safeJsonParse<any[]>(artist.label_history_json, []);
  if (competitor) {
    lHist.unshift({
      label_name: competitor.name,
      imprint: artist.current_imprint || competitor.name,
      period: `Encerrado em ${String(career.current_month).padStart(2, '0')}/${career.current_year}`,
      contract_type: 'buyout',
      note: `Rescisão negociada com ${label.name} por ${formatUSD(buyoutPaid)}.`,
    });
  }
  lHist.unshift({
    label_name: label.name,
    imprint: label.name,
    period: `Desde ${String(career.current_month).padStart(2, '0')}/${career.current_year}`,
    contract_type: exclusivity ? 'signed' : 'distribution',
    note: `Contrato de ${durationMonths} meses (${Math.round(split * 100)}% artista · Liberdade ${creativeFreedom}%).`,
  });

  db.prepare(`
    UPDATE artists
    SET label_id = ?, competitor_label_id = NULL, status = 'signed_player',
        contract_status_type = ?, current_imprint = ?, contract_months_remaining = ?,
        negotiation_status = 'idle', switch_interest = 18,
        career_history_json = ?, label_history_json = ?
    WHERE id = ?
  `).run(
    label.id,
    exclusivity ? 'signed' : 'distribution',
    label.name,
    durationMonths,
    JSON.stringify(cHist.slice(0, 25)),
    JSON.stringify(lHist.slice(0, 12)),
    artist.id
  );

  db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(upfrontTotal, label.id);
  if (competitor && buyoutPaid > 0) {
    db.prepare('UPDATE competitor_labels SET budget = budget + ?, total_revenue = total_revenue + ? WHERE id = ?')
      .run(buyoutPaid, buyoutPaid, competitor.id);
  }

  if (buyoutPaid > 0) {
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'expense', 'Transferências & Multas', ?, ?, ?)
    `).run(
      career.id,
      label.id,
      career.current_year,
      career.current_month,
      `Liberação contratual de ${artist.stage_name} (${competitor?.name || 'Concorrente'})`,
      buyoutPaid,
      artist.id
    );
  }
  if (bonus + advance > 0) {
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'expense', 'Contratos', ?, ?, ?)
    `).run(
      career.id,
      label.id,
      career.current_year,
      career.current_month,
      `Luvas e adiantamento — ${artist.stage_name}`,
      bonus + advance,
      artist.id
    );
  }

  db.prepare(`
    INSERT INTO market_transfers (
      career_id, artist_id, artist_name, from_label_name, to_label_name,
      transfer_type, transfer_fee, contract_summary, year, month
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    career.id,
    artist.id,
    artist.stage_name,
    competitor ? competitor.name : artist.contract_status_type === 'independent' ? 'Independente' : 'Mercado Livre',
    label.name,
    competitor ? 'buyout' : 'signing',
    buyoutPaid + bonus + advance,
    `${durationMonths} meses · ${Math.round(split * 100)}% artista · ${masterRightsPct}% masters`,
    career.current_year,
    career.current_month
  );

  db.prepare(`
    INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id)
    VALUES (?, ?, ?, ?, ?, 'Transferências', 'positive', ?)
  `).run(
    career.id,
    career.current_year,
    career.current_month,
    competitor
      ? `${label.name} acerta transferência de ${artist.stage_name} junto à ${competitor.name}`
      : `${label.name} contrata ${artist.stage_name}`,
    competitor
      ? `Após negociação envolvendo multa de ${formatUSD(buyoutPaid)}, ${artist.stage_name} reforça o elenco por ${durationMonths} meses.`
      : `O contrato de ${durationMonths} meses garante exclusividade e novos lançamentos.`,
    artist.id
  );
}

// Submit an artist approach or competitor buyout negotiation
apiRouter.post('/careers/:id/negotiations', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    artistId,
    negotiationMode = 'label_buyout',
    signingBonus = 60000,
    advanceAmount = 40000,
    monthlySalary = 6000,
    royaltySplitArtist = 0.3,
    durationMonths = 18,
    masterRightsPct = 75,
    exclusivity = true,
    projectsRequired = 2,
    performanceBonus = 0,
    specialConditions = '',
    buyoutOffer = 0,
    marketingCommitment = 0,
    productionCommitment = 0,
    creativeFreedom = 65,
  } = req.body || {};

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(Number(artistId), careerId) as any;

  if (!career || !label || !artist) {
    res.status(404).json({ error: 'Artista ou carreira não encontrado.' });
    return;
  }
  if (artist.status === 'signed_player') {
    res.status(400).json({ error: `${artist.stage_name} já integra o elenco da sua gravadora.` });
    return;
  }

  const dur = Math.max(6, Math.min(60, Number(durationMonths) || 18));
  const proj = Math.max(1, Math.min(Math.max(1, Math.floor(dur / 3)), Number(projectsRequired) || 1));
  const bonus = Math.max(0, Number(signingBonus) || 0);
  const advance = Math.max(0, Number(advanceAmount) || 0);
  const salary = Math.max(0, Number(monthlySalary) || 0);
  const split = Math.max(0.1, Math.min(0.75, Number(royaltySplitArtist) || 0.25));
  const masterPct = Math.max(20, Math.min(100, Number(masterRightsPct) || 75));
  const perfBonus = Math.max(0, Number(performanceBonus) || 0);
  const buyout = Math.max(0, Number(buyoutOffer) || 0);
  const isExcl = Boolean(exclusivity);

  const competitor = artist.competitor_label_id
    ? (db.prepare('SELECT * FROM competitor_labels WHERE id = ? AND career_id = ?').get(artist.competitor_label_id, careerId) as any)
    : null;

  const compRosterValues = competitor
    ? (db.prepare('SELECT market_value FROM artists WHERE career_id = ? AND competitor_label_id = ?').all(careerId, competitor.id) as Array<{ market_value: number }>).map((r) => r.market_value)
    : [];

  const econ = calculateArtistEconomicsBreakdown({
    artist,
    playerLabel: label,
    holdingCompetitor: competitor,
    competitorRosterValues: compRosterValues,
  });

  if (artist.status === 'signed_competitor' && econ.transfer_blocked) {
    res.status(400).json({ error: econ.transfer_block_reason });
    return;
  }

  if (artist.status === 'signed_competitor' && negotiationMode === 'artist_approach') {
    const canApproachDirectly =
      (artist.contract_months_remaining || 0) <= 6 ||
      artist.contract_status_type === 'distribution' ||
      (artist.switch_interest || 0) >= 60;
    if (!canApproachDirectly) {
      res.status(400).json({
        error: `${artist.stage_name} possui contrato vigente (${artist.contract_months_remaining} meses restantes) com ${competitor?.name || 'outra gravadora'}. Use "Negociar Compra / Liberação" com a gravadora detentora.`,
      });
      return;
    }
  }

  if (artist.status === 'free_agent' && !econ.can_afford_signing) {
    res.status(400).json({ error: econ.affordability_reason || 'Saldo/porte insuficiente para iniciar negociação.' });
    return;
  }
  if (artist.status === 'signed_competitor' && negotiationMode === 'label_buyout' && !econ.can_afford_transfer) {
    res.status(400).json({ error: econ.affordability_reason || 'Saldo/porte insuficiente para cobrir transferência e contrato.' });
    return;
  }

  const totalCashNeeded = bonus + advance + (artist.status === 'signed_competitor' ? buyout : 0);
  if (label.balance < totalCashNeeded) {
    res.status(400).json({
      error: `Saldo insuficiente (necessário ${formatUSD(totalCashNeeded)}) para cobrir luvas, adiantamento e taxa de transferência.`,
    });
    return;
  }

  const mktCommit = Math.max(0, Number(marketingCommitment) || econ.recommended_marketing_commitment);
  const prodCommit = Math.max(0, Number(productionCommitment) || econ.recommended_production_budget);
  const freedom = Math.max(20, Math.min(100, Number(creativeFreedom) || econ.recommended_creative_freedom));

  const emps = db.prepare('SELECT * FROM employees WHERE career_id = ? AND label_id = ?').all(careerId, label.id) as any[];
  const deptBonus = computeDepartmentBonuses(emps);
  const artistGenres = safeJsonParse<string[]>(artist.genres_json, ['Pop']);

  const playerPkg = scoreContractPackage({
    marketValue: artist.market_value,
    artistGenres,
    artistPopularity: artist.popularity_overall,
    artistCulturalRelevance: artist.cultural_relevance || 55,
    signingBonus: bonus,
    advanceAmount: advance + perfBonus * 0.25,
    monthlySalary: salary,
    durationMonths: dur,
    royaltySplit: split,
    marketingCommitment: mktCommit,
    productionCommitment: prodCommit,
    creativeFreedom: freedom,
    masterRightsPct: masterPct,
    exclusivity: isExcl ? 1 : 0,
    labelReputation: label.reputation || 20,
    labelSizeTier: label.size_tier || 1,
    labelGenres: safeJsonParse<string[]>(label.genres_json, ['Pop']),
    arBonus: deptBonus.arBonus,
    relationshipScore: artist.relationship_score || 60,
  });

  const allCompetitorsRaw = db.prepare('SELECT * FROM competitor_labels WHERE career_id = ?').all(careerId) as any[];
  const competingBids = generateCompetingBidsForArtist({
    artist: {
      id: artist.id,
      stage_name: artist.stage_name,
      genres: artistGenres,
      popularity_overall: artist.popularity_overall,
      market_value: artist.market_value,
      market_tier: artist.market_tier,
      cultural_relevance: artist.cultural_relevance,
      competitor_label_id: artist.competitor_label_id,
      status: artist.status,
    },
    competitors: allCompetitorsRaw.map((c) => ({
      ...c,
      focus_genres: safeJsonParse<string[]>(c.focus_genres_json, ['Pop']),
    })),
    year: career.current_year,
    month: career.current_month,
  });

  const topRivalScore = competingBids.length > 0 ? Math.max(...competingBids.map((b) => b.package_score)) : 0;
  const tierCfg = getTierConfig(artist.market_tier);
  const interestRelief = ((artist.switch_interest || 50) - 50) * 0.14;
  const baseArtistReq = (isExcl ? 44 : 36) + (tierCfg.rankOrder - 1) * 4.2 - interestRelief;
  const effectiveArtistThreshold = Math.max(baseArtistReq, topRivalScore * 0.96);

  const remMonths = Math.max(1, artist.contract_months_remaining || 12);
  const fairBuyout = competitor ? econ.transfer_cost_estimate : 0;

  const exp = addMonths(career.current_year, career.current_month, 2);

  db.exec('BEGIN TRANSACTION;');
  try {
    let status: 'pending' | 'accepted' | 'counter_offer' | 'rejected' = 'pending';
    let counterBuyout: number | null = null;
    let compNotes = '';
    let artNotes = '';

    if (competitor && artist.status === 'signed_competitor') {
      if (negotiationMode === 'artist_approach') {
        const releaseFee = Math.round(fairBuyout * 0.35);
        if (playerPkg.totalScore < effectiveArtistThreshold * 0.78) {
          status = 'rejected';
          artNotes = `${artist.stage_name} considerou o pacote geral (${playerPkg.totalScore.toFixed(0)} pts vs ${effectiveArtistThreshold.toFixed(0)} exigidos) abaixo do mercado e declinou.`;
        } else if (playerPkg.totalScore < effectiveArtistThreshold) {
          status = 'counter_offer';
          counterBuyout = releaseFee;
          artNotes = topRivalScore > playerPkg.totalScore
            ? `${artist.stage_name} recebeu propostas concorrentes mais fortes (${competingBids[0].label_name}). Melhore royalties, marketing ou liberdade criativa.`
            : `${artist.stage_name} demonstrou interesse, mas solicita pacote mais robusto (luvas, marketing ou royalties).`;
          compNotes = releaseFee > 0 ? `Taxa administrativa de liberação antecipada estimada em ${formatUSD(releaseFee)}.` : '';
        } else if (label.balance < bonus + advance + releaseFee) {
          status = 'counter_offer';
          counterBuyout = releaseFee;
          artNotes = `${artist.stage_name} aceitou os termos pessoais, porém falta saldo para quitar a taxa de saída (${formatUSD(releaseFee)}).`;
        } else {
          finalizePlayerAcquisitionInTx({
            career, label, artist, competitor,
            buyoutPaid: releaseFee, bonus, advance, salary, split,
            durationMonths: dur, masterRightsPct: masterPct, exclusivity: isExcl,
            projectsRequired: proj, specialConditions,
            marketingCommitment: mktCommit, productionCommitment: prodCommit, creativeFreedom: freedom,
          });
          status = 'accepted';
          artNotes = `${artist.stage_name} aceitou a proposta direta e assinou com a ${label.name}!`;
        }
      } else {
        const isTopProtectedStar = tierCfg.rankOrder >= 7 && remMonths >= 18 && competitor.budget >= 2500000;
        if (buyout < fairBuyout * 0.58 || (isTopProtectedStar && buyout < fairBuyout * 0.92)) {
          status = 'rejected';
          compNotes = isTopProtectedStar
            ? `${competitor.name} recusou liberar sua principal estrela (${artist.stage_name}) e iniciou planos de renovação interna.`
            : `${competitor.name} rejeitou a oferta de ${formatUSD(buyout)} (avaliação mínima estimada: ${formatUSD(fairBuyout)}).`;
          if (isTopProtectedStar) {
            db.prepare('UPDATE artists SET contract_months_remaining = contract_months_remaining + 6, switch_interest = MAX(8, switch_interest - 8) WHERE id = ?')
              .run(artist.id);
          }
        } else if (buyout < fairBuyout * 0.95) {
          status = 'counter_offer';
          counterBuyout = Math.round(fairBuyout * 1.04);
          compNotes = `${competitor.name} aceita negociar a liberação de ${artist.stage_name} mediante contraproposta de multa rescisória em ${formatUSD(counterBuyout)}.`;
          artNotes = playerPkg.totalScore >= effectiveArtistThreshold
            ? `${artist.stage_name} vê com bons olhos o projeto da ${label.name} caso haja acordo entre as gravadoras.`
            : `${artist.stage_name} também exigirá melhoria na proposta salarial, royalties ou liberdade criativa.`;
        } else if (playerPkg.totalScore < effectiveArtistThreshold) {
          status = 'counter_offer';
          counterBuyout = buyout;
          compNotes = `${competitor.name} aprovou a multa de ${formatUSD(buyout)}, aguardando acerto com o artista.`;
          artNotes = competingBids.length > 0
            ? `${artist.stage_name} avalia proposta concorrente de ${competingBids[0].label_name}. Reforce marketing, liberdade criativa ou luvas.`
            : `${artist.stage_name} pediu ajustes nos termos contratuais (luvas, salário mensal, marketing ou % de royalties).`;
        } else {
          finalizePlayerAcquisitionInTx({
            career, label, artist, competitor,
            buyoutPaid: buyout, bonus, advance, salary, split,
            durationMonths: dur, masterRightsPct: masterPct, exclusivity: isExcl,
            projectsRequired: proj, specialConditions,
            marketingCommitment: mktCommit, productionCommitment: prodCommit, creativeFreedom: freedom,
          });
          status = 'accepted';
          compNotes = `${competitor.name} aceitou a multa rescisória de ${formatUSD(buyout)}.`;
          artNotes = `${artist.stage_name} assinou contrato oficial com a ${label.name}!`;
        }
      }
    } else {
      if (playerPkg.totalScore < effectiveArtistThreshold * 0.74) {
        status = 'rejected';
        artNotes = competingBids.length > 0
          ? `${artist.stage_name} recusou a proposta e priorizou a oferta mais competitiva de ${competingBids[0].label_name}.`
          : `${artist.stage_name} recusou a proposta por considerar o pacote (${playerPkg.totalScore.toFixed(0)}/${effectiveArtistThreshold.toFixed(0)} pts) insuficiente.`;
      } else if (playerPkg.totalScore < effectiveArtistThreshold) {
        status = 'counter_offer';
        counterBuyout = 0;
        artNotes = competingBids.length > 0
          ? `Disputa aberta! ${competingBids.map((b) => b.label_name).join(', ')} também enviou oferta. Eleve o pacote (marketing, liberdade criativa, royalties ou luvas) para vencer.`
          : `${artist.stage_name} gostou da abordagem, mas pede melhoria no adiantamento, compromisso de marketing ou split de royalties para assinar.`;
      } else {
        finalizePlayerAcquisitionInTx({
          career, label, artist, competitor: null,
          buyoutPaid: 0, bonus, advance, salary, split,
          durationMonths: dur, masterRightsPct: masterPct, exclusivity: isExcl,
          projectsRequired: proj, specialConditions,
          marketingCommitment: mktCommit, productionCommitment: prodCommit, creativeFreedom: freedom,
        });
        status = 'accepted';
        artNotes = `${artist.stage_name} aceitou os termos e agora faz parte do elenco da ${label.name}!`;
      }
    }

    const insNeg = db.prepare(`
      INSERT INTO market_negotiations (
        career_id, artist_id, direction, negotiation_mode, from_label_id, target_competitor_id,
        proposed_bonus, proposed_advance, proposed_salary, proposed_split, proposed_duration_months,
        master_rights_pct, exclusivity, projects_required, performance_bonus, special_conditions,
        marketing_commitment, production_commitment, creative_freedom, competing_bids_json,
        buyout_offer, competitor_counter_buyout, competitor_counter_notes, artist_response_notes,
        status, created_year, created_month, expires_year, expires_month
      ) VALUES (?, ?, 'outgoing', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      careerId,
      artist.id,
      negotiationMode,
      label.id,
      competitor ? competitor.id : null,
      bonus,
      advance,
      salary,
      split,
      dur,
      masterPct,
      isExcl ? 1 : 0,
      proj,
      perfBonus,
      specialConditions,
      mktCommit,
      prodCommit,
      freedom,
      JSON.stringify(competingBids),
      buyout,
      counterBuyout,
      compNotes,
      artNotes,
      status,
      career.current_year,
      career.current_month,
      exp.year,
      exp.month
    );

    if (status === 'counter_offer') {
      db.prepare("UPDATE artists SET negotiation_status = 'in_negotiation' WHERE id = ?").run(artist.id);
    }

    db.exec('COMMIT;');
    const createdNegRaw = db.prepare('SELECT * FROM market_negotiations WHERE id = ?').get(Number(insNeg.lastInsertRowid)) as any;
    res.status(201).json({
      negotiation: {
        ...createdNegRaw,
        competing_bids: competingBids,
      },
      state: getHydratedCareerState(careerId),
    });
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Respond to counter-offer, revise terms, accept/decline incoming poach, or withdraw
apiRouter.post('/careers/:id/negotiations/:negId/respond', (req, res) => {
  const careerId = Number(req.params.id);
  const negId = Number(req.params.negId);
  const {
    action, // 'accept_counter' | 'revise' | 'withdraw' | 'accept_incoming' | 'decline_incoming'
    buyoutOffer,
    signingBonus,
    advanceAmount,
    monthlySalary,
    royaltySplitArtist,
    durationMonths,
    marketingCommitment,
    productionCommitment,
    creativeFreedom,
  } = req.body || {};

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const neg = db.prepare('SELECT * FROM market_negotiations WHERE id = ? AND career_id = ?').get(negId, careerId) as any;
  if (!career || !label || !neg) {
    res.status(404).json({ error: 'Negociação não encontrada.' });
    return;
  }

  const artist = db.prepare('SELECT * FROM artists WHERE id = ?').get(neg.artist_id) as any;
  const competitor = neg.target_competitor_id
    ? (db.prepare('SELECT * FROM competitor_labels WHERE id = ?').get(neg.target_competitor_id) as any)
    : null;

  db.exec('BEGIN TRANSACTION;');
  try {
    if (action === 'withdraw') {
      db.prepare("UPDATE market_negotiations SET status = 'withdrawn', updated_at = datetime('now') WHERE id = ?").run(neg.id);
      if (artist) db.prepare("UPDATE artists SET negotiation_status = 'idle' WHERE id = ?").run(artist.id);
      db.exec('COMMIT;');
      res.json({ state: getHydratedCareerState(careerId) });
      return;
    }

    if (neg.direction === 'incoming') {
      if (action === 'accept_incoming') {
        db.prepare("UPDATE market_negotiations SET status = 'accepted', updated_at = datetime('now') WHERE id = ?").run(neg.id);
        db.prepare("UPDATE transfer_offers SET status = 'accepted' WHERE career_id = ? AND artist_id = ? AND offer_type = 'poach' AND status = 'pending'")
          .run(careerId, neg.artist_id);
        db.prepare("UPDATE contracts SET status = 'terminated', months_remaining = 0 WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')")
          .run(careerId, neg.artist_id, label.id);

        const lHist = safeJsonParse<any[]>(artist.label_history_json, []);
        lHist.unshift({
          label_name: competitor?.name || 'Concorrente',
          imprint: competitor?.name || 'Concorrente',
          period: `Desde ${String(career.current_month).padStart(2, '0')}/${career.current_year}`,
          contract_type: 'signed',
          note: `Transferência negociada com multa de ${formatUSD(neg.buyout_offer)}.`,
        });

        db.prepare(`
          UPDATE artists
          SET label_id = NULL, competitor_label_id = ?, status = 'signed_competitor',
              contract_status_type = 'signed', current_imprint = ?, contract_months_remaining = 24,
              label_history_json = ?
          WHERE id = ?
        `).run(neg.target_competitor_id, competitor?.name || '', JSON.stringify(lHist.slice(0, 12)), neg.artist_id);

        db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(neg.buyout_offer, label.id);
        if (competitor) {
          db.prepare('UPDATE competitor_labels SET budget = MAX(0, budget - ?) WHERE id = ?').run(neg.buyout_offer, competitor.id);
        }
        db.prepare(`
          INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
          VALUES (?, ?, ?, ?, 'income', 'Transferências', ?, ?, ?)
        `).run(careerId, label.id, career.current_year, career.current_month, `Venda de passe / transferência — ${artist.stage_name}`, neg.buyout_offer, artist.id);
        db.prepare(`
          INSERT INTO market_transfers (career_id, artist_id, artist_name, from_label_name, to_label_name, transfer_type, transfer_fee, contract_summary, year, month)
          VALUES (?, ?, ?, ?, ?, 'buyout', ?, 'Transferência aceita pelo jogador', ?, ?)
        `).run(careerId, artist.id, artist.stage_name, label.name, competitor?.name || 'Concorrente', neg.buyout_offer, career.current_year, career.current_month);
      } else {
        db.prepare("UPDATE market_negotiations SET status = 'rejected', updated_at = datetime('now') WHERE id = ?").run(neg.id);
        db.prepare("UPDATE transfer_offers SET status = 'declined' WHERE career_id = ? AND artist_id = ? AND offer_type = 'poach' AND status = 'pending'")
          .run(careerId, neg.artist_id);
        db.prepare('UPDATE artists SET satisfaction = MAX(20, satisfaction - 4) WHERE id = ?').run(neg.artist_id);
      }
      db.exec('COMMIT;');
      res.json({ state: getHydratedCareerState(careerId) });
      return;
    }

    // Outgoing negotiation accept_counter or revise
    const nextBuyout = action === 'accept_counter' && neg.competitor_counter_buyout !== null
      ? Number(neg.competitor_counter_buyout)
      : buyoutOffer !== undefined
        ? Math.max(0, Number(buyoutOffer))
        : Number(neg.buyout_offer);
    const nextBonus = signingBonus !== undefined
      ? Math.max(0, Number(signingBonus))
      : action === 'accept_counter'
        ? Math.round(Number(neg.proposed_bonus) * 1.18 + 5000)
        : Number(neg.proposed_bonus);
    const nextAdvance = advanceAmount !== undefined ? Math.max(0, Number(advanceAmount)) : Number(neg.proposed_advance);
    const nextSalary = monthlySalary !== undefined
      ? Math.max(0, Number(monthlySalary))
      : action === 'accept_counter'
        ? Math.round(Number(neg.proposed_salary) * 1.18 + 500)
        : Number(neg.proposed_salary);
    const nextSplit = royaltySplitArtist !== undefined
      ? Math.max(0.1, Math.min(0.75, Number(royaltySplitArtist)))
      : action === 'accept_counter'
        ? Math.min(0.7, Number(neg.proposed_split) + 0.04)
        : Number(neg.proposed_split);
    const nextDur = durationMonths !== undefined ? Math.max(6, Math.min(60, Number(durationMonths))) : Number(neg.proposed_duration_months);
    const nextMkt = marketingCommitment !== undefined ? Math.max(0, Number(marketingCommitment)) : Number(neg.marketing_commitment || 0);
    const nextProd = productionCommitment !== undefined ? Math.max(0, Number(productionCommitment)) : Number(neg.production_commitment || 0);
    const nextFreedom = creativeFreedom !== undefined ? Math.max(20, Math.min(100, Number(creativeFreedom))) : Number(neg.creative_freedom || 65);

    const totalNeeded = nextBonus + nextAdvance + (artist.status === 'signed_competitor' ? nextBuyout : 0);
    if (label.balance < totalNeeded) {
      db.exec('ROLLBACK;');
      res.status(400).json({
        error: `Saldo insuficiente (necessário ${formatUSD(totalNeeded)}) para concluir o acordo.`,
      });
      return;
    }

    const emps = db.prepare('SELECT * FROM employees WHERE career_id = ? AND label_id = ?').all(careerId, label.id) as any[];
    const deptBonus = computeDepartmentBonuses(emps);
    const pkg = scoreContractPackage({
      marketValue: artist.market_value,
      artistGenres: safeJsonParse<string[]>(artist.genres_json, ['Pop']),
      artistPopularity: artist.popularity_overall,
      artistCulturalRelevance: artist.cultural_relevance || 55,
      signingBonus: nextBonus,
      advanceAmount: nextAdvance,
      monthlySalary: nextSalary,
      durationMonths: nextDur,
      royaltySplit: nextSplit,
      marketingCommitment: nextMkt,
      productionCommitment: nextProd,
      creativeFreedom: nextFreedom,
      masterRightsPct: neg.master_rights_pct || 75,
      exclusivity: neg.exclusivity ?? 1,
      labelReputation: label.reputation || 20,
      labelSizeTier: label.size_tier || 1,
      labelGenres: safeJsonParse<string[]>(label.genres_json, ['Pop']),
      arBonus: deptBonus.arBonus,
      relationshipScore: artist.relationship_score || 60,
    });

    const competingBids = safeJsonParse<any[]>(neg.competing_bids_json, []);
    const topRival = competingBids.length > 0 ? Math.max(...competingBids.map((b) => b.package_score || 0)) : 0;
    const tierCfg = getTierConfig(artist.market_tier);
    const requiredThreshold = Math.max((neg.exclusivity ? 42 : 34) + (tierCfg.rankOrder - 1) * 4.0, topRival * 0.94);

    const canClose =
      action === 'accept_counter' ||
      ((!competitor || nextBuyout >= (neg.competitor_counter_buyout || 0) * 0.95) && pkg.totalScore >= requiredThreshold);

    if (canClose) {
      finalizePlayerAcquisitionInTx({
        career,
        label,
        artist,
        competitor,
        buyoutPaid: artist.status === 'signed_competitor' ? nextBuyout : 0,
        bonus: nextBonus,
        advance: nextAdvance,
        salary: nextSalary,
        split: nextSplit,
        durationMonths: nextDur,
        masterRightsPct: neg.master_rights_pct,
        exclusivity: Boolean(neg.exclusivity),
        projectsRequired: neg.projects_required,
        specialConditions: neg.special_conditions,
        marketingCommitment: nextMkt,
        productionCommitment: nextProd,
        creativeFreedom: nextFreedom,
      });
      db.prepare(`
        UPDATE market_negotiations
        SET status = 'accepted', buyout_offer = ?, proposed_bonus = ?, proposed_advance = ?,
            proposed_salary = ?, proposed_split = ?, proposed_duration_months = ?,
            marketing_commitment = ?, production_commitment = ?, creative_freedom = ?,
            artist_response_notes = 'Acordo concluído e assinado entre as partes.',
            updated_at = datetime('now')
        WHERE id = ?
      `).run(nextBuyout, nextBonus, nextAdvance, nextSalary, nextSplit, nextDur, nextMkt, nextProd, nextFreedom, neg.id);
    } else {
      db.prepare(`
        UPDATE market_negotiations
        SET buyout_offer = ?, proposed_bonus = ?, proposed_advance = ?,
            proposed_salary = ?, proposed_split = ?, proposed_duration_months = ?,
            marketing_commitment = ?, production_commitment = ?, creative_freedom = ?,
            competitor_counter_notes = 'Contraproposta revisada ainda abaixo do patamar desejado.',
            updated_at = datetime('now')
        WHERE id = ?
      `).run(nextBuyout, nextBonus, nextAdvance, nextSalary, nextSplit, nextDur, nextMkt, nextProd, nextFreedom, neg.id);
    }

    db.exec('COMMIT;');
    const updatedNeg = db.prepare('SELECT * FROM market_negotiations WHERE id = ?').get(neg.id) as any;
    res.json({
      negotiation: {
        ...updatedNeg,
        competing_bids: safeJsonParse<any[]>(updatedNeg?.competing_bids_json, []),
      },
      state: getHydratedCareerState(careerId),
    });
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

