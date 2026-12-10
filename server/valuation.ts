export type MarketTierName =
  | 'Fenômeno Global'
  | 'Superstar Internacional'
  | 'Artista Internacional de Grande Porte'
  | 'Artista Consolidado'
  | 'Artista de Médio Porte'
  | 'Artista de Nicho'
  | 'Artista Emergente'
  | 'Artista Independente em Desenvolvimento';

export interface MarketTierConfig {
  tier: MarketTierName;
  rankOrder: number;
  minUsd: number;
  maxUsd: number;
  label: string;
  description: string;
  minLabelTierToSign: number;
}

export const MARKET_TIERS: MarketTierConfig[] = [
  {
    tier: 'Fenômeno Global',
    rankOrder: 8,
    minUsd: 50_000_000,
    maxUsd: 220_000_000,
    label: 'US$ 50M – US$ 200M+',
    description: 'Ícones mundiais com turnês de estádio, liderança contínua em charts globais e catálogo histórico de altíssimo valor.',
    minLabelTierToSign: 4,
  },
  {
    tier: 'Superstar Internacional',
    rankOrder: 7,
    minUsd: 20_000_000,
    maxUsd: 100_000_000,
    label: 'US$ 20M – US$ 100M',
    description: 'Estrelas globais multi-platina com presença dominante em múltiplos continentes e forte conversão comercial.',
    minLabelTierToSign: 3,
  },
  {
    tier: 'Artista Internacional de Grande Porte',
    rankOrder: 6,
    minUsd: 5_000_000,
    maxUsd: 30_000_000,
    label: 'US$ 5M – US$ 30M',
    description: 'Artistas de grande escala com relevância internacional comprovada, festivais principais e base sólida fora do país.',
    minLabelTierToSign: 3,
  },
  {
    tier: 'Artista Consolidado',
    rankOrder: 5,
    minUsd: 1_000_000,
    maxUsd: 10_000_000,
    label: 'US$ 1M – US$ 10M',
    description: 'Nomes estabelecidos com forte domínio nacional/regional, catálogo rentável e público fiel recorrente.',
    minLabelTierToSign: 2,
  },
  {
    tier: 'Artista de Médio Porte',
    rankOrder: 4,
    minUsd: 200_000,
    maxUsd: 2_000_000,
    label: 'US$ 200K – US$ 2M',
    description: 'Artistas em rotação frequente, boa tração em playlists e turnês regulares de casas médias e festivais.',
    minLabelTierToSign: 1,
  },
  {
    tier: 'Artista de Nicho',
    rankOrder: 3,
    minUsd: 50_000,
    maxUsd: 500_000,
    label: 'US$ 50K – US$ 500K',
    description: 'Projetos com alta relevância cultural, crítica favorável ou base engajada em segmentos específicos.',
    minLabelTierToSign: 1,
  },
  {
    tier: 'Artista Emergente',
    rankOrder: 2,
    minUsd: 15_000,
    maxUsd: 150_000,
    label: 'US$ 15K – US$ 150K',
    description: 'Novos talentos ganhando tração inicial em cenas locais, redes e playlists de descoberta.',
    minLabelTierToSign: 1,
  },
  {
    tier: 'Artista Independente em Desenvolvimento',
    rankOrder: 1,
    minUsd: 5_000,
    maxUsd: 60_000,
    label: 'US$ 5K – US$ 60K',
    description: 'Artistas no início da construção de audiência e catálogo, acessíveis para gravadoras independentes.',
    minLabelTierToSign: 1,
  },
];

const TIER_MAP = new Map(MARKET_TIERS.map((t) => [t.tier, t]));

export function getTierConfig(tier: string | null | undefined): MarketTierConfig {
  return TIER_MAP.get(tier as MarketTierName) || MARKET_TIERS[MARKET_TIERS.length - 1];
}

