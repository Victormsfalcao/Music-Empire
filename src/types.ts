export type CareerDifficulty = 'easy' | 'normal' | 'hard';

export interface Career {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
  current_year: number;
  current_month: number;
  cert_gold_streams: number;
  cert_platinum_streams: number;
  cert_diamond_streams: number;
  difficulty?: CareerDifficulty;
}

export interface LabelHistoryEntry {
  year: number;
  month: number;
  event: string;
  category?: string;
}

export interface Label {
  id: number;
  career_id: number;
  name: string;
  logo_style: string;
  logo_color: string;
  country: string;
  city: string;
  founded_year: number;
  balance: number;
  equity: number;
  reputation: number;
  prestige_tier: string;
  genres: string[];
  staff_count: number;
  studio_level: number;
  marketing_dept_level: number;
  international_reach: number;
  active_distributor: string;
  unlocked_territories: string[];
  partnerships: string[];
  monthly_fixed_cost: number;
  size_tier: number;
  has_own_distributor: number;
  has_agency_division: number;
  acquired_labels: string[];
  history: LabelHistoryEntry[];
}

export interface CompetitorLabel {
  id: number;
  career_id: number;
  name: string;
  country: string;
  city: string;
  strategy: string;
  budget: number;
  reputation: number;
  prestige: number;
  color: string;
  founded_year: number;
  size_tier?: number;
  focus_genres?: string[];
  total_revenue?: number;
  is_acquired?: number;
  artist_count?: number;
  avg_popularity?: number;
  release_count?: number;
  total_streams?: number;
  label_key?: string;
  corporate_group?: string;
  parent_label_id?: number | null;
  parent_label_name?: string;
  label_type?: 'group' | 'major' | 'subsidiary' | 'indie';
  logo_url?: string;
  website_url?: string;
  market_share?: number | null;
  catalog_info?: string;
  history?: string[];
  is_real_label?: number;
}

export interface CareerHistoryEntry {
  year: number;
  month: number;
  event: string;
}

export interface ArtistLabelHistoryEntry {
  label_name: string;
  imprint?: string;
  period: string;
  contract_type?: string;
  note?: string;
}

export interface ArtistExternalId {
  id: number;
  provider: 'musicbrainz' | 'spotify' | 'deezer' | 'itunes' | 'wikidata' | string;
  external_id: string;
  external_url: string;
}

export interface Artist {
  id: number;
  career_id: number;
  stage_name: string;
  real_name: string;
  photo_url: string;
  nationality: string;
  genres: string[];
  popularity_overall: number;
  popularity_national: number;
  popularity_international: number;
  talent: number;
  potential: number;
  reputation: number;
  fan_engagement: number;
  market_value: number;
  career_earnings: number;
  career_history: CareerHistoryEntry[];
  label_id: number | null;
  competitor_label_id: number | null;
  competitor_label_name?: string | null;
  competitor_corporate_group?: string | null;
  competitor_label_color?: string | null;
  status: 'free_agent' | 'signed_player' | 'signed_competitor';
  is_custom: number;
  bio?: string;
  artist_type?: string;
  discography_synced_at?: string;
  source_attribution?: string;
  is_real?: number;
  external_ids?: ArtistExternalId[];
  historical_release_count?: number;
  satisfaction: number;
  relationship_score: number;
  cultural_relevance: number;
  commercial_potential: number;
  hiatus_months: number;
  genre_influence: Record<string, number>;
  raise_requested: number;
  contract_status_type?: 'signed' | 'independent' | 'distribution' | 'subsidiary' | 'unknown';
  current_imprint?: string;
  contract_months_remaining?: number;
  switch_interest?: number;
  negotiation_status?: string;
  chart_rank?: number | null;
  source_updated_at?: string;
  label_history?: ArtistLabelHistoryEntry[];
}

