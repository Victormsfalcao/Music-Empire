import { useMemo, useState } from 'react';
import { ArrowLeftRight, Download, Globe, Loader2, Search, UserPlus, X } from 'lucide-react';
import { api } from '../api';
import type { CareerState, RealArtistSearchResult } from '../types';
import { formatCompactNumber, formatCurrency, formatMonthYear } from '../utils/format';
import { ArtistProfileView } from './ArtistProfileView';
import { MediaAvatar } from './LabelLogo';

interface ArtistsViewProps {
  state: CareerState;
  onStateUpdate: (next: CareerState) => void;
  onNavigateToReleases: () => void;
  onNavigateToMarket?: () => void;
}

export function ArtistsView({
  state,
  onStateUpdate,
  onNavigateToReleases,
  onNavigateToMarket,
}: ArtistsViewProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | 'signed_player' | 'free_agent' | 'signed_competitor'>('all');
  const [filterGenre, setFilterGenre] = useState<string>('Todos');
  const [filterCountry, setFilterCountry] = useState<string>('Todos');
  const [sortBy, setSortBy] = useState<'pop_desc' | 'pop_asc' | 'value_desc' | 'name_asc'>('pop_desc');
  const [search, setSearch] = useState('');

  const [selectedArtistId, setSelectedArtistId] = useState<number | null>(null);

  // Real-artist search & import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [apiQuery, setApiQuery] = useState('');
  const [searchingApis, setSearchingApis] = useState(false);
  const [searchResults, setSearchResults] = useState<RealArtistSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  const [offerBusyId, setOfferBusyId] = useState<number | null>(null);

  const pendingOffers = useMemo(
    () => state.transferOffers.filter((o) => o.status === 'pending'),
    [state.transferOffers]
  );

  const handleRespondOffer = async (offerId: number, accept: boolean) => {
    setOfferBusyId(offerId);
    try {
      const next = await api.respondTransferOffer(state.career.id, offerId, accept);
      onStateUpdate(next);
    } finally {
      setOfferBusyId(null);
    }
  };

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    for (const a of state.artists) {
      for (const g of a.genres) set.add(g);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.artists]);

  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    for (const a of state.artists) {
      if (a.nationality) set.add(a.nationality);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.artists]);

  const filtered = useMemo(() => {
    const list = state.artists.filter((a) => {
      if (filterStatus !== 'all' && a.status !== filterStatus) return false;
      if (filterGenre !== 'Todos' && !a.genres.includes(filterGenre)) return false;
      if (filterCountry !== 'Todos' && a.nationality !== filterCountry) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !a.stage_name.toLowerCase().includes(q) &&
          !a.real_name.toLowerCase().includes(q) &&
          !a.nationality.toLowerCase().includes(q) &&
          !a.genres.some((g) => g.toLowerCase().includes(q))
        ) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'pop_asc') return a.popularity_overall - b.popularity_overall;
      if (sortBy === 'value_desc') return b.market_value - a.market_value;
      if (sortBy === 'name_asc') return a.stage_name.localeCompare(b.stage_name);
      return b.popularity_overall - a.popularity_overall;
    });
  }, [state.artists, filterStatus, filterGenre, filterCountry, search, sortBy]);

  const handleApiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = apiQuery.trim();
    if (q.length < 2) return;
    setSearchingApis(true);
    setImportError('');
    setHasSearched(true);
    try {
      const results = await api.searchRealArtists(q, state.career.id);
      setSearchResults(results);
    } catch (err: any) {
      setImportError(err.message || 'Erro ao buscar artistas nas APIs musicais.');
      setSearchResults([]);
    } finally {
      setSearchingApis(false);
    }
  };

  const handleImportCandidate = async (candidate: RealArtistSearchResult) => {
    if (candidate.already_imported && candidate.existing_artist_id) {
      setShowImportModal(false);
      setSelectedArtistId(candidate.existing_artist_id);
      return;
    }

    setImportingKey(candidate.key);
    setImportError('');
    try {
      const res = await api.importRealArtist(state.career.id, candidate);
      onStateUpdate(res.state);
      setShowImportModal(false);
      setSelectedArtistId(res.importedArtistId);
    } catch (err: any) {
      setImportError(err.message || 'Não foi possível importar este artista.');
    } finally {
      setImportingKey(null);
    }
  };

  // Dedicated Individual Artist Profile View
  if (selectedArtistId !== null) {
    return (
      <ArtistProfileView
        careerId={state.career.id}
        artistId={selectedArtistId}
        state={state}
        onBack={() => setSelectedArtistId(null)}
        onStateUpdate={onStateUpdate}
        onNavigateToReleases={onNavigateToReleases}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Import Action */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Elenco & Artistas em Destaque</h2>
          <p className="text-sm text-slate-400">
            Consulte perfis e discografias reais ou importe artistas diretamente via APIs musicais.
            {state.marketSummary && state.marketSummary.total_artists > state.artists.length
              ? ` Exibindo elenco + top ${state.artists.length} de ${state.marketSummary.total_artists} artistas catalogados.`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          {onNavigateToMarket && (
            <button
              type="button"
              onClick={onNavigateToMarket}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-600/15 px-3.5 py-2.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/25 transition-colors whitespace-nowrap"
            >
              <Globe className="h-4 w-4" />
              Explorar Top {state.marketSummary?.total_artists || 1000} no Mercado Musical
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowImportModal(true);
              setImportError('');
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            IMPORTAR ARTISTA
          </button>
        </div>
      </div>

      {/* Pending Transfer & Raise Requests */}
      {pendingOffers.length > 0 && (
        <section className="rounded-xl border border-amber-500/40 bg-[#101420] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-amber-300" />
              <h3 className="font-display text-sm font-semibold text-white">
                Solicitações de Contrato & Transferências ({pendingOffers.length})
              </h3>
            </div>
            <span className="text-xs text-slate-400">Decida diretamente sobre pedidos de aumento ou propostas rivais</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingOffers.map((offer) => {
              const isRaise = offer.offer_type === 'raise_request';
              return (
                <div
                  key={offer.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {offer.artist_name} ·{' '}
                      <span className={isRaise ? 'text-amber-300' : 'text-blue-300'}>
                        {isRaise
                          ? 'Pedido de Aumento Salarial'
                          : `Proposta de Transferência (${offer.competitor_name || 'Concorrente'})`}
                      </span>
                    </p>
                    <p className="mt-1 text-slate-400">
                      {isRaise
                        ? `Solicita salário de ${formatCurrency(offer.proposed_salary)}/mês e ${Math.round(offer.proposed_split * 100)}% de royalties.`
                        : `Oferece multa compensatória de ${formatCurrency(offer.proposed_bonus)} pela liberação imediata.`}
                      {' · '}Expira em {formatMonthYear(offer.expires_year, offer.expires_month, true)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={offerBusyId === offer.id}
                      onClick={() => handleRespondOffer(offer.id, true)}
                      className="flex-1 rounded-md bg-violet-600 px-3 py-1.5 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                    >
                      {isRaise ? 'Aprovar Aumento' : 'Aceitar Venda'}
                    </button>
                    <button
                      type="button"
                      disabled={offerBusyId === offer.id}
                      onClick={() => handleRespondOffer(offer.id, false)}
                      className="rounded-md border border-slate-700 px-3 py-1.5 font-medium text-slate-300 hover:border-rose-500/60 hover:text-rose-200 disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#101420] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0B0E17] p-1 border border-slate-800/80">
            {[
              { id: 'all', label: `Todos (${state.artists.length})` },
              { id: 'signed_player', label: `Meu Elenco (${state.artists.filter((a) => a.status === 'signed_player').length})` },
              { id: 'free_agent', label: `Agentes Livres (${state.artists.filter((a) => a.status === 'free_agent').length})` },
              { id: 'signed_competitor', label: 'Concorrentes' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id as any)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterStatus === tab.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome artístico, nome real ou país..."
              className="w-full sm:w-64 rounded-lg border border-slate-800 bg-[#0B0E17] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            value={filterCountry}
            onChange={(e) => setFilterCountry(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="Todos">Todas as Nacionalidades</option>
            {availableCountries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterGenre}
            onChange={(e) => setFilterGenre(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="Todos">Todos os Gêneros</option>
            {availableGenres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="pop_desc">Ordenar: Maior Popularidade</option>
            <option value="pop_asc">Ordenar: Menor Popularidade</option>
            <option value="value_desc">Ordenar: Maior Valor de Mercado</option>
            <option value="name_asc">Ordenar: Ordem Alfabética</option>
          </select>
        </div>
      </div>

      {/* Real Artists Catalog Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center space-y-3">
          <p className="text-sm text-slate-300">Nenhum artista do catálogo corresponde aos filtros aplicados.</p>
          <button
            type="button"
            onClick={() => {
              setShowImportModal(true);
              if (search.trim()) setApiQuery(search.trim());
            }}
            className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            Buscar e Importar Artista Real nas APIs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((a) => {
            const statusText =
              a.status === 'signed_player'
                ? state.label.name
                : a.status === 'signed_competitor'
                  ? `${a.competitor_label_name || a.current_imprint || 'Concorrente'}${a.contract_months_remaining ? ` (${a.contract_months_remaining}m)` : ''}`
                  : a.contract_status_type === 'independent'
                    ? 'Independente'
                    : a.contract_status_type === 'unknown'
                      ? 'Gravadora Desconhecida'
                      : 'Agente Livre';

            return (
              <div
                key={a.id}
                onClick={() => setSelectedArtistId(a.id)}
                className="cursor-pointer rounded-xl border border-slate-800 bg-[#101420] p-4 hover:border-violet-500/60 transition-colors"
              >
                <div className="flex items-start gap-3.5">
                  <MediaAvatar src={a.photo_url} name={a.stage_name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-white truncate">{a.stage_name}</h3>
                      <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums shrink-0">
                        {a.popularity_overall} pop
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {a.nationality || 'Origem não informada'}
                      {a.genres.length > 0 ? ` · ${a.genres.join(' / ')}` : ''}
                    </p>
                    <p
                      className={`mt-1 text-xs font-medium truncate ${
                        a.status === 'signed_player'
                          ? 'text-violet-300'
                          : a.status === 'free_agent'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {statusText}
                      {a.status === 'signed_player' ? ` · Sat ${a.satisfaction}%` : ''}
                      {a.hiatus_months > 0 ? ` · Hiato (${a.hiatus_months}m)` : ''}
                      {a.historical_release_count ? ` · ${a.historical_release_count} lanç. reais` : ''}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 border-t border-slate-800/80 pt-3 text-xs">
                  <div>
                    <p className="text-slate-500">Talento</p>
                    <p className="font-mono font-semibold text-white tabular-nums">{a.talent}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Potencial</p>
                    <p className="font-mono font-semibold text-white tabular-nums">{a.potential}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Fãs</p>
                    <p className="font-mono font-semibold text-white tabular-nums">{a.fan_engagement}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">Mercado</p>
                    <p className="font-mono font-semibold text-violet-300 tabular-nums">
                      {formatCompactNumber(a.market_value)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Import Real Artist Modal (API Multi-Source Search) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#101420] p-6 my-auto space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">IMPORTAR ARTISTA REAL</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pesquise cantores, bandas ou grupos reais nas bases musicais. A discografia histórica é importada automaticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleApiSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={apiQuery}
                  onChange={(e) => setApiQuery(e.target.value)}
                  placeholder="Digite o nome de um artista ou banda real (ex: Djavan, Metallica, Linkin Park, Beyoncé...)"
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] pl-9 pr-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searchingApis || apiQuery.trim().length < 2}
                className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
              >
                {searchingApis ? 'Buscando...' : 'Pesquisar'}
              </button>
            </form>

            {importError && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">
                {importError}
              </div>
            )}

            <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
              {searchingApis && (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                  Consultando Spotify, MusicBrainz, Deezer e Apple Music...
                </div>
              )}

              {!searchingApis && hasSearched && searchResults.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-800 bg-[#0B0E17] p-8 text-center text-xs text-slate-400">
                  Nenhum artista real encontrado para "{apiQuery}". Nenhum cadastro fictício foi gerado.
                </div>
              )}

              {!searchingApis &&
                searchResults.map((cand) => {
                  const isImporting = importingKey === cand.key;
                  return (
                    <div
                      key={cand.key}
                      className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <MediaAvatar src={cand.photo_url} name={cand.stage_name} size="md" />
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-white truncate">{cand.stage_name}</p>
                          <p className="text-xs text-slate-400">
                            {cand.nationality ? `${cand.nationality} · ` : ''}
                            {cand.genres.length > 0 ? cand.genres.join(' / ') : cand.artist_type}
                          </p>
                          {cand.description && (
                            <p className="mt-1 text-xs text-slate-300 line-clamp-2">{cand.description}</p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-500">Fontes: {cand.sources.join(' · ')}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(importingKey)}
                        onClick={() => handleImportCandidate(cand)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          cand.already_imported
                            ? 'border border-emerald-500/40 bg-emerald-950/20 text-emerald-300 hover:bg-emerald-950/40'
                            : 'bg-violet-600 text-white hover:bg-violet-500'
                        }`}
                      >
                        {isImporting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Importando...
                          </>
                        ) : cand.already_imported ? (
                          'Abrir Perfil'
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            IMPORTAR ARTISTA
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
