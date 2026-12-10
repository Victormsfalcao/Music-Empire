import { db, addMonths, safeJsonParse } from './db.ts';
import {
  ACHIEVEMENT_DEFINITIONS,
  DIFFICULTY_MODIFIERS,
  LABEL_SIZE_TIERS,
  computeDepartmentBonuses,
  generateCriticReview,
} from './expansionData.ts';
import { ensureExpansionWorldData } from './seed.ts';
import {
  classifyMarketTier,
  computeMarketValueFromIndicators,
  formatUSD,
} from './valuation.ts';
import type { CareerDifficulty, MonthlyReport } from '../src/types.ts';

const DISTRIBUTOR_MULTIPLIERS: Record<string, { reachMult: number; revShare: number }> = {
  'IndiStream Digital': { reachMult: 1.0, revShare: 0.85 },
  'Pulse Global Distro': { reachMult: 1.18, revShare: 0.88 },
  'Aether Worldwide': { reachMult: 1.38, revShare: 0.91 },
  'Sovereign Master Network': { reachMult: 1.62, revShare: 0.94 },
  'Rede Própria da Gravadora': { reachMult: 1.75, revShare: 0.98 },
};

const COVER_POOL = [
  '/src/assets/images/album_cover_neon_noir_1796931289841.jpg',
  '/src/assets/images/album_cover_urban_gold_1796931290614.jpg',
  '/src/assets/images/album_cover_rock_analog_1796931290646.jpg',
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatNumberUS(val: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(val || 0));
}

function refreshArtistStructuralValuation(artistId: number, overrides?: {
  trendDelta?: number;
  trendReason?: string;
  recentDelta?: number;
  globalDelta?: number;
  nationalDelta?: number;
  catalogDelta?: number;
  commercialDelta?: number;
  engagementDelta?: number;
  culturalDelta?: number;
  publicDelta?: number;
}): void {
  const art = db.prepare('SELECT * FROM artists WHERE id = ?').get(artistId) as any;
  if (!art) return;

  const popGlobal = clamp((art.popularity_global ?? art.popularity_international ?? 45) + (overrides?.globalDelta || 0), 10, 99);
  const popNat = clamp((art.popularity_national ?? 55) + (overrides?.nationalDelta || 0), 14, 99);
  const popRegional = clamp(Math.round(popNat * 0.65 + popGlobal * 0.35), 14, 99);
  const popHist = clamp(art.popularity_historical ?? art.reputation ?? 50, 15, 99);
  const catalogStrength = clamp((art.catalog_strength ?? 50) + (overrides?.catalogDelta || 0), 15, 99);
  const commRel = clamp((art.commercial_relevance ?? art.commercial_potential ?? 50) + (overrides?.commercialDelta || 0), 12, 99);
  const pubRec = clamp((art.public_recognition ?? art.popularity_overall ?? 50) + (overrides?.publicDelta || 0), 12, 99);
  const cultRel = clamp((art.cultural_relevance ?? 55) + (overrides?.culturalDelta || 0), 20, 99);
  const fanEng = clamp((art.fan_engagement ?? 55) + (overrides?.engagementDelta || 0), 20, 99);
  const trendScore = clamp((art.trend_score ?? 50) + (overrides?.trendDelta || 0), 10, 98);
  const popRecent = clamp((art.popularity_recent ?? art.popularity_overall ?? 50) + (overrides?.recentDelta || 0), 12, 99);

  // Structural consolidated formula: trends do not let niche artists leapfrog global superstars overnight
  const consolidatedRaw =
    popGlobal * 0.25 +
    popNat * 0.15 +
    popRegional * 0.09 +
    popHist * 0.14 +
    commRel * 0.17 +
    pubRec * 0.10 +
    catalogStrength * 0.06 +
    fanEng * 0.04;
  const recentNudge = clamp((popRecent - consolidatedRaw) * 0.12, -3, 3);
  const targetOverall = clamp(Math.round(consolidatedRaw + recentNudge), 14, 99);
  // Smooth structural movement: max 2 pts per month unless explicitly driven by major sustained growth
  const prevOverall = art.popularity_overall || targetOverall;
  const stepOverall = clamp(prevOverall + clamp(targetOverall - prevOverall, -2, 2), 14, 99);

  const marketTier = classifyMarketTier({
    popularity_overall: stepOverall,
    popularity_global: popGlobal,
    popularity_national: popNat,
    commercial_relevance: commRel,
    public_recognition: pubRec,
    cultural_relevance: cultRel,
    catalog_strength: catalogStrength,
    fan_engagement: fanEng,
  });

  const marketValue = computeMarketValueFromIndicators({
    market_tier: marketTier,
    popularity_overall: stepOverall,
    popularity_global: popGlobal,
    popularity_national: popNat,
    commercial_relevance: commRel,
    catalog_strength: catalogStrength,
    fan_engagement: fanEng,
    public_recognition: pubRec,
    cultural_relevance: cultRel,
    potential: art.potential || 70,
    trend_score: trendScore,
    stage_name: art.stage_name,
  });

  db.prepare(`
    UPDATE artists
    SET popularity_overall = ?,
        popularity_global = ?,
        popularity_international = ?,
        popularity_national = ?,
        popularity_regional = ?,
        popularity_recent = ?,
        catalog_strength = ?,
        commercial_relevance = ?,
        commercial_potential = ?,
        public_recognition = ?,
        cultural_relevance = ?,
        fan_engagement = ?,
        trend_score = ?,
        trend_reason = COALESCE(?, trend_reason),
        market_tier = ?,
        market_value = ?
    WHERE id = ?
  `).run(
    stepOverall,
    popGlobal,
    popGlobal,
    popNat,
    popRegional,
    popRecent,
    catalogStrength,
    commRel,
    commRel,
    pubRec,
    cultRel,
    fanEng,
    trendScore,
    overrides?.trendReason ?? null,
    marketTier,
    marketValue,
    artistId
  );
}

function computeLabelSizeTier(reputation: number, equity: number, rosterCount: number): { tier: number; name: string } {
  let matched = LABEL_SIZE_TIERS[0];
  for (const t of LABEL_SIZE_TIERS) {
    if (equity >= t.minEquity && reputation >= t.minRep && rosterCount >= t.minArtists) {
      matched = t;
    }
  }
  return { tier: matched.tier, name: matched.name };
}