export interface Contract {
  id: number;
  career_id: number;
  artist_id: number;
  label_id: number;
  duration_months: number;
  signing_bonus: number;
  advance_amount?: number;
  monthly_salary: number;
  royalty_split_artist: number;
  projects_required: number;
  projects_completed: number;
  exclusivity?: number;
  start_year: number;
  start_month: number;
  end_year: number;
  end_month: number;
  months_remaining: number;
  status: 'active' | 'expiring' | 'completed' | 'terminated';
  renewal_requested: number;
  contract_type?: 'exclusive' | 'distribution' | 'partnership';
  master_rights_pct?: number;
  distribution_rights?: string;
  termination_penalty?: number;
  auto_renew?: number;
}

export type ReleaseType = 'single' | 'ep' | 'album' | 'deluxe' | 'live' | 'compilation';
export type ReleaseStatus = 'planning' | 'production' | 'promotion' | 'released';

export interface Track {
  id: number;
  career_id: number;
  release_id: number;
  track_number: number;
  title: string;
  duration_sec: number;
  feat_artist_name: string;
  quality_score: number;
  popularity: number;
  monthly_streams: number;
  total_streams: number;
  digital_sales: number;
  revenue: number;
  is_single: number;
}

export interface Release {
  id: number;
  career_id: number;
  title: string;
  type: ReleaseType;
  main_artist_id: number;
  main_artist_name?: string;
  featured_artists: string[];
  label_id: number | null;
  competitor_label_id: number | null;
  owner_label_name?: string;
  cover_url: string;
  genre: string;
  track_count: number;
  producers: string[];
  release_year: number;
  release_month: number;
  production_budget: number;
  marketing_budget: number;
  distributor: string;
  status: ReleaseStatus;
  launch_strategy?: string;
  quality_score: number;
  critic_score?: number;
  hype_score: number;
  total_streams: number;
  monthly_streams: number;
  digital_sales: number;
  total_revenue: number;
  certification: string;
  concept?: string;
  songwriters?: string[];
  visual_identity?: string;
  review_summary?: string;
  collab_terms?: { artist_id?: number; artist_name?: string; rev_split?: number; fee?: number };
  country_certifications?: Record<string, string>;
  is_simulated?: number;
  tracks?: Track[];
}

export interface MonthlyStat {
  id: number;
  career_id: number;
  year: number;
  month: number;
  label_balance: number;
  label_equity: number;
  revenue: number;
  expenses: number;
  profit: number;
  total_streams: number;
  digital_sales: number;
  contracted_artists: number;
  releases_count: number;
  reputation: number;
}

export interface RankingEntry {
  id: number;
  career_id: number;
  chart_name: string;
  year: number;
  month: number;
  position: number;
  prev_position: number | null;
  peak_position?: number | null;
  months_on_chart?: number;
  entity_type: 'track' | 'release' | 'artist';
  entity_id: number;
  entity_name: string;
  artist_name: string;
  label_name: string;
  score: number;
  streams_or_sales: number;
}

export interface MarketingCampaign {
  id: number;
  career_id: number;
  label_id: number;
  artist_id: number;
  artist_name?: string;
  release_id: number | null;
  release_title?: string | null;
  campaign_type: string;
  title: string;
  budget: number;
  duration_months: number;
  months_remaining: number;
  impact_score: number;
  status: 'active' | 'completed';
  start_year: number;
  start_month: number;
  channel_category?: 'marketing' | 'radio' | 'playlist' | 'media';
  target_region?: string;
}

export interface FestivalLineupSlot {
  id: number;
  career_id: number;
  festival_id: number;
  artist_id: number;
  artist_name?: string;
  artist_popularity?: number;
  stage_name: string;
  day_number?: number;
  slot_order: number;
  is_headliner: number;
  fee: number;
  performance_time: string;
}

export interface Festival {
  id: number;
  career_id: number;
  organizer_type: 'player' | 'competitor';
  organizer_id: number;
  organizer_name?: string;
  name: string;
  logo_color: string;
  location: string;
  event_year: number;
  event_month: number;
  duration_days: number;
  capacity: number;
  stages_count: number;
  budget: number;
  ticket_price: number;
  sponsors: { name: string; value: number }[];
  sponsorship_revenue: number;
  tickets_sold: number;
  attendance: number;
  merch_food_revenue: number;
  security_infra_cost: number;
  artist_fees_total: number;
  total_revenue: number;
  net_profit: number;
  status: 'planned' | 'completed';
  lineup?: FestivalLineupSlot[];
}

