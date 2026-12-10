import type {
  ArtistProfileResponse,
  CareerDifficulty,
  CareerState,
  CatalogSyncState,
  CompetitorLabel,
  EmployeeCandidate,
  MarketNegotiation,
  MarketTransfer,
  MonthlyReport,
  PaginatedMarketArtistsResponse,
  RealArtistSearchResult,
  RealLabelProfileResponse,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Erro na comunicação com o servidor.');
  }
  return data as T;
}

export interface CareerSummary {
  id: number;
  name: string;
  current_year: number;
  current_month: number;
  label_name: string;
  logo_color: string;
  logo_style: string;
  country: string;
  city: string;
  balance: number;
  equity: number;
  reputation: number;
  prestige_tier: string;
  difficulty?: CareerDifficulty;
}

export const api = {
  listCareers: () => request<CareerSummary[]>('/api/careers'),
  createCareer: (payload: {
    careerName?: string;
    labelName: string;
    logoStyle: string;
    logoColor: string;
    country: string;
    city: string;
    foundedYear: number;
    startingCapital: number;
    genres: string[];
    difficulty?: CareerDifficulty;
  }) => request<CareerState>('/api/careers', { method: 'POST', body: JSON.stringify(payload) }),
  getCareerState: (careerId: number) => request<CareerState>(`/api/careers/${careerId}/state`),
  deleteCareer: (careerId: number) => request<{ ok: boolean }>(`/api/careers/${careerId}`, { method: 'DELETE' }),

  searchRealArtists: (query: string, careerId: number) =>
    request<RealArtistSearchResult[]>(
      `/api/music/search?q=${encodeURIComponent(query)}&careerId=${careerId}`
    ),

  importRealArtist: (careerId: number, candidate: RealArtistSearchResult) =>
    request<{
      state: CareerState;
      importedArtistId: number;
      discographySummary: { addedReleases: number; updatedReleases: number; totalReleases: number };
    }>(`/api/careers/${careerId}/artists/import`, {
      method: 'POST',
      body: JSON.stringify({
        stageName: candidate.stage_name,
        realName: candidate.real_name,
        nationality: candidate.nationality,
        genres: candidate.genres,
        photoUrl: candidate.photo_url,
        description: candidate.description,
        artistType: candidate.artist_type,
        popularityHint: candidate.popularity_hint,
        externalIds: candidate.external_ids,
      }),
    }),

  getArtistProfile: (
    careerId: number,
    artistId: number,
    params: { page?: number; pageSize?: number; releaseType?: string } = {}
  ) => {
    const qs = new URLSearchParams({
      page: String(params.page || 1),
      pageSize: String(params.pageSize || 10),
      releaseType: params.releaseType || 'all',
    });
    return request<ArtistProfileResponse>(`/api/careers/${careerId}/artists/${artistId}?${qs.toString()}`);
  },

  refreshArtistDiscography: (careerId: number, artistId: number) =>
    request<{
      profile: ArtistProfileResponse;
      summary: { addedReleases: number; updatedReleases: number; totalReleases: number };
      state: CareerState;
    }>(`/api/careers/${careerId}/artists/${artistId}/refresh-discography`, { method: 'POST' }),

  signContract: (careerId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/contracts/sign`, { method: 'POST', body: JSON.stringify(payload) }),

  renewContract: (careerId: number, contractId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/contracts/${contractId}/renew`, { method: 'POST', body: JSON.stringify(payload) }),

  terminateContract: (careerId: number, contractId: number) =>
    request<CareerState>(`/api/careers/${careerId}/contracts/${contractId}/terminate`, { method: 'POST' }),

  createRelease: (careerId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/releases`, { method: 'POST', body: JSON.stringify(payload) }),

  updateReleaseStatus: (careerId: number, releaseId: number, status: string) =>
    request<CareerState>(`/api/careers/${careerId}/releases/${releaseId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  createCampaign: (careerId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/campaigns`, { method: 'POST', body: JSON.stringify(payload) }),

  createFestival: (careerId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/festivals`, { method: 'POST', body: JSON.stringify(payload) }),

  addFestivalSlot: (careerId: number, festivalId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/festivals/${festivalId}/lineup`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createTour: (careerId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/tours`, { method: 'POST', body: JSON.stringify(payload) }),

  expandLabel: (careerId: number, action: string, target?: string) =>
    request<CareerState>(`/api/careers/${careerId}/expand`, {
      method: 'POST',
      body: JSON.stringify({ action, target }),
    }),

  updateCertConfig: (careerId: number, payload: { goldStreams: number; platinumStreams: number; diamondStreams: number }) =>
    request<CareerState>(`/api/careers/${careerId}/certification-config`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRankingsForPeriod: (careerId: number, year: number, month: number) =>
    request<any[]>(`/api/careers/${careerId}/rankings?year=${year}&month=${month}`),

  promoteTrackToSingle: (careerId: number, trackId: number) =>
    request<CareerState>(`/api/careers/${careerId}/tracks/${trackId}/promote-single`, { method: 'POST' }),

  removeFestivalSlot: (careerId: number, festivalId: number, slotId: number) =>
    request<CareerState>(`/api/careers/${careerId}/festivals/${festivalId}/lineup/${slotId}`, { method: 'DELETE' }),

  submitArtistToRivalFestival: (careerId: number, festivalId: number, artistId: number) =>
    request<CareerState>(`/api/careers/${careerId}/festivals/${festivalId}/submit-artist`, {
      method: 'POST',
      body: JSON.stringify({ artistId }),
    }),

  addTourShow: (careerId: number, tourId: number, city: string, country: string) =>
    request<CareerState>(`/api/careers/${careerId}/tours/${tourId}/add-show`, {
      method: 'POST',
      body: JSON.stringify({ city, country }),
    }),

  respondSyncOffer: (careerId: number, offerId: number, accept: boolean) =>
    request<CareerState>(`/api/careers/${careerId}/sync/${offerId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    }),

  createSublabel: (careerId: number, name: string, focusGenre: string) =>
    request<CareerState>(`/api/careers/${careerId}/sublabels`, {
      method: 'POST',
      body: JSON.stringify({ name, focusGenre }),
    }),

  // Phase 3 endpoints
  listEmployeeCandidates: () => request<EmployeeCandidate[]>('/api/employees/candidates'),

  hireEmployee: (careerId: number, candidateKey: string) =>
    request<CareerState>(`/api/careers/${careerId}/employees/hire`, {
      method: 'POST',
      body: JSON.stringify({ candidateKey }),
    }),

  trainEmployee: (careerId: number, empId: number) =>
    request<CareerState>(`/api/careers/${careerId}/employees/${empId}/train`, { method: 'POST' }),

  dismissEmployee: (careerId: number, empId: number) =>
    request<CareerState>(`/api/careers/${careerId}/employees/${empId}`, { method: 'DELETE' }),

  pitchToPlaylist: (careerId: number, playlistId: number, trackId: number) =>
    request<CareerState>(`/api/careers/${careerId}/playlists/${playlistId}/pitch`, {
      method: 'POST',
      body: JSON.stringify({ trackId }),
    }),

  resolveCrisis: (careerId: number, crisisId: number, choice: 'positive_campaign' | 'pr_statement' | 'settle') =>
    request<CareerState>(`/api/careers/${careerId}/crises/${crisisId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ choice }),
    }),

  respondTransferOffer: (careerId: number, offerId: number, accept: boolean) =>
    request<CareerState>(`/api/careers/${careerId}/transfers/${offerId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    }),

  buyCatalog: (careerId: number, catalogId: number) =>
    request<CareerState>(`/api/careers/${careerId}/catalogs/${catalogId}/buy`, { method: 'POST' }),

  sellReleaseCatalog: (careerId: number, releaseId: number) =>
    request<CareerState>(`/api/careers/${careerId}/catalogs/sell-release`, {
      method: 'POST',
      body: JSON.stringify({ releaseId }),
    }),

  acquireCompetitor: (careerId: number, competitorId: number) =>
    request<CareerState>(`/api/careers/${careerId}/expand/acquire-competitor`, {
      method: 'POST',
      body: JSON.stringify({ competitorId }),
    }),

  markAllNotificationsRead: (careerId: number) =>
    request<CareerState>(`/api/careers/${careerId}/notifications/read-all`, { method: 'POST' }),

  advanceMonth: (careerId: number) =>
    request<{ report: MonthlyReport; state: CareerState }>(`/api/careers/${careerId}/advance-month`, { method: 'POST' }),

  // Mercado Musical, Top 1000 Sync, Real Labels & Negotiations
  getMarketArtists: (
    careerId: number,
    params: {
      tab?: string;
      search?: string;
      genre?: string;
      nationality?: string;
      labelId?: number;
      corporateGroup?: string;
      contractStatusType?: string;
      artistType?: string;
      minPop?: number;
      maxPop?: number;
      sort?: string;
      page?: number;
      pageSize?: number;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 0) {
        qs.set(k, String(v));
      }
    });
    return request<PaginatedMarketArtistsResponse>(`/api/careers/${careerId}/market/artists?${qs.toString()}`);
  },

  getMarketLabels: (careerId: number) =>
    request<{ labels: CompetitorLabel[] }>(`/api/careers/${careerId}/market/labels`),

  getMarketLabelProfile: (careerId: number, labelId: number) =>
    request<RealLabelProfileResponse>(`/api/careers/${careerId}/market/labels/${labelId}`),

  getMarketSyncStatus: (careerId: number) =>
    request<CatalogSyncState>(`/api/careers/${careerId}/market/sync-status`),

  syncTop1000Batch: (careerId: number, payload: { batchSize?: number; targetTotal?: number; reset?: boolean } = {}) =>
    request<{ syncState: CatalogSyncState; state: CareerState }>(`/api/careers/${careerId}/market/sync-top-1000`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMarketTransfers: (careerId: number) =>
    request<MarketTransfer[]>(`/api/careers/${careerId}/market/transfers`),

  getNegotiations: (careerId: number) =>
    request<MarketNegotiation[]>(`/api/careers/${careerId}/negotiations`),

  submitNegotiation: (careerId: number, payload: any) =>
    request<{ negotiation: MarketNegotiation; state: CareerState }>(`/api/careers/${careerId}/negotiations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondNegotiation: (careerId: number, negId: number, payload: any) =>
    request<{ negotiation?: MarketNegotiation; state: CareerState }>(
      `/api/careers/${careerId}/negotiations/${negId}/respond`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
