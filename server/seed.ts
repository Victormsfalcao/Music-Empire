import { db } from './db.ts';

interface SeedArtistDef {
  stage_name: string;
  real_name: string;
  photo_url: string;
  nationality: string;
  genres: string[];
  pop_overall: number;
  pop_nat: number;
  pop_intl: number;
  talent: number;
  potential: number;
  reputation: number;
  engagement: number;
  market_value: number;
  competitorIndex: number | null; // null = free agent
}

const COVER_POOL = [
  '/src/assets/images/album_cover_neon_noir_1796931289841.jpg',
  '/src/assets/images/album_cover_urban_gold_1796931290614.jpg',
  '/src/assets/images/album_cover_rock_analog_1796931290646.jpg',
];

export const SEED_COMPETITORS = [
  {
    name: 'Apex Global Records',
    country: 'Estados Unidos',
    city: 'Los Angeles',
    strategy: 'Domínio Pop & Mainstream Global',
    budget: 8500000,
    reputation: 88,
    prestige: 92,
    color: '#3B82F6',
    founded_year: 2008,
  },
  {
    name: 'Vértice Som',
    country: 'Brasil',
    city: 'São Paulo',
    strategy: 'Potência Nacional, Funk, MPB & Sertanejo',
    budget: 4200000,
    reputation: 79,
    prestige: 81,
    color: '#8B5CF6',
    founded_year: 2014,
  },
  {
    name: 'Nocturne Syndicate',
    country: 'Reino Unido',
    city: 'Londres',
    strategy: 'Vanguarda Eletrônica, Rock & Indie',
    budget: 5100000,
    reputation: 82,
    prestige: 85,
    color: '#6366F1',
    founded_year: 2011,
  },
  {
    name: 'Solstice Urban',
    country: 'Canadá',
    city: 'Toronto',
    strategy: 'Hip-Hop, Trap & R&B de Alto Impacto',
    budget: 6300000,
    reputation: 84,
    prestige: 86,
    color: '#0EA5E9',
    founded_year: 2016,
  },
];