export function formatUSD(value: number | null | undefined, decimals = 0): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 'US$ 0';
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${num < 0 ? '-' : ''}US$ ${formatted}`;
}

export function formatCompactUSD(value: number | null | undefined): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 'US$ 0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) return `${sign}US$ ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}US$ ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}US$ ${(abs / 1_000).toFixed(1)}K`;
  return formatUSD(num, 0);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function roundUsdToScale(val: number): number {
  const n = Math.max(1000, val);
  if (n >= 50_000_000) return Math.round(n / 250_000) * 250_000;
  if (n >= 10_000_000) return Math.round(n / 100_000) * 100_000;
  if (n >= 1_000_000) return Math.round(n / 25_000) * 25_000;
  if (n >= 200_000) return Math.round(n / 5_000) * 5_000;
  if (n >= 50_000) return Math.round(n / 2_500) * 2_500;
  return Math.round(n / 500) * 500;
}

export interface PopularityIndicatorsInput {
  stageName: string;
  nationality?: string;
  genres?: string[];
  chartRank?: number | null;
  deezerFans?: number | null;
  spotifyPopularity?: number | null;
  historicalReleaseCount?: number | null;
  seedOverall?: number | null;
  seedNational?: number | null;
  seedInternational?: number | null;
  talent?: number | null;
  potential?: number | null;
  reputation?: number | null;
  engagement?: number | null;
  culturalRelevance?: number | null;
  commercialPotential?: number | null;
  trendScore?: number | null;
  trendReason?: string | null;
  existingGlobal?: number | null;
  existingRegional?: number | null;
  existingRecent?: number | null;
  existingHistorical?: number | null;
  existingPublicRecognition?: number | null;
  existingCommercialRelevance?: number | null;
  existingCatalogStrength?: number | null;
  hasRealLabel?: boolean;
  labelSizeTier?: number;
  sourcesCount?: number;
}

export interface ArtistPopularityProfile {
  popularity_overall: number;
  popularity_global: number;
  popularity_international: number;
  popularity_national: number;
  popularity_regional: number;
  popularity_recent: number;
  popularity_historical: number;
  fan_engagement: number;
  public_recognition: number;
  commercial_relevance: number;
  cultural_relevance: number;
  catalog_strength: number;
  trend_score: number;
  trend_reason: string;
  market_tier: MarketTierName;
  market_value: number;
  estimated_data_notes: string;
}

function deterministicUnit(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

export function classifyMarketTier(ind: {
  popularity_overall: number;
  popularity_global: number;
  popularity_national: number;
  commercial_relevance: number;
  public_recognition: number;
  cultural_relevance: number;
  catalog_strength: number;
  fan_engagement: number;
}): MarketTierName {
  const {
    popularity_overall,
    popularity_global,
    popularity_national,
    commercial_relevance,
    public_recognition,
    cultural_relevance,
    catalog_strength,
    fan_engagement,
  } = ind;

  if (
    popularity_overall >= 93 &&
    popularity_global >= 90 &&
    commercial_relevance >= 90 &&
    public_recognition >= 88
  ) {
    return 'Fenômeno Global';
  }
  if (
    popularity_overall >= 87 &&
    popularity_global >= 80 &&
    commercial_relevance >= 82
  ) {
    return 'Superstar Internacional';
  }
  if (
    popularity_overall >= 80 &&
    popularity_global >= 68 &&
    commercial_relevance >= 72
  ) {
    return 'Artista Internacional de Grande Porte';
  }
  if (
    popularity_overall >= 72 &&
    (commercial_relevance >= 66 || catalog_strength >= 74 || popularity_national >= 84)
  ) {
    return 'Artista Consolidado';
  }
  if (popularity_overall >= 60 && (popularity_overall >= 62 || popularity_national >= 68)) {
    return 'Artista de Médio Porte';
  }
  if (
    (popularity_overall >= 46 && (cultural_relevance >= 62 || fan_engagement >= 68)) ||
    popularity_overall >= 50
  ) {
    return 'Artista de Nicho';
  }
  if (popularity_overall >= 33) {
    return 'Artista Emergente';
  }
  return 'Artista Independente em Desenvolvimento';
}

export function computeMarketValueFromIndicators(ind: {
  market_tier: MarketTierName;
  popularity_overall: number;
  popularity_global: number;
  popularity_national: number;
  commercial_relevance: number;
  catalog_strength: number;
  fan_engagement: number;
  public_recognition: number;
  cultural_relevance: number;
  potential: number;
  trend_score: number;
  stage_name?: string;
}): number {
  const cfg = getTierConfig(ind.market_tier);
  // Continuous structural positioning within the tier [0..1]
  const structural =
    ind.popularity_overall * 0.30 +
    ind.popularity_global * 0.20 +
    ind.commercial_relevance * 0.22 +
    ind.catalog_strength * 0.12 +
    ind.public_recognition * 0.08 +
    ind.fan_engagement * 0.05 +
    ind.potential * 0.03;

  const tierScoreBands: Record<MarketTierName, [number, number]> = {
    'Fenômeno Global': [91, 98.5],
    'Superstar Internacional': [83, 93],
    'Artista Internacional de Grande Porte': [74, 85],
    'Artista Consolidado': [66, 79],
    'Artista de Médio Porte': [56, 70],
    'Artista de Nicho': [44, 60],
    'Artista Emergente': [31, 47],
    'Artista Independente em Desenvolvimento': [16, 35],
  };

  const [low, high] = tierScoreBands[ind.market_tier];
  let norm = clamp((structural - low) / Math.max(1, high - low), 0, 1);

  // Small deterministic individuality + modest trend premium (+- 10%, never explodes tier)
  const jitter = (deterministicUnit(ind.stage_name || 'artist') - 0.5) * 0.08;
  const trendAdj = ((clamp(ind.trend_score, 0, 100) - 50) / 50) * 0.10;
  norm = clamp(norm + jitter * 0.4 + trendAdj * 0.25, 0.03, 0.98);

  // Non-linear curve inside tier so top icons stand out cleanly
  const curved = Math.pow(norm, 1.15);
  const baseValue = cfg.minUsd + curved * (cfg.maxUsd - cfg.minUsd);
  return roundUsdToScale(baseValue);
}

export function computeArtistPopularityProfile(input: PopularityIndicatorsInput): ArtistPopularityProfile {
  const unit = deterministicUnit(input.stageName);

  // Derive realistic base from chartRank / deezerFans / spotifyPopularity / seedOverall
  let rankSignal = 45;
  if (input.chartRank && input.chartRank > 0) {
    if (input.chartRank <= 8) rankSignal = 95 - (input.chartRank - 1) * 0.5;
    else if (input.chartRank <= 25) rankSignal = 91 - ((input.chartRank - 8) / 17) * 8;
    else if (input.chartRank <= 100) rankSignal = 83 - ((input.chartRank - 25) / 75) * 14;
    else if (input.chartRank <= 350) rankSignal = 69 - ((input.chartRank - 100) / 250) * 16;
    else if (input.chartRank <= 750) rankSignal = 53 - ((input.chartRank - 350) / 400) * 14;
    else rankSignal = 39 - Math.min(12, ((input.chartRank - 750) / 300) * 12);
  }

  let fanSignal = 0;
  if (input.deezerFans && input.deezerFans > 0) {
    const logFans = Math.log10(Math.max(10, input.deezerFans)); // 1..8
    // 10M fans -> ~95, 1M -> ~82, 200k -> ~70, 40k -> ~56, 5k -> ~40, 500 -> ~25
    fanSignal = clamp(Math.round((logFans - 1.4) * 14.8), 18, 97);
  }

  const spSignal = input.spotifyPopularity ? clamp(Number(input.spotifyPopularity), 15, 99) : 0;
  const seedBase = input.seedOverall ? clamp(Number(input.seedOverall), 15, 99) : 0;

  let basePop = seedBase || spSignal || fanSignal || (input.chartRank ? rankSignal : 34);
  if (!seedBase) {
    const signals = [
      input.chartRank ? rankSignal : null,
      fanSignal > 0 ? fanSignal : null,
      spSignal > 0 ? spSignal : null,
    ].filter((x): x is number => x !== null);
    if (signals.length > 0) {
      basePop = Math.round(signals.reduce((a, b) => a + b, 0) / signals.length);
    }
  }

  const nat = clamp(
    Math.round(input.seedNational ?? (basePop + (input.nationality === 'Brasil' ? 6 : 2))),
    15,
    99
  );
  const intl = clamp(
    Math.round(
      input.existingGlobal ??
        input.seedInternational ??
        (basePop >= 88 ? basePop - 1 : basePop - 8 - Math.round(unit * 6))
    ),
    10,
    98
  );

  const regional = clamp(
    Math.round(input.existingRegional ?? (nat * 0.65 + intl * 0.35 + (unit - 0.5) * 6)),
    14,
    98
  );

  const histReleases = Number(input.historicalReleaseCount || 0);
  const catalogBonus = histReleases >= 15 ? 8 : histReleases >= 8 ? 5 : histReleases >= 3 ? 2 : -4;
  const rep = clamp(Math.round(input.reputation ?? (basePop * 0.78 + 16)), 20, 99);
  const talent = clamp(Math.round(input.talent ?? (basePop * 0.55 + 34 + unit * 6)), 40, 99);
  const potential = clamp(Math.round(input.potential ?? Math.max(talent + 3, 62 + unit * 28)), 45, 99);
  const engagement = clamp(Math.round(input.engagement ?? (basePop * 0.72 + 18 + (unit - 0.5) * 8)), 25, 99);

  const popularity_historical = clamp(
    Math.round(input.existingHistorical ?? (rep * 0.55 + basePop * 0.35 + catalogBonus)),
    15,
    99
  );

  const catalog_strength = clamp(
    Math.round(
      input.existingCatalogStrength ??
        (popularity_historical * 0.62 + talent * 0.25 + catalogBonus * 1.3 + (input.hasRealLabel ? 4 : -2))
    ),
    15,
    99
  );

  const public_recognition = clamp(
    Math.round(
      input.existingPublicRecognition ??
        (intl * 0.45 + nat * 0.35 + popularity_historical * 0.20 + (input.labelSizeTier && input.labelSizeTier >= 4 ? 3 : 0))
    ),
    12,
    99
  );

  const commercial_relevance = clamp(
    Math.round(
      input.existingCommercialRelevance ??
        (basePop * 0.48 + intl * 0.28 + nat * 0.14 + engagement * 0.10 + (input.hasRealLabel ? 2 : -3))
    ),
    12,
    99
  );

  const cultural_relevance = clamp(
    Math.round(input.culturalRelevance ?? (rep * 0.48 + talent * 0.32 + popularity_historical * 0.20)),
    20,
    99
  );

  const trend_score = clamp(
    Math.round(input.trendScore ?? (basePop * 0.55 + (unit * 32) + (input.chartRank && input.chartRank <= 30 ? 12 : 0))),
    10,
    98
  );

  const popularity_recent = clamp(
    Math.round(input.existingRecent ?? (basePop * 0.65 + trend_score * 0.35)),
    12,
    99
  );

  // Structural consolidated formula: recent viral spikes cannot jump an artist to Fenômeno Global
  const consolidatedRaw =
    intl * 0.25 +
    nat * 0.15 +
    regional * 0.09 +
    popularity_historical * 0.14 +
    commercial_relevance * 0.17 +
    public_recognition * 0.10 +
    catalog_strength * 0.06 +
    engagement * 0.04;

  // Allow recent momentum only a gentle +/- 3.5 pt nudge
  const recentDelta = clamp((popularity_recent - consolidatedRaw) * 0.14, -3.5, 3.5);
  const popularity_overall = clamp(Math.round(consolidatedRaw + recentDelta), 14, 99);

  const market_tier = classifyMarketTier({
    popularity_overall,
    popularity_global: intl,
    popularity_national: nat,
    commercial_relevance,
    public_recognition,
    cultural_relevance,
    catalog_strength,
    fan_engagement: engagement,
  });

  const market_value = computeMarketValueFromIndicators({
    market_tier,
    popularity_overall,
    popularity_global: intl,
    popularity_national: nat,
    commercial_relevance,
    catalog_strength,
    fan_engagement: engagement,
    public_recognition,
    cultural_relevance,
    potential,
    trend_score,
    stage_name: input.stageName,
  });

  const trend_reason =
    input.trendReason ||
    (trend_score >= 80
      ? 'Alta tração em playlists globais e circulação recente em mídia'
      : trend_score >= 60
        ? 'Fluxo estável de descobertas em plataformas e redes'
        : 'Base orgânica sustentada por catálogo existente');

  const estimated_data_notes =
    input.sourcesCount && input.sourcesCount > 0
      ? 'Sinais base de plataformas reais (Deezer/MusicBrainz/iTunes/Spotify) combinados a indicadores de simulação do Music Empire (trend, engajamento, força de catálogo e valor USD).'
      : 'Indicadores regionais, força comercial e valuation USD calculados pelo modelo econômico do Music Empire sobre dados reais catalogados.';

  return {
    popularity_overall,
    popularity_global: intl,
    popularity_international: intl,
    popularity_national: nat,
    popularity_regional: regional,
    popularity_recent,
    popularity_historical,
    fan_engagement: engagement,
    public_recognition,
    commercial_relevance,
    cultural_relevance,
    catalog_strength,
    trend_score,
    trend_reason,
    market_tier,
    market_value,
    estimated_data_notes,
  };
}

export interface EconomicsBreakdownFactor {
  label: string;
  impact: string;
  detail: string;
}

export interface ArtistEconomicsBreakdown {
  currency: 'USD';
  market_tier: MarketTierName;
  tier_range_label: string;
  market_value: number;
  hiring_cost_min: number;
  hiring_cost_max: number;
  recommended_signing_bonus: number;
  recommended_advance: number;
  recommended_salary: number;
  recommended_royalty_split: number;
  recommended_marketing_commitment: number;
  recommended_production_budget: number;
  recommended_creative_freedom: number;
  transfer_cost_estimate: number;
  termination_penalty_estimate: number;
  transfer_blocked: boolean;
  transfer_block_reason: string;
  can_afford_signing: boolean;
  can_afford_transfer: boolean;
  affordability_reason: string;
  factors: EconomicsBreakdownFactor[];
}

export function calculateArtistEconomicsBreakdown(params: {
  artist: {
    id: number;
    stage_name: string;
    status: string;
    market_tier?: string;
    market_value: number;
    popularity_overall: number;
    popularity_global?: number;
    popularity_international?: number;
    popularity_national?: number;
    commercial_relevance?: number;
    catalog_strength?: number;
    cultural_relevance?: number;
    potential?: number;
    trend_score?: number;
    contract_months_remaining?: number;
    switch_interest?: number;
    contract_status_type?: string;
  };
  playerLabel: {
    id: number;
    name: string;
    balance: number;
    equity: number;
    reputation: number;
    size_tier: number;
  };
  holdingCompetitor?: {
    id: number;
    name: string;
    budget: number;
    reputation: number;
    prestige: number;
    size_tier?: number;
  } | null;
  competitorRosterValues?: number[];
  activeContract?: {
    monthly_salary: number;
    months_remaining: number;
    termination_penalty?: number;
  } | null;
}): ArtistEconomicsBreakdown {
  const { artist, playerLabel, holdingCompetitor, competitorRosterValues = [], activeContract } = params;
  const mv = Math.max(5000, Number(artist.market_value) || 50000);
  const tierName = (artist.market_tier as MarketTierName) || classifyMarketTier({
    popularity_overall: artist.popularity_overall || 50,
    popularity_global: artist.popularity_global ?? artist.popularity_international ?? 45,
    popularity_national: artist.popularity_national ?? 55,
    commercial_relevance: artist.commercial_relevance ?? 50,
    public_recognition: artist.popularity_overall || 50,
    cultural_relevance: artist.cultural_relevance ?? 55,
    catalog_strength: artist.catalog_strength ?? 50,
    fan_engagement: 60,
  });
  const tierCfg = getTierConfig(tierName);

  // Signing package proportions adapt cleanly by market scale
  const tierIdx = tierCfg.rankOrder; // 1..8
  const bonusPct = tierIdx >= 7 ? 0.22 : tierIdx >= 5 ? 0.18 : 0.15;
  const advancePct = tierIdx >= 7 ? 0.20 : tierIdx >= 5 ? 0.16 : 0.12;
  const mktPct = tierIdx >= 7 ? 0.12 : tierIdx >= 5 ? 0.16 : 0.20;
  const prodPct = tierIdx >= 7 ? 0.06 : tierIdx >= 5 ? 0.09 : 0.14;

  const recommended_signing_bonus = roundUsdToScale(mv * bonusPct);
  const recommended_advance = roundUsdToScale(mv * advancePct);
  const recommended_salary = Math.max(
    450,
    Math.round((mv * (tierIdx >= 7 ? 0.0032 : tierIdx >= 5 ? 0.0055 : 0.011)) / 50) * 50
  );
  const recommended_marketing_commitment = roundUsdToScale(Math.max(4000, mv * mktPct));
  const recommended_production_budget = roundUsdToScale(Math.max(3000, mv * prodPct));

  const recommended_royalty_split = Number(
    clamp(0.18 + (tierIdx - 1) * 0.036 + ((artist.cultural_relevance || 50) > 85 ? 0.02 : 0), 0.18, 0.48).toFixed(2)
  );
  const recommended_creative_freedom = clamp(
    Math.round(45 + (artist.cultural_relevance || 55) * 0.35 + (tierIdx >= 6 ? 10 : 0)),
    35,
    92
  );

  // Transfer cost calculation for artists signed by competitor labels
  let transfer_cost_estimate = 0;
  let transfer_blocked = false;
  let transfer_block_reason = '';

  const monthsRem = Math.max(0, Number(artist.contract_months_remaining || 0));
  const switchInt = clamp(Number(artist.switch_interest ?? 45), 5, 95);

  // Roster rank importance to holding label
  let rosterRankFactor = 1.0;
  let rosterImportanceLabel = 'Peça padrão do elenco';
  if (competitorRosterValues.length > 0) {
    const sorted = [...competitorRosterValues].sort((a, b) => b - a);
    const pos = sorted.findIndex((v) => mv >= v);
    const percentile = pos === -1 ? 1 : pos / sorted.length;
    if (percentile <= 0.15) {
      rosterRankFactor = 1.38;
      rosterImportanceLabel = 'Principal estrela do elenco concorrente (+38%)';
    } else if (percentile <= 0.35) {
      rosterRankFactor = 1.18;
      rosterImportanceLabel = 'Ativo estratégico prioritário (+18%)';
    } else if (percentile >= 0.75) {
      rosterRankFactor = 0.88;
      rosterImportanceLabel = 'Menor prioridade comercial na gravadora atual (-12%)';
    }
  }

  if (artist.status === 'signed_competitor' && holdingCompetitor) {
    const timeFactor = 0.38 + Math.min(36, monthsRem) / 26; // ~0.38 to ~1.76
    const interestDiscount = switchInt >= 70 ? 0.82 : switchInt <= 20 ? 1.24 : 1.0;
    const labelPrestigeMult = 0.9 + ((holdingCompetitor.prestige || 75) / 100) * 0.25;
    const distDiscount = artist.contract_status_type === 'distribution' ? 0.55 : 1.0;

    transfer_cost_estimate = roundUsdToScale(
      mv * timeFactor * rosterRankFactor * interestDiscount * labelPrestigeMult * distDiscount
    );

    if (
      tierCfg.rankOrder >= 7 &&
      monthsRem >= 18 &&
      switchInt < 22 &&
      (holdingCompetitor.size_tier || 4) >= 4
    ) {
      transfer_blocked = true;
      transfer_block_reason = `${holdingCompetitor.name} considera ${artist.stage_name} inegociável com ${monthsRem} meses de contrato protegido restantes.`;
    }
  }

  const hiring_cost_min = roundUsdToScale(
    (recommended_signing_bonus + recommended_advance) * 0.8 + transfer_cost_estimate * 0.85
  );
  const hiring_cost_max = roundUsdToScale(
    (recommended_signing_bonus + recommended_advance) * 1.35 + transfer_cost_estimate * 1.25
  );

  const termination_penalty_estimate = activeContract
    ? Math.max(
        2500,
        roundUsdToScale(
          activeContract.termination_penalty && activeContract.termination_penalty > 0
            ? activeContract.termination_penalty
            : activeContract.monthly_salary * Math.max(1, activeContract.months_remaining) * 0.45 + mv * 0.12
        )
      )
    : roundUsdToScale(mv * 0.14);

  const minCashForSign = recommended_signing_bonus + recommended_advance;
  const minCashForTransfer = minCashForSign + transfer_cost_estimate;

  let can_afford_signing = playerLabel.balance >= minCashForSign * 0.78;
  let can_afford_transfer = playerLabel.balance >= minCashForTransfer * 0.82;
  let affordability_reason = '';

  if (playerLabel.size_tier < tierCfg.minLabelTierToSign && artist.status !== 'signed_player') {
    if (tierCfg.rankOrder >= 7 && playerLabel.balance < hiring_cost_min) {
      can_afford_signing = false;
      can_afford_transfer = false;
      affordability_reason = `Artista de nível ${tierName} exige caixa mínimo estimado de ${formatUSD(hiring_cost_min)} e estrutura compatível (Porte ${tierCfg.minLabelTierToSign}+).`;
    } else if (tierCfg.rankOrder >= 7 && playerLabel.size_tier <= 2) {
      can_afford_signing = false;
      can_afford_transfer = false;
      affordability_reason = `Gravadoras independentes iniciais (Porte ${playerLabel.size_tier}) ainda não têm estrutura nem poder financeiro para contratar um ${tierName}.`;
    }
  }

  if (!affordability_reason && !can_afford_signing && artist.status === 'free_agent') {
    affordability_reason = `Saldo atual (${formatUSD(playerLabel.balance)}) abaixo da faixa mínima de entrada (${formatUSD(hiring_cost_min)}).`;
  } else if (!affordability_reason && !can_afford_transfer && artist.status === 'signed_competitor') {
    affordability_reason = `Negociação com passe exige pelo menos ${formatUSD(minCashForTransfer)} para cobrir luvas, adiantamento e liberação.`;
  } else if (transfer_blocked) {
    can_afford_transfer = false;
    affordability_reason = transfer_block_reason;
  }

  const factors: EconomicsBreakdownFactor[] = [
    {
      label: 'Nível de Mercado',
      impact: tierName,
      detail: `Faixa referencial ${tierCfg.label} · Popularidade consolidada ${artist.popularity_overall}/100 e alcance global ${artist.popularity_global ?? artist.popularity_international ?? 45}/100.`,
    },
    {
      label: 'Força Comercial & Catálogo',
      impact: `${artist.commercial_relevance ?? 50}/100 · Catálogo ${artist.catalog_strength ?? 50}/100`,
      detail: 'Sustentação de receita em streaming, vendas, licenciamento e força da discografia histórica.',
    },
    {
      label: 'Momento / Tendência Atual',
      impact: `Trend ${artist.trend_score ?? 50}/100`,
      detail: 'O trend gera prêmio/desconto moderado de negociação sem distorcer a categoria consolidada do artista.',
    },
  ];

  if (artist.status === 'signed_competitor' && holdingCompetitor) {
    factors.push({
      label: 'Custo de Transferência / Multa',
      impact: formatUSD(transfer_cost_estimate),
      detail: `${holdingCompetitor.name} · ${monthsRem} meses restantes · ${rosterImportanceLabel}.`,
    });
  }

  return {
    currency: 'USD',
    market_tier: tierName,
    tier_range_label: tierCfg.label,
    market_value: mv,
    hiring_cost_min,
    hiring_cost_max,
    recommended_signing_bonus,
    recommended_advance,
    recommended_salary,
    recommended_royalty_split,
    recommended_marketing_commitment,
    recommended_production_budget,
    recommended_creative_freedom,
    transfer_cost_estimate,
    termination_penalty_estimate,
    transfer_blocked,
    transfer_block_reason,
    can_afford_signing,
    can_afford_transfer,
    affordability_reason,
    factors,
  };
}

export function scoreContractPackage(params: {
  marketValue: number;
  artistGenres: string[];
  artistPopularity: number;
  artistCulturalRelevance: number;
  signingBonus: number;
  advanceAmount: number;
  monthlySalary: number;
  durationMonths: number;
  royaltySplit: number;
  marketingCommitment: number;
  productionCommitment: number;
  creativeFreedom: number;
  masterRightsPct: number;
  exclusivity: number;
  labelReputation: number;
  labelSizeTier: number;
  labelGenres: string[];
  arBonus?: number;
  relationshipScore?: number;
}): {
  totalScore: number;
  financialScore: number;
  structuralScore: number;
  reputationScore: number;
  freedomScore: number;
} {
  const mv = Math.max(5000, params.marketValue);
  const totalCashValue =
    params.signingBonus +
    params.advanceAmount +
    params.monthlySalary * params.durationMonths * 0.65;

  // Cash normalized relative to artist's USD valuation (1.0 = ~50% of MV over contract)
  const financialRatio = totalCashValue / (mv * 0.48);
  const financialScore = clamp(financialRatio * 45, 0, 75);

  // Commitments + royalty split proportional to MV
  const commitRatio =
    (params.marketingCommitment + params.productionCommitment * 0.85) / (mv * 0.24);
  const splitScore = clamp(((params.royaltySplit - 0.15) / 0.35) * 20, 0, 24);
  const mastersScore = clamp(((100 - params.masterRightsPct) / 60) * 8 + (params.exclusivity ? 0 : 4), 0, 12);
  const structuralScore = clamp(commitRatio * 14 + splitScore + mastersScore, 0, 48);

  // Label stature vs artist tier
  const genreMatch = params.artistGenres.some((g) => params.labelGenres.includes(g)) ? 5 : 0;
  const relBonus = params.relationshipScore ? ((params.relationshipScore - 50) / 50) * 6 : 0;
  const arLift = (params.arBonus || 0) * 14;
  const repGapPenalty =
    params.artistPopularity >= 85 && params.labelSizeTier <= 2 ? -14 : 0;
  const reputationScore = clamp(
    (params.labelReputation / 100) * 20 + params.labelSizeTier * 2.2 + genreMatch + relBonus + arLift + repGapPenalty,
    2,
    40
  );

  // Creative freedom weight rises for cultural/indie artists
  const freedomWeight = params.artistCulturalRelevance >= 78 ? 0.22 : 0.14;
  const freedomScore = clamp(params.creativeFreedom * freedomWeight, 3, 22);

  const totalScore = Math.round((financialScore + structuralScore + reputationScore + freedomScore) * 10) / 10;
  return {
    totalScore,
    financialScore: Math.round(financialScore * 10) / 10,
    structuralScore: Math.round(structuralScore * 10) / 10,
    reputationScore: Math.round(reputationScore * 10) / 10,
    freedomScore: Math.round(freedomScore * 10) / 10,
  };
}

export interface CompetingBid {
  competitor_id: number;
  label_name: string;
  corporate_group: string;
  color: string;
  proposed_bonus: number;
  proposed_advance: number;
  proposed_salary: number;
  proposed_split: number;
  marketing_commitment: number;
  production_commitment: number;
  creative_freedom: number;
  label_reputation: number;
  package_score: number;
  rationale: string;
}

export function generateCompetingBidsForArtist(params: {
  artist: {
    id: number;
    stage_name: string;
    genres: string[];
    popularity_overall: number;
    market_value: number;
    market_tier?: string;
    cultural_relevance?: number;
    competitor_label_id?: number | null;
    status: string;
  };
  competitors: Array<{
    id: number;
    name: string;
    corporate_group: string;
    color: string;
    budget: number;
    reputation: number;
    prestige: number;
    size_tier: number;
    focus_genres: string[];
    is_acquired: number;
  }>;
  year: number;
  month: number;
}): CompetingBid[] {
  const { artist, competitors, year, month } = params;
  const tierCfg = getTierConfig(artist.market_tier);
  // Emerging/early indies rarely trigger multi-major bidding wars; mid+ or hot free agents do
  const mv = Math.max(5000, artist.market_value);
  const seed = deterministicUnit(`${artist.id}:${year}:${month}:${artist.stage_name}`);

  // Determine max competing bidders (0 to 3)
  let maxBidders = 0;
  if (tierCfg.rankOrder >= 6) maxBidders = seed > 0.25 ? 3 : 2;
  else if (tierCfg.rankOrder >= 4) maxBidders = seed > 0.3 ? 2 : 1;
  else if (tierCfg.rankOrder >= 3 && seed > 0.45) maxBidders = 1;
  else if (seed > 0.72) maxBidders = 1;

  if (maxBidders === 0) return [];

  const eligible = competitors
    .filter((c) => c.is_acquired === 0 && c.id !== artist.competitor_label_id)
    .filter((c) => c.budget >= mv * 0.45)
    .map((c) => {
      const genreOverlap = artist.genres.filter((g) => c.focus_genres.includes(g)).length;
      const tierFit = Math.abs((c.size_tier || 3) - Math.min(5, Math.max(2, Math.ceil(tierCfg.rankOrder * 0.65))));
      const score = genreOverlap * 25 + (5 - tierFit) * 12 + c.reputation * 0.4 + deterministicUnit(`${c.id}:${artist.id}`) * 15;
      return { comp: c, score, genreOverlap };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxBidders);

  return eligible.map(({ comp, genreOverlap }, idx) => {
    const variance = 0.88 + deterministicUnit(`${comp.name}:${artist.stage_name}:${idx}`) * 0.30;
    const isIndie = (comp.size_tier || 3) <= 3;

    // Majors push larger marketing/cash, indies offer more creative freedom and royalty split
    const proposed_bonus = roundUsdToScale(mv * (isIndie ? 0.14 : 0.20) * variance);
    const proposed_advance = roundUsdToScale(mv * (isIndie ? 0.11 : 0.18) * variance);
    const proposed_salary = Math.max(500, Math.round((mv * 0.005 * variance) / 50) * 50);
    const proposed_split = Number(
      clamp((isIndie ? 0.34 : 0.26) + (tierCfg.rankOrder >= 6 ? 0.08 : 0) + idx * 0.02, 0.20, 0.48).toFixed(2)
    );
    const marketing_commitment = roundUsdToScale(mv * (isIndie ? 0.13 : 0.20) * variance);
    const production_commitment = roundUsdToScale(mv * 0.09 * variance);
    const creative_freedom = clamp(Math.round(isIndie ? 80 + seed * 12 : 52 + seed * 20), 42, 95);

    const scored = scoreContractPackage({
      marketValue: mv,
      artistGenres: artist.genres,
      artistPopularity: artist.popularity_overall,
      artistCulturalRelevance: artist.cultural_relevance ?? 55,
      signingBonus: proposed_bonus,
      advanceAmount: proposed_advance,
      monthlySalary: proposed_salary,
      durationMonths: 24,
      royaltySplit: proposed_split,
      marketingCommitment: marketing_commitment,
      productionCommitment: production_commitment,
      creativeFreedom: creative_freedom,
      masterRightsPct: isIndie ? 60 : 80,
      exclusivity: 1,
      labelReputation: comp.reputation,
      labelSizeTier: comp.size_tier || 4,
      labelGenres: comp.focus_genres,
    });

    const rationale = isIndie
      ? `Pacote autoral com ${creative_freedom}% de liberdade criativa e foco em ${genreOverlap > 0 ? artist.genres[0] : 'desenvolvimento artístico'}.`
      : `Estrutura global de marketing (${formatCompactUSD(marketing_commitment)}) e forte alcance em ${comp.corporate_group || comp.name}.`;

    return {
      competitor_id: comp.id,
      label_name: comp.name,
      corporate_group: comp.corporate_group || comp.name,
      color: comp.color,
      proposed_bonus,
      proposed_advance,
      proposed_salary,
      proposed_split,
      marketing_commitment,
      production_commitment,
      creative_freedom,
      label_reputation: comp.reputation,
      package_score: scored.totalScore,
      rationale,
    };
  });
}
