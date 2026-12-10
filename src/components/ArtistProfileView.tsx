import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, Handshake, RefreshCw } from 'lucide-react';
import { api } from '../api';
import type { ArtistProfileResponse, CareerState, HistoricalRelease, MarketNegotiation } from '../types';
import { formatCompactNumber, formatCurrency, formatDuration, formatMonthYear } from '../utils/format';
import { ChartCanvas } from './ChartCanvas';
import { MediaAvatar } from './LabelLogo';

interface ArtistProfileViewProps {
  careerId: number;
  artistId: number;
  state: CareerState;
  onBack: () => void;
  onStateUpdate: (next: CareerState) => void;
  onNavigateToReleases: () => void;
}

const RELEASE_TYPE_LABELS: Record<string, string> = {
  all: 'Todos',
  album: 'Álbuns de Estúdio',
  single: 'Singles',
  ep: 'EPs',
  live: 'Ao Vivo',
  compilation: 'Compilações',
  deluxe: 'Edições Deluxe',
  appears_on: 'Participações',
  other: 'Outros',
};

const CONTRACT_STATUS_LABELS: Record<string, string> = {
  signed: 'Contrato Exclusivo',
  subsidiary: 'Selo Subsidiário',
  distribution: 'Distribuição / Parceria',
  independent: 'Independente',
  unknown: 'Desconhecida / Não confirmada',
};