export interface TourShow {
  id: number;
  career_id: number;
  tour_id: number;
  city: string;
  country: string;
  venue_name: string;
  capacity: number;
  ticket_price: number;
  tickets_sold: number;
  revenue: number;
  show_month: number;
  show_year: number;
  regional_multiplier: number;
}

export interface Tour {
  id: number;
  career_id: number;
  artist_id: number;
  artist_name?: string;
  label_id: number;
  name: string;
  countries: string[];
  cities: string[];
  start_year: number;
  start_month: number;
  duration_months: number;
  total_shows: number;
  venue_capacity: number;
  ticket_price: number;
  show_structure: string;
  budget: number;
  tickets_sold: number;
  gross_revenue: number;
  net_profit: number;
  status: 'planned' | 'active' | 'completed';
  event_type?: string;
  setlist?: string[];
  shows?: TourShow[];
}

export interface Award {
  id: number;
  career_id: number;
  award_year: number;
  ceremony_name: string;
  category: string;
  winner_entity_id: number;
  winner_name: string;
  artist_name: string;
  label_name: string;
  nominees: { name: string; artist_name: string; label_name: string; score: number }[];
}

export interface Transaction {
  id: number;
  career_id: number;
  label_id: number;
  year: number;
  month: number;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
  artist_id: number | null;
  release_id: number | null;
  created_at: string;
}

export interface NewsItem {
  id: number;
  career_id: number;
  year: number;
  month: number;
  headline: string;
  summary: string;
  category: string;
  impact_type: 'positive' | 'negative' | 'neutral';
  related_artist_id: number | null;
  related_release_id: number | null;
}

export interface SyncOffer {
  id: number;
  career_id: number;
  track_id: number;
  track_title: string;
  artist_name: string;
  client_name: string;
  media_type: string;
  payout: number;
  popularity_boost: number;
  expires_year: number;
  expires_month: number;
  status: 'pending' | 'accepted' | 'declined';
}

export interface Sublabel {
  id: number;
  career_id: number;
  parent_label_id: number;
  name: string;
  focus_genre: string;
  investment: number;
  reputation_bonus: number;
  created_year: number;
  created_month: number;
}

export type DepartmentName =
  | 'A&R'
  | 'Marketing'
  | 'Produção Musical'
  | 'Relações Públicas'
  | 'Financeiro'
  | 'Direção Artística';

export interface Employee {
  id: number;
  career_id: number;
  label_id: number;
  name: string;
  role: string;
  department: DepartmentName;
  experience: number;
  skill_level: number;
  efficiency: number;
  monthly_salary: number;
  history: string[];
  hired_year: number;
  hired_month: number;
}

export interface EmployeeCandidate {
  key: string;
  name: string;
  role: string;
  department: DepartmentName;
  experience: number;
  skill_level: number;
  efficiency: number;
  monthly_salary: number;
  hiring_fee: number;
  history: string[];
}

export interface TrendItem {
  id: number;
  career_id: number;
  title: string;
  trend_type: string;
  target_genre: string;
  related_artist_id: number | null;
  related_artist_name?: string | null;
  related_release_id: number | null;
  related_release_title?: string | null;
  region: string;
  intensity: number;
  duration_months: number;
  months_remaining: number;
  start_year: number;
  start_month: number;
  status: 'active' | 'ended';
}

export interface PlaylistItem {
  id: number;
  career_id: number;
  name: string;
  playlist_type: 'Editorial' | 'Independente' | 'Popular' | 'Gênero';
  genre: string;
  followers: number;
  min_popularity: number;
  entries: Array<{
    track_id: number;
    track_title: string;
    artist_name: string;
    is_player: boolean;
    added_year: number;
    added_month: number;
  }>;
}

