import { db, ensureRealCompetitorLabelsForCareer, safeJsonParse } from './db.ts';
import {
  matchRealLabelKeyFromRightsText,
  REAL_LABELS_CATALOG,
} from './realLabelsData.ts';
import { computeArtistPopularityProfile } from './valuation.ts';

export interface DiscoveredArtistCandidate {
  normalizedKey: string;
  stageName: string;
  nationalityHint: string;
  genres: string[];
  photoUrl: string;
  popularityScore: number;
  chartRank: number;
  artistType: 'Artista Solo' | 'Banda / Grupo';
  spotifyId?: string;
  spotifyUrl?: string;
  spotifyPop?: number;
  deezerId?: string;
  deezerUrl?: string;
  deezerFans?: number;
  itunesId?: string;
  itunesUrl?: string;
  rightsText?: string;
  sources: string[];
}

export interface CatalogSyncState {
  career_id: number;
  status: 'idle' | 'running' | 'completed' | 'paused' | 'error';
  total_target: number;
  processed_count: number;
  imported_count: number;
  updated_count: number;
  skipped_duplicates: number;
  error_count: number;
  current_offset: number;
  source_summary: string;
  spotify_configured: number;
  last_error: string;
  last_synced_at: string;
  catalog_total_artists?: number;
}

const MARKET_FEEDS: Array<{ cc: string; nat: string; weight: number }> = [
  { cc: 'us', nat: 'Estados Unidos', weight: 1.35 },
  { cc: 'br', nat: 'Brasil', weight: 1.32 },
  { cc: 'gb', nat: 'Reino Unido', weight: 1.22 },
  { cc: 'mx', nat: 'México', weight: 1.08 },
  { cc: 'es', nat: 'Espanha', weight: 1.05 },
  { cc: 'fr', nat: 'França', weight: 1.05 },
  { cc: 'de', nat: 'Alemanha', weight: 1.05 },
  { cc: 'kr', nat: 'Coreia do Sul', weight: 1.12 },
  { cc: 'jp', nat: 'Japão', weight: 1.08 },
  { cc: 'ca', nat: 'Canadá', weight: 1.1 },
  { cc: 'au', nat: 'Austrália', weight: 1.02 },
  { cc: 'ar', nat: 'Argentina', weight: 1.02 },
  { cc: 'co', nat: 'Colômbia', weight: 1.04 },
  { cc: 'pt', nat: 'Portugal', weight: 0.96 },
  { cc: 'it', nat: 'Itália', weight: 1.0 },
  { cc: 'ng', nat: 'Nigéria', weight: 1.0 },
  { cc: 'se', nat: 'Suécia', weight: 0.95 },
  { cc: 'nl', nat: 'Países Baixos', weight: 0.95 },
  { cc: 'za', nat: 'África do Sul', weight: 0.92 },
  { cc: 'in', nat: 'Índia', weight: 1.0 },
  { cc: 'id', nat: 'Indonésia', weight: 0.94 },
  { cc: 'ph', nat: 'Filipinas', weight: 0.92 },
  { cc: 'tr', nat: 'Turquia', weight: 0.92 },
  { cc: 'pl', nat: 'Polônia', weight: 0.9 },
  { cc: 'cl', nat: 'Chile', weight: 0.95 },
];

const NON_ARTIST_EXCLUSIONS = new Set([
  'various artists',
  'varios artistas',
  'vários artistas',
  'soundtrack',
  'original soundtrack',
  'cast',
  'disney',
  'kids bop',
  'kidz bop',
  'lullaby',
  'white noise',
  'sleep',
  'rain sounds',
]);

let cachedPool: {
  candidates: DiscoveredArtistCandidate[];
  sourcesUsed: string[];
  spotifyConfigured: boolean;
  fetchedAt: number;
} | null = null;

