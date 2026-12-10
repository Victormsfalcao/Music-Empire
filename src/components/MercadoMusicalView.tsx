import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Handshake,
  Loader2,
  Pause,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';
import type {
  CareerState,
  CatalogSyncState,
  CompetitorLabel,
  MarketNegotiation,
  MarketTransfer,
  PaginatedMarketArtistsResponse,
  RealLabelProfileResponse,
} from '../types';
import { formatCompactNumber, formatCurrency, formatMonthYear } from '../utils/format';
import { ArtistProfileView } from './ArtistProfileView';
import { MediaAvatar } from './LabelLogo';

interface MercadoMusicalViewProps {
  state: CareerState;
  onStateUpdate: (next: CareerState) => void;
  onNavigateToReleases: () => void;
}

type MarketTab =
  | 'top1000'
  | 'labels'
  | 'independent'
  | 'signed'
  | 'available'
  | 'expiring'
  | 'negotiations'
  | 'transfers';

const CONTRACT_TYPE_LABELS: Record<string, string> = {
  signed: 'Contrato Exclusivo',
  subsidiary: 'Selo Subsidiário',
  distribution: 'Distribuição / Parceria',
  independent: 'Independente',
  unknown: 'Desconhecida / Não confirmada',
};

const NEG_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Em Análise', cls: 'text-blue-300 border-blue-500/40 bg-blue-950/20' },
  counter_offer: { label: 'Contraproposta', cls: 'text-amber-300 border-amber-500/40 bg-amber-950/20' },
  accepted: { label: 'Acordo Fechado', cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/20' },
  rejected: { label: 'Recusada', cls: 'text-rose-300 border-rose-500/40 bg-rose-950/20' },
  expired: { label: 'Expirada', cls: 'text-slate-400 border-slate-700 bg-slate-900/40' },
  withdrawn: { label: 'Encerrada', cls: 'text-slate-400 border-slate-700 bg-slate-900/40' },
};