export function advanceCareerMonth(careerId: number): MonthlyReport {
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) throw new Error('Carreira não encontrada.');

  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!label) throw new Error('Gravadora não encontrada.');

  // Ensure new expansion world data exists for legacy saves
  ensureExpansionWorldData(careerId);

  const next = addMonths(career.current_year, career.current_month, 1);
  const year = next.year;
  const month = next.month;
  const targetYm = year * 12 + month;

  if (career.last_processed_ym && career.last_processed_ym >= targetYm) {
    throw new Error('Este mês já foi processado na simulação.');
  }

  const diffKey = ((career.difficulty || 'normal') as CareerDifficulty);
  const diffMod = DIFFICULTY_MODIFIERS[diffKey] || DIFFICULTY_MODIFIERS.normal;

  const employees = db.prepare('SELECT * FROM employees WHERE career_id = ? AND label_id = ?').all(careerId, label.id) as any[];
  const deptBonus = computeDepartmentBonuses(employees);

  let monthRevenue = 0;
  let monthExpenses = 0;
  let totalMonthlyStreams = 0;
  let totalDigitalSales = 0;
  const releasesLaunched: string[] = [];
  const certificationsEarned: string[] = [];
  const festivalsCompleted: string[] = [];
  const highlights: string[] = [];
  let awardsHeld = false;

  const insertTx = db.prepare(`
    INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNews = db.prepare(`
    INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNotif = db.prepare(`
    INSERT INTO notifications (career_id, year, month, category, title, message, severity, is_read, action_tab)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);

  const labelHistory = safeJsonParse<Array<{ year: number; month: number; event: string; category?: string }>>(label.history_json, []);
  const pushLabelHistory = (event: string, category = 'Operação') => {
    labelHistory.unshift({ year, month, event, category });
  };

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Update active marketing, radio, playlist & media campaigns
    const activeCampaigns = db.prepare(`
      SELECT * FROM marketing_campaigns WHERE career_id = ? AND status = 'active'
    `).all(careerId) as any[];

    const mktBonusByArtist = new Map<number, number>();
    const mktBonusByRelease = new Map<number, number>();
    const radioBonusByRelease = new Map<number, number>();

    for (const c of activeCampaigns) {
      const cat = c.channel_category || 'marketing';
      const empScale = cat === 'media' ? 1 + deptBonus.prCrisisReduction * 0.45 : 1 + deptBonus.marketingBonus;
      const bonus = (1 + (c.impact_score / 100) * (1 + label.marketing_dept_level * 0.12)) * empScale;

      if (cat === 'radio') {
        mktBonusByArtist.set(c.artist_id, (mktBonusByArtist.get(c.artist_id) || 0) + bonus * 0.22);
        if (c.release_id) {
          radioBonusByRelease.set(c.release_id, (radioBonusByRelease.get(c.release_id) || 0) + bonus * 0.38);
        }
        const popNatGain = c.target_region === 'Internacional' ? 1 : 2;
        const popIntlGain = c.target_region === 'Internacional' ? 2 : 0;
        db.prepare('UPDATE artists SET satisfaction = MIN(100, satisfaction + 2) WHERE id = ?').run(c.artist_id);
        refreshArtistStructuralValuation(c.artist_id, {
          nationalDelta: popNatGain,
          globalDelta: popIntlGain,
          recentDelta: 3,
          trendDelta: 4,
          commercialDelta: 1,
          trendReason: 'Rotação ativa em rádios e campanhas de execução',
        });
      } else if (cat === 'media') {
        mktBonusByArtist.set(c.artist_id, (mktBonusByArtist.get(c.artist_id) || 0) + bonus * 0.2);
        db.prepare('UPDATE artists SET reputation = MIN(100, reputation + 2), satisfaction = MIN(100, satisfaction + 2) WHERE id = ?').run(c.artist_id);
        refreshArtistStructuralValuation(c.artist_id, {
          engagementDelta: 2,
          culturalDelta: 2,
          publicDelta: 1,
          recentDelta: 3,
          trendDelta: 3,
          trendReason: 'Presença em entrevistas e imprensa especializada',
        });
      } else {
        mktBonusByArtist.set(c.artist_id, (mktBonusByArtist.get(c.artist_id) || 0) + bonus * 0.28);
        if (c.release_id) {
          mktBonusByRelease.set(c.release_id, (mktBonusByRelease.get(c.release_id) || 0) + bonus * 0.48);
          db.prepare('UPDATE releases SET hype_score = MIN(100, hype_score + ?) WHERE id = ?')
            .run(Math.round(c.impact_score * 0.16), c.release_id);
        }
        db.prepare('UPDATE artists SET satisfaction = MIN(100, satisfaction + 1) WHERE id = ?').run(c.artist_id);
        refreshArtistStructuralValuation(c.artist_id, {
          engagementDelta: 2,
          recentDelta: c.impact_score >= 25 ? 4 : 2,
          trendDelta: c.impact_score >= 25 ? 5 : 3,
          commercialDelta: 1,
          trendReason: 'Campanha digital ampliando descoberta recente',
        });
      }

      const rem = c.months_remaining - 1;
      db.prepare('UPDATE marketing_campaigns SET months_remaining = ?, status = ? WHERE id = ?')
        .run(Math.max(0, rem), rem <= 0 ? 'completed' : 'active', c.id);
    }

    // 2. Launch scheduled releases whose date arrived (including 7 launch strategies + critic review)
    const pendingReleases = db.prepare(`
      SELECT r.*, a.stage_name, a.talent, a.popularity_overall, a.hiatus_months
      FROM releases r
      JOIN artists a ON a.id = r.main_artist_id
      WHERE r.career_id = ? AND r.status != 'released'
        AND (r.release_year < ? OR (r.release_year = ? AND r.release_month <= ?))
    `).all(careerId, year, year, month) as any[];

    const sublabels = db.prepare('SELECT focus_genre FROM sublabels WHERE career_id = ?').all(careerId) as Array<{ focus_genre: string }>;
    const sublabelGenres = new Set(sublabels.map((s) => s.focus_genre.toLowerCase()));

    for (const rel of pendingReleases) {
      const studioBonus = label.studio_level * 3 + (rel.label_id === label.id ? deptBonus.productionQualityBonus : 0);
      const artBonus = rel.label_id === label.id ? deptBonus.artisticBonus : 0;
      const budgetFactor = Math.min(18, Math.round(Math.sqrt(rel.production_budget / 1000) * 1.6));
      const mktFactor = Math.min(20, Math.round(Math.sqrt(rel.marketing_budget / 1000) * 1.8));
      const feats = safeJsonParse<string[]>(rel.featured_artists_json, []);
      const featBonus = Math.min(10, feats.length * 4);
      const sublabelBonus = sublabelGenres.has((rel.genre || '').toLowerCase()) ? 6 : 0;
      const strategy = rel.launch_strategy || 'Lançamento Completo Tradicional';

      let stratHypeBonus = 4;
      let stratCritBonus = 0;
      if (strategy.includes('Surpresa')) stratHypeBonus = 14;
      else if (strategy.includes('Singles Antes')) { stratHypeBonus = 9; stratCritBonus = 5; }
      else if (strategy.includes('Dividido em Partes')) { stratHypeBonus = 7; stratCritBonus = 4; }
      else if (strategy.includes('Deluxe')) { stratHypeBonus = 8; stratCritBonus = 3; }
      else if (strategy.includes('Colaborativo')) { stratHypeBonus = 11; stratCritBonus = 4; }
      else if (strategy.includes('Comemorativo')) { stratHypeBonus = 8; stratCritBonus = 6; }
      else if (strategy.includes('Massiva Global')) { stratHypeBonus = 10; }

      const finalQuality = clamp(Math.round(rel.talent * 0.65 + studioBonus + budgetFactor + sublabelBonus + artBonus * 0.4 + (Math.random() * 8 - 3)), 40, 99);
      const finalHype = clamp(Math.round(rel.popularity_overall * 0.54 + mktFactor + 15 + featBonus + stratHypeBonus + (mktBonusByRelease.get(rel.id) || 0) * 10), 25, 100);
      const criticScore = clamp(Math.round(finalQuality * 0.76 + studioBonus * 0.5 + artBonus * 0.45 + stratCritBonus + (Math.random() * 14 - 5)), 38, 99);
      const reviewSummary = generateCriticReview(criticScore, rel.stage_name, rel.title, rel.concept || '');

      db.prepare(`
        UPDATE releases SET status = 'released', quality_score = ?, hype_score = ?, critic_score = ?, review_summary = ?
        WHERE id = ?
      `).run(finalQuality, finalHype, criticScore, reviewSummary, rel.id);

      const relTracks = db.prepare('SELECT * FROM tracks WHERE release_id = ?').all(rel.id) as any[];
      for (const tr of relTracks) {
        const tQual = clamp(finalQuality + (tr.is_single ? 4 : Math.round(Math.random() * 10 - 5)), 35, 99);
        db.prepare('UPDATE tracks SET quality_score = ?, popularity = ? WHERE id = ?')
          .run(tQual, clamp(Math.round(finalHype * (tr.is_single ? 0.9 : 0.72)), 15, 99), tr.id);
      }

      if (rel.label_id === label.id) {
        releasesLaunched.push(`${rel.stage_name} — ${rel.title} (Crítica ${criticScore}/100)`);
        highlights.push(`Lançamento oficial: "${rel.title}" de ${rel.stage_name} (Crítica ${criticScore}/100).`);
        pushLabelHistory(`Lançou ${rel.type.toUpperCase()} "${rel.title}" (${rel.stage_name})`, 'Lançamento');

        const contract = db.prepare(`
          SELECT * FROM contracts
          WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')
          ORDER BY id DESC LIMIT 1
        `).get(careerId, rel.main_artist_id, label.id) as any;

        if (contract) {
          db.prepare('UPDATE contracts SET projects_completed = projects_completed + 1 WHERE id = ?').run(contract.id);
        }

        const art = db.prepare('SELECT career_history_json, genre_influence_json FROM artists WHERE id = ?').get(rel.main_artist_id) as any;
        const hist = safeJsonParse<any[]>(art?.career_history_json, []);
        hist.unshift({ year, month, event: `Lançou ${rel.type.toUpperCase()} "${rel.title}" (Crítica ${criticScore}/100)` });
        const gInf = safeJsonParse<Record<string, number>>(art?.genre_influence_json, {});
        if (rel.genre) gInf[rel.genre] = clamp((gInf[rel.genre] || 50) + (criticScore >= 78 ? 4 : 2), 10, 100);

        db.prepare(`
          UPDATE artists
          SET satisfaction = MIN(100, satisfaction + 5),
              hiatus_months = 0,
              genre_influence_json = ?,
              career_history_json = ?
          WHERE id = ?
        `).run(JSON.stringify(gInf), JSON.stringify(hist.slice(0, 25)), rel.main_artist_id);
        refreshArtistStructuralValuation(rel.main_artist_id, {
          nationalDelta: 2,
          recentDelta: 5,
          trendDelta: 6,
          catalogDelta: criticScore >= 78 ? 2 : 1,
          commercialDelta: 1,
          culturalDelta: criticScore >= 80 ? 3 : 1,
          trendReason: `Lançamento recente de "${rel.title}" (Crítica ${criticScore}/100)`,
        });
      }
    }

    // 3. Process Dynamic Trends & Viral Engine (Tick existing + generate balanced new trends)
    const activeTrends = db.prepare(`SELECT * FROM trends WHERE career_id = ? AND status = 'active'`).all(careerId) as any[];
    for (const tr of activeTrends) {
      const rem = tr.months_remaining - 1;
      db.prepare('UPDATE trends SET months_remaining = ?, status = ? WHERE id = ?')
        .run(Math.max(0, rem), rem <= 0 ? 'ended' : 'active', tr.id);
    }

    const remainingActiveTrends = db.prepare(`SELECT * FROM trends WHERE career_id = ? AND status = 'active'`).all(careerId) as any[];
    if (remainingActiveTrends.length < 3 && Math.random() > 0.35) {
      const genresPool = ['Pop', 'Trap', 'Funk', 'Sertanejo', 'Hip-Hop/Rap', 'R&B', 'Rock', 'Eletrônica', 'MPB', 'Indie'];
      const chosenGenre = genresPool[Math.floor(Math.random() * genresPool.length)];
      const trendTemplates = [
        { type: 'Gênero em Ascensão', title: `${chosenGenre} ganha destaque nas plataformas`, intensity: 36, dur: 4, region: 'Global' },
        { type: 'Trecho Curto', title: `Tendência de vídeos curtos em ${chosenGenre}`, intensity: 44, dur: 2, region: 'Brasil' },
        { type: 'Ressurgimento de Catálogo', title: `Revival nostálgico impulsiona catálogo ${chosenGenre}`, intensity: 32, dur: 3, region: 'Global' },
        { type: 'Gênero em Queda', title: `Saturação momentânea reduz alcance em ${chosenGenre}`, intensity: -24, dur: 2, region: 'Nacional' },
      ];
      const pick = trendTemplates[Math.floor(Math.random() * trendTemplates.length)];
      db.prepare(`
        INSERT INTO trends (career_id, title, trend_type, target_genre, region, intensity, duration_months, months_remaining, start_year, start_month, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
      `).run(careerId, pick.title, pick.type, chosenGenre, pick.region, pick.intensity, pick.dur, pick.dur, year, month);
      highlights.push(`Tendência de mercado: ${pick.title}`);
    }

    const currentTrends = db.prepare(`SELECT * FROM trends WHERE career_id = ? AND status = 'active'`).all(careerId) as any[];
    const trendBoostByGenre = new Map<string, number>();
    const trendBoostByRelease = new Map<number, number>();
    for (const t of currentTrends) {
      if (t.target_genre) {
        const cur = trendBoostByGenre.get(t.target_genre.toLowerCase()) || 0;
        trendBoostByGenre.set(t.target_genre.toLowerCase(), cur + t.intensity / 100);
      }
      if (t.related_release_id) {
        trendBoostByRelease.set(t.related_release_id, (trendBoostByRelease.get(t.related_release_id) || 0) + t.intensity / 100);
      }
    }

    // 4. Update Playlists ecosystem (auto-curation + boost map)
    const playlistBoostByTrack = updatePlaylistsAndGetBoosts(careerId, year, month);

    // 5. Simulate streams, digital sales, royalties & country certifications for ALL released projects
    const territories = safeJsonParse<string[]>(label.unlocked_territories_json, ['Mercado Nacional']);
    const territoryReachBoost = 1 + (territories.length - 1) * 0.14;
    const effectiveDistName = label.has_own_distributor ? 'Rede Própria da Gravadora' : label.active_distributor;
    const distInfo = DISTRIBUTOR_MULTIPLIERS[effectiveDistName] || DISTRIBUTOR_MULTIPLIERS['IndiStream Digital'];

    const releasedProjects = db.prepare(`
      SELECT r.*, a.popularity_overall, a.popularity_national, a.popularity_international,
             a.fan_engagement, a.stage_name, a.genres_json, a.cultural_relevance
      FROM releases r
      JOIN artists a ON a.id = r.main_artist_id
      WHERE r.career_id = ? AND r.status = 'released'
    `).all(careerId) as any[];

    for (const rel of releasedProjects) {
      const ageMonths = Math.max(0, (year * 12 + month) - (rel.release_year * 12 + rel.release_month));
      const criticDecayBonus = (rel.critic_score || 60) >= 82 ? 0.03 : 0;
      const decayFactor = ageMonths === 0 ? 1.45 : Math.max(0.14, Math.pow(0.84 + criticDecayBonus, ageMonths));
      const isPlayerRel = rel.label_id === label.id;
      const feats = safeJsonParse<string[]>(rel.featured_artists_json, []);
      const featBoost = 1 + Math.min(0.24, feats.length * 0.11);
      const sublabelBoost = isPlayerRel && sublabelGenres.has((rel.genre || '').toLowerCase()) ? 1.12 : 1.0;
      const stratGlobalBoost = (rel.launch_strategy || '').includes('Global') || (rel.launch_strategy || '').includes('Colaborativo') ? 1.15 : 1.0;
      const genreTrend = clamp(1 + (trendBoostByGenre.get((rel.genre || '').toLowerCase()) || 0), 0.72, 1.55);
      const releaseTrend = 1 + (trendBoostByRelease.get(rel.id) || 0);
      const mktMult = (1 + (mktBonusByArtist.get(rel.main_artist_id) || 0) + (mktBonusByRelease.get(rel.id) || 0) + (radioBonusByRelease.get(rel.id) || 0)) * featBoost * sublabelBoost * stratGlobalBoost;
      const reachMult = isPlayerRel ? distInfo.reachMult * territoryReachBoost * (1 + label.international_reach / 200) : 1.24;

      const tracks = db.prepare('SELECT * FROM tracks WHERE release_id = ? ORDER BY track_number ASC').all(rel.id) as any[];
      let relMonthlyStreams = 0;
      let relDigitalSales = 0;
      let relMonthlyRevenue = 0;

      for (const tr of tracks) {
        // Balanced viral chance scaled by difficulty & existing active viral trends
        const viralThreshold = 1 - 0.045 * diffMod.viralChanceMult;
        const viralRoll = Math.random();
        const viralMult = ageMonths <= 3 && viralRoll > viralThreshold ? 2.1 : 1.0;
        const plBoost = playlistBoostByTrack.get(tr.id) || 1.0;

        const basePower =
          (rel.popularity_overall * 17500) +
          (tr.quality_score * 10500) +
          (rel.fan_engagement * 8800) +
          (rel.hype_score * 13500) +
          ((rel.cultural_relevance || 55) * 3200);

        const singleBoost = tr.is_single ? 1.55 : 0.62;
        const randomVariance = 0.85 + Math.random() * 0.34;
        const playerDiffMult = isPlayerRel ? diffMod.streamMult : 1.0;
        const trackStreams = Math.max(
          4200,
          Math.round((basePower / Math.max(1, tracks.length * 0.55)) * decayFactor * singleBoost * mktMult * reachMult * genreTrend * releaseTrend * plBoost * viralMult * playerDiffMult * randomVariance)
        );
        const trackSales = Math.round(trackStreams * (0.0022 + (tr.quality_score / 100) * 0.0025));
        const trackGrossRev = (trackStreams * 0.0038 + trackSales * 1.15) * (isPlayerRel ? distInfo.revShare : 0.9);

        db.prepare(`
          UPDATE tracks
          SET monthly_streams = ?,
              total_streams = total_streams + ?,
              digital_sales = digital_sales + ?,
              revenue = revenue + ?,
              popularity = MIN(100, MAX(10, ROUND(popularity * 0.85 + (? / 120000.0))))
          WHERE id = ?
        `).run(trackStreams, trackStreams, trackSales, Math.round(trackGrossRev), trackStreams, tr.id);

        relMonthlyStreams += trackStreams;
        relDigitalSales += trackSales;
        relMonthlyRevenue += trackGrossRev;

        if (viralMult > 1.5 && isPlayerRel) {
          insertNews.run(
            careerId, year, month,
            `"${tr.title}" de ${rel.stage_name} viraliza nas redes sociais`,
            `A faixa ganhou forte tração orgânica neste mês e entrou em tendência viral na indústria.`,
            'Viral', 'positive', rel.main_artist_id, rel.id
          );
          db.prepare(`
            INSERT INTO trends (career_id, title, trend_type, target_genre, related_artist_id, related_release_id, region, intensity, duration_months, months_remaining, start_year, start_month, status)
            VALUES (?, ?, 'Música Viral', ?, ?, ?, 'Global', 45, 2, 2, ?, ?, 'active')
          `).run(careerId, `Viral: "${tr.title}" (${rel.stage_name})`, rel.genre, rel.main_artist_id, rel.id, year, month);
          refreshArtistStructuralValuation(rel.main_artist_id, {
            trendDelta: 16,
            recentDelta: 8,
            engagementDelta: 3,
            culturalDelta: 2,
            trendReason: `Faixa "${tr.title}" em pico viral nas redes (impulso pontual)`,
          });
          highlights.push(`Viral: "${tr.title}" (${rel.stage_name}) disparou nos streams!`);
        }
      }

      const newTotalStreams = rel.total_streams + relMonthlyStreams;
      let newCert = rel.certification || 'Nenhuma';
      if (newTotalStreams >= career.cert_diamond_streams) newCert = 'Diamante';
      else if (newTotalStreams >= career.cert_platinum_streams * 2) newCert = 'Platina Dupla';
      else if (newTotalStreams >= career.cert_platinum_streams) newCert = 'Platina';
      else if (newTotalStreams >= career.cert_gold_streams) newCert = 'Ouro';

      // Country-specific certifications
      const brStreams = Math.round(newTotalStreams * 0.42);
      const usStreams = Math.round(newTotalStreams * 0.34);
      const ukStreams = Math.round(newTotalStreams * 0.14);
      const countryCerts: Record<string, string> = {};
      if (brStreams >= 16000000) countryCerts['Brasil (Pró-Música)'] = 'Diamante';
      else if (brStreams >= 6000000) countryCerts['Brasil (Pró-Música)'] = 'Platina';
      else if (brStreams >= 3000000) countryCerts['Brasil (Pró-Música)'] = 'Ouro';

      if (usStreams >= 30000000) countryCerts['EUA (RIAA)'] = 'Platina';
      else if (usStreams >= 15000000) countryCerts['EUA (RIAA)'] = 'Ouro';

      if (ukStreams >= 12000000) countryCerts['Reino Unido (BPI)'] = 'Platina';
      else if (ukStreams >= 6000000) countryCerts['Reino Unido (BPI)'] = 'Ouro';

      if (newCert !== rel.certification && isPlayerRel) {
        certificationsEarned.push(`${rel.stage_name} — "${rel.title}" (${newCert})`);
        highlights.push(`Certificação de ${newCert}: "${rel.title}" de ${rel.stage_name}.`);
        insertNews.run(
          careerId, year, month,
          `"${rel.title}" recebe certificação ${newCert}`,
          `O projeto de ${rel.stage_name} ultrapassou a marca oficial de streams e conquistou disco de ${newCert}.`,
          'Certificações', 'positive', rel.main_artist_id, rel.id
        );
        insertNotif.run(
          careerId, year, month, 'Certificação',
          `Disco de ${newCert} conquistado!`,
          `"${rel.title}" (${rel.stage_name}) recebeu certificação oficial de ${newCert}.`,
          'success', 'releases'
        );
      }

      db.prepare(`
        UPDATE releases
        SET monthly_streams = ?,
            total_streams = total_streams + ?,
            digital_sales = digital_sales + ?,
            total_revenue = total_revenue + ?,
            certification = ?,
            country_certifications_json = ?,
            hype_score = MAX(15, ROUND(hype_score * 0.88))
        WHERE id = ?
      `).run(relMonthlyStreams, relMonthlyStreams, relDigitalSales, Math.round(relMonthlyRevenue), newCert, JSON.stringify(countryCerts), rel.id);

      if (isPlayerRel) {
        const contract = db.prepare(`
          SELECT royalty_split_artist, master_rights_pct FROM contracts
          WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')
          ORDER BY id DESC LIMIT 1
        `).get(careerId, rel.main_artist_id, label.id) as any;

        const artistSplit = contract ? contract.royalty_split_artist : 0.25;
        const collabTerms = safeJsonParse<{ rev_split?: number }>(rel.collab_terms_json, {});
        const collabCut = collabTerms.rev_split ? Math.round(relMonthlyRevenue * collabTerms.rev_split) : 0;
        const netAfterCollab = Math.max(0, relMonthlyRevenue - collabCut);
        const masterBonus = contract?.master_rights_pct ? (contract.master_rights_pct / 100) * 0.05 : 0;
        const artistShare = Math.round(netAfterCollab * clamp(artistSplit - masterBonus, 0.1, 0.75));
        const labelShare = Math.round(netAfterCollab - artistShare);

        monthRevenue += labelShare;
        totalMonthlyStreams += relMonthlyStreams;
        totalDigitalSales += relDigitalSales;

        db.prepare('UPDATE artists SET career_earnings = career_earnings + ? WHERE id = ?')
          .run(artistShare, rel.main_artist_id);

        if (labelShare > 0) {
          insertTx.run(
            careerId, label.id, year, month, 'income', 'Streams & Vendas',
            `Royalties líquidos (${rel.title} — ${rel.stage_name})`,
            labelShare, rel.main_artist_id, rel.id
          );
        }
      } else if (rel.competitor_label_id) {
        db.prepare('UPDATE competitor_labels SET budget = budget + ?, total_revenue = total_revenue + ? WHERE id = ?')
          .run(Math.round(relMonthlyRevenue * 0.72), Math.round(relMonthlyRevenue * 0.72), rel.competitor_label_id);
      }
    }

    // 5b. Passive Income from Acquired Catalogs, Own Distribution Network & Agency Division
    const playerCatalogs = db.prepare(`
      SELECT * FROM music_catalogs WHERE career_id = ? AND owner_type = 'player'
    `).all(careerId) as any[];
    if (playerCatalogs.length > 0) {
      const catalogIncome = playerCatalogs.reduce((s, c) => s + Math.round(c.monthly_royalties * (1 + deptBonus.financeSavings * 0.5)), 0);
      if (catalogIncome > 0) {
        monthRevenue += catalogIncome;
        insertTx.run(careerId, label.id, year, month, 'income', 'Catálogos Adquiridos', `Royalties mensais de ${playerCatalogs.length} catálogo(s)`, catalogIncome, null, null);
      }
    }

    if (label.has_own_distributor) {
      const indieTraffic = 14000 + Math.round((label.reputation || 20) * 320);
      monthRevenue += indieTraffic;
      insertTx.run(careerId, label.id, year, month, 'income', 'Rede de Distribuição', 'Taxa de distribuição de selos e artistas independentes', indieTraffic, null, null);
    }

    if (label.has_agency_division) {
      const agencyIncome = Math.round(11000 + (db.prepare('SELECT COUNT(*) as c FROM artists WHERE career_id = ? AND label_id = ?').get(careerId, label.id) as any).c * 3800);
      monthRevenue += agencyIncome;
      insertTx.run(careerId, label.id, year, month, 'income', 'Agenciamento', 'Comissão de gestão de carreira e reservas corporativas', agencyIncome, null, null);
    }

    // 6. Process Artist Evolution, Satisfaction, Hiatus & Raise/Transfer Requests
    processArtistEvolutionAndRelationships(careerId, label.id, year, month, deptBonus.arBonus, insertNews, insertNotif);

    // 7. Process player contracts (salaries, duration, expiration, auto-renewal)
    const activeContracts = db.prepare(`
      SELECT c.*, a.stage_name, a.popularity_overall, a.market_value, a.satisfaction
      FROM contracts c
      JOIN artists a ON a.id = c.artist_id
      WHERE c.career_id = ? AND c.label_id = ? AND c.status IN ('active', 'expiring')
    `).all(careerId, label.id) as any[];

    for (const c of activeContracts) {
      if (c.monthly_salary > 0) {
        monthExpenses += c.monthly_salary;
        insertTx.run(
          careerId, label.id, year, month, 'expense', 'Salários de Artistas',
          `Salário mensal — ${c.stage_name}`,
          c.monthly_salary, c.artist_id, null
        );
        db.prepare('UPDATE artists SET career_earnings = career_earnings + ? WHERE id = ?')
          .run(c.monthly_salary, c.artist_id);
      }

      const nextRem = c.months_remaining - 1;
      if (nextRem <= 0) {
        if (c.auto_renew && c.satisfaction >= 55) {
          const newEnd = addMonths(year, month, 12);
          db.prepare(`
            UPDATE contracts SET duration_months = duration_months + 12, months_remaining = 12,
              end_year = ?, end_month = ?, status = 'active', renewal_requested = 0
            WHERE id = ?
          `).run(newEnd.year, newEnd.month, c.id);
          insertNotif.run(careerId, year, month, 'Contratos', `Renovação automática: ${c.stage_name}`, `O contrato de ${c.stage_name} foi renovado automaticamente por mais 12 meses.`, 'info', 'artists');
        } else {
          db.prepare('UPDATE contracts SET months_remaining = 0, status = ? WHERE id = ?').run('completed', c.id);
          db.prepare('UPDATE artists SET label_id = NULL, status = ? WHERE id = ?').run('free_agent', c.artist_id);
          insertNews.run(
            careerId, year, month,
            `Contrato de ${c.stage_name} chega ao fim`,
            `${c.stage_name} encerrou seu vínculo contratual com a ${label.name} e agora está livre no mercado.`,
            'Contratos', 'neutral', c.artist_id, null
          );
          insertNotif.run(careerId, year, month, 'Contratos', `Contrato encerrado: ${c.stage_name}`, `${c.stage_name} tornou-se agente livre no mercado.`, 'warning', 'artists');
          highlights.push(`Contrato encerrado: ${c.stage_name} tornou-se agente livre.`);
        }
      } else {
        const nextStatus = nextRem <= 3 ? 'expiring' : 'active';
        let renewalReq = c.renewal_requested;
        if (nextRem <= 3 && !renewalReq && c.popularity_overall >= 45 && Math.random() > 0.35) {
          renewalReq = 1;
          insertNews.run(
            careerId, year, month,
            `${c.stage_name} solicita proposta de renovação`,
            `Com contrato na reta final (${nextRem} meses), a equipe de ${c.stage_name} aguarda negociação de renovação.`,
            'Contratos', 'neutral', c.artist_id, null
          );
          insertNotif.run(careerId, year, month, 'Contratos', `Contrato vencendo: ${c.stage_name}`, `Restam ${nextRem} meses no contrato de ${c.stage_name}. Negocie a renovação.`, 'warning', 'artists');
        }
        db.prepare('UPDATE contracts SET months_remaining = ?, status = ?, renewal_requested = ? WHERE id = ?')
          .run(nextRem, nextStatus, renewalReq, c.id);
      }
    }

    // 8. Process scheduled Festivals for (year, month)
    const dueFestivals = db.prepare(`
      SELECT * FROM festivals
      WHERE career_id = ? AND status = 'planned'
        AND (event_year < ? OR (event_year = ? AND event_month <= ?))
    `).all(careerId, year, year, month) as any[];

    for (const fest of dueFestivals) {
      const lineup = db.prepare(`
        SELECT fl.*, a.popularity_overall, a.fan_engagement, a.stage_name
        FROM festival_lineups fl
        JOIN artists a ON a.id = fl.artist_id
        WHERE fl.festival_id = ?
      `).all(fest.id) as any[];

      const lineupPower = lineup.reduce((acc, slot) => acc + slot.popularity_overall * (slot.is_headliner ? 1.45 : 1.0), 0);
      const pricePenalty = clamp(1.25 - (fest.ticket_price / 380), 0.35, 1.15);
      const fillRate = clamp((0.35 + (lineupPower / 420) * 0.65) * pricePenalty, 0.25, 1.0);
      const ticketsSold = Math.round(fest.capacity * fillRate);
      const attendance = Math.round(ticketsSold * 0.96);
      const ticketRev = Math.round(ticketsSold * fest.ticket_price);
      const merchFoodRev = Math.round(attendance * 26);
      const totalRev = ticketRev + merchFoodRev + fest.sponsorship_revenue;
      const rawInfraCost = Math.round(fest.capacity * 16 + fest.stages_count * 14000 * fest.duration_days);
      const securityInfraCost = Math.round(rawInfraCost * (1 - deptBonus.financeSavings * 0.45));
      const netProfit = Math.round(totalRev - securityInfraCost - fest.artist_fees_total - fest.budget);

      db.prepare(`
        UPDATE festivals
        SET tickets_sold = ?, attendance = ?, merch_food_revenue = ?,
            security_infra_cost = ?, total_revenue = ?, net_profit = ?, status = 'completed'
        WHERE id = ?
      `).run(ticketsSold, attendance, merchFoodRev, securityInfraCost, totalRev, netProfit, fest.id);

      for (const slot of lineup) {
        db.prepare('UPDATE artists SET popularity_overall = MIN(100, popularity_overall + 2), fan_engagement = MIN(100, fan_engagement + 2), satisfaction = MIN(100, satisfaction + 2) WHERE id = ?')
          .run(slot.artist_id);
      }

      if (fest.organizer_type === 'player') {
        monthRevenue += totalRev;
        monthExpenses += securityInfraCost;
        insertTx.run(careerId, label.id, year, month, 'income', 'Festivais', `Bilheteria, patrocínio e consumo — ${fest.name}`, totalRev, null, null);
        insertTx.run(careerId, label.id, year, month, 'expense', 'Infraestrutura', `Segurança e estrutura — ${fest.name}`, securityInfraCost, null, null);
        festivalsCompleted.push(`${fest.name} (${formatNumberUS(attendance)} presentes)`);
        highlights.push(`Festival ${fest.name}: ${fillRate >= 0.92 ? 'ESGOTADO' : `${Math.round(fillRate * 100)}% lotação`} · Lucro líquido ${formatUSD(netProfit)}`);
        pushLabelHistory(`Realizou festival "${fest.name}" para ${formatNumberUS(attendance)} pessoas`, 'Eventos');

        if (fillRate >= 0.92) {
          insertNews.run(
            careerId, year, month,
            `Festival "${fest.name}" esgota ingressos`,
            `Com ${formatNumberUS(attendance)} espectadores, o evento organizado pela ${label.name} foi um marco comercial.`,
            'Festivais', 'positive', null, null
          );
          db.prepare('UPDATE labels SET reputation = MIN(100, reputation + 4) WHERE id = ?').run(label.id);
        }
      }
    }

    // 9. Process Active/Due Tours & Special Events (Individual Show, Residency, Award Show, Charity, World Tour, Guest Slot)
    const activeTours = db.prepare(`
      SELECT t.*, a.stage_name, a.nationality, a.popularity_national, a.popularity_international, a.fan_engagement
      FROM tours t
      JOIN artists a ON a.id = t.artist_id
      WHERE t.career_id = ? AND t.status IN ('planned', 'active')
        AND (t.start_year < ? OR (t.start_year = ? AND t.start_month <= ?))
    `).all(careerId, year, year, month) as any[];

    for (const tour of activeTours) {
      const end = addMonths(tour.start_year, tour.start_month, tour.duration_months - 1);
      const showsThisMonth = db.prepare(`
        SELECT * FROM tour_shows WHERE tour_id = ? AND show_year = ? AND show_month = ?
      `).all(tour.id, year, month) as any[];

      let tourMonthRev = 0;

      for (const show of showsThisMonth) {
        const isDomestic = show.country.toLowerCase() === tour.nationality.toLowerCase();
        const regionalPop = isDomestic ? tour.popularity_national : tour.popularity_international;
        const priceFactor = tour.event_type === 'charity' ? 1.15 : clamp(1.22 - (show.ticket_price / 320), 0.4, 1.15);
        const structureBonus = tour.show_structure === 'Megaprodução' ? 1.2 : tour.show_structure === 'Arena' ? 1.1 : 1.0;
        const fillRate = clamp(((regionalPop / 100) * 0.85 + 0.18) * priceFactor * structureBonus, 0.25, 1.0);

        const sold = Math.round(show.capacity * fillRate);
        const rev = tour.event_type === 'charity' ? 0 : Math.round(sold * show.ticket_price);
        db.prepare('UPDATE tour_shows SET tickets_sold = ?, revenue = ?, regional_multiplier = ? WHERE id = ?')
          .run(sold, rev, Number(fillRate.toFixed(2)), show.id);

        tourMonthRev += rev;

        if (isDomestic) {
          refreshArtistStructuralValuation(tour.artist_id, { nationalDelta: 1, recentDelta: 2, trendDelta: 2 });
        } else {
          refreshArtistStructuralValuation(tour.artist_id, { globalDelta: 1, recentDelta: 2, trendDelta: 3 });
        }
      }

      if (tourMonthRev > 0) {
        const labelCut = Math.round(tourMonthRev * 0.65);
        const artistCut = tourMonthRev - labelCut;
        monthRevenue += labelCut;
        insertTx.run(
          careerId, label.id, year, month, 'income', 'Turnês',
          `Bilheteria mensal — ${tour.name} (${tour.stage_name})`,
          labelCut, tour.artist_id, null
        );
        db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, satisfaction = MIN(100, satisfaction + 2) WHERE id = ?')
          .run(artistCut, tour.artist_id);
      }

      if (tour.event_type === 'charity' && showsThisMonth.length > 0) {
        db.prepare('UPDATE labels SET reputation = MIN(100, reputation + 3) WHERE id = ?').run(label.id);
        db.prepare('UPDATE artists SET reputation = MIN(100, reputation + 4) WHERE id = ?').run(tour.artist_id);
        refreshArtistStructuralValuation(tour.artist_id, { culturalDelta: 2, publicDelta: 2 });
        highlights.push(`Show Beneficente: "${tour.name}" elevou a reputação de ${tour.stage_name} e da gravadora.`);
      } else if (tour.event_type === 'award_show' && showsThisMonth.length > 0) {
        refreshArtistStructuralValuation(tour.artist_id, { publicDelta: 2, engagementDelta: 2, trendDelta: 5, recentDelta: 4 });
        highlights.push(`Apresentação em Premiação: ${tour.stage_name} brilhou ao vivo.`);
      }

      const isEnded = year > end.year || (year === end.year && month >= end.month);
      const allShowsStats = db.prepare('SELECT COALESCE(SUM(tickets_sold),0) as t, COALESCE(SUM(revenue),0) as r FROM tour_shows WHERE tour_id = ?').get(tour.id) as any;
      const newNetProfit = Math.round(allShowsStats.r - tour.budget);

      db.prepare(`
        UPDATE tours
        SET tickets_sold = ?, gross_revenue = ?, net_profit = ?, status = ?
        WHERE id = ?
      `).run(allShowsStats.t, allShowsStats.r, newNetProfit, isEnded ? 'completed' : 'active', tour.id);

      if (isEnded) {
        highlights.push(`Evento/Turnê concluído: "${tour.name}" (${tour.stage_name}) faturou ${formatUSD(allShowsStats.r)}.`);
        if (newNetProfit < 0 && tour.event_type !== 'charity') {
          insertNews.run(
            careerId, year, month,
            `Turnê "${tour.name}" fecha abaixo das expectativas`,
            `Os custos operacionais superaram a bilheteria na rota de ${tour.stage_name}, exigindo ajustes de mercado.`,
            'Turnês', 'negative', tour.artist_id, null
          );
        }
      }
    }

    // 10. Label Fixed Monthly Overhead & Detailed Employees Payroll
    const baseOverhead = Math.round((label.monthly_fixed_cost || 12000) * diffMod.expenseMult * (1 - deptBonus.financeSavings));
    monthExpenses += baseOverhead;
    insertTx.run(
      careerId, label.id, year, month, 'expense', 'Estrutura & Estúdio',
      `Custos operacionais, estúdio nível ${label.studio_level} e equipe base`,
      baseOverhead, null, null
    );

    const empPayroll = employees.reduce((s, e) => s + (e.monthly_salary || 0), 0);
    if (empPayroll > 0) {
      const discountedPayroll = Math.round(empPayroll * (1 - deptBonus.financeSavings * 0.35));
      monthExpenses += discountedPayroll;
      insertTx.run(
        careerId, label.id, year, month, 'expense', 'Folha de Funcionários',
        `Salários de ${employees.length} profissional(is) nos departamentos`,
        discountedPayroll, null, null
      );
    }

    // 11. Simulate Active Competitors (Poaching, Catalogs, Festivals, Releases) + Independent Real Artists
    simulateCompetitors(careerId, label.id, year, month, diffMod.competitorAggression, insertNews, insertNotif);
    simulateIndependentRealArtists(careerId, year, month, insertNews);

    // 12. Crises, Rivalries & Sync Offers
    generateCrisesAndRivalries(careerId, label.id, year, month, diffMod.crisisChanceMult, deptBonus.prCrisisReduction, insertNews, insertNotif);
    generateSyncOffers(careerId, label.id, year, month);

    // 13. Update Label Balance, Equity, 5-Tier Size & Reputation
    const newBalance = Math.round(label.balance + monthRevenue - monthExpenses);
    const playerRosterStats = db.prepare(`
      SELECT COUNT(*) as cnt, COALESCE(SUM(market_value), 0) as total_val
      FROM artists WHERE career_id = ? AND label_id = ?
    `).get(careerId, label.id) as any;

    const catalogsVal = (db.prepare("SELECT COALESCE(SUM(valuation), 0) as v FROM music_catalogs WHERE career_id = ? AND owner_type = 'player'").get(careerId) as any).v;
    const repDelta = totalMonthlyStreams > 2000000 ? 2 : totalMonthlyStreams > 300000 ? 1 : 0;
    const newRep = clamp(label.reputation + repDelta + (certificationsEarned.length > 0 ? 2 : 0), 5, 100);
    const newEquity = Math.round(
      newBalance +
      playerRosterStats.total_val * 0.45 +
      catalogsVal +
      label.studio_level * 180000 +
      label.marketing_dept_level * 140000 +
      (label.has_own_distributor ? 450000 : 0) +
      (label.has_agency_division ? 300000 : 0) +
      newRep * 12000
    );

    const sizeInfo = computeLabelSizeTier(newRep, newEquity, playerRosterStats.cnt);
    if (sizeInfo.tier > (label.size_tier || 1)) {
      pushLabelHistory(`Gravadora atingiu o porte "${sizeInfo.name}"`, 'Expansão');
      insertNotif.run(careerId, year, month, 'Porte da Gravadora', `Promoção de Porte: ${sizeInfo.name}`, `${label.name} evoluiu para o nível ${sizeInfo.name}!`, 'success', 'expansion');
      highlights.push(`Porte expandido: ${label.name} agora é ${sizeInfo.name}.`);
    }

    if (newBalance < 45000) {
      insertNotif.run(careerId, year, month, 'Financeiro', 'Saldo em Caixa Baixo', `O saldo atual (${formatUSD(newBalance)}) exige atenção imediata no fluxo de caixa.`, 'alert', 'finance');
    }

    db.prepare(`
      UPDATE labels
      SET balance = ?, equity = ?, reputation = ?, prestige_tier = ?, size_tier = ?, history_json = ?
      WHERE id = ?
    `).run(newBalance, newEquity, newRep, sizeInfo.name, sizeInfo.tier, JSON.stringify(labelHistory.slice(0, 60)), label.id);

    // 14. Update all 6 Charts & Annual December Awards + Retrospective Report
    updateRankings(careerId, year, month);

    if (month === 12) {
      awardsHeld = runAnnualAwards(careerId, year, insertNews);
      if (awardsHeld) {
        highlights.push(`Cerimônia Anual do Music Empire Awards ${year} realizada!`);
      }
      generateAnnualReport(careerId, year, label.id, label.name);
    }

    // 14b. Sync artist_career_stats & evaluate Achievements
    syncArtistCareerStats(careerId, year, month);
    evaluateAchievements(careerId, label.id, year, month, newEquity, sizeInfo.tier, employees, insertNotif);

    // 15. Record Monthly Stats snapshot & Advance Career clock
    const relCount = db.prepare('SELECT COUNT(*) as cnt FROM releases WHERE career_id = ? AND label_id = ? AND status = ?')
      .get(careerId, label.id, 'released') as any;

    db.prepare(`
      INSERT INTO monthly_stats (
        career_id, year, month, label_balance, label_equity, revenue, expenses, profit,
        total_streams, digital_sales, contracted_artists, releases_count, reputation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      careerId, year, month, newBalance, newEquity,
      Math.round(monthRevenue), Math.round(monthExpenses), Math.round(monthRevenue - monthExpenses),
      totalMonthlyStreams, totalDigitalSales, playerRosterStats.cnt, relCount.cnt, newRep
    );

    db.prepare(`
      UPDATE careers SET current_year = ?, current_month = ?, last_processed_ym = ?, updated_at = datetime('now') WHERE id = ?
    `).run(year, month, targetYm, careerId);

    db.exec('COMMIT;');

    return {
      year,
      month,
      revenue: Math.round(monthRevenue),
      expenses: Math.round(monthExpenses),
      profit: Math.round(monthRevenue - monthExpenses),
      new_balance: newBalance,
      new_equity: newEquity,
      total_monthly_streams: totalMonthlyStreams,
      total_digital_sales: totalDigitalSales,
      releases_launched: releasesLaunched,
      certifications_earned: certificationsEarned,
      festivals_completed: festivalsCompleted,
      awards_held: awardsHeld,
      highlights,
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function updatePlaylistsAndGetBoosts(careerId: number, year: number, month: number): Map<number, number> {
  const boostMap = new Map<number, number>();
  const playlists = db.prepare('SELECT * FROM playlists WHERE career_id = ?').all(careerId) as any[];
  const releasedTracks = db.prepare(`
    SELECT t.id, t.title, t.monthly_streams, t.quality_score, t.popularity,
           r.genre, r.label_id, a.stage_name
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    WHERE t.career_id = ? AND r.status = 'released'
    ORDER BY (t.popularity * 1200 + t.quality_score * 800 + t.monthly_streams * 0.01) DESC
  `).all(careerId) as any[];

  for (const pl of playlists) {
    const existing = safeJsonParse<any[]>(pl.entries_json, []);
    const pitchedKeep = existing.filter((e) => e.pitched === true).slice(0, 3);
    const matching = releasedTracks
      .filter((t) => t.popularity >= Math.max(25, pl.min_popularity - 15))
      .filter((t) => pl.playlist_type === 'Popular' || pl.playlist_type === 'Independente' || (t.genre || '').toLowerCase() === pl.genre.toLowerCase())
      .slice(0, 8);

    const mergedIds = new Set<number>();
    const entries: any[] = [];
    for (const pk of pitchedKeep) {
      if (!mergedIds.has(pk.track_id)) {
        mergedIds.add(pk.track_id);
        entries.push(pk);
      }
    }
    for (const m of matching) {
      if (!mergedIds.has(m.id) && entries.length < 10) {
        mergedIds.add(m.id);
        entries.push({
          track_id: m.id,
          track_title: m.title,
          artist_name: m.stage_name,
          is_player: Boolean(m.label_id),
          added_year: year,
          added_month: month,
        });
      }
    }

    const boostScale = pl.followers >= 4000000 ? 0.22 : pl.followers >= 2000000 ? 0.15 : 0.1;
    for (const e of entries) {
      boostMap.set(e.track_id, Math.min(1.65, (boostMap.get(e.track_id) || 1.0) + boostScale));
    }
    db.prepare('UPDATE playlists SET entries_json = ? WHERE id = ?').run(JSON.stringify(entries), pl.id);
  }
  return boostMap;
}

function processArtistEvolutionAndRelationships(
  careerId: number,
  labelId: number,
  year: number,
  month: number,
  arBonus: number,
  insertNews: any,
  insertNotif: any
): void {
  const playerArtists = db.prepare('SELECT * FROM artists WHERE career_id = ? AND label_id = ?').all(careerId, labelId) as any[];
  for (const a of playerArtists) {
    const recentRelease = db.prepare(`
      SELECT COUNT(*) as cnt FROM releases
      WHERE career_id = ? AND main_artist_id = ? AND release_year * 12 + release_month >= ?
    `).get(careerId, a.id, year * 12 + month - 6) as { cnt: number };

    let satDelta = recentRelease.cnt > 0 ? 1 : -2;
    let relDelta = recentRelease.cnt > 0 ? 1 : -1;
    const contract = db.prepare(`SELECT * FROM contracts WHERE career_id = ? AND artist_id = ? AND status IN ('active', 'expiring') ORDER BY id DESC LIMIT 1`).get(careerId, a.id) as any;
    if (contract && contract.royalty_split_artist >= 0.3) satDelta += 1;
    if (contract && contract.monthly_salary < a.market_value * 0.0032) satDelta -= 1;

    // Hiatus recovery or burnout trigger
    let hiatus = a.hiatus_months || 0;
    if (hiatus > 0) {
      hiatus -= 1;
      if (hiatus === 0) {
        db.prepare('UPDATE artists SET hiatus_months = 0 WHERE id = ?').run(a.id);
        refreshArtistStructuralValuation(a.id, { recentDelta: 5, trendDelta: 8, engagementDelta: 4, trendReason: 'Retorno estratégico após hiato' });
        insertNews.run(careerId, year, month, `${a.stage_name} encerra hiato e prepara retorno`, `Após pausa estratégica, o público aguarda novidades imediatas de ${a.stage_name}.`, 'Carreira', 'positive', a.id, null);
      } else {
        db.prepare('UPDATE artists SET hiatus_months = ? WHERE id = ?').run(hiatus, a.id);
      }
    } else if (a.satisfaction < 42 && Math.random() > 0.78) {
      hiatus = 2;
      db.prepare('UPDATE artists SET hiatus_months = 2 WHERE id = ?').run(a.id);
      insertNotif.run(careerId, year, month, 'Hiato Artístico', `${a.stage_name} anunciou pausa temporária`, 'Baixa satisfação levou o artista a pausar atividades por 2 meses.', 'warning', 'artists');
    }

    // Talent / Potential / Cultural evolution
    const talentGain = a.talent < a.potential && Math.random() > 0.65 ? 1 : 0;
    const newSat = clamp((a.satisfaction ?? 75) + satDelta, 15, 100);
    const newRel = clamp((a.relationship_score ?? 72) + relDelta, 15, 100);
    const newComm = clamp((a.commercial_potential ?? 75) + (recentRelease.cnt > 0 ? 1 : 0), 30, 99);

    db.prepare(`
      UPDATE artists
      SET satisfaction = ?, relationship_score = ?, talent = ?, commercial_potential = ?
      WHERE id = ?
    `).run(newSat, newRel, clamp(a.talent + talentGain, 35, 99), newComm, a.id);

    // Raise request when artist grows well above salary or dissatisfied
    if (!a.raise_requested && newSat < 65 && contract && Math.random() > 0.78 - arBonus * 0.1) {
      const exp = addMonths(year, month, 2);
      const proposedSalary = Math.max(500, Math.round(Math.max(contract.monthly_salary * 1.32, a.market_value * 0.0055) / 50) * 50);
      db.prepare(`
        INSERT INTO transfer_offers (career_id, artist_id, from_competitor_id, offer_type, proposed_bonus, proposed_salary, proposed_split, status, expires_year, expires_month)
        VALUES (?, ?, NULL, 'raise_request', 0, ?, ?, 'pending', ?, ?)
      `).run(careerId, a.id, proposedSalary, Math.min(0.65, contract.royalty_split_artist + 0.05), exp.year, exp.month);
      db.prepare('UPDATE artists SET raise_requested = 1 WHERE id = ?').run(a.id);
      insertNotif.run(careerId, year, month, 'Negociação', `${a.stage_name} solicita aumento salarial`, `Proposta de reajuste para ${formatUSD(proposedSalary)}/mês.`, 'warning', 'artists');
    }
  }
}

function simulateCompetitors(
  careerId: number,
  playerLabelId: number,
  year: number,
  month: number,
  aggression: number,
  insertNews: any,
  insertNotif: any
): void {
  // 1. Expire overdue pending market negotiations
  db.prepare(`
    UPDATE market_negotiations
    SET status = 'expired', updated_at = datetime('now')
    WHERE career_id = ? AND status IN ('pending', 'counter_offer')
      AND (expires_year < ? OR (expires_year = ? AND expires_month < ?))
  `).run(careerId, year, year, month);

  const competitors = db
    .prepare('SELECT * FROM competitor_labels WHERE career_id = ? AND is_acquired = 0')
    .all(careerId) as any[];
  const compById = new Map<number, any>(competitors.map((c) => [c.id, c]));

  // 2. Tick competitor contracts & handle real expirations / star renewals
  const compArtists = db
    .prepare(`
      SELECT id, stage_name, competitor_label_id, popularity_overall, market_value,
             contract_months_remaining, switch_interest, label_history_json, current_imprint
      FROM artists
      WHERE career_id = ? AND status = 'signed_competitor' AND competitor_label_id IS NOT NULL
    `)
    .all(careerId) as any[];

  const updCompTick = db.prepare('UPDATE artists SET contract_months_remaining = ? WHERE id = ?');
  const insertTransfer = db.prepare(`
    INSERT INTO market_transfers (
      career_id, artist_id, artist_name, from_label_name, to_label_name,
      transfer_type, transfer_fee, contract_summary, year, month
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const art of compArtists) {
    const rem = art.contract_months_remaining || 0;
    if (rem <= 0) continue;
    const nextRem = rem - 1;
    if (nextRem > 0) {
      updCompTick.run(nextRem, art.id);
      continue;
    }

    const comp = compById.get(art.competitor_label_id);
    const keepChance = art.popularity_overall >= 82 ? 0.62 : 0.35;
    const willRenew = comp && comp.budget > art.market_value * 0.4 && art.switch_interest < 68 && Math.random() < keepChance;

    if (willRenew) {
      const renewalBonus = Math.round(art.market_value * 0.15);
      const newMonths = 18 + (art.id % 12);
      db.prepare('UPDATE artists SET contract_months_remaining = ?, switch_interest = MAX(10, switch_interest - 12) WHERE id = ?')
        .run(newMonths, art.id);
      db.prepare('UPDATE competitor_labels SET budget = MAX(100000, budget - ?) WHERE id = ?')
        .run(renewalBonus, comp.id);
      insertTransfer.run(
        careerId,
        art.id,
        art.stage_name,
        comp.name,
        comp.name,
        'renewal',
        renewalBonus,
        `Renovação estratégica por ${newMonths} meses`,
        year,
        month
      );
    } else {
      const prevName = comp?.name || art.current_imprint || 'Gravadora Anterior';
      const lHist = safeJsonParse<any[]>(art.label_history_json, []);
      lHist.unshift({
        label_name: prevName,
        imprint: art.current_imprint || prevName,
        period: `Encerrado em ${String(month).padStart(2, '0')}/${year}`,
        contract_type: 'completed',
        note: 'Contrato encerrado ao término da vigência.',
      });
      db.prepare(`
        UPDATE artists
        SET competitor_label_id = NULL, status = 'free_agent', contract_status_type = 'independent',
            current_imprint = '', contract_months_remaining = 0,
            switch_interest = MIN(92, switch_interest + 18), label_history_json = ?
        WHERE id = ?
      `).run(JSON.stringify(lHist.slice(0, 12)), art.id);

      insertTransfer.run(
        careerId,
        art.id,
        art.stage_name,
        prevName,
        'Mercado Livre / Independente',
        'expiration',
        0,
        'Término de contrato — artista disponível no mercado',
        year,
        month
      );

      if (art.popularity_overall >= 72) {
        insertNews.run(
          careerId,
          year,
          month,
          `Contrato de ${art.stage_name} com ${prevName} chega ao fim`,
          `Agora livre no mercado, ${art.stage_name} desperta interesse imediato de grandes gravadoras.`,
          'Mercado Musical',
          'neutral',
          art.id,
          null
        );
      }
    }
  }

  // 3. Up to 2 strategic signings by active competitor labels per month
  const freeAgents = db
    .prepare(`
      SELECT * FROM artists
      WHERE career_id = ? AND status = 'free_agent' AND popularity_overall >= 58
      ORDER BY popularity_overall DESC LIMIT 24
    `)
    .all(careerId) as any[];

  const activeSigners = [...competitors]
    .filter((c) => c.budget > 900000)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);

  let signingsThisMonth = 0;
  for (const comp of activeSigners) {
    if (signingsThisMonth >= 2 || freeAgents.length === 0) break;
    if (Math.random() > 0.42 + 0.14 * aggression) continue;

    const compGenres = safeJsonParse<string[]>(comp.focus_genres_json, ['Pop']).map((g) => g.toLowerCase());
    const targetIdx = freeAgents.findIndex((fa) => {
      if (comp.budget < fa.market_value * 0.9) return false;
      const aGenres = safeJsonParse<string[]>(fa.genres_json, []).map((g) => g.toLowerCase());
      return aGenres.some((g) => compGenres.includes(g)) || Math.random() > 0.65;
    });

    if (targetIdx >= 0) {
      const target = freeAgents.splice(targetIdx, 1)[0];
      const fee = Math.round(target.market_value * 0.35);
      const months = 18 + (target.id % 18);
      const lHist = safeJsonParse<any[]>(target.label_history_json, []);
      lHist.unshift({
        label_name: comp.name,
        imprint: comp.name,
        period: `Desde ${String(month).padStart(2, '0')}/${year}`,
        contract_type: comp.label_type === 'subsidiary' ? 'subsidiary' : 'signed',
        note: 'Contratação de mercado durante a simulação.',
      });

      db.prepare(`
        UPDATE artists
        SET competitor_label_id = ?, status = 'signed_competitor', contract_status_type = ?,
            current_imprint = ?, contract_months_remaining = ?, switch_interest = 22,
            label_history_json = ?
        WHERE id = ?
      `).run(
        comp.id,
        comp.label_type === 'subsidiary' ? 'subsidiary' : 'signed',
        comp.name,
        months,
        JSON.stringify(lHist.slice(0, 12)),
        target.id
      );
      db.prepare('UPDATE competitor_labels SET budget = MAX(100000, budget - ?) WHERE id = ?').run(fee, comp.id);

      insertTransfer.run(
        careerId,
        target.id,
        target.stage_name,
        target.contract_status_type === 'independent' ? 'Independente' : 'Mercado Livre',
        comp.name,
        'signing',
        fee,
        `Contrato de ${months} meses`,
        year,
        month
      );
      insertNews.run(
        careerId,
        year,
        month,
        `${comp.name} contrata ${target.stage_name}`,
        `A gravadora fechou acordo de ${months} meses com ${target.stage_name} e amplia seu cast.`,
        'Concorrência',
        'neutral',
        target.id,
        null
      );
      signingsThisMonth++;
    }
  }

  // 4. Competitor poaching proposal for a player artist (at most 1-2 pending at once)
  const pendingPoach = (
    db.prepare("SELECT COUNT(*) as cnt FROM transfer_offers WHERE career_id = ? AND offer_type = 'poach' AND status = 'pending'").get(careerId) as any
  ).cnt;
  if (pendingPoach < 2 && activeSigners.length > 0 && Math.random() > 0.86 - 0.04 * aggression) {
    const comp = activeSigners[0];
    const target = db
      .prepare(`
        SELECT * FROM artists WHERE career_id = ? AND label_id = ? AND popularity_overall >= 58
        ORDER BY satisfaction ASC, popularity_overall DESC LIMIT 1
      `)
      .get(careerId, playerLabelId) as any;
    if (target && comp) {
      const exp = addMonths(year, month, 2);
      const bonus = Math.round(target.market_value * 0.28);
      const salary = Math.max(600, Math.round((target.market_value * 0.0055) / 50) * 50);
      db.prepare(`
        INSERT INTO transfer_offers (career_id, artist_id, from_competitor_id, offer_type, proposed_bonus, proposed_salary, proposed_split, status, expires_year, expires_month)
        VALUES (?, ?, ?, 'poach', ?, ?, 0.35, 'pending', ?, ?)
      `).run(careerId, target.id, comp.id, bonus, salary, exp.year, exp.month);

      db.prepare(`
        INSERT INTO market_negotiations (
          career_id, artist_id, direction, negotiation_mode, from_label_id, target_competitor_id,
          proposed_bonus, proposed_salary, proposed_split, proposed_duration_months, buyout_offer,
          competitor_counter_notes, status, created_year, created_month, expires_year, expires_month
        ) VALUES (?, ?, 'incoming', 'label_buyout', ?, ?, ?, ?, 0.35, 24, ?, ?, 'pending', ?, ?, ?, ?)
      `).run(
        careerId,
        target.id,
        playerLabelId,
        comp.id,
        bonus,
        salary,
        bonus,
        `${comp.name} apresentou oferta oficial pela liberação de ${target.stage_name}.`,
        year,
        month,
        exp.year,
        exp.month
      );

      insertNotif.run(
        careerId,
        year,
        month,
        'Proposta Rival',
        `${comp.name} tenta contratar ${target.stage_name}`,
        `A concorrente ofereceu ${formatUSD(bonus)} pela transferência. Responda no Mercado Musical ou Artistas.`,
        'alert',
        'market'
      );
    }
  }

  // 5. Competitor launches 2-3 simulated singles/albums/month across active rosters (NEVER touches historical_releases)
  const labelsWithRosters = db
    .prepare(`
      SELECT DISTINCT c.*
      FROM competitor_labels c
      JOIN artists a ON a.competitor_label_id = c.id AND a.career_id = c.career_id
      WHERE c.career_id = ? AND c.is_acquired = 0
      ORDER BY RANDOM()
      LIMIT 4
    `)
    .all(careerId) as any[];

  for (const comp of labelsWithRosters) {
    if (Math.random() > 0.58 + 0.08 * aggression) continue;
    const roster = db
      .prepare('SELECT * FROM artists WHERE career_id = ? AND competitor_label_id = ? ORDER BY popularity_overall DESC LIMIT 8')
      .all(careerId, comp.id) as any[];
    if (roster.length === 0) continue;

    const star = roster[Math.floor(Math.random() * roster.length)];
    const genres = safeJsonParse<string[]>(star.genres_json, ['Pop']);
    const isAlbum = month % 4 === 0 && Math.random() > 0.5;
    const type = isAlbum ? 'album' : 'single';
    const trackCount = isAlbum ? 9 : 1;
    const suffixes = ['Echoes', 'Pulse', 'Mirage', 'Nocturne', 'Horizonte', 'Fênix', 'Prism', 'Veludo', 'Aurora', 'Gravity'];
    const title = `${suffixes[(year + month + star.id) % suffixes.length]} ${star.stage_name.split(' ')[0]}`;
    const cover = COVER_POOL[(star.id + month) % COVER_POOL.length];
    const quality = clamp(Math.round(star.talent * 0.85 + Math.random() * 12), 55, 97);
    const hype = clamp(Math.round(star.popularity_overall * 0.85 + 12), 45, 98);
    const criticScore = clamp(Math.round(quality * 0.8 + Math.random() * 12), 48, 97);

    const res = db
      .prepare(`
        INSERT INTO releases (
          career_id, title, type, main_artist_id, featured_artists_json, label_id, competitor_label_id,
          cover_url, genre, track_count, producers_json, release_year, release_month,
          production_budget, marketing_budget, distributor, status, quality_score, critic_score, hype_score,
          total_streams, monthly_streams, digital_sales, total_revenue, certification, is_simulated
        ) VALUES (?, ?, ?, ?, '[]', NULL, ?, ?, ?, ?, '["Executive Studio"]', ?, ?, 95000, 140000, 'GlobalStream Pro', 'released', ?, ?, ?, 0, 0, 0, 0, 'Nenhuma', 1)
      `)
      .run(careerId, title, type, star.id, comp.id, cover, genres[0] || 'Pop', trackCount, year, month, quality, criticScore, hype);

    const relId = Number(res.lastInsertRowid);
    const insTrack = db.prepare(`
      INSERT INTO tracks (career_id, release_id, track_number, title, duration_sec, feat_artist_name, quality_score, popularity, monthly_streams, total_streams, digital_sales, revenue, is_single)
      VALUES (?, ?, ?, ?, ?, '', ?, ?, 0, 0, 0, 0, ?)
    `);
    for (let t = 1; t <= trackCount; t++) {
      insTrack.run(careerId, relId, t, trackCount === 1 ? title : `${title} — Pt. ${t}`, 195 + t * 8, quality, hype, t === 1 ? 1 : 0);
    }

    insertNews.run(
      careerId,
      year,
      month,
      `${star.stage_name} lança ${isAlbum ? 'novo álbum' : 'novo single'} "${title}" pela ${comp.name}`,
      `O lançamento simulado na indústria promete disputar o topo das paradas neste mês.`,
      'Lançamentos',
      'neutral',
      star.id,
      relId
    );
  }

  // 6. Competitor occasionally organizes a rival festival 2 months ahead
  const plannedRivalFests = (
    db.prepare(`SELECT COUNT(*) as cnt FROM festivals WHERE career_id = ? AND organizer_type = 'competitor' AND status = 'planned'`).get(careerId) as any
  ).cnt;
  if (plannedRivalFests < 2 && labelsWithRosters.length > 0 && Math.random() > 0.72) {
    const hostComp = labelsWithRosters[0];
    const roster = db
      .prepare('SELECT * FROM artists WHERE career_id = ? AND competitor_label_id = ? ORDER BY popularity_overall DESC LIMIT 2')
      .all(careerId, hostComp.id) as any[];
    if (roster.length > 0) {
      const festDate = addMonths(year, month, 2);
      const festNames = ['Global Sound Summit', 'Metro Wave Festival', 'Nocturne Live', 'Summer Pulse Arena'];
      const fName = `${festNames[(hostComp.id + month) % festNames.length]} ${festDate.year}`;
      const fRes = db
        .prepare(`
          INSERT INTO festivals (
            career_id, organizer_type, organizer_id, name, logo_color, location,
            event_year, event_month, duration_days, capacity, stages_count,
            budget, ticket_price, sponsorship_revenue, status
          ) VALUES (?, 'competitor', ?, ?, ?, ?, ?, ?, 2, 22000, 2, 240000, 190, 90000, 'planned')
        `)
        .run(careerId, hostComp.id, fName, hostComp.color, `${hostComp.city}, ${hostComp.country}`, festDate.year, festDate.month);
      const fId = Number(fRes.lastInsertRowid);
      roster.forEach((art, idx) => {
        db.prepare(`
          INSERT INTO festival_lineups (career_id, festival_id, artist_id, stage_name, day_number, slot_order, is_headliner, fee, performance_time)
          VALUES (?, ?, ?, 'Palco Principal', 1, ?, ?, 45000, '22:30')
        `).run(careerId, fId, art.id, idx + 1, idx === 0 ? 1 : 0);
      });
      insertNews.run(
        careerId,
        year,
        month,
        `${hostComp.name} anuncia o festival "${fName}"`,
        `Evento marcado para ${String(festDate.month).padStart(2, '0')}/${festDate.year} em ${hostComp.city}, com vagas abertas para convidados.`,
        'Festivais',
        'neutral',
        null,
        null
      );
    }
  }
}

function simulateIndependentRealArtists(careerId: number, year: number, month: number, insertNews: any): void {
  const indies = db.prepare(`
    SELECT * FROM artists WHERE career_id = ? AND status = 'free_agent' ORDER BY RANDOM() LIMIT 3
  `).all(careerId) as any[];

  for (const ind of indies) {
    // Organic trend fluctuation separated from gradual structural popularity
    const trendShift = Math.round((Math.random() - 0.45) * 6);
    const recentShift = Math.round((Math.random() - 0.45) * 3);
    refreshArtistStructuralValuation(ind.id, {
      trendDelta: trendShift,
      recentDelta: recentShift,
      nationalDelta: Math.random() > 0.72 ? 1 : 0,
    });

    // Occasional independent release (strictly into simulated game releases, never historical_releases)
    if (Math.random() > 0.72) {
      const genres = safeJsonParse<string[]>(ind.genres_json, ['Pop']);
      const words = ['Sinal', 'Maré', 'Verso', 'Luz', 'Pulso', 'Noite', 'Rota', 'Fogo'];
      const title = `${words[(ind.id + month) % words.length]} Independente`;
      const cover = COVER_POOL[(ind.id + month) % COVER_POOL.length];
      const qual = clamp(Math.round(ind.talent * 0.8 + Math.random() * 10), 50, 92);
      const hype = clamp(Math.round(ind.popularity_overall * 0.75 + 10), 35, 90);
      const res = db.prepare(`
        INSERT INTO releases (
          career_id, title, type, main_artist_id, featured_artists_json, label_id, competitor_label_id,
          cover_url, genre, track_count, producers_json, release_year, release_month,
          production_budget, marketing_budget, distributor, status, quality_score, critic_score, hype_score,
          total_streams, monthly_streams, digital_sales, total_revenue, certification, is_simulated
        ) VALUES (?, ?, 'single', ?, '[]', NULL, NULL, ?, ?, 1, '["Produção Independente"]', ?, ?, 25000, 15000, 'IndiStream Digital', 'released', ?, ?, ?, 0, 0, 0, 0, 'Nenhuma', 1)
      `).run(careerId, title, ind.id, cover, genres[0] || 'Pop', year, month, qual, qual - 2, hype);
      const relId = Number(res.lastInsertRowid);
      db.prepare(`
        INSERT INTO tracks (career_id, release_id, track_number, title, duration_sec, feat_artist_name, quality_score, popularity, monthly_streams, total_streams, digital_sales, revenue, is_single)
        VALUES (?, ?, 1, ?, 198, '', ?, ?, 0, 0, 0, 0, 1)
      `).run(careerId, relId, title, qual, hype);

      insertNews.run(
        careerId, year, month,
        `${ind.stage_name} lança single independente "${title}"`,
        `Mesmo sem contrato com gravadora, ${ind.stage_name} movimenta o mercado independente.`,
        'Mercado Independente', 'neutral', ind.id, relId
      );
    }
  }
}

function generateCrisesAndRivalries(
  careerId: number,
  labelId: number,
  year: number,
  month: number,
  crisisMult: number,
  prProtection: number,
  insertNews: any,
  insertNotif: any
): void {
  const openCrises = (db.prepare("SELECT COUNT(*) as cnt FROM crises WHERE career_id = ? AND status = 'open'").get(careerId) as any).cnt;
  const playerArtists = db.prepare('SELECT * FROM artists WHERE career_id = ? AND label_id = ?').all(careerId, labelId) as any[];

  if (openCrises < 2 && playerArtists.length > 0 && Math.random() > (0.82 - 0.05 * crisisMult + prProtection * 0.08)) {
    const art = playerArtists[Math.floor(Math.random() * playerArtists.length)];
    const scenarios = [
      {
        title: `Vazamento antecipado envolve ${art.stage_name}`,
        desc: 'Trechos inéditos circularam sem autorização antes do cronograma oficial.',
        severity: 45,
        rep: 4,
      },
      {
        title: `Declaração polêmica de ${art.stage_name} repercute na imprensa`,
        desc: 'Comentário em entrevista gerou debate intenso entre fãs e colunistas musicais.',
        severity: 55,
        rep: 6,
      },
      {
        title: `Desgaste de agenda afeta imagem de ${art.stage_name}`,
        desc: 'Atraso em compromisso promocional gerou cobrança de patrocinadores.',
        severity: 38,
        rep: 3,
      },
    ];
    const sc = scenarios[Math.floor(Math.random() * scenarios.length)];
    const effectiveImpact = Math.max(1, Math.round(sc.rep * (1 - prProtection)));
    db.prepare(`
      INSERT INTO crises (career_id, artist_id, title, description, severity, reputation_impact, status, resolution_choice, year, month)
      VALUES (?, ?, ?, ?, ?, ?, 'open', '', ?, ?)
    `).run(careerId, art.id, sc.title, sc.desc, sc.severity, effectiveImpact, year, month);

    insertNews.run(careerId, year, month, sc.title, sc.desc, 'Crises & RP', 'negative', art.id, null);
    insertNotif.run(careerId, year, month, 'Gestão de Crise', sc.title, 'Acesse Expansão & Crises para tomar uma decisão executiva.', 'alert', 'expansion');
  }

  // Generate rivalry if active rivalries < 3
  const activeRiv = (db.prepare("SELECT COUNT(*) as cnt FROM rivalries WHERE career_id = ? AND status = 'active'").get(careerId) as any).cnt;
  if (activeRiv < 3 && playerArtists.length > 0 && Math.random() > 0.78) {
    const pArt = playerArtists[Math.floor(Math.random() * playerArtists.length)];
    const compArt = db.prepare('SELECT * FROM artists WHERE career_id = ? AND competitor_label_id IS NOT NULL ORDER BY popularity_overall DESC LIMIT 1').get(careerId) as any;
    if (compArt) {
      const exists = db.prepare('SELECT id FROM rivalries WHERE career_id = ? AND entity_a_id = ? AND entity_b_id = ?').get(careerId, pArt.id, compArt.id);
      if (!exists) {
        db.prepare(`
          INSERT INTO rivalries (career_id, entity_type, entity_a_id, entity_b_id, entity_a_name, entity_b_name, reason, intensity, started_year, started_month, status)
          VALUES (?, 'artist', ?, ?, ?, ?, 'Disputa direta nas paradas e premiações', 58, ?, ?, 'active')
        `).run(careerId, pArt.id, compArt.id, pArt.stage_name, compArt.stage_name, year, month);
        insertNews.run(
          careerId, year, month,
          `Rivalidade nas paradas: ${pArt.stage_name} x ${compArt.stage_name}`,
          `A disputa por posições no topo e atenção dos fãs aquece a imprensa musical.`,
          'Rivalidades', 'neutral', pArt.id, null
        );
      }
    }
  }
}

function generateSyncOffers(careerId: number, labelId: number, year: number, month: number): void {
  db.prepare(`
    UPDATE sync_offers SET status = 'declined'
    WHERE career_id = ? AND status = 'pending'
      AND (expires_year < ? OR (expires_year = ? AND expires_month < ?))
  `).run(careerId, year, year, month);

  const pendingCount = (db.prepare(`
    SELECT COUNT(*) as cnt FROM sync_offers WHERE career_id = ? AND status = 'pending'
  `).get(careerId) as any).cnt;
  if (pendingCount >= 3) return;

  const playerTracks = db.prepare(`
    SELECT t.id, t.title, t.quality_score, t.total_streams, a.popularity_overall
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    WHERE t.career_id = ? AND r.label_id = ? AND r.status = 'released'
    ORDER BY t.monthly_streams DESC LIMIT 6
  `).all(careerId, labelId) as any[];

  if (playerTracks.length === 0 || Math.random() < 0.35) return;

  const track = playerTracks[Math.floor(Math.random() * playerTracks.length)];
  const clients = [
    { client: 'Lumina Pictures', media: 'Trilha de Cinema' },
    { client: 'StreamFlix Originals', media: 'Série Internacional' },
    { client: 'Apex Interactive', media: 'Videogame AAA' },
    { client: 'Veloce Motors', media: 'Campanha Publicitária Global' },
    { client: 'Docs Brasil Studio', media: 'Documentário Musical' },
  ];
  const chosen = clients[Math.floor(Math.random() * clients.length)];
  const payout = Math.round((25000 + track.quality_score * 650 + track.popularity_overall * 900) * (0.9 + Math.random() * 0.4));
  const exp = addMonths(year, month, 2);

  db.prepare(`
    INSERT INTO sync_offers (career_id, track_id, client_name, media_type, payout, popularity_boost, expires_year, expires_month, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(careerId, track.id, chosen.client, chosen.media, payout, 3, exp.year, exp.month);
}

function updateRankings(careerId: number, year: number, month: number): void {
  const prev = addMonths(year, month, -1);
  const prevRows = db.prepare(`
    SELECT chart_name, entity_type, entity_id, position, peak_position, months_on_chart FROM rankings
    WHERE career_id = ? AND year = ? AND month = ?
  `).all(careerId, prev.year, prev.month) as Array<{
    chart_name: string; entity_type: string; entity_id: number; position: number;
    peak_position: number | null; months_on_chart: number | null;
  }>;

  const prevMap = new Map<string, { pos: number; peak: number; months: number }>();
  for (const r of prevRows) {
    prevMap.set(`${r.chart_name}:${r.entity_type}:${r.entity_id}`, {
      pos: r.position,
      peak: r.peak_position ?? r.position,
      months: r.months_on_chart ?? 1,
    });
  }

  db.prepare('DELETE FROM rankings WHERE career_id = ? AND year = ? AND month = ?').run(careerId, year, month);

  const insertRank = db.prepare(`
    INSERT INTO rankings (
      career_id, chart_name, year, month, position, prev_position, peak_position, months_on_chart,
      entity_type, entity_id, entity_name, artist_name, label_name, score, streams_or_sales
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const saveEntry = (
    chart: string,
    pos: number,
    entityType: 'track' | 'release' | 'artist',
    entityId: number,
    entityName: string,
    artistName: string,
    labelName: string,
    score: number,
    metric: number
  ) => {
    const p = prevMap.get(`${chart}:${entityType}:${entityId}`);
    const prevPos = p ? p.pos : null;
    const peakPos = p ? Math.min(p.peak, pos) : pos;
    const monthsOn = p ? p.months + 1 : 1;
    insertRank.run(careerId, chart, year, month, pos, prevPos, peakPos, monthsOn, entityType, entityId, entityName, artistName, labelName, score, metric);
  };

  const tracks = db.prepare(`
    SELECT t.id, t.title, t.monthly_streams, a.stage_name as artist_name, a.nationality,
           COALESCE(l.name, c.name, 'Independente') as label_name
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE t.career_id = ? AND r.status = 'released'
    ORDER BY t.monthly_streams DESC
  `).all(careerId) as any[];

  tracks.slice(0, 25).forEach((t, i) => {
    saveEntry('Billboard Hot 100', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, t.monthly_streams, t.monthly_streams);
    saveEntry('Spotify Global', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, t.monthly_streams, t.monthly_streams);
  });

  const labelRow = db.prepare('SELECT country FROM labels WHERE career_id = ?').get(careerId) as any;
  const homeCountry = (labelRow?.country || 'Brasil').toLowerCase();

  const brTracks = [...tracks].sort((a, b) => {
    const aBr = a.nationality === 'Brasil' ? 2.4 : 1;
    const bBr = b.nationality === 'Brasil' ? 2.4 : 1;
    return (b.monthly_streams * bBr) - (a.monthly_streams * aBr);
  });
  brTracks.slice(0, 25).forEach((t, i) => {
    const score = Math.round(t.monthly_streams * (t.nationality === 'Brasil' ? 1.7 : 0.72));
    saveEntry('Spotify Brasil', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, score, score);
  });

  const natTracks = [...tracks].sort((a, b) => {
    const aH = a.nationality.toLowerCase() === homeCountry ? 2.3 : 1;
    const bH = b.nationality.toLowerCase() === homeCountry ? 2.3 : 1;
    return (b.monthly_streams * bH) - (a.monthly_streams * aH);
  });
  natTracks.slice(0, 25).forEach((t, i) => {
    const score = Math.round(t.monthly_streams * (t.nationality.toLowerCase() === homeCountry ? 1.65 : 0.75));
    saveEntry('Ranking Nacional', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, score, score);
  });

  const albums = db.prepare(`
    SELECT r.id, r.title, r.monthly_streams, r.digital_sales,
           a.stage_name as artist_name, COALESCE(l.name, c.name, 'Independente') as label_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ? AND r.status = 'released' AND r.type != 'single'
    ORDER BY (r.monthly_streams + r.digital_sales * 150) DESC
  `).all(careerId) as any[];

  albums.slice(0, 25).forEach((r, i) => {
    const score = r.monthly_streams + r.digital_sales * 150;
    saveEntry('Billboard 200', i + 1, 'release', r.id, r.title, r.artist_name, r.label_name, score, r.monthly_streams);
  });

  const topArtists = db.prepare(`
    SELECT a.id, a.stage_name, a.popularity_overall, a.fan_engagement,
           COALESCE(l.name, c.name, 'Independente') as label_name
    FROM artists a
    LEFT JOIN labels l ON l.id = a.label_id
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
    ORDER BY (a.popularity_overall * 1000 + a.fan_engagement * 500) DESC
    LIMIT 25
  `).all(careerId) as any[];

  topArtists.forEach((a, i) => {
    const score = a.popularity_overall * 1000 + a.fan_engagement * 500;
    saveEntry('Top Artistas', i + 1, 'artist', a.id, a.stage_name, a.stage_name, a.label_name, score, a.popularity_overall);
  });
}

function runAnnualAwards(careerId: number, year: number, insertNews: any): boolean {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM awards WHERE career_id = ? AND award_year = ?').get(careerId, year) as any;
  if (existing.cnt > 0) return false;

  const insertAward = db.prepare(`
    INSERT INTO awards (career_id, award_year, ceremony_name, category, winner_entity_id, winner_name, artist_name, label_name, nominees_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const albums = db.prepare(`
    SELECT r.id, r.title, r.genre, r.total_streams, r.quality_score, a.stage_name as artist_name,
           COALESCE(l.name, c.name, 'Independente') as label_name,
           (r.total_streams / 100000.0 + r.quality_score * 2.2) as score
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ? AND r.status = 'released' AND r.type != 'single'
    ORDER BY score DESC
  `).all(careerId) as any[];

  const tracks = db.prepare(`
    SELECT t.id, t.title, t.total_streams, t.quality_score, a.stage_name as artist_name,
           COALESCE(l.name, c.name, 'Independente') as label_name,
           (t.total_streams / 80000.0 + t.quality_score * 2.0) as score
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE t.career_id = ? AND r.status = 'released'
    ORDER BY score DESC
  `).all(careerId) as any[];

  const artists = db.prepare(`
    SELECT a.id, a.stage_name, a.popularity_overall, a.reputation, a.potential,
           COALESCE(l.name, c.name, 'Independente') as label_name,
           (a.popularity_overall * 2 + a.reputation + a.fan_engagement) as score
    FROM artists a
    LEFT JOIN labels l ON l.id = a.label_id
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
    ORDER BY score DESC
  `).all(careerId) as any[];

  const pickCategory = (cat: string, pool: any[], nameKey: string, artistKey: string) => {
    if (pool.length === 0) return;
    const winner = pool[0];
    const nominees = pool.slice(0, 4).map((p) => ({
      name: p[nameKey],
      artist_name: p[artistKey],
      label_name: p.label_name,
      score: Math.round(p.score),
    }));
    insertAward.run(careerId, year, 'Music Empire Awards', cat, winner.id, winner[nameKey], winner[artistKey], winner.label_name, JSON.stringify(nominees));

    const art = db.prepare('SELECT id, career_history_json, label_id FROM artists WHERE career_id = ? AND stage_name = ?').get(careerId, winner[artistKey]) as any;
    if (art) {
      const hist = safeJsonParse<any[]>(art.career_history_json, []);
      hist.unshift({ year, month: 12, event: `Venceu "${cat}" no Music Empire Awards ${year}` });
      db.prepare(`
        UPDATE artists
        SET popularity_overall = MIN(100, popularity_overall + 3),
            reputation = MIN(100, reputation + 4),
            satisfaction = MIN(100, satisfaction + 6),
            market_value = ROUND(market_value * 1.08),
            career_history_json = ?
        WHERE id = ?
      `).run(JSON.stringify(hist.slice(0, 25)), art.id);
      if (art.label_id) {
        db.prepare('UPDATE labels SET reputation = MIN(100, reputation + 3) WHERE id = ?').run(art.label_id);
      }
    }
  };

  pickCategory('Álbum do Ano', albums, 'title', 'artist_name');
  pickCategory('Música do Ano', tracks, 'title', 'artist_name');
  pickCategory('Artista do Ano', artists, 'stage_name', 'stage_name');

  const newArtists = artists.filter((a) => a.potential >= 85 && a.popularity_overall <= 78);
  pickCategory('Revelação do Ano', newArtists.length > 0 ? newArtists : artists.slice(2), 'stage_name', 'stage_name');

  const popAlbums = albums.filter((a) => a.genre.toLowerCase().includes('pop'));
  pickCategory('Melhor Álbum Pop', popAlbums.length > 0 ? popAlbums : albums, 'title', 'artist_name');

  const rockAlbums = albums.filter((a) => a.genre.toLowerCase().includes('rock') || a.genre.toLowerCase().includes('indie'));
  pickCategory('Melhor Álbum Rock', rockAlbums.length > 0 ? rockAlbums : albums, 'title', 'artist_name');

  const rapAlbums = albums.filter((a) => a.genre.toLowerCase().includes('rap') || a.genre.toLowerCase().includes('hip-hop') || a.genre.toLowerCase().includes('funk'));
  pickCategory('Melhor Álbum Rap', rapAlbums.length > 0 ? rapAlbums : albums, 'title', 'artist_name');

  const collabs = tracks.filter((t) => t.title.includes('feat') || t.is_single);
  pickCategory('Melhor Colaboração', collabs.length > 0 ? collabs : tracks, 'title', 'artist_name');

  const tours = db.prepare(`
    SELECT t.id, t.name, t.gross_revenue as score, a.stage_name as artist_name, l.name as label_name
    FROM tours t
    JOIN artists a ON a.id = t.artist_id
    JOIN labels l ON l.id = t.label_id
    WHERE t.career_id = ?
    ORDER BY t.gross_revenue DESC
  `).all(careerId) as any[];
  if (tours.length > 0) {
    pickCategory('Melhor Turnê', tours, 'name', 'artist_name');
  } else {
    pickCategory('Melhor Turnê', artists, 'stage_name', 'stage_name');
  }

  if (artists[0]) {
    insertNews.run(
      careerId, year, 12,
      `${artists[0].stage_name} brilha no Music Empire Awards ${year}`,
      `A cerimônia anual consagrou os maiores destaques comerciais e críticos da indústria fonográfica.`,
      'Premiações', 'positive', artists[0].id, null
    );
  }
  return true;
}

function generateAnnualReport(careerId: number, year: number, labelId: number, labelName: string): void {
  const agg = db.prepare(`
    SELECT COALESCE(SUM(revenue), 0) as rev,
           COALESCE(SUM(expenses), 0) as exp,
           COALESCE(SUM(profit), 0) as prof,
           COALESCE(SUM(total_streams), 0) as streams
    FROM monthly_stats WHERE career_id = ? AND year = ?
  `).get(careerId, year) as any;

  const relCount = (db.prepare(`
    SELECT COUNT(*) as cnt FROM releases WHERE career_id = ? AND label_id = ? AND release_year = ? AND status = 'released'
  `).get(careerId, labelId, year) as any).cnt;

  const topRel = db.prepare(`
    SELECT r.title, a.stage_name FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    WHERE r.career_id = ? AND r.label_id = ? AND r.status = 'released'
    ORDER BY r.total_streams DESC LIMIT 1
  `).get(careerId, labelId) as any;

  const topArt = db.prepare(`
    SELECT stage_name FROM artists WHERE career_id = ? AND label_id = ? ORDER BY popularity_overall DESC LIMIT 1
  `).get(careerId, labelId) as any;

  const awardsWon = (db.prepare(`
    SELECT COUNT(*) as cnt FROM awards WHERE career_id = ? AND award_year = ? AND label_name = ?
  `).get(careerId, year, labelName) as any).cnt;

  const summary = {
    revenue: Math.round(agg.rev),
    expenses: Math.round(agg.exp),
    profit: Math.round(agg.prof),
    total_streams: Math.round(agg.streams),
    releases_count: relCount,
    top_release: topRel ? `${topRel.title} (${topRel.stage_name})` : 'Nenhum lançamento próprio no ano',
    top_artist: topArt?.stage_name || 'Sem artista ativo',
    awards_won: awardsWon,
    highlights: [
      `Receita anual: ${formatUSD(Math.round(agg.rev))}`,
      `Lucro consolidado: ${formatUSD(Math.round(agg.prof))}`,
      `${relCount} projeto(s) lançado(s) pela gravadora e ${awardsWon} prêmio(s) no Music Empire Awards.`,
    ],
  };

  db.prepare(`
    INSERT INTO annual_reports (career_id, year, summary_json)
    VALUES (?, ?, ?)
    ON CONFLICT(career_id, year) DO UPDATE SET summary_json = excluded.summary_json
  `).run(careerId, year, JSON.stringify(summary));
}

function syncArtistCareerStats(careerId: number, year: number, month: number): void {
  const allCareerArtists = db.prepare(`
    SELECT id, stage_name, popularity_overall, COALESCE(trend_score, 50) as trend_score FROM artists WHERE career_id = ?
  `).all(careerId) as Array<{ id: number; stage_name: string; popularity_overall: number; trend_score: number }>;

  const releaseAggRows = db.prepare(`
    SELECT main_artist_id,
           COALESCE(SUM(total_streams), 0) as streams,
           COALESCE(SUM(digital_sales), 0) as sales,
           COALESCE(SUM(total_revenue), 0) as revenue
    FROM releases
    WHERE career_id = ? AND status = 'released'
    GROUP BY main_artist_id
  `).all(careerId) as Array<{ main_artist_id: number; streams: number; sales: number; revenue: number }>;
  const relAggByArtist = new Map(releaseAggRows.map((r) => [r.main_artist_id, r]));

  const rankByArtistId = new Map<number, number>();
  const rankByArtistName = new Map<string, number>();
  const rankRows = db.prepare(`
    SELECT entity_type, entity_id, artist_name, MIN(position) as peak
    FROM rankings
    WHERE career_id = ?
    GROUP BY entity_type, entity_id, artist_name
  `).all(careerId) as Array<{ entity_type: string; entity_id: number; artist_name: string; peak: number }>;
  for (const r of rankRows) {
    if (r.entity_type === 'artist') {
      const prev = rankByArtistId.get(r.entity_id);
      if (prev === undefined || r.peak < prev) rankByArtistId.set(r.entity_id, r.peak);
    }
    if (r.artist_name) {
      const prevN = rankByArtistName.get(r.artist_name);
      if (prevN === undefined || r.peak < prevN) rankByArtistName.set(r.artist_name, r.peak);
    }
  }

  const awardByArtistName = new Map<string, number>();
  const awardRows = db.prepare(`
    SELECT artist_name, COUNT(*) as cnt FROM awards WHERE career_id = ? GROUP BY artist_name
  `).all(careerId) as Array<{ artist_name: string; cnt: number }>;
  for (const a of awardRows) {
    awardByArtistName.set(a.artist_name, a.cnt);
  }

  const existingStatsRows = db.prepare(`
    SELECT artist_id, popularity_history_json FROM artist_career_stats WHERE career_id = ?
  `).all(careerId) as Array<{ artist_id: number; popularity_history_json: string }>;
  const histByArtist = new Map(existingStatsRows.map((s) => [s.artist_id, s.popularity_history_json]));

  const upsertCareerStats = db.prepare(`
    INSERT INTO artist_career_stats (
      career_id, artist_id, total_simulated_streams, total_simulated_sales, total_simulated_revenue,
      peak_chart_position, awards_count, popularity_history_json, updated_year, updated_month
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(career_id, artist_id) DO UPDATE SET
      total_simulated_streams = excluded.total_simulated_streams,
      total_simulated_sales = excluded.total_simulated_sales,
      total_simulated_revenue = excluded.total_simulated_revenue,
      peak_chart_position = CASE
        WHEN artist_career_stats.peak_chart_position IS NULL THEN excluded.peak_chart_position
        WHEN excluded.peak_chart_position IS NULL THEN artist_career_stats.peak_chart_position
        ELSE MIN(artist_career_stats.peak_chart_position, excluded.peak_chart_position)
      END,
      awards_count = excluded.awards_count,
      popularity_history_json = excluded.popularity_history_json,
      updated_year = excluded.updated_year,
      updated_month = excluded.updated_month
  `);

  for (const art of allCareerArtists) {
    const simAgg = relAggByArtist.get(art.id);
    const pId = rankByArtistId.get(art.id);
    const pName = rankByArtistName.get(art.stage_name);
    const peak =
      pId !== undefined && pName !== undefined
        ? Math.min(pId, pName)
        : pId ?? pName ?? null;
    const awCnt = awardByArtistName.get(art.stage_name) || 0;
    const hist = safeJsonParse<Array<{ year: number; month: number; popularity: number; trend?: number }>>(
      histByArtist.get(art.id),
      []
    );
    const lastPoint = hist[hist.length - 1];
    if (!lastPoint || lastPoint.popularity !== art.popularity_overall || lastPoint.trend !== art.trend_score || hist.length === 0) {
      hist.push({ year, month, popularity: art.popularity_overall, trend: art.trend_score });
    }

    upsertCareerStats.run(
      careerId,
      art.id,
      simAgg?.streams || 0,
      simAgg?.sales || 0,
      Math.round(simAgg?.revenue || 0),
      peak,
      awCnt,
      JSON.stringify(hist.slice(-36)),
      year,
      month
    );
  }
}

export function evaluateAchievements(
  careerId: number,
  labelId: number,
  year: number,
  month: number,
  equity: number,
  sizeTier: number,
  employees: any[],
  insertNotif: any
): void {
  const labelRow = db.prepare('SELECT name, has_own_distributor, acquired_labels_json FROM labels WHERE id = ?').get(labelId) as any;
  const signedCnt = (db.prepare('SELECT COUNT(*) as cnt FROM artists WHERE career_id = ? AND label_id = ?').get(careerId, labelId) as any).cnt;
  const relCnt = (db.prepare("SELECT COUNT(*) as cnt FROM releases WHERE career_id = ? AND label_id = ? AND status = 'released'").get(careerId, labelId) as any).cnt;
  const goldCnt = (db.prepare("SELECT COUNT(*) as cnt FROM releases WHERE career_id = ? AND label_id = ? AND certification != 'Nenhuma'").get(careerId, labelId) as any).cnt;
  const platCnt = (db.prepare("SELECT COUNT(*) as cnt FROM releases WHERE career_id = ? AND label_id = ? AND certification IN ('Platina', 'Platina Dupla', 'Diamante')").get(careerId, labelId) as any).cnt;
  const top10 = (db.prepare('SELECT COUNT(*) as cnt FROM rankings WHERE career_id = ? AND label_name = ? AND position <= 10').get(careerId, labelRow.name) as any).cnt;
  const num1 = (db.prepare('SELECT COUNT(*) as cnt FROM rankings WHERE career_id = ? AND label_name = ? AND position = 1').get(careerId, labelRow.name) as any).cnt;
  const awCnt = (db.prepare('SELECT COUNT(*) as cnt FROM awards WHERE career_id = ? AND label_name = ?').get(careerId, labelRow.name) as any).cnt;
  const ownedCats = (db.prepare("SELECT COUNT(*) as cnt FROM music_catalogs WHERE career_id = ? AND owner_type = 'player'").get(careerId) as any).cnt;
  const acquiredLabs = safeJsonParse<string[]>(labelRow.acquired_labels_json, []).length;
  const depts = new Set(employees.map((e) => e.department)).size;

  const checks: Record<string, boolean> = {
    FIRST_SIGN: signedCnt >= 1,
    FIRST_RELEASE: relCnt >= 1,
    FIRST_GOLD: goldCnt >= 1,
    FIRST_PLATINUM: platCnt >= 1,
    TOP_10_HIT: top10 >= 1,
    NUMBER_ONE: num1 >= 1,
    FULL_STAFF: depts >= 6,
    OWN_DISTRO: Boolean(labelRow.has_own_distributor),
    FIRST_ACQUISITION: ownedCats >= 1 || acquiredLabs >= 1,
    MAJOR_TIER: sizeTier >= 5,
    AWARD_WINNER: awCnt >= 1,
    MILLIONAIRE_PROFIT: equity >= 5000000,
  };

  const insAch = db.prepare(`
    INSERT OR IGNORE INTO achievements (career_id, code, title, description, unlocked_year, unlocked_month)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (checks[def.code]) {
      const res = insAch.run(careerId, def.code, def.title, def.description, year, month);
      if (res.changes > 0) {
        insertNotif.run(careerId, year, month, 'Conquista', `Conquista desbloqueada: ${def.title}`, def.description, 'success', 'insights');
      }
    }
  }
}