function sanitizeUrl(url?: string | null): string {
  if (!url) return '';
  try {
    const u = new URL(url.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

export function normalizeArtistKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCollaborativeArtistNames(rawName: string): string[] {
  const cleaned = rawName.trim();
  if (!cleaned) return [];
  // Do not split famous bands that legitimately contain "&" or "and"
  const keepWhole = [
    'henrique & juliano',
    'jorge & mateus',
    'matheus & kauan',
    'zé neto & cristiano',
    'ze neto & cristiano',
    'chitãozinho & xororó',
    'chitaozinho & xororo',
    'simone & simaria',
    'maiara & maraisa',
    'victor & leo',
    'florence + the machine',
    'florence and the machine',
    'simon & garfunkel',
    'hall & oates',
    'earth, wind & fire',
    'kool & the gang',
    'foster the people',
    'mumford & sons',
    'of monsters and men',
    'twenty one pilots',
    'the chainsmokers',
    'silk sonic',
    'brooks & dunn',
    'dan + shay',
    'chloe x halle',
  ];
  const lower = cleaned.toLowerCase();
  if (keepWhole.some((k) => lower === k)) {
    return [cleaned];
  }
  // Split explicit "feat." / "ft." / "with" / comma collaborations
  const primaryOnly = cleaned
    .split(/\s+(?:feat\.?|ft\.?|featuring|with|part\.?)\s+/i)[0]
    ?.trim();
  if (!primaryOnly) return [];
  if (primaryOnly.includes(',') && !primaryOnly.toLowerCase().includes('tyler, the creator') && !primaryOnly.toLowerCase().includes('earth, wind')) {
    return primaryOnly
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
  }
  return [primaryOnly];
}

function isRealArtistNameValid(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 75) return false;
  const key = normalizeArtistKey(trimmed);
  if (!key || key.length < 2) return false;
  if (NON_ARTIST_EXCLUSIONS.has(key)) return false;
  if (/^\d+$/.test(key)) return false;
  return true;
}

async function fetchJsonSafe<T>(url: string, init: RequestInit = {}, timeoutMs = 5500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getSpotifyToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function runPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

function normalizeGenreLabel(raw?: string | null): string {
  const g = (raw || '').trim();
  if (!g) return '';
  const low = g.toLowerCase();
  if (low === 'music' || low === 'música') return '';
  if (low.includes('hip-hop') || low.includes('hip hop') || low === 'rap') return 'Hip-Hop/Rap';
  if (low.includes('sertanejo') || low.includes('música brasileira') || low.includes('brazilian')) {
    if (low.includes('sertanejo')) return 'Sertanejo';
    return 'MPB';
  }
  if (low.includes('r&b') || low.includes('soul')) return 'R&B';
  if (low.includes('urbano latino') || low.includes('latin') || low.includes('reggaeton')) return 'Latin';
  if (low.includes('electronic') || low.includes('dance') || low.includes('house')) return 'Eletrônica';
  if (low.includes('alternative') || low.includes('indie')) return 'Indie';
  if (low.includes('k-pop')) return 'K-Pop';
  if (low.includes('rock') || low.includes('metal') || low.includes('punk')) return 'Rock';
  if (low.includes('country')) return 'Country';
  if (low.includes('jazz')) return 'Jazz';
  if (low.includes('pop')) return 'Pop';
  return g;
}

function cleanImprintFromRights(rightsText?: string): string {
  if (!rightsText) return '';
  return rightsText
    .replace(/℗/g, '')
    .replace(/©/g, '')
    .replace(/\b(19|20)\d{2}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

function detectIndependentRights(rightsText: string | undefined, artistName: string): boolean {
  if (!rightsText) return false;
  const low = rightsText.toLowerCase();
  if (
    /(distrokid|tunecore|cd baby|cdbaby|onerpm|amuse|unitedmasters|stem distro|symphonic|ditto music|self-released|independent)/i.test(
      low
    )
  ) {
    return true;
  }
  const cleanRights = normalizeArtistKey(cleanImprintFromRights(rightsText));
  const cleanArt = normalizeArtistKey(artistName);
  if (cleanRights && cleanArt && (cleanRights === cleanArt || cleanRights.startsWith(cleanArt))) {
    return true;
  }
  return false;
}

export async function fetchLiveTop1000CandidatesPool(forceRefresh = false): Promise<{
  candidates: DiscoveredArtistCandidate[];
  sourcesUsed: string[];
  spotifyConfigured: boolean;
}> {
  if (!forceRefresh && cachedPool && Date.now() - cachedPool.fetchedAt < 30 * 60 * 1000 && cachedPool.candidates.length >= 400) {
    return {
      candidates: cachedPool.candidates,
      sourcesUsed: cachedPool.sourcesUsed,
      spotifyConfigured: cachedPool.spotifyConfigured,
    };
  }

  const accMap = new Map<
    string,
    {
      stageName: string;
      score: number;
      genres: Set<string>;
      nationalityVotes: Map<string, number>;
      photoUrl: string;
      spotifyId?: string;
      spotifyUrl?: string;
      deezerId?: string;
      deezerUrl?: string;
      itunesId?: string;
      itunesUrl?: string;
      rightsText?: string;
      spotifyPop?: number;
      sources: Set<string>;
    }
  >();

  const sourcesUsed = new Set<string>();

  const upsert = (
    rawName: string,
    points: number,
    meta: {
      source: string;
      genre?: string;
      nat?: string;
      photoUrl?: string;
      spotifyId?: string;
      spotifyUrl?: string;
      deezerId?: string;
      deezerUrl?: string;
      itunesId?: string;
      itunesUrl?: string;
      rightsText?: string;
      spotifyPop?: number;
    }
  ) => {
    const names = splitCollaborativeArtistNames(rawName);
    for (const singleName of names) {
      if (!isRealArtistNameValid(singleName)) continue;
      const key = normalizeArtistKey(singleName);
      if (!key) continue;

      let cur = accMap.get(key);
      if (!cur) {
        cur = {
          stageName: singleName,
          score: 0,
          genres: new Set<string>(),
          nationalityVotes: new Map<string, number>(),
          photoUrl: '',
          sources: new Set<string>(),
        };
        accMap.set(key, cur);
      }

      cur.score += points;
      cur.sources.add(meta.source);
      const ng = normalizeGenreLabel(meta.genre);
      if (ng) cur.genres.add(ng);
      if (meta.nat) {
        cur.nationalityVotes.set(meta.nat, (cur.nationalityVotes.get(meta.nat) || 0) + points);
      }
      if (!cur.photoUrl && meta.photoUrl) cur.photoUrl = sanitizeUrl(meta.photoUrl);
      if (!cur.spotifyId && meta.spotifyId) {
        cur.spotifyId = meta.spotifyId;
        cur.spotifyUrl = meta.spotifyUrl;
      }
      if (!cur.deezerId && meta.deezerId) {
        cur.deezerId = meta.deezerId;
        cur.deezerUrl = meta.deezerUrl;
      }
      if (!cur.itunesId && meta.itunesId) {
        cur.itunesId = meta.itunesId;
        cur.itunesUrl = meta.itunesUrl;
      }
      if (meta.rightsText && (!cur.rightsText || matchRealLabelKeyFromRightsText(meta.rightsText))) {
        cur.rightsText = meta.rightsText;
      }
      if (meta.spotifyPop && (!cur.spotifyPop || meta.spotifyPop > cur.spotifyPop)) {
        cur.spotifyPop = meta.spotifyPop;
      }
    }
  };

  // 1. Optional Spotify Web API harvesting when client credentials exist
  const spToken = await getSpotifyToken();
  const spotifyConfigured = Boolean(spToken);
  if (spToken) {
    sourcesUsed.add('Spotify Web API');
    const spHeaders = { Authorization: `Bearer ${spToken}` };
    const queries = [
      'genre:pop',
      'genre:hip-hop',
      'genre:rock',
      'genre:latin',
      'genre:r-n-b',
      'genre:sertanejo',
      'genre:funk',
      'genre:electronic',
      'genre:indie',
      'genre:k-pop',
    ];
    await runPool(queries, 4, async (q) => {
      for (const offset of [0, 50]) {
        const data = await fetchJsonSafe<any>(
          `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=artist&limit=50&offset=${offset}`,
          { headers: spHeaders },
          5500
        );
        for (const a of data?.artists?.items || []) {
          if (!a?.id || !a?.name) continue;
          const pop = Number(a.popularity) || 50;
          upsert(a.name, pop * 2.4, {
            source: 'Spotify Web API',
            genre: Array.isArray(a.genres) ? a.genres[0] : '',
            photoUrl: a.images?.[0]?.url,
            spotifyId: String(a.id),
            spotifyUrl: sanitizeUrl(a.external_urls?.spotify),
            spotifyPop: pop,
          });
        }
      }
    });
  }

  // 2. Deezer Global Charts (Artists, Tracks, Albums)
  const [dzArtists, dzTracks, dzAlbums] = await Promise.all([
    fetchJsonSafe<any>('https://api.deezer.com/chart/0/artists?limit=100', {}, 6000),
    fetchJsonSafe<any>('https://api.deezer.com/chart/0/tracks?limit=100', {}, 6000),
    fetchJsonSafe<any>('https://api.deezer.com/chart/0/albums?limit=100', {}, 6000),
  ]);

  if (dzArtists?.data?.length || dzTracks?.data?.length || dzAlbums?.data?.length) {
    sourcesUsed.add('Deezer Global Charts');
  }

  (dzArtists?.data || []).forEach((a: any, idx: number) => {
    if (!a?.id || !a?.name) return;
    upsert(a.name, Math.max(40, 220 - idx * 1.4), {
      source: 'Deezer Global Charts',
      photoUrl: a.picture_xl || a.picture_big || a.picture_medium,
      deezerId: String(a.id),
      deezerUrl: sanitizeUrl(a.link),
    });
  });

  (dzTracks?.data || []).forEach((t: any, idx: number) => {
    if (!t?.artist?.id || !t?.artist?.name) return;
    upsert(t.artist.name, Math.max(25, 165 - idx * 1.1), {
      source: 'Deezer Global Charts',
      photoUrl: t.artist.picture_xl || t.artist.picture_big || t.artist.picture_medium,
      deezerId: String(t.artist.id),
      deezerUrl: sanitizeUrl(t.artist.link),
    });
  });

  (dzAlbums?.data || []).forEach((al: any, idx: number) => {
    if (!al?.artist?.id || !al?.artist?.name) return;
    upsert(al.artist.name, Math.max(20, 145 - idx), {
      source: 'Deezer Global Charts',
      photoUrl: al.artist.picture_xl || al.artist.picture_big || al.artist.picture_medium,
      deezerId: String(al.artist.id),
      deezerUrl: sanitizeUrl(al.artist.link),
    });
  });

  // 3. Apple Music / iTunes RSS Top Songs & Top Albums across 25 countries (high coverage + real rights.label)
  const feedJobs: Array<{ cc: string; nat: string; weight: number; kind: 'topsongs' | 'topalbums' }> = [];
  for (const m of MARKET_FEEDS) {
    feedJobs.push({ ...m, kind: 'topsongs' });
    feedJobs.push({ ...m, kind: 'topalbums' });
  }

  let itunesFeedSuccesses = 0;
  await runPool(feedJobs, 10, async (job) => {
    const data = await fetchJsonSafe<any>(
      `https://itunes.apple.com/${job.cc}/rss/${job.kind}/limit=100/json`,
      {},
      6000
    );
    const entries = data?.feed?.entry;
    if (!Array.isArray(entries) || entries.length === 0) return;
    itunesFeedSuccesses++;

    entries.forEach((entry: any, idx: number) => {
      const artistName = entry?.['im:artist']?.label;
      if (!artistName) return;
      const artistHref: string = entry?.['im:artist']?.attributes?.href || '';
      const idMatch = artistHref.match(/\/id(\d+)/);
      const itunesId = idMatch ? idMatch[1] : undefined;
      const genre = entry?.category?.attributes?.term || '';
      const rightsText: string = entry?.rights?.label || '';
      const rankScore = Math.max(8, (110 - idx) * job.weight * (job.kind === 'topsongs' ? 1.1 : 0.92));

      upsert(artistName, rankScore, {
        source: 'Apple Music RSS',
        genre,
        nat: job.nat,
        itunesId,
        itunesUrl: sanitizeUrl(artistHref),
        rightsText,
      });
    });
  });

  if (itunesFeedSuccesses > 0) {
    sourcesUsed.add('Apple Music Charts RSS');
  }

  // Build ranked candidate list sorted by global multi-market score
  const rawList = Array.from(accMap.entries())
    .map(([key, item]) => {
      // Pick strongest nationality vote only if it strongly dominates (e.g. local country hit) or fallback gracefully
      let bestNat = '';
      let bestVote = 0;
      let totalVote = 0;
      for (const [nat, v] of item.nationalityVotes.entries()) {
        totalVote += v;
        if (v > bestVote) {
          bestVote = v;
          bestNat = nat;
        }
      }
      // If artist charts evenly across 10+ countries, leave nationality blank until MusicBrainz/Wikipedia confirms,
      // unless one home market clearly leads (>28% of votes)
      const natHint = totalVote > 0 && bestVote / totalVote >= 0.28 ? bestNat : '';

      return {
        normalizedKey: key,
        stageName: item.stageName,
        nationalityHint: natHint,
        genres: Array.from(item.genres).slice(0, 4),
        photoUrl: item.photoUrl,
        rawScore: item.score,
        spotifyPop: item.spotifyPop,
        spotifyId: item.spotifyId,
        spotifyUrl: item.spotifyUrl,
        deezerId: item.deezerId,
        deezerUrl: item.deezerUrl,
        itunesId: item.itunesId,
        itunesUrl: item.itunesUrl,
        rightsText: item.rightsText,
        sources: Array.from(item.sources),
      };
    })
    .sort((a, b) => b.rawScore - a.rawScore)
    .slice(0, 1250);

  const candidates: DiscoveredArtistCandidate[] = rawList.map((item, idx) => {
    const rank = idx + 1;
    // Calibrate realistic popularity 28..99 across ranks 1..1000 so tiers spread from Global Icons down to Emerging Indies
    const rankPop = Math.max(28, Math.min(99, Math.round(98 - Math.pow(idx / 1150, 0.78) * 68)));
    const pop = item.spotifyPop ? Math.max(26, Math.min(99, item.spotifyPop)) : rankPop;
    const isBandHint = /\b(band|brothers|collective|orchestra|ensemble|quartet|boys|girls|mafia|clan|pakt|group|crew)\b/i.test(
      item.stageName
    ) || item.stageName.includes('&');

    return {
      normalizedKey: item.normalizedKey,
      stageName: item.stageName,
      nationalityHint: item.nationalityHint,
      genres: item.genres.length > 0 ? item.genres : ['Pop'],
      photoUrl: item.photoUrl,
      popularityScore: pop,
      chartRank: rank,
      artistType: isBandHint ? 'Banda / Grupo' : 'Artista Solo',
      spotifyId: item.spotifyId,
      spotifyUrl: item.spotifyUrl,
      spotifyPop: item.spotifyPop,
      deezerId: item.deezerId,
      deezerUrl: item.deezerUrl,
      itunesId: item.itunesId,
      itunesUrl: item.itunesUrl,
      rightsText: item.rightsText,
      sources: item.sources,
    };
  });

  const result = {
    candidates,
    sourcesUsed: Array.from(sourcesUsed),
    spotifyConfigured,
  };

  if (candidates.length > 0) {
    cachedPool = {
      ...result,
      fetchedAt: Date.now(),
    };
  }

  return result;
}

export function getCatalogSyncState(careerId: number): CatalogSyncState {
  const row = db.prepare('SELECT * FROM catalog_sync_state WHERE career_id = ?').get(careerId) as CatalogSyncState | undefined;
  const totalRow = db.prepare('SELECT COUNT(*) as cnt FROM artists WHERE career_id = ?').get(careerId) as { cnt: number };
  const spotifyConfigured = Boolean(process.env.SPOTIFY_CLIENT_ID?.trim() && process.env.SPOTIFY_CLIENT_SECRET?.trim()) ? 1 : 0;

  if (!row) {
    const initial: CatalogSyncState = {
      career_id: careerId,
      status: 'idle',
      total_target: 1000,
      processed_count: 0,
      imported_count: 0,
      updated_count: 0,
      skipped_duplicates: 0,
      error_count: 0,
      current_offset: 0,
      source_summary: spotifyConfigured ? 'Spotify Web API · Deezer Charts · Apple Music RSS' : 'Deezer Global Charts · Apple Music Charts RSS',
      spotify_configured: spotifyConfigured,
      last_error: '',
      last_synced_at: '',
      catalog_total_artists: totalRow.cnt,
    };
    db.prepare(`
      INSERT OR IGNORE INTO catalog_sync_state (
        career_id, status, total_target, processed_count, imported_count, updated_count,
        skipped_duplicates, error_count, current_offset, source_summary, spotify_configured
      ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, 0, ?, ?)
    `).run(careerId, initial.status, initial.total_target, initial.source_summary, spotifyConfigured);
    return initial;
  }

  return {
    ...row,
    spotify_configured: spotifyConfigured,
    catalog_total_artists: totalRow.cnt,
  };
}

export async function syncTop1000Batch(
  careerId: number,
  options: { batchSize?: number; targetTotal?: number; reset?: boolean } = {}
): Promise<CatalogSyncState> {
  const career = db.prepare('SELECT id, current_year, current_month FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) throw new Error('Carreira não encontrada.');

  const batchSize = Math.max(20, Math.min(250, Number(options.batchSize) || 100));
  const targetTotal = Math.max(100, Math.min(1000, Number(options.targetTotal) || 1000));

  let state = getCatalogSyncState(careerId);
  if (options.reset) {
    db.prepare(`
      UPDATE catalog_sync_state
      SET status = 'running', total_target = ?, processed_count = 0, imported_count = 0,
          updated_count = 0, skipped_duplicates = 0, error_count = 0, current_offset = 0, last_error = ''
      WHERE career_id = ?
    `).run(targetTotal, careerId);
    state = getCatalogSyncState(careerId);
  } else {
    db.prepare(`UPDATE catalog_sync_state SET status = 'running', total_target = ?, last_error = '' WHERE career_id = ?`)
      .run(targetTotal, careerId);
  }

  try {
    const pool = await fetchLiveTop1000CandidatesPool(Boolean(options.reset));
    const sliceStart = state.current_offset || 0;
    const maxCandidates = Math.min(targetTotal, pool.candidates.length);
    const batch = pool.candidates.slice(sliceStart, Math.min(maxCandidates, sliceStart + batchSize));

    if (batch.length === 0) {
      db.prepare(`
        UPDATE catalog_sync_state
        SET status = 'completed', current_offset = ?, source_summary = ?, spotify_configured = ?, last_synced_at = datetime('now')
        WHERE career_id = ?
      `).run(sliceStart, pool.sourcesUsed.join(' · '), pool.spotifyConfigured ? 1 : 0, careerId);
      return getCatalogSyncState(careerId);
    }

    // Enrich missing artist photos & Deezer IDs in parallel for this batch (fast lightweight endpoint)
    await runPool(batch, 12, async (cand) => {
      if (cand.photoUrl && cand.deezerId) return;
      const dz = await fetchJsonSafe<any>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(cand.stageName)}&limit=2`,
        {},
        2800
      );
      const hit =
        (dz?.data || []).find((d: any) => normalizeArtistKey(d.name || '') === cand.normalizedKey) ||
        dz?.data?.[0];
      if (hit?.id) {
        if (!cand.deezerId) {
          cand.deezerId = String(hit.id);
          cand.deezerUrl = sanitizeUrl(hit.link);
          cand.sources.push('Deezer API');
        }
        if (!cand.photoUrl) {
          cand.photoUrl = sanitizeUrl(hit.picture_xl || hit.picture_big || hit.picture_medium);
        }
        const fans = Number(hit.nb_fan) || 0;
        if (fans > 0) {
          cand.deezerFans = fans;
          if (!cand.spotifyId) {
            const fanPop = fans > 8000000 ? 94 : fans > 2500000 ? 87 : fans > 750000 ? 77 : fans > 200000 ? 66 : fans > 40000 ? 54 : 38;
            cand.popularityScore = Math.max(cand.popularityScore, fanPop);
          }
        }
      }
    });

    const labelKeyToId = ensureRealCompetitorLabelsForCareer(careerId);
    const labelMetaByKey = new Map(REAL_LABELS_CATALOG.map((l) => [l.key, l]));

    // Load existing artists & external IDs for strict zero-duplicate lookup
    const existingArtists = db
      .prepare('SELECT id, stage_name, photo_url, nationality, chart_rank, popularity_overall, competitor_label_id, label_id, contract_status_type, current_imprint, label_history_json FROM artists WHERE career_id = ?')
      .all(careerId) as any[];
    const byNormName = new Map<string, any>();
    for (const a of existingArtists) {
      byNormName.set(normalizeArtistKey(a.stage_name), a);
    }

    const existingExtRows = db
      .prepare('SELECT artist_id, provider, external_id FROM artist_external_ids WHERE career_id = ?')
      .all(careerId) as Array<{ artist_id: number; provider: string; external_id: string }>;
    const byExtKey = new Map<string, number>();
    for (const e of existingExtRows) {
      byExtKey.set(`${e.provider}:${e.external_id}`, e.artist_id);
    }

    const insertArtist = db.prepare(`
      INSERT INTO artists (
        career_id, stage_name, real_name, photo_url, nationality, genres_json,
        popularity_overall, popularity_global, popularity_national, popularity_international,
        popularity_regional, popularity_recent, popularity_historical,
        talent, potential, reputation, fan_engagement,
        public_recognition, commercial_relevance, catalog_strength,
        trend_score, trend_reason, market_tier, market_value,
        career_earnings, career_history_json, label_id, competitor_label_id, status, is_custom,
        bio, artist_type, discography_synced_at, source_attribution, estimated_data_notes, is_real,
        cultural_relevance, commercial_potential,
        contract_status_type, current_imprint, contract_months_remaining, switch_interest,
        negotiation_status, chart_rank, source_updated_at, label_history_json
      ) VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?, ?, 0, '', ?, '', ?, ?, 1, ?, ?, ?, ?, ?, ?, 'idle', ?, datetime('now'), ?)
    `);

    const insExt = db.prepare(`
      INSERT OR IGNORE INTO artist_external_ids (career_id, artist_id, provider, external_id, external_url)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insGenre = db.prepare(`
      INSERT OR IGNORE INTO artist_genres (career_id, artist_id, genre)
      VALUES (?, ?, ?)
    `);

    const insCareerStats = db.prepare(`
      INSERT OR IGNORE INTO artist_career_stats (
        career_id, artist_id, total_simulated_streams, total_simulated_sales, total_simulated_revenue,
        peak_chart_position, awards_count, popularity_history_json, updated_year, updated_month
      ) VALUES (?, ?, 0, 0, 0, ?, 0, ?, ?, ?)
    `);

    let imported = 0;
    let updated = 0;
    let skipped = 0;
    let errors = 0;

    db.exec('BEGIN TRANSACTION;');
    try {
      for (const cand of batch) {
        try {
          let existingArtistId: number | undefined;
          if (cand.spotifyId) existingArtistId = byExtKey.get(`spotify:${cand.spotifyId}`);
          if (!existingArtistId && cand.deezerId) existingArtistId = byExtKey.get(`deezer:${cand.deezerId}`);
          if (!existingArtistId && cand.itunesId) existingArtistId = byExtKey.get(`itunes:${cand.itunesId}`);
          if (!existingArtistId) {
            const byName = byNormName.get(cand.normalizedKey);
            if (byName) existingArtistId = byName.id;
          }

          const rightsText = cand.rightsText || '';
          const matchedLabelKey = matchRealLabelKeyFromRightsText(rightsText);
          const matchedCompId = matchedLabelKey ? (labelKeyToId.get(matchedLabelKey) || null) : null;
          const matchedLabelMeta = matchedLabelKey ? labelMetaByKey.get(matchedLabelKey) : undefined;
          const isIndependent = !matchedCompId && detectIndependentRights(rightsText, cand.stageName);

          const contractStatusType = matchedCompId
            ? (matchedLabelMeta?.label_type === 'subsidiary' ? 'subsidiary' : 'signed')
            : isIndependent
              ? 'independent'
              : 'unknown';

          const imprintClean = matchedCompId ? cleanImprintFromRights(rightsText) : '';
          const sourceAttr = Array.from(new Set(cand.sources)).join(' · ');

          if (existingArtistId) {
            const existingRow = existingArtists.find((r) => r.id === existingArtistId);
            if (existingRow) {
              const nextPhoto = existingRow.photo_url || cand.photoUrl || '';
              const nextNat = existingRow.nationality || cand.nationalityHint || '';
              const nextRank = cand.chartRank;
              const nextPop = Math.max(existingRow.popularity_overall || 40, cand.popularityScore);
              // Update verified label affiliation ONLY if artist currently has no label and is not signed to player
              const shouldSetComp =
                !existingRow.label_id &&
                !existingRow.competitor_label_id &&
                matchedCompId &&
                (existingRow.contract_status_type === 'unknown' || !existingRow.contract_status_type);

              if (shouldSetComp && matchedCompId && matchedLabelMeta) {
                const hist = safeJsonParse<any[]>(existingRow.label_history_json, []);
                if (!hist.some((h) => h.label_name === matchedLabelMeta.name)) {
                  hist.unshift({
                    label_name: matchedLabelMeta.name,
                    imprint: imprintClean,
                    period: 'Catálogo Atual',
                    contract_type: contractStatusType,
                    note: 'Vínculo identificado via direitos fonográficos oficiais.',
                  });
                }
                db.prepare(`
                  UPDATE artists
                  SET photo_url = ?, nationality = ?, chart_rank = ?, popularity_overall = ?,
                      competitor_label_id = ?, status = 'signed_competitor', contract_status_type = ?,
                      current_imprint = ?, contract_months_remaining = ?, switch_interest = ?,
                      source_attribution = ?, source_updated_at = datetime('now'), label_history_json = ?
                  WHERE id = ?
                `).run(
                  nextPhoto,
                  nextNat,
                  nextRank,
                  nextPop,
                  matchedCompId,
                  contractStatusType,
                  imprintClean || matchedLabelMeta.name,
                  14 + (existingArtistId % 20),
                  28 + (existingArtistId % 22),
                  sourceAttr,
                  JSON.stringify(hist),
                  existingArtistId
                );
              } else {
                db.prepare(`
                  UPDATE artists
                  SET photo_url = CASE WHEN photo_url = '' THEN ? ELSE photo_url END,
                      nationality = CASE WHEN nationality = '' THEN ? ELSE nationality END,
                      chart_rank = COALESCE(chart_rank, ?),
                      source_updated_at = datetime('now')
                  WHERE id = ?
                `).run(nextPhoto, nextNat, nextRank, existingArtistId);
              }
              updated++;
            } else {
              skipped++;
            }

            if (cand.spotifyId) insExt.run(careerId, existingArtistId, 'spotify', cand.spotifyId, cand.spotifyUrl || '');
            if (cand.deezerId) insExt.run(careerId, existingArtistId, 'deezer', cand.deezerId, cand.deezerUrl || '');
            if (cand.itunesId) insExt.run(careerId, existingArtistId, 'itunes', cand.itunesId, cand.itunesUrl || '');
            for (const g of cand.genres) insGenre.run(careerId, existingArtistId, g);
            continue;
          }

          // Insert new verified real artist using multi-indicator popularity + USD valuation engine
          const tal = Math.max(54, Math.min(96, Math.round(54 + cand.popularityScore * 0.38)));
          const pot = Math.max(tal, Math.min(98, tal + 5));
          const rep = Math.max(42, Math.min(96, Math.round((cand.popularityScore + tal) / 2)));

          const profile = computeArtistPopularityProfile({
            stageName: cand.stageName,
            nationality: cand.nationalityHint || '',
            genres: cand.genres,
            chartRank: cand.chartRank,
            deezerFans: cand.deezerFans || null,
            spotifyPopularity: cand.spotifyPop || cand.popularityScore,
            talent: tal,
            potential: pot,
            reputation: rep,
            hasRealLabel: Boolean(matchedCompId),
            labelSizeTier: matchedLabelMeta?.size_tier || 1,
            sourcesCount: cand.sources.length,
          });

          const artistStatus = matchedCompId ? 'signed_competitor' : 'free_agent';
          const monthsRem = matchedCompId ? 8 + (cand.chartRank % 26) : 0;
          const switchInterest = matchedCompId
            ? (monthsRem <= 10 ? 58 : 22 + (cand.chartRank % 28))
            : isIndependent
              ? 64
              : 55;

          const labelHistory = matchedLabelMeta
            ? [
                {
                  label_name: matchedLabelMeta.name,
                  imprint: imprintClean || matchedLabelMeta.name,
                  period: 'Atual',
                  contract_type: contractStatusType,
                  note: 'Vínculo identificado nos créditos fonográficos dos lançamentos.',
                },
              ]
            : isIndependent
              ? [
                  {
                    label_name: 'Independente / Autônomo',
                    imprint: cleanImprintFromRights(cand.rightsText),
                    period: 'Atual',
                    contract_type: 'independent',
                    note: 'Lançamento via distribuição independente.',
                  },
                ]
              : [];

          const res = insertArtist.run(
            careerId,
            cand.stageName,
            cand.photoUrl || '',
            cand.nationalityHint || '',
            JSON.stringify(cand.genres),
            profile.popularity_overall,
            profile.popularity_global,
            profile.popularity_national,
            profile.popularity_international,
            profile.popularity_regional,
            profile.popularity_recent,
            profile.popularity_historical,
            tal,
            pot,
            rep,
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
                event: `Catalogado no Top 1000 global (#${cand.chartRank}) via ${sourceAttr}`,
              },
            ]),
            matchedCompId,
            artistStatus,
            cand.artistType,
            sourceAttr,
            profile.estimated_data_notes,
            profile.cultural_relevance,
            profile.commercial_relevance,
            contractStatusType,
            imprintClean || (matchedLabelMeta ? matchedLabelMeta.name : ''),
            monthsRem,
            switchInterest,
            cand.chartRank,
            JSON.stringify(labelHistory)
          );

          const newId = Number(res.lastInsertRowid);
          byNormName.set(cand.normalizedKey, { id: newId, stage_name: cand.stageName });

          if (cand.spotifyId) {
            insExt.run(careerId, newId, 'spotify', cand.spotifyId, cand.spotifyUrl || '');
            byExtKey.set(`spotify:${cand.spotifyId}`, newId);
          }
          if (cand.deezerId) {
            insExt.run(careerId, newId, 'deezer', cand.deezerId, cand.deezerUrl || '');
            byExtKey.set(`deezer:${cand.deezerId}`, newId);
          }
          if (cand.itunesId) {
            insExt.run(careerId, newId, 'itunes', cand.itunesId, cand.itunesUrl || '');
            byExtKey.set(`itunes:${cand.itunesId}`, newId);
          }
          for (const g of cand.genres) {
            insGenre.run(careerId, newId, g);
          }

          insCareerStats.run(
            careerId,
            newId,
            cand.chartRank,
            JSON.stringify([{ year: career.current_year, month: career.current_month, popularity: profile.popularity_overall, trend: profile.trend_score }]),
            career.current_year,
            career.current_month
          );

          imported++;
        } catch {
          errors++;
        }
      }
      db.exec('COMMIT;');
    } catch (txErr) {
      db.exec('ROLLBACK;');
      throw txErr;
    }

    const nextOffset = sliceStart + batch.length;
    const isCompleted = nextOffset >= maxCandidates;

    db.prepare(`
      UPDATE catalog_sync_state
      SET status = ?,
          processed_count = processed_count + ?,
          imported_count = imported_count + ?,
          updated_count = updated_count + ?,
          skipped_duplicates = skipped_duplicates + ?,
          error_count = error_count + ?,
          current_offset = ?,
          source_summary = ?,
          spotify_configured = ?,
          last_synced_at = datetime('now')
      WHERE career_id = ?
    `).run(
      isCompleted ? 'completed' : 'paused',
      batch.length,
      imported,
      updated,
      skipped,
      errors,
      nextOffset,
      pool.sourcesUsed.join(' · '),
      pool.spotifyConfigured ? 1 : 0,
      careerId
    );

    return getCatalogSyncState(careerId);
  } catch (err: any) {
    db.prepare(`UPDATE catalog_sync_state SET status = 'error', last_error = ? WHERE career_id = ?`)
      .run(err?.message || 'Falha ao sincronizar catálogo Top 1000', careerId);
    throw err;
  }
}