export function MercadoMusicalView({
  state,
  onStateUpdate,
  onNavigateToReleases,
}: MercadoMusicalViewProps) {
  const [activeTab, setActiveTab] = useState<MarketTab>('top1000');
  const [selectedArtistId, setSelectedArtistId] = useState<number | null>(null);
  const [selectedLabelId, setSelectedLabelId] = useState<number | null>(null);

  // Market Artists Paginated Query State
  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('');
  const [nationality, setNationality] = useState('');
  const [labelIdFilter, setLabelIdFilter] = useState<number>(0);
  const [corporateGroup, setCorporateGroup] = useState('');
  const [contractStatusType, setContractStatusType] = useState('');
  const [artistType, setArtistType] = useState('');
  const [minPop, setMinPop] = useState<number>(0);
  const [sort, setSort] = useState('rank');
  const [page, setPage] = useState(1);

  const [marketData, setMarketData] = useState<PaginatedMarketArtistsResponse | null>(null);
  const [loadingArtists, setLoadingArtists] = useState(false);

  // Labels & Label Profile
  const [marketLabels, setMarketLabels] = useState<CompetitorLabel[]>(state.competitors || []);
  const [labelProfile, setLabelProfile] = useState<RealLabelProfileResponse | null>(null);
  const [loadingLabelProfile, setLoadingLabelProfile] = useState(false);

  // Negotiations & Transfers
  const [negotiations, setNegotiations] = useState<MarketNegotiation[]>(state.marketNegotiations || []);
  const [transfers, setTransfers] = useState<MarketTransfer[]>(state.marketTransfers || []);
  const [negBusyId, setNegBusyId] = useState<number | null>(null);
  const [negError, setNegError] = useState('');

  // Top 1000 Batch Sync
  const [syncState, setSyncState] = useState<CatalogSyncState | undefined>(state.catalogSyncState);
  const [syncRunning, setSyncRunning] = useState(false);
  const [syncError, setSyncError] = useState('');
  const stopSyncRef = useRef(false);

  const isArtistTab = ['top1000', 'independent', 'signed', 'available', 'expiring'].includes(activeTab);

  const loadMarketArtists = useCallback(async () => {
    if (!isArtistTab) return;
    setLoadingArtists(true);
    try {
      const res = await api.getMarketArtists(state.career.id, {
        tab: activeTab,
        search: search.trim(),
        genre,
        nationality,
        labelId: labelIdFilter,
        corporateGroup,
        contractStatusType,
        artistType,
        minPop,
        sort,
        page,
        pageSize: 24,
      });
      setMarketData(res);
    } finally {
      setLoadingArtists(false);
    }
  }, [
    state.career.id,
    isArtistTab,
    activeTab,
    search,
    genre,
    nationality,
    labelIdFilter,
    corporateGroup,
    contractStatusType,
    artistType,
    minPop,
    sort,
    page,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMarketArtists();
    }, 150);
    return () => clearTimeout(t);
  }, [loadMarketArtists]);

  useEffect(() => {
    if (activeTab === 'labels') {
      api.getMarketLabels(state.career.id).then((res) => setMarketLabels(res.labels)).catch(() => {});
    } else if (activeTab === 'negotiations') {
      api.getNegotiations(state.career.id).then(setNegotiations).catch(() => {});
    } else if (activeTab === 'transfers') {
      api.getMarketTransfers(state.career.id).then(setTransfers).catch(() => {});
    }
  }, [activeTab, state.career.id]);

  useEffect(() => {
    setSyncState(state.catalogSyncState);
    if (state.marketNegotiations) setNegotiations(state.marketNegotiations);
    if (state.marketTransfers) setTransfers(state.marketTransfers);
  }, [state.catalogSyncState, state.marketNegotiations, state.marketTransfers]);

  useEffect(() => {
    if (selectedLabelId === null) {
      setLabelProfile(null);
      return;
    }
    setLoadingLabelProfile(true);
    api
      .getMarketLabelProfile(state.career.id, selectedLabelId)
      .then(setLabelProfile)
      .catch(() => setLabelProfile(null))
      .finally(() => setLoadingLabelProfile(false));
  }, [state.career.id, selectedLabelId]);

  const handleRunTop1000Sync = async (mode: 'single_batch' | 'auto_all' | 'refresh') => {
    if (syncRunning) return;
    stopSyncRef.current = false;
    setSyncRunning(true);
    setSyncError('');
    try {
      let isFirstReset = mode === 'refresh';
      while (!stopSyncRef.current) {
        const res = await api.syncTop1000Batch(state.career.id, {
          batchSize: 120,
          targetTotal: 1000,
          reset: isFirstReset,
        });
        isFirstReset = false;
        setSyncState(res.syncState);
        onStateUpdate(res.state);
        await loadMarketArtists();

        if (mode === 'single_batch' || res.syncState.status === 'completed' || res.syncState.status === 'error') {
          break;
        }
      }
    } catch (err: any) {
      setSyncError(err.message || 'Falha durante a importação do catálogo.');
    } finally {
      setSyncRunning(false);
    }
  };

  const handleStopSync = () => {
    stopSyncRef.current = true;
  };

  const handleNegAction = async (
    negId: number,
    action: 'accept_counter' | 'withdraw' | 'accept_incoming' | 'decline_incoming'
  ) => {
    setNegBusyId(negId);
    setNegError('');
    try {
      const res = await api.respondNegotiation(state.career.id, negId, { action });
      onStateUpdate(res.state);
      const latest = await api.getNegotiations(state.career.id);
      setNegotiations(latest);
    } catch (err: any) {
      setNegError(err.message || 'Não foi possível concluir a ação na negociação.');
    } finally {
      setNegBusyId(null);
    }
  };

  const groupedLabels = useMemo(() => {
    const groups = new Map<string, CompetitorLabel[]>();
    for (const l of marketLabels) {
      const grp = l.corporate_group || 'Independentes';
      const arr = groups.get(grp) || [];
      arr.push(l);
      groups.set(grp, arr);
    }
    return Array.from(groups.entries());
  }, [marketLabels]);

  const resetFilters = () => {
    setSearch('');
    setGenre('');
    setNationality('');
    setLabelIdFilter(0);
    setCorporateGroup('');
    setContractStatusType('');
    setArtistType('');
    setMinPop(0);
    setSort('rank');
    setPage(1);
  };

  // Drilldown: Individual Artist Profile
  if (selectedArtistId !== null) {
    return (
      <ArtistProfileView
        careerId={state.career.id}
        artistId={selectedArtistId}
        state={state}
        onBack={() => {
          setSelectedArtistId(null);
          loadMarketArtists();
        }}
        onStateUpdate={onStateUpdate}
        onNavigateToReleases={onNavigateToReleases}
      />
    );
  }

  // Drilldown: Real Record Label Profile
  if (selectedLabelId !== null) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedLabelId(null)}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar às Gravadoras Reais
          </button>
          {labelProfile?.label.website_url && (
            <a
              href={labelProfile.label.website_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300"
            >
              Site Oficial <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {loadingLabelProfile || !labelProfile ? (
          <div className="rounded-xl border border-slate-800 bg-[#101420] p-12 text-center text-xs text-slate-400">
            Carregando perfil corporativo e elenco da gravadora...
          </div>
        ) : (
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-800 bg-[#101420] p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-blue-300">
                    {labelProfile.label.corporate_group} · {labelProfile.label.city}, {labelProfile.label.country} · Fundada em{' '}
                    {labelProfile.label.founded_year}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white">{labelProfile.label.name}</h2>
                  <p className="text-sm text-slate-300 max-w-3xl">{labelProfile.label.catalog_info || labelProfile.label.strategy}</p>
                  {labelProfile.parentLabel && (
                    <button
                      type="button"
                      onClick={() => setSelectedLabelId(labelProfile.parentLabel!.id)}
                      className="inline-flex items-center gap-1.5 text-xs text-violet-300 hover:text-violet-200 pt-1"
                    >
                      Controladora: {labelProfile.parentLabel.name} <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0 font-mono text-xs tabular-nums">
                  <div className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5">
                    <p className="text-slate-500">Orçamento</p>
                    <p className="mt-0.5 font-semibold text-white">{formatCompactNumber(labelProfile.label.budget)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5">
                    <p className="text-slate-500">Prestígio</p>
                    <p className="mt-0.5 font-semibold text-violet-300">{labelProfile.label.prestige}/100</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5">
                    <p className="text-slate-500">Artistas</p>
                    <p className="mt-0.5 font-semibold text-blue-300">{labelProfile.roster.length}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5">
                    <p className="text-slate-500">Streams Sim.</p>
                    <p className="mt-0.5 font-semibold text-emerald-300">
                      {formatCompactNumber(labelProfile.label.total_streams || 0)}
                    </p>
                  </div>
                </div>
              </div>

              {labelProfile.subsidiaries.length > 0 && (
                <div className="mt-5 border-t border-slate-800/80 pt-4">
                  <p className="text-xs font-semibold text-slate-300 mb-2">
                    Selos & Subsidiárias Vinculadas ({labelProfile.subsidiaries.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {labelProfile.subsidiaries.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedLabelId(sub.id)}
                        className="rounded-lg border border-slate-700 bg-[#0B0E17] px-3 py-1.5 text-xs text-slate-200 hover:border-violet-500"
                      >
                        {sub.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {labelProfile.label.history && labelProfile.label.history.length > 0 && (
                <div className="mt-5 border-t border-slate-800/80 pt-4">
                  <p className="text-xs font-semibold text-slate-300 mb-1.5">Histórico & Marcos na Indústria</p>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-slate-400">
                    {labelProfile.label.history.map((h, i) => (
                      <li key={i}>• {h}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Roster */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Elenco Vinculado ({labelProfile.roster.length})
                </h3>
                <span className="text-xs text-slate-400">
                  Clique em qualquer artista para consultar discografia ou enviar proposta de transferência
                </span>
              </div>

              {labelProfile.roster.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-8 text-center text-xs text-slate-400">
                  Nenhum artista do catálogo catalogado diretamente neste selo no momento. Execute a sincronização Top 1000 ou avance meses na simulação.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {labelProfile.roster.map((a) => (
                    <div
                      key={a.id}
                      onClick={() => setSelectedArtistId(a.id)}
                      className="cursor-pointer rounded-xl border border-slate-800 bg-[#101420] p-4 hover:border-violet-500/60 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <MediaAvatar src={a.photo_url} name={a.stage_name} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="font-display text-sm font-semibold text-white truncate">{a.stage_name}</p>
                            <span className="font-mono text-xs text-blue-300 tabular-nums shrink-0">
                              {a.popularity_overall} pop
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 truncate">
                            {a.competitor_label_name || labelProfile.label.name} ·{' '}
                            {CONTRACT_TYPE_LABELS[a.contract_status_type || 'signed']}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                            {a.contract_months_remaining ? `Restam ${a.contract_months_remaining}m` : 'Vigência padrão'} · Valor{' '}
                            {formatCompactNumber(a.market_value)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    );
  }

  const summary = state.marketSummary;
  const importedTotal = summary?.total_artists ?? state.artists.length;
  const targetTotal = syncState?.total_target || 1000;
  const progressPct = Math.min(100, Math.round(((syncState?.current_offset || importedTotal) / targetTotal) * 100));

  return (
    <div className="space-y-6">
      {/* Header + Market KPIs */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Mercado Musical & Gravadoras Reais</h2>
          <p className="text-sm text-slate-400">
            Catálogo global com artistas reais, hierarquia de gravadoras reais, negociações de transferência e histórico contratual.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
          <div className="rounded-lg border border-slate-800 bg-[#101420] px-3.5 py-2">
            <p className="text-slate-500">Artistas Reais</p>
            <p className="font-semibold text-white">{importedTotal}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#101420] px-3.5 py-2">
            <p className="text-slate-500">Gravadoras Reais</p>
            <p className="font-semibold text-blue-300">{summary?.real_labels_count ?? state.competitors.length}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#101420] px-3.5 py-2">
            <p className="text-slate-500">Livres / Indep.</p>
            <p className="font-semibold text-emerald-300">{summary?.free_agents ?? 0}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#101420] px-3.5 py-2">
            <p className="text-slate-500">Negociações</p>
            <p className="font-semibold text-violet-300">{summary?.active_negotiations ?? 0}</p>
          </div>
        </div>
      </div>

      {/* Top 1000 Batch Catalog Sync Panel */}
      <section className="rounded-xl border border-slate-800 bg-[#101420] p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <h3 className="font-display text-sm font-bold text-white">
                Catálogo Top 1.000 Artistas Reais ({importedTotal} / {targetTotal} no banco)
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              Fontes ativas: <span className="text-slate-200">{syncState?.source_summary || 'Deezer Global Charts · Apple Music Charts RSS'}</span>
              {syncState?.spotify_configured === 0 && (
                <span className="text-slate-500">
                  {' '}
                  · Spotify Web API aguardando credenciais no servidor (usando paradas públicas reais sem dados fictícios)
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {syncRunning ? (
              <button
                type="button"
                onClick={handleStopSync}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-950/30 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-950/50"
              >
                <Pause className="h-3.5 w-3.5" />
                Pausar Importação
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleRunTop1000Sync('auto_all')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  {importedTotal >= 900 ? 'Completar Top 1.000' : 'Importar Top 1.000 em Lotes'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRunTop1000Sync('single_batch')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0E17] px-3 py-2 text-xs font-medium text-slate-200 hover:border-blue-500"
                >
                  Próximo Lote (+120)
                </button>
                <button
                  type="button"
                  onClick={() => handleRunTop1000Sync('refresh')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0E17] px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Atualizar Catálogo
                </button>
              </>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B0E17] border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-violet-600 to-blue-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
            <span>
              {syncRunning ? 'Sincronizando lote real nas APIs...' : `Status: ${syncState?.status || 'idle'}`} · Processados:{' '}
              {syncState?.processed_count || 0} · Novos: {syncState?.imported_count || 0} · Atualizados: {syncState?.updated_count || 0}
            </span>
            {syncState?.last_synced_at && <span>Última atualização: {syncState.last_synced_at}</span>}
          </div>
        </div>

        {syncError && (
          <p className="text-xs text-rose-300">{syncError}</p>
        )}
      </section>

      {/* Market Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#101420] p-1.5">
        {(
          [
            { id: 'top1000', label: `Top 1000 Artistas (${importedTotal})` },
            { id: 'labels', label: `Gravadoras Reais (${state.competitors.length})` },
            { id: 'independent', label: `Independentes (${summary?.independent_artists ?? 0})` },
            { id: 'signed', label: `Contratados (${(summary?.signed_competitor ?? 0) + (summary?.signed_player ?? 0)})` },
            { id: 'available', label: `Disponíveis (${summary?.free_agents ?? 0})` },
            { id: 'expiring', label: `Contratos a Vencer (${summary?.expiring_contracts ?? 0})` },
            { id: 'negotiations', label: `Negociações (${summary?.active_negotiations ?? 0})` },
            { id: 'transfers', label: 'Transferências Recentes' },
          ] as Array<{ id: MarketTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ARTISTS CATALOG SUBSECTIONS */}
      {isArtistTab && (
        <div className="space-y-4">
          {/* Multi-filter Bar */}
          <div className="rounded-xl border border-slate-800 bg-[#101420] p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar artista real, nome civil ou gravadora..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
              >
                <option value="rank">Ordenar: Ranking Top 1000</option>
                <option value="popularity_desc">Maior Popularidade</option>
                <option value="popularity_asc">Menor Popularidade</option>
                <option value="market_value_desc">Maior Valor de Mercado</option>
                <option value="market_value_asc">Menor Valor de Mercado</option>
                <option value="expiring_asc">Contrato Mais Próximo do Fim</option>
                <option value="name_asc">Ordem Alfabética</option>
              </select>

              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-slate-400 hover:text-white"
              >
                Limpar Filtros
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <select
                value={genre}
                onChange={(e) => {
                  setGenre(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Todos os Gêneros</option>
                {(marketData?.availableGenres || []).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={nationality}
                onChange={(e) => {
                  setNationality(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Todos os Países</option>
                {(marketData?.availableNationalities || []).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>

              <select
                value={corporateGroup}
                onChange={(e) => {
                  setCorporateGroup(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Todos os Grupos</option>
                {(marketData?.corporateGroups || []).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={labelIdFilter}
                onChange={(e) => {
                  setLabelIdFilter(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
              >
                <option value={0}>Todas as Gravadoras</option>
                {state.competitors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={contractStatusType}
                onChange={(e) => {
                  setContractStatusType(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Situação Contratual</option>
                <option value="signed">Contrato Exclusivo</option>
                <option value="subsidiary">Selo Subsidiário</option>
                <option value="distribution">Distribuição / Parceria</option>
                <option value="independent">Independente</option>
                <option value="unknown">Desconhecida / Não confirmada</option>
              </select>

              <select
                value={artistType}
                onChange={(e) => {
                  setArtistType(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Solo e Bandas</option>
                <option value="Artista Solo">Artista Solo</option>
                <option value="Banda / Grupo">Banda / Grupo</option>
              </select>
            </div>
          </div>

          {loadingArtists && !marketData ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#101420] py-12 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              Consultando catálogo real de artistas...
            </div>
          ) : !marketData || marketData.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center space-y-3">
              <p className="text-sm text-slate-300">Nenhum artista real encontrado com os filtros selecionados.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-200 hover:border-violet-500"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {marketData.items.map((a) => {
                  const statusLabel =
                    a.status === 'signed_player'
                      ? `${state.label.name} (Sua Gravadora)`
                      : a.status === 'signed_competitor'
                        ? a.competitor_label_name || a.current_imprint || 'Gravadora Concorrente'
                        : CONTRACT_TYPE_LABELS[a.contract_status_type || 'unknown'];

                  return (
                    <div
                      key={a.id}
                      onClick={() => setSelectedArtistId(a.id)}
                      className="cursor-pointer rounded-xl border border-slate-800 bg-[#101420] p-4 hover:border-violet-500/60 transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <MediaAvatar src={a.photo_url} name={a.stage_name} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-display text-sm font-bold text-white truncate">
                              {a.chart_rank ? (
                                <span className="font-mono text-xs text-slate-500 mr-1.5 tabular-nums">#{a.chart_rank}</span>
                              ) : null}
                              {a.stage_name}
                            </h3>
                            <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums shrink-0">
                              {a.popularity_overall} pop
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 truncate">
                            {a.nationality || 'Origem não informada'}
                            {a.genres.length > 0 ? ` · ${a.genres.slice(0, 2).join(' / ')}` : ''}
                          </p>
                          <p
                            className={`mt-1 text-xs font-medium truncate ${
                              a.status === 'signed_player'
                                ? 'text-violet-300'
                                : a.status === 'free_agent'
                                  ? 'text-emerald-400'
                                  : 'text-slate-300'
                            }`}
                          >
                            {statusLabel}
                          </p>
                          {a.status === 'signed_competitor' && (
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                              {a.competitor_corporate_group ? `${a.competitor_corporate_group} · ` : ''}
                              {a.contract_months_remaining ? `Restam ${a.contract_months_remaining}m` : 'Contrato ativo'}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs">
                        <span className="font-mono text-slate-400 tabular-nums">
                          Valor {formatCompactNumber(a.market_value)}
                        </span>
                        <span className="text-violet-300 font-medium">
                          {a.status === 'signed_competitor'
                            ? 'Negociar / Perfil →'
                            : a.status === 'signed_player'
                              ? 'Gerenciar →'
                              : 'Propor Contrato →'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#101420] px-4 py-3 text-xs">
                <span className="font-mono text-slate-400 tabular-nums">
                  Página {marketData.page} de {marketData.totalPages} · {marketData.total} artistas listados
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={marketData.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-blue-500 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={marketData.page >= marketData.totalPages}
                    onClick={() => setPage((p) => Math.min(marketData.totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-blue-500 disabled:opacity-40"
                  >
                    Próxima
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* REAL RECORD LABELS HIERARCHY */}
      {activeTab === 'labels' && (
        <div className="space-y-6">
          {groupedLabels.map(([groupName, labels]) => (
            <section key={groupName} className="space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                <Building2 className="h-4 w-4 text-blue-400" />
                <h3 className="font-display text-sm font-bold text-white uppercase tracking-wide">{groupName}</h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">({labels.length})</span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {labels.map((comp) => (
                  <div
                    key={comp.id}
                    onClick={() => setSelectedLabelId(comp.id)}
                    className="cursor-pointer rounded-xl border border-slate-800 bg-[#101420] p-4 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] text-blue-300">
                            {comp.parent_label_name ? `${comp.parent_label_name} · ` : ''}
                            {comp.city}, {comp.country}
                          </p>
                          <h4 className="font-display text-base font-bold text-white">{comp.name}</h4>
                        </div>
                        <span className="font-mono text-xs text-violet-300 tabular-nums shrink-0">
                          Prestígio {comp.prestige}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400 line-clamp-2">{comp.strategy}</p>
                    </div>

                    <div className="grid grid-cols-4 gap-2 border-t border-slate-800/80 pt-3 text-xs font-mono tabular-nums">
                      <div>
                        <p className="text-slate-500 font-sans">Elenco</p>
                        <p className="font-semibold text-white">{comp.artist_count ?? 0}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 font-sans">Méd. Pop</p>
                        <p className="font-semibold text-blue-300">{comp.avg_popularity ?? 0}</p>
                      </div>
                      <div>
                        <p className="text-slate-500 font-sans">Orçamento</p>
                        <p className="font-semibold text-white">{formatCompactNumber(comp.budget)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-500 font-sans">Market</p>
                        <p className="font-semibold text-emerald-300">
                          {comp.market_share ? `${comp.market_share}%` : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* NEGOTIATIONS */}
      {activeTab === 'negotiations' && (
        <div className="space-y-4">
          {negError && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">
              {negError}
            </div>
          )}

          {negotiations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center space-y-2">
              <Handshake className="mx-auto h-7 w-7 text-slate-600" />
              <p className="text-sm text-slate-300">Nenhuma negociação de transferência registrada ainda.</p>
              <p className="text-xs text-slate-500">
                Abra o perfil de qualquer artista contratado ou livre no mercado para iniciar uma proposta oficial.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {negotiations.map((neg) => {
                const stMeta = NEG_STATUS_LABELS[neg.status] || NEG_STATUS_LABELS.pending;
                const isIncoming = neg.direction === 'incoming';
                const canRespond = neg.status === 'pending' || neg.status === 'counter_offer';

                return (
                  <div
                    key={neg.id}
                    className="rounded-xl border border-slate-800 bg-[#101420] p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedArtistId(neg.artist_id)}
                          className="font-display text-sm font-bold text-white hover:text-violet-300"
                        >
                          {neg.artist_name}
                        </button>
                        <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${stMeta.cls}`}>
                          {stMeta.label}
                        </span>
                        <span className="text-xs text-slate-400">
                          {isIncoming
                            ? `Proposta recebida de ${neg.competitor_label_name || 'Concorrente'}`
                            : neg.competitor_label_name
                              ? `Negociação com ${neg.competitor_label_name}`
                              : 'Abordagem direta'}
                        </span>
                      </div>

                      <p className="font-mono text-xs text-slate-300 tabular-nums">
                        Multa/Passe: {formatCurrency(neg.buyout_offer)} · Luvas: {formatCurrency(neg.proposed_bonus)} · Adiant.:{' '}
                        {formatCurrency(neg.proposed_advance)} · Salário: {formatCurrency(neg.proposed_salary)}/mês ·{' '}
                        {Math.round(neg.proposed_split * 100)}% artista · {neg.proposed_duration_months}m
                      </p>

                      {neg.competitor_counter_notes && (
                        <p className="text-xs text-amber-200">{neg.competitor_counter_notes}</p>
                      )}
                      {neg.artist_response_notes && (
                        <p className="text-xs text-slate-400">{neg.artist_response_notes}</p>
                      )}
                    </div>

                    {canRespond && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isIncoming ? (
                          <>
                            <button
                              type="button"
                              disabled={negBusyId === neg.id}
                              onClick={() => handleNegAction(neg.id, 'accept_incoming')}
                              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              Aceitar Transferência ({formatCompactNumber(neg.buyout_offer)})
                            </button>
                            <button
                              type="button"
                              disabled={negBusyId === neg.id}
                              onClick={() => handleNegAction(neg.id, 'decline_incoming')}
                              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:border-rose-500"
                            >
                              Recusar
                            </button>
                          </>
                        ) : (
                          <>
                            {neg.status === 'counter_offer' && (
                              <button
                                type="button"
                                disabled={negBusyId === neg.id}
                                onClick={() => handleNegAction(neg.id, 'accept_counter')}
                                className="rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                              >
                                Aceitar Contraproposta
                                {neg.competitor_counter_buyout ? ` (${formatCompactNumber(neg.competitor_counter_buyout)})` : ''}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={negBusyId === neg.id}
                              onClick={() => setSelectedArtistId(neg.artist_id)}
                              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:border-blue-500"
                            >
                              Revisar no Perfil
                            </button>
                            <button
                              type="button"
                              disabled={negBusyId === neg.id}
                              onClick={() => handleNegAction(neg.id, 'withdraw')}
                              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-400 hover:text-rose-300"
                            >
                              Retirar
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* RECENT TRANSFERS LOG */}
      {activeTab === 'transfers' && (
        <div className="rounded-xl border border-slate-800 bg-[#101420] overflow-x-auto">
          {transfers.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Nenhuma movimentação contratual registrada nesta carreira ainda.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="px-4 py-3 font-medium">Data</th>
                  <th className="px-4 py-3 font-medium">Artista</th>
                  <th className="px-4 py-3 font-medium">Origem</th>
                  <th className="px-4 py-3 font-medium">Destino</th>
                  <th className="px-4 py-3 font-medium">Resumo</th>
                  <th className="px-4 py-3 font-medium text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {transfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      {formatMonthYear(tr.year, tr.month, true)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      <button
                        type="button"
                        onClick={() => setSelectedArtistId(tr.artist_id)}
                        className="hover:text-violet-300 text-left"
                      >
                        {tr.artist_name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{tr.from_label_name}</td>
                    <td className="px-4 py-3 font-medium text-blue-300">{tr.to_label_name}</td>
                    <td className="px-4 py-3 text-slate-400">{tr.contract_summary}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-300 tabular-nums whitespace-nowrap">
                      {tr.transfer_fee > 0 ? formatCurrency(tr.transfer_fee) : 'Sem taxa'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