const SEED_ARTISTS: SeedArtistDef[] = [
  // Signed to competitors initially (makes charts & rivals immediately alive)
  {
    stage_name: 'Aria Vance',
    real_name: 'Aria Chen-Vance',
    photo_url: '/src/assets/images/artist_portrait_pop_1796931290584.jpg',
    nationality: 'Estados Unidos',
    genres: ['Pop', 'Synth-Pop'],
    pop_overall: 86,
    pop_nat: 88,
    pop_intl: 84,
    talent: 89,
    potential: 93,
    reputation: 85,
    engagement: 82,
    market_value: 2400000,
    competitorIndex: 0,
  },
  {
    stage_name: 'Kaelen Mercer',
    real_name: 'Kaelen O. Mercer',
    photo_url: '/src/assets/images/artist_portrait_rap_1796931291189.jpg',
    nationality: 'Canadá',
    genres: ['Hip-Hop/Rap', 'R&B'],
    pop_overall: 84,
    pop_nat: 82,
    pop_intl: 85,
    talent: 90,
    potential: 92,
    reputation: 80,
    engagement: 84,
    market_value: 2150000,
    competitorIndex: 3,
  },
  {
    stage_name: 'Marina Costa',
    real_name: 'Marina Albuquerque Costa',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Pop', 'MPB'],
    pop_overall: 78,
    pop_nat: 91,
    pop_intl: 58,
    talent: 84,
    potential: 89,
    reputation: 82,
    engagement: 86,
    market_value: 1450000,
    competitorIndex: 1,
  },
  {
    stage_name: 'The Glass Static',
    real_name: 'Banda (Londres)',
    photo_url: '',
    nationality: 'Reino Unido',
    genres: ['Rock', 'Indie'],
    pop_overall: 75,
    pop_nat: 83,
    pop_intl: 70,
    talent: 86,
    potential: 87,
    reputation: 84,
    engagement: 77,
    market_value: 1300000,
    competitorIndex: 2,
  },
  {
    stage_name: 'MC Ruanzin',
    real_name: 'Ruan Felipe Tavares',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Funk', 'Hip-Hop/Rap'],
    pop_overall: 74,
    pop_nat: 89,
    pop_intl: 49,
    talent: 77,
    potential: 86,
    reputation: 72,
    engagement: 88,
    market_value: 980000,
    competitorIndex: 1,
  },
  {
    stage_name: 'Sora Takahashi',
    real_name: 'Sora Takahashi',
    photo_url: '',
    nationality: 'Japão',
    genres: ['Eletrônica', 'Pop'],
    pop_overall: 76,
    pop_nat: 85,
    pop_intl: 72,
    talent: 88,
    potential: 91,
    reputation: 81,
    engagement: 79,
    market_value: 1350000,
    competitorIndex: 2,
  },
  {
    stage_name: 'Mateo Solís',
    real_name: 'Mateo Solís Herrera',
    photo_url: '',
    nationality: 'Colômbia',
    genres: ['Latin', 'Pop'],
    pop_overall: 81,
    pop_nat: 87,
    pop_intl: 78,
    talent: 83,
    potential: 88,
    reputation: 79,
    engagement: 85,
    market_value: 1750000,
    competitorIndex: 0,
  },
  {
    stage_name: 'Dante Sterling',
    real_name: 'Dante R. Sterling',
    photo_url: '',
    nationality: 'Estados Unidos',
    genres: ['R&B', 'Soul'],
    pop_overall: 73,
    pop_nat: 77,
    pop_intl: 69,
    talent: 87,
    potential: 90,
    reputation: 78,
    engagement: 75,
    market_value: 1100000,
    competitorIndex: 3,
  },

  // Free Agents (available for player scouting & signing across tiers!)
  {
    stage_name: 'Lívia Moraes',
    real_name: 'Lívia Moraes Guimarães',
    photo_url: '/src/assets/images/artist_portrait_pop_1796931290584.jpg',
    nationality: 'Brasil',
    genres: ['Pop', 'R&B'],
    pop_overall: 46,
    pop_nat: 58,
    pop_intl: 28,
    talent: 79,
    potential: 91,
    reputation: 56,
    engagement: 68,
    market_value: 185000,
    competitorIndex: null,
  },
  {
    stage_name: 'Kairo Nogueira',
    real_name: 'Caio Nogueira Dias',
    photo_url: '/src/assets/images/artist_portrait_rap_1796931291189.jpg',
    nationality: 'Brasil',
    genres: ['Hip-Hop/Rap', 'Trap'],
    pop_overall: 42,
    pop_nat: 54,
    pop_intl: 22,
    talent: 76,
    potential: 89,
    reputation: 50,
    engagement: 72,
    market_value: 145000,
    competitorIndex: null,
  },
  {
    stage_name: 'Clara Salles',
    real_name: 'Clara Salles',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Sertanejo', 'Pop'],
    pop_overall: 52,
    pop_nat: 67,
    pop_intl: 19,
    talent: 74,
    potential: 82,
    reputation: 64,
    engagement: 76,
    market_value: 260000,
    competitorIndex: null,
  },
  {
    stage_name: 'Vespera',
    real_name: 'Helena Valente',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Eletrônica', 'Indie'],
    pop_overall: 34,
    pop_nat: 39,
    pop_intl: 31,
    talent: 82,
    potential: 90,
    reputation: 60,
    engagement: 64,
    market_value: 110000,
    competitorIndex: null,
  },
  {
    stage_name: 'Nolan Brooks',
    real_name: 'Nolan Everett Brooks',
    photo_url: '',
    nationality: 'Estados Unidos',
    genres: ['Rock', 'Indie'],
    pop_overall: 48,
    pop_nat: 53,
    pop_intl: 43,
    talent: 81,
    potential: 86,
    reputation: 62,
    engagement: 67,
    market_value: 210000,
    competitorIndex: null,
  },
  {
    stage_name: 'Zara Okafor',
    real_name: 'Zara Chinelo Okafor',
    photo_url: '',
    nationality: 'Nigéria',
    genres: ['Afrobeats', 'Pop', 'R&B'],
    pop_overall: 55,
    pop_nat: 64,
    pop_intl: 51,
    talent: 85,
    potential: 94,
    reputation: 69,
    engagement: 79,
    market_value: 340000,
    competitorIndex: null,
  },
  {
    stage_name: 'Hugo & Bento',
    real_name: 'Hugo Lima e Bento Prado',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Sertanejo', 'MPB'],
    pop_overall: 60,
    pop_nat: 76,
    pop_intl: 20,
    talent: 78,
    potential: 81,
    reputation: 71,
    engagement: 80,
    market_value: 410000,
    competitorIndex: null,
  },
  {
    stage_name: 'Min-Jun Park',
    real_name: 'Park Min-Jun',
    photo_url: '',
    nationality: 'Coreia do Sul',
    genres: ['Pop', 'Eletrônica'],
    pop_overall: 63,
    pop_nat: 72,
    pop_intl: 59,
    talent: 86,
    potential: 92,
    reputation: 74,
    engagement: 87,
    market_value: 580000,
    competitorIndex: null,
  },
  {
    stage_name: 'Banda Horizonte',
    real_name: 'Coletivo Horizonte',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Rock', 'MPB'],
    pop_overall: 38,
    pop_nat: 49,
    pop_intl: 18,
    talent: 75,
    potential: 84,
    reputation: 58,
    engagement: 66,
    market_value: 120000,
    competitorIndex: null,
  },
  {
    stage_name: 'Camille Laurent',
    real_name: 'Camille Laurent',
    photo_url: '',
    nationality: 'França',
    genres: ['Eletrônica', 'Pop'],
    pop_overall: 50,
    pop_nat: 59,
    pop_intl: 46,
    talent: 83,
    potential: 88,
    reputation: 66,
    engagement: 70,
    market_value: 250000,
    competitorIndex: null,
  },
  {
    stage_name: 'Jota Beats',
    real_name: 'João Victor Peixoto',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['Funk', 'Eletrônica'],
    pop_overall: 44,
    pop_nat: 56,
    pop_intl: 25,
    talent: 74,
    potential: 87,
    reputation: 54,
    engagement: 73,
    market_value: 155000,
    competitorIndex: null,
  },
  {
    stage_name: 'Elena Navarro',
    real_name: 'Elena Navarro Ruiz',
    photo_url: '',
    nationality: 'Espanha',
    genres: ['Latin', 'Pop'],
    pop_overall: 58,
    pop_nat: 68,
    pop_intl: 54,
    talent: 82,
    potential: 89,
    reputation: 70,
    engagement: 78,
    market_value: 430000,
    competitorIndex: null,
  },
  {
    stage_name: 'Rael Duarte',
    real_name: 'Rafael Duarte',
    photo_url: '',
    nationality: 'Brasil',
    genres: ['MPB', 'Indie'],
    pop_overall: 29,
    pop_nat: 36,
    pop_intl: 15,
    talent: 80,
    potential: 88,
    reputation: 59,
    engagement: 63,
    market_value: 85000,
    competitorIndex: null,
  },
  {
    stage_name: 'Devon Cole',
    real_name: 'Devon Cole',
    photo_url: '',
    nationality: 'Reino Unido',
    genres: ['R&B', 'Hip-Hop/Rap'],
    pop_overall: 54,
    pop_nat: 61,
    pop_intl: 49,
    talent: 84,
    potential: 90,
    reputation: 67,
    engagement: 74,
    market_value: 320000,
    competitorIndex: null,
  },
];

