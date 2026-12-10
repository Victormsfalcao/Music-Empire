import { useMemo, useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import type { Artist, CareerState } from '../types';
import { formatCompactNumber, formatCurrency, formatMonthYear, GENRE_OPTIONS } from '../utils/format';
import { MediaAvatar } from './LabelLogo';

interface ArtistsViewProps {
  state: CareerState;
  onCreateArtist: (payload: any) => Promise<void>;
  onSignContract: (payload: any) => Promise<void>;
  onRenewContract: (contractId: number, payload: any) => Promise<void>;
  onTerminateContract: (contractId: number) => Promise<void>;
}

export function ArtistsView({
  state,
  onCreateArtist,
  onSignContract,
  onRenewContract,
  onTerminateContract,
}: ArtistsViewProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | 'signed_player' | 'free_agent' | 'signed_competitor'>('all');
  const [filterGenre, setFilterGenre] = useState<string>('Todos');
  const [search, setSearch] = useState('');
  const [selectedArtistId, setSelectedArtistId] = useState<number | null>(null);
  const [showRegister, setShowRegister] = useState(false);

  // Register artist form state
  const [regStageName, setRegStageName] = useState('');
  const [regRealName, setRegRealName] = useState('');
  const [regNationality, setRegNationality] = useState('Brasil');
  const [regGenres, setRegGenres] = useState<string[]>(['Pop']);
  const [regPop, setRegPop] = useState(45);
  const [regTalent, setRegTalent] = useState(80);
  const [regPotential, setRegPotential] = useState(88);
  const [regPhoto, setRegPhoto] = useState('');

  // Contract negotiation state
  const [durationMonths, setDurationMonths] = useState(18);
  const [signingBonus, setSigningBonus] = useState(120000);
  const [monthlySalary, setMonthlySalary] = useState(4500);
  const [royaltySplit, setRoyaltySplit] = useState(25);
  const [projectsRequired, setProjectsRequired] = useState(2);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const filtered = useMemo(() => {
    return state.artists.filter((a) => {
      if (filterStatus !== 'all' && a.status !== filterStatus) return false;
      if (filterGenre !== 'Todos' && !a.genres.includes(filterGenre)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !a.stage_name.toLowerCase().includes(q) &&
          !a.real_name.toLowerCase().includes(q) &&
          !a.nationality.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [state.artists, filterStatus, filterGenre, search]);

  const selectedArtist: Artist | null = useMemo(
    () => state.artists.find((a) => a.id === selectedArtistId) || null,
    [state.artists, selectedArtistId]
  );

  const selectedContract = useMemo(
    () =>
      selectedArtist
        ? state.contracts.find(
            (c) => c.artist_id === selectedArtist.id && (c.status === 'active' || c.status === 'expiring')
          ) || null
        : null,
    [state.contracts, selectedArtist]
  );

  const artistReleases = useMemo(
    () => (selectedArtist ? state.releases.filter((r) => r.main_artist_id === selectedArtist.id) : []),
    [state.releases, selectedArtist]
  );

  const openArtistModal = (artist: Artist) => {
    setSelectedArtistId(artist.id);
    setFeedback(null);
    setDurationMonths(18);
    setSigningBonus(Math.round(artist.market_value * 0.65));
    setMonthlySalary(Math.max(2000, Math.round(artist.market_value * 0.015)));
    setRoyaltySplit(25);
    setProjectsRequired(2);
  };

  const maxProjectsAllowed = Math.max(1, Math.floor(durationMonths / 3));

  const handleRegisterArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await onCreateArtist({
        stageName: regStageName,
        realName: regRealName,
        nationality: regNationality,
        genres: regGenres,
        popularity: regPop,
        talent: regTalent,
        potential: regPotential,
        photoUrl: regPhoto.trim(),
      });
      setShowRegister(false);
      setRegStageName('');
      setRegRealName('');
      setRegPhoto('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSign = async () => {
    if (!selectedArtist) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onSignContract({
        artistId: selectedArtist.id,
        durationMonths,
        signingBonus,
        monthlySalary,
        royaltySplitArtist: royaltySplit / 100,
        projectsRequired: Math.min(projectsRequired, maxProjectsAllowed),
      });
      setFeedback({ type: 'ok', text: `Contrato assinado com ${selectedArtist.stage_name}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRenew = async () => {
    if (!selectedContract) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onRenewContract(selectedContract.id, {
        additionalMonths: durationMonths,
        renewalBonus: signingBonus,
        monthlySalary,
        royaltySplitArtist: royaltySplit / 100,
        projectsRequired: Math.min(projectsRequired, maxProjectsAllowed),
      });
      setFeedback({ type: 'ok', text: 'Contrato renovado com sucesso.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleTerminate = async () => {
    if (!selectedContract) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onTerminateContract(selectedContract.id);
      setFeedback({ type: 'ok', text: 'Vínculo contratual encerrado.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Catálogo de Artistas & Contratos</h2>
          <p className="text-sm text-slate-400">
            Pesquise talentos, avalie valor de mercado, negocie contratos ou cadastre artistas reais no mercado.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowRegister(true);
            setFeedback(null);
          }}
          className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap self-start"
        >
          <UserPlus className="h-4 w-4" />
          Cadastrar Artista
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#101420] p-4 lg:flex-row lg:items-center lg:justify-between">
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

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar artista ou país..."
              className="w-full sm:w-56 rounded-lg border border-slate-800 bg-[#0B0E17] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <select
            value={filterGenre}
            onChange={(e) => setFilterGenre(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="Todos">Todos os Gêneros</option>
            {GENRE_OPTIONS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Artists Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center">
          <p className="text-sm text-slate-300">Nenhum artista encontrado com os filtros atuais.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((a) => {
            const statusText =
              a.status === 'signed_player'
                ? state.label.name
                : a.status === 'signed_competitor'
                  ? a.competitor_label_name || 'Concorrente'
                  : 'Agente Livre';

            return (
              <div
                key={a.id}
                onClick={() => openArtistModal(a)}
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
                      {a.nationality} · {a.genres.join(' / ')}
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

      {/* Artist Profile & Contract Negotiation Modal */}
      {selectedArtist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#101420] p-6 my-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-4">
                <MediaAvatar src={selectedArtist.photo_url} name={selectedArtist.stage_name} size="xl" />
                <div>
                  <h3 className="font-display text-xl font-bold text-white">{selectedArtist.stage_name}</h3>
                  <p className="text-xs text-slate-400">
                    {selectedArtist.real_name ? `${selectedArtist.real_name} · ` : ''}
                    {selectedArtist.nationality} · {selectedArtist.genres.join(' / ')}
                  </p>
                  <p className="mt-1 font-mono text-xs text-blue-300 tabular-nums">
                    Valor de Mercado: {formatCurrency(selectedArtist.market_value)} · Ganhos Acumulados do Artista:{' '}
                    {formatCurrency(selectedArtist.career_earnings)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArtistId(null)}
                className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback && (
              <div
                className={`mt-4 rounded-lg border px-4 py-2.5 text-xs ${
                  feedback.type === 'error'
                    ? 'border-red-500/40 bg-red-950/30 text-red-200'
                    : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Detailed Attributes */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Pop. Geral</p>
                <p className="font-mono text-base font-bold text-white tabular-nums">{selectedArtist.popularity_overall}/100</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Pop. Nacional</p>
                <p className="font-mono text-base font-bold text-blue-300 tabular-nums">{selectedArtist.popularity_national}/100</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Pop. Internacional</p>
                <p className="font-mono text-base font-bold text-violet-300 tabular-nums">
                  {selectedArtist.popularity_international}/100
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Engajamento Fãs</p>
                <p className="font-mono text-base font-bold text-white tabular-nums">{selectedArtist.fan_engagement}/100</p>
              </div>
            </div>

            {/* Active Contract or Proposal Form */}
            <div className="mt-5 border-t border-slate-800 pt-5">
              {selectedArtist.status === 'signed_competitor' ? (
                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4 text-xs text-slate-300">
                  Artista sob contrato exclusivo com <strong className="text-white">{selectedArtist.competitor_label_name}</strong>.
                  Aguarde o encerramento do vínculo ou monitore novos talentos livres no mercado.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-white">
                      {selectedContract ? 'Gestão de Contrato Ativo' : 'Proposta de Contrato'}
                    </h4>
                    {selectedContract && (
                      <span className="font-mono text-xs text-blue-300 tabular-nums">
                        Restam {selectedContract.months_remaining} meses · Projetos entregues:{' '}
                        {selectedContract.projects_completed}/{selectedContract.projects_required} · Fim em{' '}
                        {formatMonthYear(selectedContract.end_year, selectedContract.end_month)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Duração (meses)</label>
                      <input
                        type="number"
                        min={6}
                        max={48}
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
                      <label className="block text-xs text-slate-400 mb-1">Luvas / Bônus (R$)</label>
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
                      <label className="block text-xs text-slate-400 mb-1">Salário Mensal (R$)</label>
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

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {selectedContract ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleTerminate}
                          className="rounded-lg border border-red-500/40 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-950/30 disabled:opacity-50"
                        >
                          Encerrar Vínculo
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleRenew}
                          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                        >
                          Renovar Contrato (+{durationMonths}m)
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSign}
                        className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                      >
                        {busy ? 'Enviando Proposta...' : 'Assinar Contrato'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Career History & Releases */}
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-800 pt-5 sm:grid-cols-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-300 mb-2">Histórico de Carreira</h4>
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {selectedArtist.career_history.map((h, i) => (
                    <div key={i} className="text-xs text-slate-400">
                      <span className="font-mono text-slate-500 mr-2">{formatMonthYear(h.year, h.month)}</span>
                      {h.event}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-300 mb-2">Discografia no Catálogo ({artistReleases.length})</h4>
                {artistReleases.length === 0 ? (
                  <p className="text-xs text-slate-500">Sem lançamentos registrados.</p>
                ) : (
                  <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {artistReleases.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-200 truncate">{r.title}</span>
                        <span className="font-mono text-blue-300 tabular-nums ml-2 shrink-0">
                          {formatCompactNumber(r.total_streams)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register Custom / Real Artist Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#101420] p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Cadastrar Novo Artista no Catálogo</h3>
              <button type="button" onClick={() => setShowRegister(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRegisterArtist} className="mt-4 space-y-4">
              {feedback && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                  {feedback.text}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nome Artístico</label>
                  <input
                    type="text"
                    required
                    value={regStageName}
                    onChange={(e) => setRegStageName(e.target.value)}
                    placeholder="Ex: Anitta, Drake, Alok..."
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nome Real (opcional)</label>
                  <input
                    type="text"
                    value={regRealName}
                    onChange={(e) => setRegRealName(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nacionalidade</label>
                  <input
                    type="text"
                    required
                    value={regNationality}
                    onChange={(e) => setRegNationality(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Gênero Principal</label>
                  <select
                    value={regGenres[0]}
                    onChange={(e) => setRegGenres([e.target.value])}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Popularidade</label>
                  <input
                    type="number"
                    min={10}
                    max={95}
                    value={regPop}
                    onChange={(e) => setRegPop(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Talento</label>
                  <input
                    type="number"
                    min={30}
                    max={99}
                    value={regTalent}
                    onChange={(e) => setRegTalent(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Potencial</label>
                  <input
                    type="number"
                    min={30}
                    max={99}
                    value={regPotential}
                    onChange={(e) => setRegPotential(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">URL da Fotografia (opcional)</label>
                <input
                  type="text"
                  value={regPhoto}
                  onChange={(e) => setRegPhoto(e.target.value)}
                  placeholder="Deixe vazio para retrato monograma"
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="rounded-lg border border-slate-800 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  Salvar Artista
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
