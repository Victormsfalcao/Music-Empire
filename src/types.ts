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
  artist_count?: number;
  release_count?: number;
  total_streams?: number;
}

export interface CareerHistoryEntry {
  year: number;
  month: number;
  event: string;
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
  status: 'free_agent' | 'signed_player' | 'signed_competitor';
  is_custom: number;
}

export interface Contract {
  id: number;
  career_id: number;
  artist_id: number;
  label_id: number;
  duration_months: number;
  signing_bonus: number;
  monthly_salary: number;
  royalty_split_artist: number;
  projects_required: number;
  projects_completed: number;
  start_year: number;
  start_month: number;
  end_year: number;
  end_month: number;
  months_remaining: number;
  status: 'active' | 'expiring' | 'completed' | 'terminated';
  renewal_requested: number;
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
}
