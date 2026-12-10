import { useState, useEffect } from 'react';
import {
  UserPlus,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  Shield,
  Briefcase,
  DollarSign,
  Award,
  TrendingUp,
  Building,
  AlertCircle,
  Send,
  RefreshCw,
} from 'lucide-react';
import type { CareerState, MarketNegotiation, Artist, MarketTransfer } from '../types';
import { api } from '../api';
import { formatCurrency, formatCompactNumber, GENRE_OPTIONS } from '../utils/format';

interface ContractsHubViewProps {
  state: CareerState;
  onStateUpdate: (state: CareerState) => void;
  initialTab?: string;
  initialArtistId?: number;
  onNavigateToArtist?: (artistId: number) => void;
}

export function ContractsHubView({
  state,
  onStateUpdate,
  initialTab = 'overview',
  initialArtistId,
  onNavigateToArtist,
}: ContractsHubViewProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [negotiations, setNegotiations] = useState<MarketNegotiation[]>([]);
  const [transfers, setTransfers] = useState<MarketTransfer[]>([]);
  const [marketArtists, setMarketArtists] = useState<Artist[]>([]);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [loadingNegs, setLoadingNegs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Search & Filters for "Buscar Artistas"
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedTier, setSelectedTier] = useState('all');

  // Active Negotiation Modal state
  const [negotiatingArtist, setNegotiatingArtist] = useState<Artist | null>(null);
  const [negotiationMode, setNegotiationMode] = useState<'artist_approach' | 'label_buyout'>('artist_approach');
  const [signingBonus, setSigningBonus] = useState<number>(25000);
  const [advanceAmount, setAdvanceAmount] = useState<number>(50000);
  const [monthlySalary, setMonthlySalary] = useState<number>(8000);
  const [royaltySplit, setRoyaltySplit] = useState<number>(35);
  const [durationMonths, setDurationMonths] = useState<number>(24);
  const [masterRightsPct, setMasterRightsPct] = useState<number>(20);
  const [exclusivity, setExclusivity] = useState<number>(100);
  const [projectsRequired, setProjectsRequired] = useState<number>(2);
  const [performanceBonus, setPerformanceBonus] = useState<number>(15000);
  const [buyoutOffer, setBuyoutOffer] = useState<number>(100000);
  const [specialConditions, setSpecialConditions] = useState('Parceria de longo prazo com foco global.');
  const [submittingModal, setSubmittingModal] = useState(false);

  const careerId = state.career.id;

  const loadData = async () => {
    setLoadingNegs(true);
    try {
      const [negsRes, transRes] = await Promise.all([
        api.getNegotiations(careerId),
        api.getMarketTransfers(careerId),
      ]);
      setNegotiations(negsRes);
      setTransfers(transRes);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar dados de contratações.');
    } finally {
      setLoadingNegs(false);
    }
  };

  const loadMarketArtists = async () => {
    setLoadingMarket(true);
    try {
      const res = await api.getMarketArtists(careerId, {
        search: searchQuery || undefined,
        genre: selectedGenre || undefined,
        contractStatusType: selectedStatus !== 'all' ? selectedStatus : undefined,
        pageSize: 48,
      });
      setMarketArtists(res.items);
    } catch (err: any) {
      setError(err.message || 'Erro ao buscar catálogo de artistas.');
    } finally {
      setLoadingMarket(false);
    }
  };

  useEffect(() => {
    loadData();
    loadMarketArtists();
  }, [careerId]);

  useEffect(() => {
    loadMarketArtists();
  }, [searchQuery, selectedGenre, selectedStatus, selectedTier]);

  useEffect(() => {
    if (initialArtistId && marketArtists.length > 0) {
      const found = marketArtists.find((a) => a.id === initialArtistId);
      if (found) {
        openNegotiationModal(found);
      }
    }
  }, [initialArtistId, marketArtists]);

  const openNegotiationModal = (artist: Artist) => {
    setNegotiatingArtist(artist);
    const isCompetitor = artist.status === 'signed_competitor';
    setNegotiationMode(isCompetitor ? 'label_buyout' : 'artist_approach');
    setSigningBonus(Math.round(artist.market_value * 0.08));
    setAdvanceAmount(Math.round(artist.market_value * 0.15));
    setMonthlySalary(Math.max(3000, Math.round(artist.popularity_overall * 120)));
    setBuyoutOffer(Math.round(artist.market_value * 0.6));
    setPerformanceBonus(Math.round(artist.market_value * 0.05));
    setProjectsRequired(Math.max(1, Math.min(4, Math.round(artist.potential / 25))));
    setError(null);
    setSuccessMsg(null);
  };

  const handleSendProposal = async () => {
    if (!negotiatingArtist) return;
    setSubmittingModal(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.submitNegotiation(careerId, {
        artistId: negotiatingArtist.id,
        negotiationMode,
        signingBonus,
        advanceAmount,
        monthlySalary,
        royaltySplitArtist: royaltySplit / 100,
        durationMonths,
        masterRightsPct,
        exclusivity,
        projectsRequired,
        performanceBonus,
        specialConditions,
        buyoutOffer: negotiationMode === 'label_buyout' ? buyoutOffer : 0,
      });
      onStateUpdate(res.state);
      await loadData();
      setSuccessMsg(res.negotiation?.artist_response_notes || 'Proposta enviada com sucesso!');
      setNegotiatingArtist(null);
      setActiveTab('negotiations');
    } catch (err: any) {
      setError(err.message || 'Erro ao enviar proposta.');
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleRespondNeg = async (neg: MarketNegotiation, action: 'accept_counter' | 'revise' | 'withdraw') => {
    setError(null);
    setSuccessMsg(null);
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
      await loadData();
      setSuccessMsg('Negociação atualizada com sucesso.');
    } catch (err: any) {
      setError(err.message || 'Erro ao responder negociação.');
    }
  };

  const activeNegotiations = negotiations.filter((n) => n.status === 'pending' || n.status === 'counter_offer');
  const completedNegotiations = negotiations.filter((n) => n.status === 'accepted' || n.status === 'rejected' || n.status === 'withdrawn');
  const freeAgents = marketArtists.filter((a) => a.status === 'free_agent');
  const competitorArtists = marketArtists.filter((a) => a.status === 'signed_competitor');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-r from-violet-950/60 via-[#101420] to-[#0B0E17] p-6 shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span className="inline-flex items-center justify-center rounded-lg bg-violet-600/20 p-2 text-violet-400 border border-violet-500/30">
                <UserPlus className="h-5 w-5" />
              </span>
              <h1 className="font-display text-xl font-bold tracking-tight text-white">Central de Contratações</h1>
            </div>
            <p className="text-xs text-slate-400 max-w-xl">
              Gerencie olheiros, olhe o catálogo global de artistas reais, envie propostas contratuais e negocie transferências com gravadoras concorrentes.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#0B0E17]/80 px-4 py-2 text-right">
              <p className="text-[11px] text-slate-400">Caixa Disponível</p>
              <p className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                {formatCurrency(state.label.balance)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Messages */}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-300 hover:text-white">
            Fechar
          </button>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-300 hover:text-white">
            Fechar
          </button>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/85 pb-4">
        {[
          { id: 'overview', label: 'Visão Geral', badge: null },
          { id: 'search', label: 'Buscar Artistas', count: marketArtists.length },
          { id: 'negotiations', label: 'Negociações', badge: activeNegotiations.length },
          { id: 'transfers', label: 'Transferências', count: transfers.length },
          { id: 'history', label: 'Histórico & Contratos', count: state.contracts.length },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/20'
                  : 'bg-[#101420] text-slate-400 border border-slate-800 hover:text-white hover:border-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="rounded-full bg-violet-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                  {tab.badge}
                </span>
              )}
              {typeof tab.count === 'number' && (
                <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VISÃO GERAL */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Elenco Atual</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                {state.artists.filter((a) => a.status === 'signed_player').length}
              </p>
              <p className="mt-1 text-[11px] text-emerald-400">Artistas sob contrato exclusivo</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Negociações Ativas</p>
              <p className="mt-1 font-mono text-2xl font-bold text-violet-300 tabular-nums">
                {activeNegotiations.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Aguardando resposta ou contraproposta</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Agentes Livres no Mercado</p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-300 tabular-nums">
                {freeAgents.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Prontos para assinatura imediata</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <p className="text-xs text-slate-400">Artistas Concorrentes</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                {competitorArtists.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Disponíveis via compra de passe</p>
            </div>
          </div>

          {/* Quick Action: Top Free Agents */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Destaques Disponíveis para Contratação</h2>
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 font-medium"
              >
                Ver Catálogo Completo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {marketArtists.slice(0, 6).map((artist) => (
                <div
                  key={artist.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#101420] p-3.5 hover:border-violet-500/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={artist.photo_url || '/src/assets/images/album_cover_neon_noir_1796931289841.jpg'}
                      alt={artist.stage_name}
                      className="h-12 w-12 rounded-lg object-cover shrink-0 border border-slate-800"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-xs font-bold text-white truncate">{artist.stage_name}</h3>
                      <p className="text-[11px] text-slate-400 truncate">
                        {artist.genres[0] || 'Pop'} · Pop. {artist.popularity_overall}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-emerald-400 tabular-nums">
                        Valor: {formatCurrency(artist.market_value)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openNegotiationModal(artist)}
                      className="rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-violet-500 transition-colors"
                    >
                      Negociar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BUSCAR ARTISTAS */}
      {activeTab === 'search' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#101420] p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar por nome do artista..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <select
                  value={selectedGenre}
                  onChange={(e) => setSelectedGenre(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="">Todos os Gêneros</option>
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="all">Todas as Situações</option>
                  <option value="free_agent">Agentes Livres / Independentes</option>
                  <option value="signed_competitor">Contratados por Concorrentes</option>
                  <option value="signed_player">Meu Elenco Atual</option>
                </select>
              </div>
            </div>
          </div>

          {loadingMarket ? (
            <div className="py-12 text-center text-xs text-slate-400">Carregando catálogo de artistas...</div>
          ) : marketArtists.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-12 text-center text-xs text-slate-400">
              Nenhum artista encontrado com os filtros selecionados.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {marketArtists.map((artist) => {
                const isMyArtist = artist.status === 'signed_player';
                const isFree = artist.status === 'free_agent';
                return (
                  <div
                    key={artist.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#101420] p-4 hover:border-violet-500/50 transition-colors"
                  >
                    <div className="flex items-start gap-3.5">
                      <img
                        src={artist.photo_url || '/src/assets/images/album_cover_neon_noir_1796931289841.jpg'}
                        alt={artist.stage_name}
                        className="h-14 w-14 rounded-lg object-cover border border-slate-800 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-sm font-bold text-white truncate">{artist.stage_name}</h3>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                              isMyArtist
                                ? 'bg-violet-600/20 text-violet-300 border border-violet-500/40'
                                : isFree
                                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-amber-600/20 text-amber-300 border border-amber-500/40'
                            }`}
                          >
                            {isMyArtist ? 'Sua Gravadora' : isFree ? 'Disponível / Livre' : (artist.competitor_label_name || 'Concorrente')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {artist.nationality || 'Internacional'} · {artist.genres.slice(0, 2).join(' / ')}
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] font-mono">
                          <div className="text-slate-300">
                            Pop.: <span className="font-bold text-white">{artist.popularity_overall}</span>
                          </div>
                          <div className="text-slate-300 text-right">
                            Valor: <span className="font-bold text-emerald-400">{formatCurrency(artist.market_value)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => onNavigateToArtist?.(artist.id)}
                        className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
                      >
                        Ver Perfil
                      </button>

                      {!isMyArtist && (
                        <button
                          type="button"
                          onClick={() => openNegotiationModal(artist)}
                          className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Iniciar Negociação
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: NEGOCIAÇÕES */}
      {activeTab === 'negotiations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">Negociações e Propostas na Mesa</h2>
            <button
              type="button"
              onClick={loadData}
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#101420] px-3 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </button>
          </div>

          {negotiations.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-12 text-center text-xs text-slate-400">
              Nenhuma negociação em andamento no momento.
            </div>
          ) : (
            <div className="space-y-3">
              {negotiations.map((neg) => {
                const isPending = neg.status === 'pending' || neg.status === 'counter_offer';
                return (
                  <div
                    key={neg.id}
                    className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-sm font-bold text-white">{neg.artist_name || 'Artista'}</h3>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              neg.status === 'accepted'
                                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                                : neg.status === 'rejected'
                                  ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                                  : 'bg-violet-600/20 text-violet-300 border border-violet-500/40'
                            }`}
                          >
                            {neg.status === 'accepted'
                              ? 'Aceito & Concluído'
                              : neg.status === 'rejected'
                                ? 'Recusado'
                                : neg.status === 'counter_offer'
                                  ? 'Contraproposta Recebida'
                                  : 'Aguardando Resposta'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Modo: {neg.negotiation_mode === 'label_buyout' ? 'Compra de Passe (Gravadora Concorrente)' : 'Abordagem Direta (Agente Livre)'}
                          {neg.competitor_label_name ? ` · Gravadora Atual: ${neg.competitor_label_name}` : ''}
                        </p>
                      </div>

                      <div className="text-right font-mono text-xs text-slate-400">
                        Criado em {String(neg.created_month).padStart(2, '0')}/{neg.created_year} · Expira em {String(neg.expires_month).padStart(2, '0')}/{neg.expires_year}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-lg bg-[#0B0E17] p-2.5 border border-slate-800">
                        <span className="text-slate-500 block text-[11px]">Luvas / Bônus</span>
                        <span className="font-mono font-bold text-white">{formatCurrency(neg.proposed_bonus)}</span>
                      </div>
                      <div className="rounded-lg bg-[#0B0E17] p-2.5 border border-slate-800">
                        <span className="text-slate-500 block text-[11px]">Adiantamento</span>
                        <span className="font-mono font-bold text-white">{formatCurrency(neg.proposed_advance)}</span>
                      </div>
                      <div className="rounded-lg bg-[#0B0E17] p-2.5 border border-slate-800">
                        <span className="text-slate-500 block text-[11px]">Salário Mensal</span>
                        <span className="font-mono font-bold text-white">{formatCurrency(neg.proposed_salary)}/mês</span>
                      </div>
                      <div className="rounded-lg bg-[#0B0E17] p-2.5 border border-slate-800">
                        <span className="text-slate-500 block text-[11px]">Multa / Passe</span>
                        <span className="font-mono font-bold text-amber-300">{formatCurrency(neg.buyout_offer)}</span>
                      </div>
                    </div>

                    {(neg.artist_response_notes || neg.competitor_counter_notes) && (
                      <div className="rounded-lg border border-violet-500/30 bg-violet-950/20 p-3 text-xs text-violet-200">
                        <p className="font-semibold mb-0.5">Feedback da Negociação:</p>
                        <p>{neg.artist_response_notes || neg.competitor_counter_notes}</p>
                      </div>
                    )}

                    {isPending && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => handleRespondNeg(neg, 'withdraw')}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          Retirar Proposta
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondNeg(neg, 'accept_counter')}
                          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Aceitar Termos
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TRANSFERÊNCIAS */}
      {activeTab === 'transfers' && (
        <div className="space-y-4">
          <h2 className="font-display text-sm font-semibold text-white">Histórico de Transferências e Movimentações de Mercado</h2>
          {transfers.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-12 text-center text-xs text-slate-400">
              Nenhuma transferência registrada até o momento.
            </div>
          ) : (
            <div className="space-y-3">
              {transfers.map((tr) => (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#101420] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-xs font-bold text-white">{tr.artist_name}</h3>
                      <span className="rounded bg-violet-600/25 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                        {tr.transfer_type.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      De <span className="text-white font-medium">{tr.from_label_name}</span> para <span className="text-white font-medium">{tr.to_label_name}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">{tr.contract_summary}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xs font-bold text-emerald-400 tabular-nums">{formatCurrency(tr.transfer_fee)}</p>
                    <p className="font-mono text-[10px] text-slate-500">{String(tr.month).padStart(2, '0')}/{tr.year}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: HISTÓRICO & CONTRATOS */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <h2 className="font-display text-sm font-semibold text-white">Contratos Ativos e Histórico da Gravadora</h2>
          {state.contracts.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-12 text-center text-xs text-slate-400">
              Nenhum contrato ativo cadastrado.
            </div>
          ) : (
            <div className="space-y-3">
              {state.contracts.map((ct) => (
                <div
                  key={ct.id}
                  className="rounded-xl border border-slate-800 bg-[#101420] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {state.artists.find((a) => a.id === ct.artist_id)?.stage_name || 'Artista'}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Tipo: <span className="text-white font-medium">{ct.contract_type}</span> · Restam <span className="text-violet-300 font-bold">{ct.months_remaining} meses</span>
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300">
                      <span>Salário: {formatCurrency(ct.monthly_salary)}/mês</span>
                      <span>Royalty: {Math.round(ct.royalty_split_artist * 100)}%</span>
                      <span>Projetos: {ct.projects_completed}/{ct.projects_required}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2.5 py-1 text-xs font-semibold ${
                        ct.status === 'active'
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          : ct.status === 'expiring'
                            ? 'bg-amber-600/20 text-amber-300 border border-amber-500/40'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {ct.status === 'active' ? 'Ativo' : ct.status === 'expiring' ? 'Vencendo' : 'Encerrado'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* NEGOTIATION MODAL */}
      {negotiatingArtist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#101420] p-6 shadow-2xl my-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={negotiatingArtist.photo_url || '/src/assets/images/album_cover_neon_noir_1796931289841.jpg'}
                  alt={negotiatingArtist.stage_name}
                  className="h-12 w-12 rounded-lg object-cover border border-slate-800"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h2 className="font-display text-base font-bold text-white">Negociar com {negotiatingArtist.stage_name}</h2>
                  <p className="text-xs text-slate-400">
                    {negotiatingArtist.status === 'signed_competitor' ? 'Contratado por concorrente · Requer compra de passe' : 'Agente Livre · Proposta Direta'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNegotiatingArtist(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#0B0E17] p-3 rounded-xl border border-slate-800">
              <div>
                <span className="text-slate-500 block text-[11px]">Popularidade</span>
                <span className="font-bold text-white">{negotiatingArtist.popularity_overall}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Valor de Mercado</span>
                <span className="font-bold text-emerald-400">{formatCurrency(negotiatingArtist.market_value)}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Caixa da Gravadora</span>
                <span className="font-bold text-blue-300">{formatCurrency(state.label.balance)}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Potencial</span>
                <span className="font-bold text-violet-300">{negotiatingArtist.potential}</span>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              {negotiationMode === 'label_buyout' && (
                <div>
                  <label className="block text-xs font-semibold text-amber-300 mb-1">Taxa de Compra / Multa à Gravadora Atual (USD)</label>
                  <input
                    type="number"
                    min={10000}
                    step={10000}
                    value={buyoutOffer}
                    onChange={(e) => setBuyoutOffer(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2 font-mono text-xs text-amber-300 tabular-nums"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Luvas / Bônus Assinatura (USD)</label>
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
                  <label className="block text-xs text-slate-300 mb-1">Adiantamento Inicial (USD)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Salário Mensal (USD)</label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={monthlySalary}
                    onChange={(e) => setMonthlySalary(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Royalty Artista (%)</label>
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
                  <label className="block text-xs text-slate-300 mb-1">Duração (meses)</label>
                  <input
                    type="number"
                    min={12}
                    max={60}
                    step={6}
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Projetos Exigidos</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={projectsRequired}
                    onChange={(e) => setProjectsRequired(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Condições Especiais / Mensagem</label>
                <input
                  type="text"
                  value={specialConditions}
                  onChange={(e) => setSpecialConditions(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => setNegotiatingArtist(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submittingModal}
                onClick={handleSendProposal}
                className="flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submittingModal ? 'Enviando Proposta...' : 'Enviar Proposta Contratual'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