export interface Rivalry {
  id: number;
  career_id: number;
  entity_type: 'artist' | 'label';
  entity_a_id: number;
  entity_b_id: number;
  entity_a_name: string;
  entity_b_name: string;
  reason: string;
  intensity: number;
  started_year: number;
  started_month: number;
  status: 'active' | 'resolved';
}

export interface Crisis {
  id: number;
  career_id: number;
  artist_id: number | null;
  artist_name?: string | null;
  title: string;
  description: string;
  severity: number;
  reputation_impact: number;
  status: 'open' | 'resolved';
  resolution_choice: string;
  year: number;
  month: number;
}

export interface MusicCatalog {
  id: number;
  career_id: number;
  title: string;
  owner_type: 'competitor' | 'player' | 'independent';
  owner_id: number;
  owner_name: string;
  genre: string;
  track_count: number;
  valuation: number;
  monthly_royalties: number;
  for_sale: number;
  original_artist_names: string;
}

export interface GameNotification {
  id: number;
  career_id: number;
  year: number;
  month: number;
  category: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'alert' | 'success';
  is_read: number;
  action_tab: string;
}

export interface AnnualReport {
  id: number;
  career_id: number;
  year: number;
  summary: {
    revenue: number;
    expenses: number;
    profit: number;
    total_streams: number;
    releases_count: number;
    top_release?: string;
    top_artist?: string;
    awards_won: number;
    highlights: string[];
  };
}

export interface Achievement {
  id: number;
  career_id: number;
  code: string;
  title: string;
  description: string;
  unlocked_year: number;
  unlocked_month: number;
}

export interface TransferOffer {
  id: number;
  career_id: number;
  artist_id: number;
  artist_name?: string;
  from_competitor_id: number | null;
  competitor_name?: string | null;
  offer_type: 'poach' | 'raise_request' | 'distribution_deal';
  proposed_bonus: number;
  proposed_salary: number;
  proposed_split: number;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  expires_year: number;
  expires_month: number;
}

export interface MonthlyReport {
  year: number;
  month: number;
  revenue: number;
  expenses: number;
  profit: number;
  new_balance: number;
  new_equity: number;
  total_monthly_streams: number;
  total_digital_sales: number;
  releases_launched: string[];
  certifications_earned: string[];
  festivals_completed: string[];
  awards_held: boolean;
  highlights: string[];
}

export interface HistoricalTrackCredit {
  artist_name: string;
  role: 'main' | 'featured' | string;
}

export interface HistoricalTrackProducer {
  producer_name: string;
  role: string;
}

export interface HistoricalTrack {
  id: number;
  historical_release_id: number;
  disc_number: number;
  track_number: number;
  title: string;
  duration_sec: number | null;
  external_id: string;
  external_url: string;
  artists: HistoricalTrackCredit[];
  producers: HistoricalTrackProducer[];
}

export interface HistoricalRelease {
  id: number;
  career_id: number;
  artist_id: number;
  title: string;
  release_type: 'album' | 'single' | 'ep' | 'live' | 'compilation' | 'deluxe' | 'appears_on' | 'other' | string;
  release_date: string;
  cover_url: string;
  track_count: number;
  label_name: string;
  external_provider: string;
  external_id: string;
  external_url: string;
  musicbrainz_rg_id: string;
  tracks: HistoricalTrack[];
}

export interface ArtistPopularityPoint {
  year: number;
  month: number;
  popularity: number;
}

export interface ArtistCareerStats {
  total_simulated_streams: number;
  total_simulated_sales: number;
  total_simulated_revenue: number;
  peak_chart_position: number | null;
  awards_count: number;
  popularity_history: ArtistPopularityPoint[];
}

export interface RealArtistSearchResult {
  key: string;
  stage_name: string;
  real_name: string;
  photo_url: string;
  nationality: string;
  genres: string[];
  description: string;
  artist_type: string;
  popularity_hint: number;
  sources: string[];
  external_ids: Array<{
    provider: string;
    external_id: string;
    external_url: string;
  }>;
  already_imported?: boolean;
  existing_artist_id?: number;
}