const INITIAL_RELEASES = [
  { artistIdx: 0, title: 'Velvet Horizon', type: 'album', genre: 'Pop', streams: 24500000, monthly: 4200000, quality: 88, hype: 85 },
  { artistIdx: 1, title: 'Midnight Concrete', type: 'album', genre: 'Hip-Hop/Rap', streams: 21200000, monthly: 3800000, quality: 89, hype: 83 },
  { artistIdx: 2, title: 'Sol de Outubro', type: 'album', genre: 'Pop', streams: 14800000, monthly: 2900000, quality: 84, hype: 79 },
  { artistIdx: 3, title: 'Analog Ghosts', type: 'album', genre: 'Rock', streams: 11400000, monthly: 1850000, quality: 86, hype: 75 },
  { artistIdx: 4, title: 'Baile do Futuro', type: 'single', genre: 'Funk', streams: 16200000, monthly: 3400000, quality: 78, hype: 84 },
  { artistIdx: 5, title: 'Kyoto Pulse', type: 'ep', genre: 'Eletrônica', streams: 9800000, monthly: 1750000, quality: 87, hype: 76 },
  { artistIdx: 6, title: 'Fuego y Sombra', type: 'single', genre: 'Latin', streams: 19400000, monthly: 3950000, quality: 85, hype: 86 },
  { artistIdx: 7, title: 'After Hours Blues', type: 'single', genre: 'R&B', streams: 8600000, monthly: 1500000, quality: 86, hype: 74 },
];

