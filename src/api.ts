import type { CareerState, MonthlyReport } from './types';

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
  }) => request<CareerState>('/api/careers', { method: 'POST', body: JSON.stringify(payload) }),
  getCareerState: (careerId: number) => request<CareerState>(`/api/careers/${careerId}/state`),
  deleteCareer: (careerId: number) => request<{ ok: boolean }>(`/api/careers/${careerId}`, { method: 'DELETE' }),

  createArtist: (careerId: number, payload: any) =>
    request<CareerState>(`/api/careers/${careerId}/artists`, { method: 'POST', body: JSON.stringify(payload) }),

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

  advanceMonth: (careerId: number) =>
    request<{ report: MonthlyReport; state: CareerState }>(`/api/careers/${careerId}/advance-month`, { method: 'POST' }),
};