export interface MarketNegotiation {
  id: number;
  career_id: number;
  artist_id: number;
  artist_name?: string;
  artist_photo?: string;
  artist_popularity?: number;
  artist_market_value?: number;
  artist_contract_status_type?: string;
  direction: 'outgoing' | 'incoming';
  negotiation_mode: 'label_buyout' | 'artist_approach';
  from_label_id: number | null;
  target_competitor_id: number | null;
  competitor_label_name?: string | null;
  competitor_corporate_group?: string | null;
  proposed_bonus: number;
  proposed_advance: number;
  proposed_salary: number;
  proposed_split: number;
  proposed_duration_months: number;
  master_rights_pct: number;
  exclusivity: number;
  projects_required: number;
  performance_bonus: number;
  special_conditions: string;
  buyout_offer: number;
  competitor_counter_buyout: number | null;
  competitor_counter_notes: string;
  artist_response_notes: string;
  status: 'pending' | 'counter_offer' | 'accepted' | 'rejected' | 'expired' | 'withdrawn';
  created_year: number;
  created_month: number;
  expires_year: number;
  expires_month: number;
}

export interface MarketTransfer {
  id: number;
  career_id: number;
  artist_id: number;
  artist_name: string;
  from_label_name: string;
  to_label_name: string;
  transfer_type: 'signing' | 'buyout' | 'renewal' | 'expiration' | string;
  transfer_fee: number;
  contract_summary: string;
  year: number;
  month: number;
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

export interface MarketSummary {
  total_artists: number;
  signed_player: number;
  free_agents: number;
  independent_artists: number;
  signed_competitor: number;
  unknown_affiliation: number;
  expiring_contracts: number;
  active_negotiations: number;
  recent_transfers_count: number;
  real_labels_count: number;
}

export interface PaginatedMarketArtistsResponse {
  items: Artist[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableGenres: string[];
  availableNationalities: string[];
  corporateGroups: string[];
}

export interface RealLabelProfileResponse {
  label: CompetitorLabel;
  parentLabel: { id: number; name: string; corporate_group: string; color: string } | null;
  subsidiaries: CompetitorLabel[];
  roster: Artist[];
  releases: Release[];
}

export interface ArtistProfileResponse {
  artist: Artist;
  externalIds: ArtistExternalId[];
  historicalReleases: HistoricalRelease[];
  historicalTotal: number;
  historicalPage: number;
  historicalPageSize: number;
  historicalTotalPages: number;
  gameReleases: Release[];
  contracts: Contract[];
  careerStats: ArtistCareerStats;
  awards: Award[];
  rankings: RankingEntry[];
  negotiations?: MarketNegotiation[];
  economicsBreakdown?: any;
}

export interface CareerState {
  career: Career;
  label: Label;
  competitors: CompetitorLabel[];
  artists: Artist[];
  contracts: Contract[];
  releases: Release[];
  monthlyStats: MonthlyStat[];
  rankings: RankingEntry[];
  rankingPeriods: Array<{ year: number; month: number }>;
  campaigns: MarketingCampaign[];
  festivals: Festival[];
  tours: Tour[];
  awards: Award[];
  transactions: Transaction[];
  news: NewsItem[];
  syncOffers: SyncOffer[];
  sublabels: Sublabel[];
  employees: Employee[];
  trends: TrendItem[];
  playlists: PlaylistItem[];
  rivalries: Rivalry[];
  crises: Crisis[];
  catalogs: MusicCatalog[];
  notifications: GameNotification[];
  annualReports: AnnualReport[];
  achievements: Achievement[];
  transferOffers: TransferOffer[];
  marketNegotiations?: MarketNegotiation[];
  marketTransfers?: MarketTransfer[];
  marketSummary?: MarketSummary;
  catalogSyncState?: CatalogSyncState;
}