export function seedCareerWorld(careerId: number, labelId: number, startYear: number, startMonth: number, labelName: string, labelBalance: number, labelCountry: string): void {
  const insertComp = db.prepare(`
    INSERT INTO competitor_labels (career_id, name, country, city, strategy, budget, reputation, prestige, color, founded_year)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const compIds: number[] = [];
  for (const c of SEED_COMPETITORS) {
    const res = insertComp.run(careerId, c.name, c.country, c.city, c.strategy, c.budget, c.reputation, c.prestige, c.color, c.founded_year);
    compIds.push(Number(res.lastInsertRowid));
  }

  const insertArtist = db.prepare(`
    INSERT INTO artists (
      career_id, stage_name, real_name, photo_url, nationality, genres_json,
      popularity_overall, popularity_national, popularity_international,
      talent, potential, reputation, fan_engagement, market_value,
      career_earnings, career_history_json, label_id, competitor_label_id, status, is_custom
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  const artistIds: number[] = [];
  for (const a of SEED_ARTISTS) {
    const compId = a.competitorIndex !== null ? compIds[a.competitorIndex] : null;
    const status = compId ? 'signed_competitor' : 'free_agent';
    const history = JSON.stringify([
      {
        year: startYear - 1,
        month: 6,
        event: compId ? `Assinou contrato com ${SEED_COMPETITORS[a.competitorIndex!].name}` : 'Ganhou destaque independente na cena local',
      },
    ]);
    const res = insertArtist.run(
      careerId,
      a.stage_name,
      a.real_name,
      a.photo_url,
      a.nationality,
      JSON.stringify(a.genres),
      a.pop_overall,
      a.pop_nat,
      a.pop_intl,
      a.talent,
      a.potential,
      a.reputation,
      a.engagement,
      a.market_value,
      compId ? Math.round(a.market_value * 0.45) : Math.round(a.market_value * 0.1),
      history,
      null,
      compId,
      status
    );
    artistIds.push(Number(res.lastInsertRowid));
  }

  // Create initial competitor releases & tracks
  const insertRel = db.prepare(`
    INSERT INTO releases (
      career_id, title, type, main_artist_id, featured_artists_json, label_id, competitor_label_id,
      cover_url, genre, track_count, producers_json, release_year, release_month,
      production_budget, marketing_budget, distributor, status, quality_score, hype_score,
      total_streams, monthly_streams, digital_sales, total_revenue, certification
    ) VALUES (?, ?, ?, ?, '[]', NULL, ?, ?, ?, ?, '["Studio Prime"]', ?, ?, 120000, 180000, 'GlobalStream Pro', 'released', ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTrack = db.prepare(`
    INSERT INTO tracks (
      career_id, release_id, track_number, title, duration_sec, feat_artist_name,
      quality_score, popularity, monthly_streams, total_streams, digital_sales, revenue, is_single
    ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)
  `);

  const prevMonth = startMonth === 1 ? 12 : startMonth - 1;
  const prevYear = startMonth === 1 ? startYear - 1 : startYear;

  INITIAL_RELEASES.forEach((rel, idx) => {
    const artistDef = SEED_ARTISTS[rel.artistIdx];
    const artistId = artistIds[rel.artistIdx];
    const compId = compIds[artistDef.competitorIndex!];
    const trackCount = rel.type === 'album' ? 10 : rel.type === 'ep' ? 5 : 1;
    const digitalSales = Math.round(rel.streams * 0.004);
    const totalRev = Math.round(rel.streams * 0.0038 + digitalSales * 1.1);
    const cert = rel.streams >= 25000000 ? 'Platina' : rel.streams >= 10000000 ? 'Ouro' : 'Nenhuma';
    const cover = COVER_POOL[idx % COVER_POOL.length];

    const resRel = insertRel.run(
      careerId,
      rel.title,
      rel.type,
      artistId,
      compId,
      cover,
      rel.genre,
      trackCount,
      prevYear,
      prevMonth,
      rel.quality,
      rel.hype,
      rel.streams,
      rel.monthly,
      digitalSales,
      totalRev,
      cert
    );
    const releaseId = Number(resRel.lastInsertRowid);

    for (let t = 1; t <= trackCount; t++) {
      const share = t === 1 ? 0.34 : (0.66 / Math.max(1, trackCount - 1));
      const tMonthly = Math.round(rel.monthly * share * (t === 1 ? 1.15 : 0.95));
      const tTotal = Math.round(rel.streams * share);
      const tSales = Math.round(tTotal * 0.0035);
      const tRev = Math.round(tTotal * 0.0038);
      const trackTitle = trackCount === 1 ? rel.title : t === 1 ? `${rel.title} (Lead Single)` : `${rel.title} — Faixa ${t}`;
      insertTrack.run(
        careerId,
        releaseId,
        t,
        trackTitle,
        180 + ((t * 17) % 65),
        Math.min(98, rel.quality + (t === 1 ? 4 : -((t * 3) % 9))),
        Math.min(95, artistDef.pop_overall - (t === 1 ? 0 : t * 2)),
        tMonthly,
        tTotal,
        tSales,
        tRev,
        t === 1 ? 1 : 0
      );
    }
  });

  // Seed initial rankings across 6 charts
  buildInitialRankings(careerId, startYear, startMonth);

  // Initial monthly stat snapshot
  db.prepare(`
    INSERT INTO monthly_stats (
      career_id, year, month, label_balance, label_equity, revenue, expenses, profit,
      total_streams, digital_sales, contracted_artists, releases_count, reputation
    ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 20)
  `).run(careerId, startYear, startMonth, labelBalance, labelBalance);

  // Initial News
  const insertNews = db.prepare(`
    INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)
  `);
  insertNews.run(
    careerId,
    startYear,
    startMonth,
    `${labelName} inaugura operações em ${labelCountry}`,
    `Uma nova gravadora entra oficialmente no mercado fonográfico com foco em desenvolvimento artístico, lançamentos estratégicos e expansão global.`,
    'Mercado',
    'positive'
  );
  insertNews.run(
    careerId,
    startYear,
    startMonth,
    `Apex Global Records lidera paradas com Aria Vance`,
    `O álbum "Velvet Horizon" segue dominando o Billboard 200 e atrai atenção da imprensa internacional.`,
    'Rankings',
    'neutral'
  );
}

export function buildInitialRankings(careerId: number, year: number, month: number): void {
  const tracks = db.prepare(`
    SELECT t.id, t.title, t.monthly_streams, t.quality_score, a.stage_name as artist_name, a.nationality,
           COALESCE(l.name, c.name, 'Independente') as label_name, r.genre
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE t.career_id = ? AND r.status = 'released'
    ORDER BY t.monthly_streams DESC
  `).all(careerId) as Array<{
    id: number; title: string; monthly_streams: number; quality_score: number;
    artist_name: string; nationality: string; label_name: string; genre: string;
  }>;

  const releases = db.prepare(`
    SELECT r.id, r.title, r.monthly_streams, r.total_streams, r.digital_sales,
           a.stage_name as artist_name, COALESCE(l.name, c.name, 'Independente') as label_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ? AND r.status = 'released' AND r.type != 'single'
    ORDER BY (r.monthly_streams + r.digital_sales * 150) DESC
  `).all(careerId) as Array<{
    id: number; title: string; monthly_streams: number; total_streams: number; digital_sales: number;
    artist_name: string; label_name: string;
  }>;

  const artists = db.prepare(`
    SELECT a.id, a.stage_name, a.popularity_overall, a.fan_engagement,
           COALESCE(l.name, c.name, 'Independente') as label_name
    FROM artists a
    LEFT JOIN labels l ON l.id = a.label_id
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
    ORDER BY (a.popularity_overall * 1000 + a.fan_engagement * 500) DESC
    LIMIT 20
  `).all(careerId) as Array<{
    id: number; stage_name: string; popularity_overall: number; fan_engagement: number; label_name: string;
  }>;

  const insertRank = db.prepare(`
    INSERT INTO rankings (
      career_id, chart_name, year, month, position, prev_position,
      entity_type, entity_id, entity_name, artist_name, label_name, score, streams_or_sales
    ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
  `);

  tracks.slice(0, 20).forEach((t, i) => {
    insertRank.run(careerId, 'Billboard Hot 100', year, month, i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, t.monthly_streams, t.monthly_streams);
    insertRank.run(careerId, 'Spotify Global', year, month, i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, t.monthly_streams, t.monthly_streams);
  });

  const brTracks = [...tracks].sort((a, b) => {
    const aBr = a.nationality === 'Brasil' ? 2.4 : 1;
    const bBr = b.nationality === 'Brasil' ? 2.4 : 1;
    return (b.monthly_streams * bBr) - (a.monthly_streams * aBr);
  });
  brTracks.slice(0, 20).forEach((t, i) => {
    const score = Math.round(t.monthly_streams * (t.nationality === 'Brasil' ? 1.8 : 0.7));
    insertRank.run(careerId, 'Spotify Brasil', year, month, i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, score, score);
    insertRank.run(careerId, 'Ranking Nacional', year, month, i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, score, score);
  });

  releases.slice(0, 20).forEach((r, i) => {
    const score = r.monthly_streams + r.digital_sales * 150;
    insertRank.run(careerId, 'Billboard 200', year, month, i + 1, 'release', r.id, r.title, r.artist_name, r.label_name, score, r.monthly_streams);
  });

  artists.slice(0, 20).forEach((a, i) => {
    const score = a.popularity_overall * 1000 + a.fan_engagement * 500;
    insertRank.run(careerId, 'Top Artistas', year, month, i + 1, 'artist', a.id, a.stage_name, a.stage_name, a.label_name, score, a.popularity_overall);
  });
}