export function ArtistProfileView({
  careerId,
  artistId,
  state,
  onBack,
  onStateUpdate,
  onNavigateToReleases,
}: ArtistProfileViewProps) {
  const [profile, setProfile] = useState<ArtistProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const [activeSection, setActiveSection] = useState<'real' | 'game'>('real');
  const [releaseTypeFilter, setReleaseTypeFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [expandedReleaseIds, setExpandedReleaseIds] = useState<Record<number, boolean>>({});

  // Contract negotiation state
  const [durationMonths, setDurationMonths] = useState(18);
  const [signingBonus, setSigningBonus] = useState(100000);
  const [advanceAmount, setAdvanceAmount] = useState(25000);
  const [monthlySalary, setMonthlySalary] = useState(4000);
  const [royaltySplit, setRoyaltySplit] = useState(25);
  const [projectsRequired, setProjectsRequired] = useState(2);
  const [exclusivity, setExclusivity] = useState(true);
  const [contractType, setContractType] = useState<'exclusive' | 'distribution' | 'partnership'>('exclusive');
  const [masterRightsPct, setMasterRightsPct] = useState(80);
  const [distributionRights, setDistributionRights] = useState('Exclusiva Global');
  const [autoRenew, setAutoRenew] = useState(false);
  const [negotiationMode, setNegotiationMode] = useState<'label_buyout' | 'artist_approach'>('label_buyout');
  const [buyoutOffer, setBuyoutOffer] = useState(250000);
  const [performanceBonus, setPerformanceBonus] = useState(50000);
  const [specialConditions, setSpecialConditions] = useState('');
  const [contractBusy, setContractBusy] = useState(false);

  const loadProfile = useCallback(
    async (targetPage = page, targetType = releaseTypeFilter) => {
      setLoading(true);
      setError('');
      try {
        const res = await api.getArtistProfile(careerId, artistId, {
          page: targetPage,
          pageSize: 10,
          releaseType: targetType,
        });
        setProfile(res);
        setSigningBonus(Math.round(res.artist.market_value * 0.55));
        setAdvanceAmount(Math.round(res.artist.market_value * 0.15));
        setMonthlySalary(Math.max(2000, Math.round(res.artist.market_value * 0.015)));
        setBuyoutOffer(
          Math.round(
            res.artist.market_value *
              (0.45 + Math.max(1, res.artist.contract_months_remaining || 12) * 0.032) *
              (res.artist.contract_status_type === 'distribution' ? 0.55 : 1)
          )
        );
        setPerformanceBonus(Math.round(res.artist.market_value * 0.1));
        if (
          res.artist.status === 'signed_competitor' &&
          ((res.artist.contract_months_remaining || 0) <= 6 ||
            res.artist.contract_status_type === 'distribution' ||
            (res.artist.switch_interest || 0) >= 60)
        ) {
          setNegotiationMode('artist_approach');
        } else {
          setNegotiationMode('label_buyout');
        }
        if (res.historicalReleases.length > 0) {
          setExpandedReleaseIds((prev) => ({ [res.historicalReleases[0].id]: true, ...prev }));
        }
      } catch (err: any) {
        setError(err.message || 'Erro ao carregar perfil do artista.');
      } finally {
        setLoading(false);
      }
    },
    [careerId, artistId, page, releaseTypeFilter]
  );

  useEffect(() => {
    loadProfile(page, releaseTypeFilter);
  }, [loadProfile, page, releaseTypeFilter]);

  const handleRefreshDiscography = async () => {
    setRefreshing(true);
    setFeedback(null);
    try {
      const res = await api.refreshArtistDiscography(careerId, artistId);
      setProfile(res.profile);
      onStateUpdate(res.state);
      setPage(1);
      setReleaseTypeFilter('all');
      setFeedback({
        type: 'ok',
        text: `Discografia atualizada: ${res.summary.addedReleases} novo(s) lançamento(s) adicionado(s), ${res.summary.totalReleases} no total.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setRefreshing(false);
    }
  };

  const activeContract = useMemo(
    () =>
      profile?.contracts.find((c) => c.status === 'active' || c.status === 'expiring') || null,
    [profile]
  );

  const maxProjectsAllowed = Math.max(1, Math.floor(durationMonths / 3));

  const handleSignContract = async () => {
    if (!profile) return;
    setContractBusy(true);
    setFeedback(null);
    try {
      const nextState = await api.signContract(careerId, {
        artistId: profile.artist.id,
        durationMonths,
        signingBonus,
        advanceAmount,
        monthlySalary,
        royaltySplitArtist: royaltySplit / 100,
        projectsRequired: Math.min(projectsRequired, maxProjectsAllowed),
        exclusivity,
        contractType,
        masterRightsPct,
        distributionRights,
        autoRenew,
      });
      onStateUpdate(nextState);
      await loadProfile(page, releaseTypeFilter);
      setFeedback({ type: 'ok', text: `Contrato assinado com ${profile.artist.stage_name}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setContractBusy(false);
    }
  };

  const handleRenewContract = async () => {
    if (!activeContract) return;
    setContractBusy(true);
    setFeedback(null);
    try {
      const nextState = await api.renewContract(careerId, activeContract.id, {
        additionalMonths: durationMonths,
        renewalBonus: signingBonus,
        monthlySalary,
        royaltySplitArtist: royaltySplit / 100,
        projectsRequired: Math.min(projectsRequired, maxProjectsAllowed),
      });
      onStateUpdate(nextState);
      await loadProfile(page, releaseTypeFilter);
      setFeedback({ type: 'ok', text: 'Contrato renovado com sucesso.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setContractBusy(false);
    }
  };

  const handleTerminateContract = async () => {
    if (!activeContract) return;
    setContractBusy(true);
    setFeedback(null);
    try {
      const nextState = await api.terminateContract(careerId, activeContract.id);
      onStateUpdate(nextState);
      await loadProfile(page, releaseTypeFilter);
      setFeedback({ type: 'ok', text: 'Vínculo contratual encerrado.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setContractBusy(false);
    }
  };

  const handleSubmitNegotiation = async () => {
    if (!profile) return;
    setContractBusy(true);
    setFeedback(null);
    try {
      const res = await api.submitNegotiation(careerId, {
        artistId: profile.artist.id,
        negotiationMode,
        signingBonus,
        advanceAmount,
        monthlySalary,
        royaltySplitArtist: royaltySplit / 100,
        durationMonths,
        masterRightsPct,
        exclusivity,
        projectsRequired: Math.min(projectsRequired, maxProjectsAllowed),
        performanceBonus,
        specialConditions,
        buyoutOffer: negotiationMode === 'label_buyout' ? buyoutOffer : 0,
      });
      onStateUpdate(res.state);
      await loadProfile(page, releaseTypeFilter);
      const negStatus = res.negotiation?.status;
      setFeedback({
        type: negStatus === 'rejected' ? 'error' : 'ok',
        text:
          res.negotiation?.artist_response_notes ||
          res.negotiation?.competitor_counter_notes ||
          'Proposta registrada e enviada para análise.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setContractBusy(false);
    }
  };

  const handleRespondNegotiation = async (
    neg: MarketNegotiation,
    action: 'accept_counter' | 'revise' | 'withdraw'
  ) => {
    setContractBusy(true);
    setFeedback(null);
    try {
      const res = await api.respondNegotiation(careerId, neg.id, {
        action,
        buyoutOffer: action === 'revise' ? buyoutOffer : undefined,
        signingBonus: action === 'revise' ? signingBonus : undefined,
        advanceAmount: action === 'revise' ? advanceAmount : undefined,
        monthlySalary: action === 'revise' ? monthlySalary : undefined,
        royaltySplitArtist: action === 'revise' ? royaltySplit / 100 : undefined,
        durationMonths: action === 'revise' ? durationMonths : undefined,
      });
      onStateUpdate(res.state);
      await loadProfile(page, releaseTypeFilter);
      setFeedback({
        type: 'ok',
        text:
          action === 'withdraw'
            ? 'Proposta retirada da mesa de negociações.'
            : res.negotiation?.artist_response_notes ||
              res.negotiation?.competitor_counter_notes ||
              'Resposta enviada à negociação.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setContractBusy(false);
    }
  };

  const popularityChartConfig = useMemo(() => {
    const history = profile?.careerStats.popularity_history || [];
    return {
      type: 'line' as const,
      data: {
        labels: history.map((h) => formatMonthYear(h.year, h.month)),
        datasets: [
          {
            label: 'Popularidade no Music Empire',
            data: history.map((h) => h.popularity),
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139, 92, 246, 0.15)',
            tension: 0.3,
            fill: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#94A3B8', font: { size: 11 } } },
        },
        scales: {
          x: { ticks: { color: '#64748B', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { min: 0, max: 100, ticks: { color: '#64748B', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
        },
      },
    };
  }, [profile?.careerStats.popularity_history]);

  const openNegotiations = useMemo(
    () => (profile?.negotiations || []).filter((n) => n.status === 'pending' || n.status === 'counter_offer'),
    [profile?.negotiations]
  );

  const toggleReleaseExpand = (id: number) => {
    setExpandedReleaseIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading && !profile) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Catálogo
        </button>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-12 text-center">
          <p className="font-display text-base font-semibold text-white">Carregando perfil e discografia real...</p>
          <p className="mt-1 text-xs text-slate-400">Consultando metadados históricos oficiais nas APIs musicais.</p>
        </div>
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Catálogo
        </button>
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-6 text-xs text-red-200">{error}</div>
      </div>
    );
  }

  if (!profile) return null;

  const { artist, externalIds, historicalReleases, gameReleases, careerStats, awards, rankings } = profile;
  const canDirectApproach =
    artist.status === 'signed_competitor' &&
    ((artist.contract_months_remaining || 0) <= 6 ||
      artist.contract_status_type === 'distribution' ||
      (artist.switch_interest || 0) >= 60);

  const contractTypeBadgeText = CONTRACT_STATUS_LABELS[artist.contract_status_type || 'unknown'] || 'Não confirmada';
  const currentLabelName =
    artist.status === 'signed_player'
      ? state.label.name
      : artist.status === 'signed_competitor'
        ? artist.competitor_label_name || artist.current_imprint || 'Gravadora Concorrente'
        : artist.contract_status_type === 'independent'
          ? 'Carreira Independente (Sem Gravadora)'
          : artist.contract_status_type === 'unknown'
            ? 'Gravadora Não Confirmada (Agente Livre no Mercado)'
            : 'Agente Livre (Sem Contrato)';

  return (
    <div className="space-y-6">
      {/* Top Bar Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#101420] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-violet-500/60 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar ao Catálogo
        </button>

        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefreshDiscography}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Atualizando Discografia...' : 'ATUALIZAR DISCOGRAFIA'}
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === 'error'
              ? 'border-red-500/40 bg-red-950/30 text-red-200'
              : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* General Profile Hero Section */}
      <section className="rounded-xl border border-slate-800 bg-[#101420] p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="shrink-0">
              <MediaAvatar src={artist.photo_url} name={artist.stage_name} size="xl" />
            </div>

            <div className="space-y-2 max-w-2xl">
              <div className="text-xs text-blue-300 font-medium">
                {artist.artist_type || 'Artista'} · {currentLabelName}
                {artist.competitor_corporate_group && artist.status === 'signed_competitor'
                  ? ` (${artist.competitor_corporate_group})`
                  : ''}
              </div>
              <h2 className="font-display text-2xl font-bold text-white tracking-tight">{artist.stage_name}</h2>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                {artist.real_name && <span>Nome real: {artist.real_name}</span>}
                {artist.real_name && artist.nationality && <span aria-hidden="true">·</span>}
                {artist.nationality && <span>Nacionalidade: {artist.nationality}</span>}
                {(artist.real_name || artist.nationality) && artist.genres.length > 0 && <span aria-hidden="true">·</span>}
                {artist.genres.length > 0 && <span>{artist.genres.join(' / ')}</span>}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 pt-0.5">
                <span>Vínculo: <strong className="text-white">{contractTypeBadgeText}</strong></span>
                {artist.current_imprint && artist.current_imprint !== currentLabelName && (
                  <span>· Selo / Imprint: <strong className="text-blue-300">{artist.current_imprint}</strong></span>
                )}
                {artist.status === 'signed_competitor' && (
                  <>
                    <span>· Restam <strong className="font-mono text-amber-300 tabular-nums">{artist.contract_months_remaining || 12}m</strong></span>
                    <span>· Abertura p/ troca: <strong className="font-mono text-violet-300 tabular-nums">{artist.switch_interest ?? 35}%</strong></span>
                  </>
                )}
                {artist.chart_rank && (
                  <span>· Chart Global: <strong className="font-mono text-emerald-300 tabular-nums">#{artist.chart_rank}</strong></span>
                )}
              </div>

              {artist.bio && <p className="text-xs leading-relaxed text-slate-300 pt-1">{artist.bio}</p>}

              {externalIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-xs">
                  {externalIds.map((ext) =>
                    ext.external_url ? (
                      <a
                        key={ext.id}
                        href={ext.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-violet-300 hover:text-violet-200 underline-offset-2 hover:underline"
                      >
                        <span className="capitalize">{ext.provider}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span key={ext.id} className="text-slate-500 font-mono">
                        {ext.provider}: {ext.external_id}
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Game Metrics Grid */}
          <div className="grid grid-cols-3 gap-x-6 gap-y-4 border-t border-slate-800 pt-4 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0 shrink-0">
            <div>
              <p className="text-xs text-slate-400">Pop. Geral</p>
              <p className="font-mono text-lg font-bold text-white tabular-nums">{artist.popularity_overall}/100</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Nacional</p>
              <p className="font-mono text-lg font-bold text-blue-300 tabular-nums">{artist.popularity_national}/100</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Internacional</p>
              <p className="font-mono text-lg font-bold text-violet-300 tabular-nums">
                {artist.popularity_international}/100
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Talento</p>
              <p className="font-mono text-sm font-semibold text-white tabular-nums">{artist.talent}/100</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Engajamento</p>
              <p className="font-mono text-sm font-semibold text-white tabular-nums">{artist.fan_engagement}/100</p>
            </div>
              <div>
                <p className="text-xs text-slate-400">Valor Mercado</p>
                <p className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                  {formatCurrency(artist.market_value)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Satisfação</p>
                <p className="font-mono text-sm font-semibold text-blue-300 tabular-nums">{artist.satisfaction ?? 75}/100</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Relacionamento</p>
                <p className="font-mono text-sm font-semibold text-white tabular-nums">{artist.relationship_score ?? 70}/100</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Relevância Cult.</p>
                <p className="font-mono text-sm font-semibold text-violet-300 tabular-nums">
                  {artist.cultural_relevance ?? artist.reputation}/100
                </p>
              </div>
            </div>
          </div>
          {artist.hiatus_months > 0 && (
            <p className="mt-4 border-t border-slate-800 pt-3 text-xs text-amber-300">
              Status de Carreira: em hiato criativo ({artist.hiatus_months} mês(es) restantes antes do retorno aos palcos).
            </p>
          )}
      </section>

      {/* Strict Separation Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#101420] p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSection('real')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSection === 'real' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            DISCOGRAFIA REAL ({profile.historicalTotal})
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('game')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSection === 'game' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            CARREIRA NO MUSIC EMPIRE ({gameReleases.length})
          </button>
        </div>

        {artist.source_attribution && (
          <p className="text-xs text-slate-500">Fontes verificadas: {artist.source_attribution}</p>
        )}
      </div>

      {/* SECTION 1: DISCOGRAFIA REAL (HISTORICAL) */}
      {activeSection === 'real' && (
        <div className="space-y-5">
          <div className="rounded-lg border border-slate-800 bg-[#0B0E17] px-4 py-3 text-xs text-slate-300">
            Catálogo histórico oficial de <strong className="text-white">{artist.stage_name}</strong> na vida real (do
            lançamento mais recente ao mais antigo). Estes projetos servem exclusivamente para consulta e contexto — não
            geram streams, receitas ou obrigações contratuais dentro da simulação.
          </div>

          {/* Release Type Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(RELEASE_TYPE_LABELS).map(([typeKey, label]) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => {
                  setReleaseTypeFilter(typeKey);
                  setPage(1);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  releaseTypeFilter === typeKey
                    ? 'border-blue-500 bg-blue-600/20 text-white'
                    : 'border-slate-800 bg-[#101420] text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-8 text-center text-xs text-slate-400">
              Carregando discografia histórica...
            </div>
          ) : historicalReleases.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center space-y-3">
              <p className="text-sm text-slate-300">
                Nenhum lançamento real encontrado neste filtro.
              </p>
              <button
                type="button"
                onClick={handleRefreshDiscography}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Consultar APIs Novamente
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {historicalReleases.map((rel: HistoricalRelease) => {
                const expanded = Boolean(expandedReleaseIds[rel.id]);
                const typeLabel = RELEASE_TYPE_LABELS[rel.release_type] || rel.release_type;
                return (
                  <article key={rel.id} className="rounded-xl border border-slate-800 bg-[#101420] overflow-hidden">
                    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-4 min-w-0">
                        <MediaAvatar src={rel.cover_url} name={rel.title} size="lg" shape="square" />
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold text-white truncate">{rel.title}</h3>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {typeLabel} · {rel.release_date || 'Data não informada'}
                            {rel.track_count > 0 ? ` · ${rel.track_count} faixas` : ''}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            {rel.label_name && <span>Gravadora / Selo: {rel.label_name}</span>}
                            <span>Fonte: {rel.external_provider}</span>
                            {rel.external_url && (
                              <a
                                href={rel.external_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                              >
                                Abrir Fonte
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleReleaseExpand(rel.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0E17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 shrink-0"
                      >
                        <span>
                          {rel.tracks.length > 0 ? `Tracklist (${rel.tracks.length})` : 'Detalhes'}
                        </span>
                        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    {expanded && (
                      <div className="border-t border-slate-800 bg-[#0B0E17] p-4">
                        {rel.tracks.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Faixas detalhadas não disponibilizadas pela fonte externa para este registro.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-slate-800 text-slate-500">
                                <tr>
                                  <th className="py-2 pr-3 font-medium">#</th>
                                  <th className="py-2 pr-3 font-medium">Música</th>
                                  <th className="py-2 pr-3 font-medium">Artistas / Participações</th>
                                  <th className="py-2 pr-3 font-medium">Produtores</th>
                                  <th className="py-2 text-right font-medium">Duração</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {rel.tracks.map((tr) => {
                                  const feats = tr.artists
                                    .filter((a) => a.role !== 'main')
                                    .map((a) => a.artist_name);
                                  const mains = tr.artists
                                    .filter((a) => a.role === 'main')
                                    .map((a) => a.artist_name);
                                  const prods = tr.producers.map((p) => p.producer_name);
                                  return (
                                    <tr key={tr.id}>
                                      <td className="py-2 pr-3 font-mono text-slate-500 tabular-nums">
                                        {tr.disc_number > 1 ? `${tr.disc_number}-` : ''}
                                        {tr.track_number}
                                      </td>
                                      <td className="py-2 pr-3 font-medium text-white">{tr.title}</td>
                                      <td className="py-2 pr-3 text-slate-300">
                                        {mains.length > 0 ? mains.join(', ') : artist.stage_name}
                                        {feats.length > 0 ? ` (feat. ${feats.join(', ')})` : ''}
                                      </td>
                                      <td className="py-2 pr-3 text-slate-400">
                                        {prods.length > 0 ? prods.join(', ') : '—'}
                                      </td>
                                      <td className="py-2 text-right font-mono text-slate-400 tabular-nums">
                                        {tr.duration_sec ? formatDuration(tr.duration_sec) : '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}

              {/* Pagination Controls */}
              {profile.historicalTotalPages > 1 && (
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#101420] px-4 py-3 text-xs">
                  <span className="font-mono text-slate-400 tabular-nums">
                    Página {profile.historicalPage} de {profile.historicalTotalPages} · {profile.historicalTotal} lançamentos reais
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={profile.historicalPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-blue-500 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Anterior
                    </button>
                    <button
                      type="button"
                      disabled={profile.historicalPage >= profile.historicalTotalPages}
                      onClick={() => setPage((p) => Math.min(profile.historicalTotalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-blue-500 disabled:opacity-40"
                    >
                      Próxima
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: DISCOGRAFIA DO MUSIC EMPIRE & CARREIRA SIMULADA */}
      {activeSection === 'game' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-800 bg-[#0B0E17] px-4 py-3 text-xs text-slate-300">
            Carreira simulada dentro do <strong className="text-white">Music Empire</strong>. Todos os singles, EPs,
            álbuns, contratos, streams, vendas, rankings e prêmios abaixo pertencem exclusivamente ao universo da sua
            simulação.
          </div>

          {/* Career KPIs in Game */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Streams Simulados</p>
              <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                {formatCompactNumber(careerStats.total_simulated_streams)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Vendas Digitais</p>
              <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                {formatCompactNumber(careerStats.total_simulated_sales)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Receita Gerada</p>
              <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                {formatCurrency(careerStats.total_simulated_revenue)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Pico nos Rankings</p>
              <p className="mt-1 font-mono text-lg font-bold text-blue-300 tabular-nums">
                {careerStats.peak_chart_position ? `#${careerStats.peak_chart_position}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Prêmios no Jogo</p>
              <p className="mt-1 font-mono text-lg font-bold text-violet-300 tabular-nums">
                {careerStats.awards_count}
              </p>
            </div>
          </div>

          {/* Popularity History Chart + Current Rankings */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#101420] p-5">
              <h3 className="font-display text-sm font-semibold text-white mb-3">Histórico de Popularidade no Jogo</h3>
              {careerStats.popularity_history.length === 0 ? (
                <p className="text-xs text-slate-500 py-10 text-center">
                  Avance os meses na simulação para acompanhar a evolução de popularidade deste artista.
                </p>
              ) : (
                <div className="h-56">
                  <ChartCanvas config={popularityChartConfig} />
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">Posições Atuais nas Paradas</h3>
                {rankings.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Nenhuma entrada nos rankings do período atual.</p>
                ) : (
                  <div className="mt-2 space-y-1.5 max-h-28 overflow-y-auto">
                    {rankings.map((rk) => (
                      <div key={rk.id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 truncate">
                          {rk.chart_name} · {rk.entity_name}
                        </span>
                        <span className="font-mono font-semibold text-blue-300 tabular-nums shrink-0 ml-2">
                          #{rk.position}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-800 pt-3">
                <h3 className="font-display text-sm font-semibold text-white">Premiações Conquistadas</h3>
                {awards.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Nenhuma premiação conquistada nesta carreira ainda.</p>
                ) : (
                  <div className="mt-2 space-y-1.5 max-h-24 overflow-y-auto">
                    {awards.map((aw) => (
                      <div key={aw.id} className="text-xs text-slate-300">
                        <span className="font-mono text-violet-300 mr-1.5">{aw.award_year}</span>
                        {aw.category} — {aw.winner_name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Contract Negotiation / Active Contract Management */}
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Handshake className="h-4 w-4 text-violet-400" />
                <h3 className="font-display text-base font-bold text-white">
                  {activeContract
                    ? 'Contrato Ativo com Sua Gravadora'
                    : artist.status === 'signed_competitor'
                      ? `Negociar Transferência ou Compra de Contrato (${artist.competitor_label_name || 'Concorrente'})`
                      : 'Negociar Proposta de Contrato'}
                </h3>
              </div>
              {activeContract && (
                <span className="font-mono text-xs text-blue-300 tabular-nums">
                  {activeContract.contract_type === 'distribution'
                    ? 'Distribuição'
                    : activeContract.contract_type === 'partnership'
                      ? 'Parceria 360'
                      : activeContract.exclusivity === 0
                        ? 'Não-exclusivo'
                        : 'Exclusivo'}{' '}
                  · Masters {activeContract.master_rights_pct ?? 80}% ·{' '}
                  {activeContract.distribution_rights || 'Global'} · Restam {activeContract.months_remaining}m ·{' '}
                  {activeContract.projects_completed}/{activeContract.projects_required} proj. · Fim:{' '}
                  {formatMonthYear(activeContract.end_year, activeContract.end_month)}
                </span>
              )}
              {artist.status === 'signed_competitor' && (
                <span className="font-mono text-xs text-amber-300 tabular-nums">
                  {contractTypeBadgeText} · Restam {artist.contract_months_remaining || 12}m · Interesse em troca {artist.switch_interest ?? 35}%
                </span>
              )}
            </div>

            {artist.status === 'signed_competitor' && (
              <div className="space-y-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                <p className="text-xs text-slate-300">
                  {artist.stage_name} possui vínculo ({contractTypeBadgeText}) com{' '}
                  <strong className="text-white">{artist.competitor_label_name || 'gravadora concorrente'}</strong>
                  {artist.competitor_corporate_group ? ` (${artist.competitor_corporate_group})` : ''}.
                  Você pode negociar uma taxa de liberação diretamente com a gravadora detentora ou abordar o artista quando o contrato estiver perto do vencimento ou houver alta abertura de troca.
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setNegotiationMode('label_buyout')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      negotiationMode === 'label_buyout'
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-slate-800 bg-[#101420] text-slate-400 hover:text-white'
                    }`}
                  >
                    Negociar Compra / Liberação com a Gravadora
                  </button>
                  <button
                    type="button"
                    disabled={!canDirectApproach}
                    onClick={() => setNegotiationMode('artist_approach')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-45 ${
                      negotiationMode === 'artist_approach'
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-800 bg-[#101420] text-slate-400 hover:text-white'
                    }`}
                  >
                    Abordar Artista / Pré-Contrato {canDirectApproach ? '(Elegível)' : '(Requer ≤6m, Distribuição ou ≥60% interesse)'}
                  </button>
                </div>
              </div>
            )}

            {/* Open Market Negotiations / Counter-offers */}
            {openNegotiations.length > 0 && (
              <div className="space-y-2.5">
                {openNegotiations.map((neg) => (
                  <div
                    key={neg.id}
                    className="rounded-lg border border-amber-500/40 bg-[#0B0E17] p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-amber-300">
                        {neg.status === 'counter_offer' ? 'Contraproposta Recebida' : 'Negociação em Análise'} ·{' '}
                        {neg.negotiation_mode === 'label_buyout' ? 'Compra / Passe' : 'Abordagem Direta'}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        Expira: {formatMonthYear(neg.expires_year, neg.expires_month, true)}
                      </span>
                    </div>
                    {neg.competitor_counter_notes && (
                      <p className="text-slate-200">{neg.competitor_counter_notes}</p>
                    )}
                    {neg.artist_response_notes && (
                      <p className="text-blue-200">{neg.artist_response_notes}</p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono tabular-nums text-slate-300">
                      <div>Passe Atual: {formatCurrency(neg.buyout_offer)}</div>
                      {neg.competitor_counter_buyout !== null && (
                        <div className="text-amber-300">
                          Pedido Concorrente: {formatCurrency(neg.competitor_counter_buyout)}
                        </div>
                      )}
                      <div>Luvas: {formatCurrency(neg.proposed_bonus)}</div>
                      <div>Royalty: {Math.round(neg.proposed_split * 100)}%</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {neg.status === 'counter_offer' && (
                        <>
                          <button
                            type="button"
                            disabled={contractBusy}
                            onClick={() => handleRespondNegotiation(neg, 'accept_counter')}
                            className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            Aceitar Contraproposta
                          </button>
                          <button
                            type="button"
                            disabled={contractBusy}
                            onClick={() => handleRespondNegotiation(neg, 'revise')}
                            className="rounded-md bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                          >
                            Enviar Valores Editados Abaixo
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={contractBusy}
                        onClick={() => handleRespondNegotiation(neg, 'withdraw')}
                        className="rounded-md border border-slate-700 px-3 py-1.5 text-slate-300 hover:border-rose-500/60 hover:text-rose-200 disabled:opacity-50"
                      >
                        Retirar Proposta
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Duração (meses)</label>
                <input
                  type="number"
                  min={6}
                  max={60}
                  value={durationMonths}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDurationMonths(v);
                    const cap = Math.max(1, Math.floor(v / 3));
                    if (projectsRequired > cap) setProjectsRequired(cap);
                  }}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Luvas (USD)</label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={signingBonus}
                  onChange={(e) => setSigningBonus(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Adiantamento (USD)</label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                  disabled={Boolean(activeContract)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Salário Mensal (USD)</label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={monthlySalary}
                  onChange={(e) => setMonthlySalary(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Royalty Artista (%)</label>
                <input
                  type="number"
                  min={10}
                  max={75}
                  value={royaltySplit}
                  onChange={(e) => setRoyaltySplit(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Projetos (máx {maxProjectsAllowed})</label>
                <input
                  type="number"
                  min={1}
                  max={maxProjectsAllowed}
                  value={projectsRequired}
                  onChange={(e) => setProjectsRequired(Math.min(maxProjectsAllowed, Math.max(1, Number(e.target.value))))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
            </div>

            {artist.status === 'signed_competitor' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                {negotiationMode === 'label_buyout' && (
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Taxa de Compra / Multa à Gravadora (USD)</label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={buyoutOffer}
                      onChange={(e) => setBuyoutOffer(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-amber-300 tabular-nums"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Bônus por Performance / Chart (USD)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={performanceBonus}
                    onChange={(e) => setPerformanceBonus(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div className={negotiationMode === 'artist_approach' ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs text-slate-400 mb-1">Condições Especiais da Proposta</label>
                  <input
                    type="text"
                    value={specialConditions}
                    onChange={(e) => setSpecialConditions(e.target.value)}
                    placeholder="Ex: Controle criativo total, turnê mundial garantida, selo próprio..."
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white placeholder:text-slate-600"
                  />
                </div>
              </div>
            )}

            {!activeContract && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tipo de Contrato</label>
                  <select
                    value={contractType}
                    onChange={(e) => {
                      const v = e.target.value as 'exclusive' | 'distribution' | 'partnership';
                      setContractType(v);
                      if (v === 'distribution') {
                        setExclusivity(false);
                        setMasterRightsPct(35);
                      } else {
                        setExclusivity(true);
                        setMasterRightsPct(v === 'partnership' ? 60 : 80);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    <option value="exclusive">Exclusivo de Gravadora</option>
                    <option value="distribution">Acordo de Distribuição</option>
                    <option value="partnership">Parceria Artística 360</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Direitos dos Masters (% Gravadora)</label>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={masterRightsPct}
                    onChange={(e) => setMasterRightsPct(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Abrangência de Distribuição</label>
                  <select
                    value={distributionRights}
                    onChange={(e) => setDistributionRights(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    <option value="Exclusiva Global">Exclusiva Global</option>
                    <option value="Digital Global">Digital Global</option>
                    <option value="Nacional + América Latina">Nacional + América Latina</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {!activeContract ? (
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={exclusivity}
                      disabled={contractType === 'distribution'}
                      onChange={(e) => setExclusivity(e.target.checked)}
                      className="rounded border-slate-700 bg-[#0B0E17] text-violet-600"
                    />
                    Exclusividade com {state.label.name}
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRenew}
                      onChange={(e) => setAutoRenew(e.target.checked)}
                      className="rounded border-slate-700 bg-[#0B0E17] text-violet-600"
                    />
                    Renovação Automática
                  </label>
                </div>
              ) : (
                <span className="text-xs text-slate-400">
                  Renovação soma novo prazo e novas obrigações ao contrato vigente.
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {activeContract ? (
                  <>
                    <button
                      type="button"
                      disabled={contractBusy}
                      onClick={handleTerminateContract}
                      className="rounded-lg border border-red-500/40 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-950/30 disabled:opacity-50"
                    >
                      Rescindir Contrato
                    </button>
                    <button
                      type="button"
                      disabled={contractBusy}
                      onClick={handleRenewContract}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                    >
                      Renovar (+{durationMonths} meses)
                    </button>
                  </>
                ) : artist.status === 'signed_competitor' ? (
                  <button
                    type="button"
                    disabled={contractBusy}
                    onClick={handleSubmitNegotiation}
                    className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {contractBusy
                      ? 'Enviando Negociação...'
                      : negotiationMode === 'label_buyout'
                        ? 'Enviar Oferta de Compra / Liberação'
                        : 'Enviar Abordagem Direta ao Artista'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={contractBusy}
                    onClick={handleSignContract}
                    className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {contractBusy ? 'Enviando Proposta...' : 'Assinar Contrato'}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Music Empire Simulated Releases */}
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">
                Discografia no Music Empire ({gameReleases.length})
              </h3>
              {artist.status === 'signed_player' && (
                <button
                  type="button"
                  onClick={onNavigateToReleases}
                  className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  Criar Novo Projeto no Estúdio
                </button>
              )}
            </div>

            {gameReleases.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhum single, EP ou álbum foi produzido no Music Empire para este artista ainda.
              </p>
            ) : (
              <div className="space-y-3">
                {gameReleases.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MediaAvatar src={rel.cover_url} name={rel.title} size="md" shape="square" />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-white truncate">{rel.title}</p>
                        <p className="text-xs text-slate-400">
                          {rel.type.toUpperCase()} · {rel.owner_label_name} · {formatMonthYear(rel.release_year, rel.release_month)}
                          {rel.certification && rel.certification !== 'Nenhuma' ? ` · ${rel.certification}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-4 text-right font-mono text-xs tabular-nums shrink-0">
                      <div>
                        <p className="text-slate-500">Streams</p>
                        <p className="text-white font-semibold">{formatCompactNumber(rel.total_streams)}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Vendas</p>
                        <p className="text-blue-300 font-semibold">{formatCompactNumber(rel.digital_sales)}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Receita</p>
                        <p className="text-emerald-400 font-semibold">{formatCurrency(rel.total_revenue)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Label History & Career Log in Game */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">Histórico de Gravadoras & Vínculos</h3>
              {!artist.label_history || artist.label_history.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Vínculo anterior não confirmado nas fontes externas consultadas.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                  {artist.label_history.map((lh, i) => (
                    <div key={i} className="rounded-lg border border-slate-800/80 bg-[#0B0E17] p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{lh.label_name}</span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">{lh.period}</span>
                      </div>
                      {(lh.imprint || lh.note) && (
                        <p className="mt-1 text-slate-400">
                          {lh.imprint && lh.imprint !== lh.label_name ? `${lh.imprint} · ` : ''}
                          {lh.note || ''}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">Histórico de Carreira no Jogo</h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {artist.career_history.map((h, i) => (
                  <div key={i} className="text-xs text-slate-300">
                    <span className="font-mono text-slate-500 mr-2 tabular-nums">{formatMonthYear(h.year, h.month)}</span>
                    {h.event}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
