import { db } from './db.ts';
import type { RealArtistSearchResult } from '../src/types.ts';

const MB_USER_AGENT = 'MusicEmpireSimulator/2.0 (https://musicempire.app)';

let lastMbRequestAt = 0;
let mbQueue: Promise<void> = Promise.resolve();

function sanitizeHttpUrl(url: string | null | undefined): string {
  if (!url) return '';
  try {
    const u = new URL(url.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

function normalizeName(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout<T>(url: string, init: RequestInit = {}, timeoutMs = 5000): Promise<T | null> {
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

async function fetchMusicBrainzJson<T>(url: string, timeoutMs = 3500): Promise<T | null> {
  const run = async () => {
    const wait = Math.max(0, 1050 - (Date.now() - lastMbRequestAt));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastMbRequestAt = Date.now();
    return fetchJsonWithTimeout<T>(
      url,
      { headers: { 'User-Agent': MB_USER_AGENT, Accept: 'application/json' } },
      timeoutMs
    );
  };
  const next = mbQueue.then(run, run);
  mbQueue = next.then(() => undefined, () => undefined);
  return next;
}

// Spotify Client Credentials token cache (reads server-side env vars only)
let spotifyTokenCache: { token: string; expiresAt: number } | null = null;

async function getSpotifyAccessToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  if (spotifyTokenCache && Date.now() < spotifyTokenCache.expiresAt - 15000) {
    return spotifyTokenCache.token;
  }

  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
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
    const data = (await res.json()) as { access_token: string; expires_in: number };
    spotifyTokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return spotifyTokenCache.token;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSpotifyJson<T>(endpoint: string): Promise<T | null> {
  const token = await getSpotifyAccessToken();
  if (!token) return null;
  return fetchJsonWithTimeout<T>(
    `https://api.spotify.com/v1${endpoint}`,
    { headers: { Authorization: `Bearer ${token}` } },
    5000
  );
}

const COUNTRY_NAME_PT: Record<string, string> = {
  BR: 'Brasil',
  US: 'Estados Unidos',
  GB: 'Reino Unido',
  UK: 'Reino Unido',
  CA: 'Canadá',
  FR: 'França',
  ES: 'Espanha',
  JP: 'Japão',
  KR: 'Coreia do Sul',
  DE: 'Alemanha',
  IT: 'Itália',
  PR: 'Porto Rico',
  CO: 'Colômbia',
  AR: 'Argentina',
  MX: 'México',
  PT: 'Portugal',
  AU: 'Austrália',
  SE: 'Suécia',
  IE: 'Irlanda',
  NG: 'Nigéria',
  JM: 'Jamaica',
  BB: 'Barbados',
};

function mapCountryCode(code?: string | null, areaName?: string | null): string {
  if (code && COUNTRY_NAME_PT[code.toUpperCase()]) return COUNTRY_NAME_PT[code.toUpperCase()];
  if (areaName) {
    if (areaName === 'Brazil') return 'Brasil';
    if (areaName === 'United States') return 'Estados Unidos';
    if (areaName === 'United Kingdom') return 'Reino Unido';
    if (areaName === 'Canada') return 'Canadá';
    if (areaName === 'Spain') return 'Espanha';
    if (areaName === 'Colombia') return 'Colômbia';
    if (areaName === 'France') return 'França';
    if (areaName === 'Japan') return 'Japão';
    if (areaName === 'South Korea') return 'Coreia do Sul';
    return areaName;
  }
  return '';
}

function inferNationalityFromWikiText(text: string): string {
  const t = text.toLowerCase();
  if (/(brasileir[oa]|brazilian)/.test(t)) return 'Brasil';
  if (/(norte-american[oa]|estadunidense|american)/.test(t)) return 'Estados Unidos';
  if (/(britânic[oa]|ingles[ae]|british|english)/.test(t)) return 'Reino Unido';
  if (/(canadense|canadian)/.test(t)) return 'Canadá';
  if (/(porto-riquenh[oa]|puerto rican)/.test(t)) return 'Porto Rico';
  if (/(colombian[oa])/.test(t)) return 'Colômbia';
  if (/(espanhol[a]?|spanish)/.test(t)) return 'Espanha';
  if (/(frances[ae]|french)/.test(t)) return 'França';
  if (/(argentin[oa])/.test(t)) return 'Argentina';
  if (/(mexican[oa])/.test(t)) return 'México';
  if (/(sul-corean[oa]|south korean)/.test(t)) return 'Coreia do Sul';
  if (/(japones[ae]|japanese)/.test(t)) return 'Japão';
  if (/(barbadian[oa]|barbadense)/.test(t)) return 'Barbados';
  if (/(australian[oa])/.test(t)) return 'Austrália';
  return '';
}

async function fetchWikipediaSummary(name: string): Promise<{ description: string; extract: string; nationality: string }> {
  const slug = encodeURIComponent(name.trim().replace(/\s+/g, '_'));
  let wp = await fetchJsonWithTimeout<any>(`https://pt.wikipedia.org/api/rest_v1/page/summary/${slug}`, {}, 2500);
  if (!wp || wp.type === 'disambiguation' || !wp.extract) {
    wp = await fetchJsonWithTimeout<any>(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {}, 2500);
  }
  if (!wp || wp.type === 'disambiguation') {
    return { description: '', extract: '', nationality: '' };
  }
  const desc = typeof wp.description === 'string' ? wp.description : '';
  const extract = typeof wp.extract === 'string' ? wp.extract.slice(0, 320) : '';
  const nat = inferNationalityFromWikiText(`${desc} ${extract}`);
  return { description: desc || extract.split('.')[0] || '', extract, nationality: nat };
}

function classifyReleaseType(title: string, rawType: string, trackCount: number, isAppearsOn = false): string {
  if (isAppearsOn) return 'appears_on';
  const lower = title.toLowerCase();
  const rt = (rawType || '').toLowerCase();
  if (/(ao vivo|live at|live in|\(live\)|unplugged|mtv acoustic|tour live)/.test(lower) || rt === 'live') {
    return 'live';
  }
  if (/(greatest hits|best of|compilation|antologia|essenciais|collection|the singles)/.test(lower) || rt === 'compilation' || rt === 'compile') {
    return 'compilation';
  }
  if (/(deluxe|complete edition|expanded edition|platinum edition|collector|anniversary edition)/.test(lower) && rt !== 'single') {
    return 'deluxe';
  }
  if (rt === 'ep' || (trackCount >= 3 && trackCount <= 6 && /\bep\b/i.test(title))) return 'ep';
  if (rt === 'single' || trackCount <= 2) return 'single';
  if (rt === 'album') return 'album';
  return 'other';
}

export async function searchRealArtists(query: string): Promise<RealArtistSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const encoded = encodeURIComponent(q);

  const [spotifyData, deezerData, itunesData, mbData] = await Promise.all([
    fetchSpotifyJson<any>(`/search?q=${encoded}&type=artist&limit=8`),
    fetchJsonWithTimeout<any>(`https://api.deezer.com/search/artist?q=${encoded}&limit=10`, {}, 4500),
    fetchJsonWithTimeout<any>(`https://itunes.apple.com/search?term=${encoded}&entity=musicArtist&limit=8`, {}, 4500),
    fetchMusicBrainzJson<any>(`https://musicbrainz.org/ws/2/artist/?query=artist:${encoded}&fmt=json&limit=8`, 3200),
  ]);

  const merged = new Map<string, RealArtistSearchResult>();

  const upsertCandidate = (
    name: string,
    source: string,
    extId: { provider: string; external_id: string; external_url: string },
    patch: Partial<RealArtistSearchResult>
  ) => {
    const key = normalizeName(name);
    if (!key) return;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, {
        key,
        stage_name: name,
        real_name: patch.real_name || '',
        photo_url: patch.photo_url || '',
        nationality: patch.nationality || '',
        genres: patch.genres || [],
        description: patch.description || '',
        artist_type: patch.artist_type || 'Artista',
        popularity_hint: patch.popularity_hint || 45,
        sources: [source],
        external_ids: [extId],
      });
    } else {
      if (!existing.sources.includes(source)) existing.sources.push(source);
      if (!existing.external_ids.some((e) => e.provider === extId.provider)) {
        existing.external_ids.push(extId);
      }
      if (!existing.photo_url && patch.photo_url) existing.photo_url = patch.photo_url;
      if (!existing.real_name && patch.real_name) existing.real_name = patch.real_name;
      if (!existing.nationality && patch.nationality) existing.nationality = patch.nationality;
      if (!existing.description && patch.description) existing.description = patch.description;
      if (patch.artist_type && existing.artist_type === 'Artista') existing.artist_type = patch.artist_type;
      if (patch.genres && patch.genres.length > 0) {
        const set = new Set([...existing.genres, ...patch.genres]);
        existing.genres = Array.from(set).slice(0, 4);
      }
      if (patch.popularity_hint && patch.popularity_hint > existing.popularity_hint) {
        existing.popularity_hint = patch.popularity_hint;
      }
    }
  };

  // 1. Spotify results (if configured)
  if (spotifyData?.artists?.items) {
    for (const a of spotifyData.artists.items) {
      if (!a?.id || !a?.name) continue;
      upsertCandidate(
        a.name,
        'Spotify',
        {
          provider: 'spotify',
          external_id: String(a.id),
          external_url: sanitizeHttpUrl(a.external_urls?.spotify),
        },
        {
          photo_url: sanitizeHttpUrl(a.images?.[0]?.url),
          genres: Array.isArray(a.genres) ? a.genres.slice(0, 4) : [],
          popularity_hint: Math.max(25, Math.min(98, Number(a.popularity) || 50)),
        }
      );
    }
  }

  // 2. Deezer results
  if (deezerData?.data) {
    for (const a of deezerData.data) {
      if (!a?.id || !a?.name) continue;
      const fans = Number(a.nb_fan) || 0;
      const pop = fans > 5000000 ? 92 : fans > 1000000 ? 84 : fans > 250000 ? 72 : fans > 50000 ? 58 : fans > 5000 ? 45 : 32;
      upsertCandidate(
        a.name,
        'Deezer',
        {
          provider: 'deezer',
          external_id: String(a.id),
          external_url: sanitizeHttpUrl(a.link),
        },
        {
          photo_url: sanitizeHttpUrl(a.picture_xl || a.picture_big || a.picture_medium),
          popularity_hint: pop,
        }
      );
    }
  }

  // 3. MusicBrainz results
  if (mbData?.artists) {
    for (const a of mbData.artists) {
      if (!a?.id || !a?.name) continue;
      const nat = mapCountryCode(a.country, a.area?.name);
      const genres = Array.isArray(a.tags)
        ? a.tags
            .sort((x: any, y: any) => (y.count || 0) - (x.count || 0))
            .slice(0, 3)
            .map((t: any) => t.name)
        : [];
      const typeLabel = a.type === 'Group' ? 'Banda / Grupo' : a.type === 'Person' ? 'Artista Solo' : 'Artista';
      upsertCandidate(
        a.name,
        'MusicBrainz',
        {
          provider: 'musicbrainz',
          external_id: String(a.id),
          external_url: `https://musicbrainz.org/artist/${a.id}`,
        },
        {
          nationality: nat,
          genres,
          description: typeof a.disambiguation === 'string' ? a.disambiguation : '',
          artist_type: typeLabel,
        }
      );
    }
  }

  // 4. iTunes results
  if (itunesData?.results) {
    for (const a of itunesData.results) {
      if (!a?.artistId || !a?.artistName) continue;
      upsertCandidate(
        a.artistName,
        'Apple Music',
        {
          provider: 'itunes',
          external_id: String(a.artistId),
          external_url: sanitizeHttpUrl(a.artistLinkUrl),
        },
        {
          genres: a.primaryGenreName ? [a.primaryGenreName] : [],
        }
      );
    }
  }

  // Sort candidates by exact match / popularity
  const normQ = normalizeName(q);
  const candidates = Array.from(merged.values())
    .sort((a, b) => {
      const aExact = a.key === normQ ? 1 : 0;
      const bExact = b.key === normQ ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      const aStarts = a.key.startsWith(normQ) ? 1 : 0;
      const bStarts = b.key.startsWith(normQ) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return b.popularity_hint - a.popularity_hint;
    })
    .slice(0, 10);

  // Quick real Wikipedia summary & genre enrichment for top 5 candidates
  await Promise.all(
    candidates.slice(0, 5).map(async (cand) => {
      const needsDesc = !cand.description || !cand.nationality;
      const tasks: Promise<void>[] = [];

      if (needsDesc) {
        tasks.push(
          fetchWikipediaSummary(cand.stage_name).then((wp) => {
            if (!cand.description && wp.description) cand.description = wp.description;
            if (!cand.nationality && wp.nationality) cand.nationality = wp.nationality;
          })
        );
      }

      const dzId = cand.external_ids.find((e) => e.provider === 'deezer')?.external_id;
      if (dzId && cand.genres.length === 0) {
        tasks.push(
          fetchJsonWithTimeout<any>(`https://api.deezer.com/artist/${dzId}/albums?limit=1`, {}, 2500).then(async (albs) => {
            if (albs?.data?.[0]?.id) {
              const albDetail = await fetchJsonWithTimeout<any>(`https://api.deezer.com/album/${albs.data[0].id}`, {}, 2500);
              const gNames = albDetail?.genres?.data?.map((g: any) => g.name).filter(Boolean);
              if (Array.isArray(gNames) && gNames.length > 0) {
                cand.genres = gNames.slice(0, 3);
              }
            }
          })
        );
      }

      await Promise.all(tasks);
    })
  );

  return candidates;
}

export interface FetchedTrackInput {
  disc_number: number;
  track_number: number;
  title: string;
  duration_sec: number | null;
  external_id: string;
  external_url: string;
  artists: Array<{ artist_name: string; role: 'main' | 'featured'; external_id?: string }>;
  producers: Array<{ producer_name: string; role: string }>;
}

export interface FetchedReleaseInput {
  title: string;
  release_type: string;
  release_date: string;
  cover_url: string;
  track_count: number;
  label_name: string;
  external_provider: string;
  external_id: string;
  external_url: string;
  musicbrainz_rg_id: string;
  tracks: FetchedTrackInput[];
}

export interface FetchedArtistDiscographyResult {
  stage_name: string;
  real_name: string;
  photo_url: string;
  nationality: string;
  genres: string[];
  bio: string;
  artist_type: string;
  popularity_hint: number;
  external_ids: Array<{ provider: string; external_id: string; external_url: string }>;
  releases: FetchedReleaseInput[];
  sources_used: string[];
}

async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function fetchRealArtistFullData(input: {
  stageName: string;
  externalIds?: Array<{ provider: string; external_id: string; external_url?: string }>;
  realName?: string;
  nationality?: string;
  photoUrl?: string;
  bio?: string;
}): Promise<FetchedArtistDiscographyResult> {
  const extMap = new Map<string, { provider: string; external_id: string; external_url: string }>();
  for (const e of input.externalIds || []) {
    if (e.provider && e.external_id) {
      extMap.set(e.provider, {
        provider: e.provider,
        external_id: e.external_id,
        external_url: e.external_url || '',
      });
    }
  }

  let stageName = input.stageName.trim();
  let realName = input.realName || '';
  let photoUrl = input.photoUrl || '';
  let nationality = input.nationality || '';
  let bio = input.bio || '';
  let artistType = 'Artista';
  let popularityHint = 50;
  const genreSet = new Set<string>();
  const sourcesUsed = new Set<string>();

  // Discover missing provider IDs by real search if needed
  const encoded = encodeURIComponent(stageName);
  const [dzSearch, itSearch, spSearch, wpInfo] = await Promise.all([
    !extMap.has('deezer')
      ? fetchJsonWithTimeout<any>(`https://api.deezer.com/search/artist?q=${encoded}&limit=3`, {}, 4500)
      : Promise.resolve(null),
    !extMap.has('itunes')
      ? fetchJsonWithTimeout<any>(`https://itunes.apple.com/search?term=${encoded}&entity=musicArtist&limit=3`, {}, 4500)
      : Promise.resolve(null),
    !extMap.has('spotify')
      ? fetchSpotifyJson<any>(`/search?q=${encoded}&type=artist&limit=3`)
      : Promise.resolve(null),
    fetchWikipediaSummary(stageName),
  ]);

  if (wpInfo.extract && !bio) bio = wpInfo.extract;
  if (wpInfo.nationality && !nationality) nationality = wpInfo.nationality;

  if (dzSearch?.data?.[0]) {
    const match = dzSearch.data.find((d: any) => normalizeName(d.name) === normalizeName(stageName)) || dzSearch.data[0];
    if (match?.id) {
      extMap.set('deezer', {
        provider: 'deezer',
        external_id: String(match.id),
        external_url: sanitizeHttpUrl(match.link),
      });
      if (!photoUrl) photoUrl = sanitizeHttpUrl(match.picture_xl || match.picture_big);
    }
  }

  if (itSearch?.results?.[0]) {
    const match =
      itSearch.results.find((d: any) => normalizeName(d.artistName) === normalizeName(stageName)) || itSearch.results[0];
    if (match?.artistId) {
      extMap.set('itunes', {
        provider: 'itunes',
        external_id: String(match.artistId),
        external_url: sanitizeHttpUrl(match.artistLinkUrl),
      });
      if (match.primaryGenreName) genreSet.add(match.primaryGenreName);
    }
  }

  if (spSearch?.artists?.items?.[0]) {
    const match =
      spSearch.artists.items.find((d: any) => normalizeName(d.name) === normalizeName(stageName)) ||
      spSearch.artists.items[0];
    if (match?.id) {
      extMap.set('spotify', {
        provider: 'spotify',
        external_id: String(match.id),
        external_url: sanitizeHttpUrl(match.external_urls?.spotify),
      });
      if (!photoUrl) photoUrl = sanitizeHttpUrl(match.images?.[0]?.url);
      if (Array.isArray(match.genres)) match.genres.forEach((g: string) => genreSet.add(g));
    }
  }

  const releasesByKey = new Map<string, FetchedReleaseInput>();

  const registerRelease = (rel: FetchedReleaseInput) => {
    const year = (rel.release_date || '').slice(0, 4);
    const dedupKey = `${normalizeName(rel.title)}::${year || 'nodate'}::${rel.release_type}`;
    const existing = releasesByKey.get(dedupKey);
    if (!existing) {
      releasesByKey.set(dedupKey, rel);
      return;
    }
    // Merge best data (prefer one with more tracks, cover art, MBID, or label)
    if (!existing.cover_url && rel.cover_url) existing.cover_url = rel.cover_url;
    if (!existing.label_name && rel.label_name) existing.label_name = rel.label_name;
    if (!existing.musicbrainz_rg_id && rel.musicbrainz_rg_id) existing.musicbrainz_rg_id = rel.musicbrainz_rg_id;
    if (rel.tracks.length > existing.tracks.length) {
      existing.tracks = rel.tracks;
      existing.track_count = Math.max(existing.track_count, rel.tracks.length);
    }
  };

  // --- SOURCE A: SPOTIFY WEB API (if credentials present) ---
  const spotifyExt = extMap.get('spotify');
  if (spotifyExt) {
    const spArtist = await fetchSpotifyJson<any>(`/artists/${spotifyExt.external_id}`);
    if (spArtist?.id) {
      sourcesUsed.add('Spotify Web API');
      stageName = spArtist.name || stageName;
      if (!photoUrl && spArtist.images?.[0]?.url) photoUrl = sanitizeHttpUrl(spArtist.images[0].url);
      if (Array.isArray(spArtist.genres)) spArtist.genres.forEach((g: string) => genreSet.add(g));
      if (spArtist.popularity) popularityHint = Math.max(popularityHint, spArtist.popularity);

      let nextEndpoint: string | null = `/artists/${spotifyExt.external_id}/albums?include_groups=album,single,appears_on,compilation&limit=50`;
      const spAlbumSummaries: any[] = [];
      let pages = 0;
      while (nextEndpoint && pages < 3) {
        const page: { items?: any[]; next?: string | null } | null = await fetchSpotifyJson<any>(nextEndpoint);
        if (!page?.items) break;
        spAlbumSummaries.push(...page.items);
        nextEndpoint = page.next ? page.next.replace('https://api.spotify.com/v1', '') : null;
        pages++;
      }

      // Batch fetch full album details (up to 40 albums in 2 batches of 20)
      for (let i = 0; i < Math.min(40, spAlbumSummaries.length); i += 20) {
        const batch = spAlbumSummaries.slice(i, i + 20);
        const ids = batch.map((a) => a.id).join(',');
        const fullBatch = await fetchSpotifyJson<any>(`/albums?ids=${ids}`);
        for (const alb of fullBatch?.albums || []) {
          if (!alb?.id) continue;
          const summary = batch.find((b) => b.id === alb.id);
          const isAppearsOn = summary?.album_group === 'appears_on';
          const trackList: FetchedTrackInput[] = (alb.tracks?.items || []).map((t: any) => {
            const artists = (t.artists || []).map((ta: any, idx: number) => ({
              artist_name: ta.name,
              role: (idx === 0 && normalizeName(ta.name) === normalizeName(stageName) ? 'main' : 'featured') as 'main' | 'featured',
              external_id: ta.id || '',
            }));
            return {
              disc_number: Number(t.disc_number) || 1,
              track_number: Number(t.track_number) || 1,
              title: t.name,
              duration_sec: t.duration_ms ? Math.round(t.duration_ms / 1000) : null,
              external_id: String(t.id || ''),
              external_url: sanitizeHttpUrl(t.external_urls?.spotify),
              artists,
              producers: [],
            };
          });
          registerRelease({
            title: alb.name,
            release_type: classifyReleaseType(alb.name, alb.album_type, alb.total_tracks || trackList.length, isAppearsOn),
            release_date: alb.release_date || '',
            cover_url: sanitizeHttpUrl(alb.images?.[0]?.url),
            track_count: alb.total_tracks || trackList.length,
            label_name: alb.label || '',
            external_provider: 'spotify',
            external_id: String(alb.id),
            external_url: sanitizeHttpUrl(alb.external_urls?.spotify),
            musicbrainz_rg_id: '',
            tracks: trackList,
          });
        }
      }
    }
  }

  // --- SOURCE B: DEEZER PUBLIC API ---
  const deezerExt = extMap.get('deezer');
  if (deezerExt) {
    const [dzArtist, dzAlbums1, dzTop] = await Promise.all([
      fetchJsonWithTimeout<any>(`https://api.deezer.com/artist/${deezerExt.external_id}`, {}, 4500),
      fetchJsonWithTimeout<any>(`https://api.deezer.com/artist/${deezerExt.external_id}/albums?limit=100`, {}, 5500),
      fetchJsonWithTimeout<any>(`https://api.deezer.com/artist/${deezerExt.external_id}/top?limit=40`, {}, 4500),
    ]);

    if (dzArtist?.id) {
      sourcesUsed.add('Deezer API');
      if (!stageName) stageName = dzArtist.name;
      if (!photoUrl) photoUrl = sanitizeHttpUrl(dzArtist.picture_xl || dzArtist.picture_big);
      const fans = Number(dzArtist.nb_fan) || 0;
      const pop = fans > 5000000 ? 92 : fans > 1000000 ? 84 : fans > 250000 ? 72 : fans > 50000 ? 58 : fans > 5000 ? 45 : 32;
      popularityHint = Math.max(popularityHint, pop);
    }

    const rawAlbums: Array<{ item: any; isAppearsOn: boolean }> = [];
    const seenDzAlbumIds = new Set<string>();

    for (const alb of dzAlbums1?.data || []) {
      if (!alb?.id) continue;
      seenDzAlbumIds.add(String(alb.id));
      rawAlbums.push({ item: alb, isAppearsOn: false });
    }

    // Fetch second page if artist has > 100 releases
    if (dzAlbums1?.next) {
      const dzAlbums2 = await fetchJsonWithTimeout<any>(dzAlbums1.next, {}, 4500);
      for (const alb of dzAlbums2?.data || []) {
        if (!alb?.id || seenDzAlbumIds.has(String(alb.id))) continue;
        seenDzAlbumIds.add(String(alb.id));
        rawAlbums.push({ item: alb, isAppearsOn: false });
      }
    }

    // Check top tracks for guest appearances on other artists' albums
    for (const tr of dzTop?.data || []) {
      if (tr?.album?.id && !seenDzAlbumIds.has(String(tr.album.id))) {
        seenDzAlbumIds.add(String(tr.album.id));
        rawAlbums.push({ item: tr.album, isAppearsOn: true });
      }
    }

    // Sort newest first before enriching full tracklists for top 35 releases
    rawAlbums.sort((a, b) => String(b.item.release_date || '').localeCompare(String(a.item.release_date || '')));

    const detailedSlice = rawAlbums.slice(0, 35);
    const restSlice = rawAlbums.slice(35);

    const detailedResults = await runWithConcurrency(detailedSlice, 6, async ({ item, isAppearsOn }) => {
      const detail = await fetchJsonWithTimeout<any>(`https://api.deezer.com/album/${item.id}`, {}, 4500);
      return { item, detail, isAppearsOn };
    });

    for (const { item, detail, isAppearsOn } of detailedResults) {
      const alb = detail?.id ? detail : item;
      if (Array.isArray(alb.genres?.data)) {
        alb.genres.data.forEach((g: any) => {
          if (g?.name) genreSet.add(g.name);
        });
      }

      const rawTracks = Array.isArray(alb.tracks?.data) ? alb.tracks.data : [];
      const albContributors = Array.isArray(alb.contributors) ? alb.contributors : [];
      const trackList: FetchedTrackInput[] = rawTracks.map((t: any, idx: number) => {
        const artists: Array<{ artist_name: string; role: 'main' | 'featured'; external_id?: string }> = [];
        if (t.artist?.name) {
          artists.push({
            artist_name: t.artist.name,
            role: normalizeName(t.artist.name) === normalizeName(stageName) ? 'main' : 'featured',
            external_id: String(t.artist.id || ''),
          });
        }
        const producers: Array<{ producer_name: string; role: string }> = [];
        for (const c of albContributors) {
          if (!c?.name) continue;
          const roleLower = String(c.role || '').toLowerCase();
          if (roleLower.includes('produc')) {
            producers.push({ producer_name: c.name, role: c.role });
          } else if (
            normalizeName(c.name) !== normalizeName(stageName) &&
            !artists.some((a) => normalizeName(a.artist_name) === normalizeName(c.name)) &&
            rawTracks.length <= 2
          ) {
            artists.push({ artist_name: c.name, role: 'featured', external_id: String(c.id || '') });
          }
        }
        return {
          disc_number: Number(t.disk_number) || 1,
          track_number: Number(t.track_position) || idx + 1,
          title: t.title || t.title_short || `Faixa ${idx + 1}`,
          duration_sec: Number(t.duration) > 0 ? Number(t.duration) : null,
          external_id: String(t.id || ''),
          external_url: sanitizeHttpUrl(t.link),
          artists,
          producers,
        };
      });

      const relType = classifyReleaseType(
        alb.title || item.title,
        alb.record_type || item.record_type || 'album',
        alb.nb_tracks || trackList.length,
        isAppearsOn
      );

      registerRelease({
        title: alb.title || item.title,
        release_type: relType,
        release_date: alb.release_date || item.release_date || '',
        cover_url: sanitizeHttpUrl(alb.cover_xl || alb.cover_big || item.cover_xl || item.cover_big),
        track_count: alb.nb_tracks || trackList.length,
        label_name: alb.label || '',
        external_provider: 'deezer',
        external_id: String(item.id),
        external_url: sanitizeHttpUrl(alb.link || item.link),
        musicbrainz_rg_id: '',
        tracks: trackList,
      });
    }

    for (const { item, isAppearsOn } of restSlice) {
      registerRelease({
        title: item.title,
        release_type: classifyReleaseType(item.title, item.record_type || 'album', 0, isAppearsOn),
        release_date: item.release_date || '',
        cover_url: sanitizeHttpUrl(item.cover_xl || item.cover_big),
        track_count: 0,
        label_name: '',
        external_provider: 'deezer',
        external_id: String(item.id),
        external_url: sanitizeHttpUrl(item.link),
        musicbrainz_rg_id: '',
        tracks: [],
      });
    }
  }

  // --- SOURCE C: MUSICBRAINZ & COVER ART ARCHIVE (best effort with 503 resilience) ---
  let mbId = extMap.get('musicbrainz')?.external_id || '';
  if (!mbId) {
    const mbSearch = await fetchMusicBrainzJson<any>(
      `https://musicbrainz.org/ws/2/artist/?query=artist:${encoded}&fmt=json&limit=3`,
      2800
    );
    const mbMatch = mbSearch?.artists?.find((a: any) => normalizeName(a.name) === normalizeName(stageName)) || mbSearch?.artists?.[0];
    if (mbMatch?.id) {
      mbId = String(mbMatch.id);
      extMap.set('musicbrainz', {
        provider: 'musicbrainz',
        external_id: mbId,
        external_url: `https://musicbrainz.org/artist/${mbId}`,
      });
    }
  }

  if (mbId) {
    const mbArtist = await fetchMusicBrainzJson<any>(
      `https://musicbrainz.org/ws/2/artist/${mbId}?inc=genres+aliases+url-rels&fmt=json`,
      3200
    );
    if (mbArtist?.id) {
      sourcesUsed.add('MusicBrainz & Cover Art Archive');
      if (!nationality) nationality = mapCountryCode(mbArtist.country, mbArtist.area?.name);
      if (mbArtist.type === 'Group') artistType = 'Banda / Grupo';
      else if (mbArtist.type === 'Person') artistType = 'Artista Solo';

      if (Array.isArray(mbArtist.aliases)) {
        const legal = mbArtist.aliases.find((al: any) => al.type === 'Legal name');
        if (legal?.name && !realName) realName = legal.name;
      }
      if (Array.isArray(mbArtist.genres)) {
        mbArtist.genres.slice(0, 4).forEach((g: any) => {
          if (g?.name) genreSet.add(g.name);
        });
      }

      const mbGroups = await fetchMusicBrainzJson<any>(
        `https://musicbrainz.org/ws/2/release-group?artist=${mbId}&limit=50&fmt=json`,
        3200
      );
      for (const rg of mbGroups?.['release-groups'] || []) {
        if (!rg?.id || !rg?.title) continue;
        const secTypes = Array.isArray(rg['secondary-types']) ? rg['secondary-types'].map((s: string) => s.toLowerCase()) : [];
        const rawType = secTypes.includes('live')
          ? 'live'
          : secTypes.includes('compilation')
            ? 'compilation'
            : (rg['primary-type'] || 'album').toLowerCase();

        registerRelease({
          title: rg.title,
          release_type: classifyReleaseType(rg.title, rawType, 0, false),
          release_date: rg['first-release-date'] || '',
          cover_url: `https://coverartarchive.org/release-group/${rg.id}/front-500`,
          track_count: 0,
          label_name: '',
          external_provider: 'musicbrainz',
          external_id: String(rg.id),
          external_url: `https://musicbrainz.org/release-group/${rg.id}`,
          musicbrainz_rg_id: String(rg.id),
          tracks: [],
        });
      }
    }
  }

  // --- SOURCE D: ITUNES / APPLE MUSIC SUPPLEMENT ---
  const itExt = extMap.get('itunes');
  if (itExt) {
    const itAlbs = await fetchJsonWithTimeout<any>(
      `https://itunes.apple.com/lookup?id=${itExt.external_id}&entity=album&limit=80`,
      {},
      4500
    );
    if (Array.isArray(itAlbs?.results) && itAlbs.results.length > 1) {
      sourcesUsed.add('Apple Music / iTunes');
      for (const r of itAlbs.results.slice(1)) {
        if (!r?.collectionId || !r?.collectionName) continue;
        const art = typeof r.artworkUrl100 === 'string' ? r.artworkUrl100.replace('100x100bb', '600x600bb') : '';
        if (r.primaryGenreName) genreSet.add(r.primaryGenreName);
        registerRelease({
          title: r.collectionName,
          release_type: classifyReleaseType(r.collectionName, r.collectionType === 'Single' ? 'single' : 'album', Number(r.trackCount) || 0, false),
          release_date: r.releaseDate ? String(r.releaseDate).slice(0, 10) : '',
          cover_url: sanitizeHttpUrl(art),
          track_count: Number(r.trackCount) || 0,
          label_name: r.copyright || '',
          external_provider: 'itunes',
          external_id: String(r.collectionId),
          external_url: sanitizeHttpUrl(r.collectionViewUrl),
          musicbrainz_rg_id: '',
          tracks: [],
        });
      }
    }
  }

  // Sort releases chronologically: newest to oldest
  const sortedReleases = Array.from(releasesByKey.values()).sort((a, b) => {
    const da = a.release_date || '0000-00-00';
    const db = b.release_date || '0000-00-00';
    return db.localeCompare(da);
  });

  return {
    stage_name: stageName,
    real_name: realName,
    photo_url: photoUrl,
    nationality,
    genres: Array.from(genreSet).slice(0, 6),
    bio,
    artist_type: artistType,
    popularity_hint: popularityHint,
    external_ids: Array.from(extMap.values()),
    releases: sortedReleases,
    sources_used: Array.from(sourcesUsed),
  };
}

export function syncHistoricalDiscographyToDb(
  careerId: number,
  artistId: number,
  data: FetchedArtistDiscographyResult
): { addedReleases: number; updatedReleases: number; totalReleases: number } {
  const existingArtist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(artistId, careerId) as any;
  if (!existingArtist) throw new Error('Artista não encontrado para sincronização.');

  // Update artist profile fields ONLY when real data is available (never overwrite existing valid info with empty)
  const nextPhoto = existingArtist.photo_url || data.photo_url || '';
  const nextRealName = existingArtist.real_name || data.real_name || '';
  const nextNat = existingArtist.nationality && existingArtist.nationality !== 'Não informado'
    ? existingArtist.nationality
    : data.nationality || existingArtist.nationality || '';
  const nextBio = data.bio || existingArtist.bio || '';
  const nextType = data.artist_type !== 'Artista' ? data.artist_type : existingArtist.artist_type || 'Artista';
  const attr = data.sources_used.join(' · ') || existingArtist.source_attribution || '';

  db.prepare(`
    UPDATE artists
    SET photo_url = ?, real_name = ?, nationality = ?, bio = ?, artist_type = ?,
        source_attribution = ?, discography_synced_at = datetime('now')
    WHERE id = ?
  `).run(nextPhoto, nextRealName, nextNat, nextBio, nextType, attr, artistId);

  // Sync external IDs without duplicating
  const insExt = db.prepare(`
    INSERT OR IGNORE INTO artist_external_ids (career_id, artist_id, provider, external_id, external_url)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const ext of data.external_ids) {
    insExt.run(careerId, artistId, ext.provider, ext.external_id, ext.external_url || '');
  }

  // Sync artist genres
  const insGenre = db.prepare(`
    INSERT OR IGNORE INTO artist_genres (career_id, artist_id, genre)
    VALUES (?, ?, ?)
  `);
  for (const g of data.genres) {
    insGenre.run(careerId, artistId, g);
  }

  let addedReleases = 0;
  let updatedReleases = 0;

  const findByExt = db.prepare(`
    SELECT * FROM historical_releases WHERE artist_id = ? AND external_provider = ? AND external_id = ?
  `);
  const findByTitleYear = db.prepare(`
    SELECT * FROM historical_releases WHERE artist_id = ? AND LOWER(title) = LOWER(?) AND SUBSTR(release_date, 1, 4) = ?
  `);
  const insRel = db.prepare(`
    INSERT INTO historical_releases (
      career_id, artist_id, title, release_type, release_date, cover_url,
      track_count, label_name, external_provider, external_id, external_url, musicbrainz_rg_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updRel = db.prepare(`
    UPDATE historical_releases
    SET cover_url = CASE WHEN cover_url = '' THEN ? ELSE cover_url END,
        track_count = MAX(track_count, ?),
        label_name = CASE WHEN label_name = '' THEN ? ELSE label_name END,
        musicbrainz_rg_id = CASE WHEN musicbrainz_rg_id = '' THEN ? ELSE musicbrainz_rg_id END
    WHERE id = ?
  `);
  const insTrack = db.prepare(`
    INSERT OR IGNORE INTO historical_tracks (
      career_id, historical_release_id, disc_number, track_number, title, duration_sec, external_id, external_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const findTrack = db.prepare(`
    SELECT id FROM historical_tracks WHERE historical_release_id = ? AND disc_number = ? AND track_number = ? AND title = ?
  `);
  const insTrackArtist = db.prepare(`
    INSERT OR IGNORE INTO track_artists (career_id, historical_track_id, artist_name, role, external_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insTrackProducer = db.prepare(`
    INSERT OR IGNORE INTO track_producers (career_id, historical_track_id, producer_name, role)
    VALUES (?, ?, ?, ?)
  `);

  for (const rel of data.releases) {
    const year = (rel.release_date || '').slice(0, 4);
    let existing = findByExt.get(artistId, rel.external_provider, rel.external_id) as any;
    if (!existing && year) {
      existing = findByTitleYear.get(artistId, rel.title, year) as any;
    }

    let releaseId: number;
    if (!existing) {
      const r = insRel.run(
        careerId,
        artistId,
        rel.title,
        rel.release_type,
        rel.release_date,
        rel.cover_url,
        rel.track_count || rel.tracks.length,
        rel.label_name,
        rel.external_provider,
        rel.external_id,
        rel.external_url,
        rel.musicbrainz_rg_id
      );
      releaseId = Number(r.lastInsertRowid);
      addedReleases++;
    } else {
      releaseId = existing.id;
      updRel.run(
        rel.cover_url,
        rel.track_count || rel.tracks.length,
        rel.label_name,
        rel.musicbrainz_rg_id,
        releaseId
      );
      updatedReleases++;
    }

    for (const tr of rel.tracks) {
      insTrack.run(
        careerId,
        releaseId,
        tr.disc_number || 1,
        tr.track_number,
        tr.title,
        tr.duration_sec,
        tr.external_id || '',
        tr.external_url || ''
      );
      const trRow = findTrack.get(releaseId, tr.disc_number || 1, tr.track_number, tr.title) as any;
      if (trRow) {
        for (const ta of tr.artists) {
          insTrackArtist.run(careerId, trRow.id, ta.artist_name, ta.role, ta.external_id || '');
        }
        for (const tp of tr.producers) {
          insTrackProducer.run(careerId, trRow.id, tp.producer_name, tp.role || 'Produtor');
        }
      }
    }
  }

  const totalRow = db
    .prepare('SELECT COUNT(*) as cnt FROM historical_releases WHERE artist_id = ?')
    .get(artistId) as { cnt: number };

  return {
    addedReleases,
    updatedReleases,
    totalReleases: totalRow.cnt,
  };
}
