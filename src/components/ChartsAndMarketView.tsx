import { useEffect, useMemo, useState } from 'react';
import { Award, Trophy, X } from 'lucide-react';
import { api } from '../api';
import type { CareerState, CompetitorLabel, RankingEntry } from '../types';
import { formatCompactNumber, formatMonthYear } from '../utils/format';
import { MediaAvatar } from './LabelLogo';

interface ChartsAndMarketViewProps {
  state: CareerState;
  onUpdateCertConfig: (payload: { goldStreams: number; platinumStreams: number; diamondStreams: number }) => Promise<void>;
  onNavigateToMarket?: () => void;
}

const CHART_TABS = [
  'Billboard Hot 100',
  'Billboard 200',
  'Spotify Global',
  'Spotify Brasil',
  'Ranking Nacional',
  'Top Artistas',
];

export function ChartsAndMarketView({ state, onUpdateCertConfig, onNavigateToMarket }: ChartsAndMarketViewProps) {
  const [section, setSection] = useState<'charts' | 'competitors' | 'awards' | 'certs'>('charts');
  const [selectedChart, setSelectedChart] = useState(CHART_TABS[0]);

  const periods = state.rankingPeriods || [];
  const latestKey = periods[0] ? `${periods[0].year}-${periods[0].month}` : '';
  const [selectedPeriod, setSelectedPeriod] = useState(latestKey);
  const [historicalRankings, setHistoricalRankings] = useState<RankingEntry[] | null>(null);
  const [selectedComp, setSelectedComp] = useState<CompetitorLabel | null>(null);

  const [gold, setGold] = useState(state.career.cert_gold_streams);
  const [platinum, setPlatinum] = useState(state.career.cert_platinum_streams);
  const [diamond, setDiamond] = useState(state.career.cert_diamond_streams);
  const [savingCert, setSavingCert] = useState(false);

  useEffect(() => {
    setSelectedPeriod(latestKey);
    setHistoricalRankings(null);
  }, [latestKey]);

  const handlePeriodChange = async (val: string) => {
    setSelectedPeriod(val);
    if (val === latestKey) {
      setHistoricalRankings(null);
      return;
    }
    const [y, m] = val.split('-').map(Number);
    if (y && m) {
      const rows = await api.getRankingsForPeriod(state.career.id, y, m);
      setHistoricalRankings(rows);
    }
  };

  const activeRankings = historicalRankings ?? state.rankings;

  const chartRows = useMemo(
    () => activeRankings.filter((r) => r.chart_name === selectedChart),
    [activeRankings, selectedChart]
  );

  const compArtists = useMemo(
    () => (selectedComp ? state.artists.filter((a) => a.competitor_label_id === selectedComp.id) : []),
    [state.artists, selectedComp]
  );
  const compReleases = useMemo(
    () => (selectedComp ? state.releases.filter((r) => r.competitor_label_id === selectedComp.id) : []),
    [state.releases, selectedComp]
  );

  const handleSaveCerts = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCert(true);
    try {
      await onUpdateCertConfig({ goldStreams: gold, platinumStreams: platinum, diamondStreams: diamond });
    } finally {
      setSavingCert(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Mercado, Paradas & Premiações</h2>
          <p className="text-sm text-slate-400">
            Rankings mensais com histórico, concorrência autônoma, certificações e cerimônia anual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#101420] p-1">
          {[
            { id: 'charts', label: 'Paradas Musicais' },
            { id: 'competitors', label: 'Gravadoras Concorrentes' },
            { id: 'awards', label: `Premiações (${state.awards.length})` },
            { id: 'certs', label: 'Certificações' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id as any)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                section === t.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'charts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {CHART_TABS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setSelectedChart(ch)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedChart === ch
                      ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                      : 'border-slate-800 bg-[#101420] text-slate-400 hover:text-white'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>

            {periods.length > 0 && (
              <select
                value={selectedPeriod}
                onChange={(e) => handlePeriodChange(e.target.value)}
                className="rounded-lg border border-slate-800 bg-[#101420] px-3 py-1.5 font-mono text-xs text-slate-200"
              >
                {periods.map((p) => (
                  <option key={`${p.year}-${p.month}`} value={`${p.year}-${p.month}`}>
                    Edição: {formatMonthYear(p.year, p.month)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#101420]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="px-4 py-3 font-medium w-14">Pos.</th>
                  <th className="px-4 py-3 font-medium w-16">Var.</th>
                  <th className="px-4 py-3 font-medium w-16 text-center">Pico</th>
                  <th className="px-4 py-3 font-medium w-16 text-center">Meses</th>
                  <th className="px-4 py-3 font-medium">{selectedChart === 'Top Artistas' ? 'Artista' : 'Título'}</th>
                  {selectedChart !== 'Top Artistas' && <th className="px-4 py-3 font-medium">Artista</th>}
                  <th className="px-4 py-3 font-medium">Gravadora</th>
                  <th className="px-4 py-3 font-medium text-right">
                    {selectedChart === 'Top Artistas' ? 'Popularidade' : 'Streams / Índice'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {chartRows.map((row) => {
                  const isPlayer = row.label_name === state.label.name;
                  const delta = row.prev_position !== null ? row.prev_position - row.position : null;
                  return (
                    <tr key={row.id} className={isPlayer ? 'bg-violet-950/25' : 'hover:bg-slate-900/40'}>
                      <td className="px-4 py-3 font-mono font-bold text-white tabular-nums">#{row.position}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {delta === null ? (
                          <span className="text-blue-400">NOVO</span>
                        ) : delta > 0 ? (
                          <span className="text-emerald-400">+{delta}</span>
                        ) : delta < 0 ? (
                          <span className="text-rose-400">{delta}</span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-slate-300 tabular-nums">
                        #{row.peak_position ?? row.position}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
                        {row.months_on_chart ?? 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">{row.entity_name}</td>
                      {selectedChart !== 'Top Artistas' && <td className="px-4 py-3 text-slate-300">{row.artist_name}</td>}
                      <td className={`px-4 py-3 ${isPlayer ? 'font-semibold text-violet-300' : 'text-slate-400'}`}>
                        {row.label_name}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-blue-300 tabular-nums">
                        {selectedChart === 'Top Artistas'
                          ? `${row.streams_or_sales}/100`
                          : formatCompactNumber(row.streams_or_sales)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'competitors' && (
        <div className="space-y-4">
          {onNavigateToMarket && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#101420] px-4 py-3 text-xs">
              <span className="text-slate-300">
                Visualizando {state.competitors.length} gravadoras reais (majors, subsidiárias e independentes). Abra o{' '}
                <strong className="text-white">Mercado Musical</strong> para navegar por hierarquia corporativa, elenco completo e negociar passes.
              </span>
              <button
                type="button"
                onClick={onNavigateToMarket}
                className="rounded-lg bg-blue-600 px-3.5 py-1.5 font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
              >
                Abrir Mercado Musical
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.competitors.map((comp) => (
              <div
                key={comp.id}
                onClick={() => setSelectedComp(comp)}
                className="cursor-pointer rounded-xl border border-slate-800 bg-[#101420] p-5 hover:border-blue-500/60 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-blue-300">
                      {comp.corporate_group ? `${comp.corporate_group} · ` : ''}
                      {comp.city}, {comp.country} · {comp.founded_year}
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-bold text-white">{comp.name}</h3>
                    <p className="mt-1 text-xs text-slate-400">{comp.strategy}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-violet-300 tabular-nums shrink-0">
                    Prestígio {comp.prestige}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 border-t border-slate-800/80 pt-3 text-xs">
                  <div>
                    <p className="text-slate-500">Orçamento</p>
                    <p className="font-mono font-semibold text-white tabular-nums">{formatCompactNumber(comp.budget)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Média Pop.</p>
                    <p className="font-mono font-semibold text-white tabular-nums">{comp.avg_popularity ?? comp.reputation}/100</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Artistas</p>
                    <p className="font-mono font-semibold text-blue-300 tabular-nums">{comp.artist_count ?? 0}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Streams</p>
                    <p className="font-mono font-semibold text-violet-300 tabular-nums">
                      {formatCompactNumber(comp.total_streams ?? 0)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'awards' && (
        <div className="space-y-4">
          {state.awards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-8 text-center">
              <Trophy className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm text-slate-300">A primeira edição do Music Empire Awards acontece em Dezembro.</p>
              <p className="mt-1 text-xs text-slate-500">Avance os meses lançando projetos e turnês para disputar indicações.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {state.awards.map((aw) => (
                <div key={aw.id} className="rounded-xl border border-slate-800 bg-[#101420] p-4">
                  <p className="text-xs font-medium text-amber-300">
                    {aw.ceremony_name} {aw.award_year} · {aw.category}
                  </p>
                  <h4 className="mt-1 font-display text-base font-bold text-white">{aw.winner_name}</h4>
                  <p className="text-xs text-slate-400">
                    {aw.artist_name} · {aw.label_name}
                  </p>
                  <div className="mt-3 border-t border-slate-800/80 pt-2.5 space-y-1">
                    <p className="text-xs text-slate-500">Finalistas:</p>
                    {aw.nominees.slice(1, 4).map((nom, idx) => (
                      <p key={idx} className="text-xs text-slate-400 truncate">
                        {nom.name} — {nom.artist_name}
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'certs' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#101420] p-5">
            <h3 className="font-display text-sm font-semibold text-white">Critérios de Certificação</h3>
            <p className="mt-1 text-xs text-slate-400">Defina a quantidade mínima de streams para discos de Ouro, Platina e Diamante.</p>
            <form onSubmit={handleSaveCerts} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Disco de Ouro (streams)</label>
                <input
                  type="number"
                  min={1000000}
                  step={1000000}
                  value={gold}
                  onChange={(e) => setGold(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Disco de Platina (streams)</label>
                <input
                  type="number"
                  min={2000000}
                  step={1000000}
                  value={platinum}
                  onChange={(e) => setPlatinum(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Disco de Diamante (streams)</label>
                <input
                  type="number"
                  min={5000000}
                  step={5000000}
                  value={diamond}
                  onChange={(e) => setDiamond(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={savingCert}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {savingCert ? 'Salvando...' : 'Atualizar Critérios'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#101420] p-5">
            <h3 className="font-display text-sm font-semibold text-white mb-3">Projetos Certificados</h3>
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {state.releases
                .filter((r) => r.certification && r.certification !== 'Nenhuma')
                .map((r) => (
                  <div key={r.id} className="flex items-center justify-between border-b border-slate-800/70 pb-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Award className="h-4 w-4 text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{r.title}</p>
                        <p className="text-slate-400 truncate">
                          {r.main_artist_name} · {r.owner_label_name}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-amber-300 shrink-0 ml-3">
                      {r.certification} · {formatCompactNumber(r.total_streams)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Competitor Dossier Modal */}
      {selectedComp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#101420] p-6 my-auto">
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <p className="text-xs text-blue-300">
                  {selectedComp.city}, {selectedComp.country} · {selectedComp.strategy}
                </p>
                <h3 className="font-display text-xl font-bold text-white">{selectedComp.name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedComp(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-300 mb-2">
                  Elenco Contratado ({selectedComp.artist_count ?? compArtists.length})
                </h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {compArtists.map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0E17] p-2.5 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <MediaAvatar src={a.photo_url} name={a.stage_name} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{a.stage_name}</p>
                          <p className="text-slate-400 truncate">{a.genres.join(' / ')}</p>
                        </div>
                      </div>
                      <span className="font-mono text-blue-300 shrink-0">{a.popularity_overall} pop</span>
                    </div>
                  ))}
                  {(selectedComp.artist_count ?? 0) > compArtists.length && (
                    <p className="text-[11px] text-slate-400 pt-1">
                      +{(selectedComp.artist_count ?? 0) - compArtists.length} artista(s) disponíveis no perfil da gravadora em Mercado Musical.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-300 mb-2">Catálogo Recente ({compReleases.length})</h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {compReleases.slice(0, 8).map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] p-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{r.title}</p>
                        <p className="text-slate-400 truncate">
                          {r.main_artist_name} · {r.type.toUpperCase()}
                        </p>
                      </div>
                      <span className="font-mono text-violet-300 shrink-0 ml-2">
                        {formatCompactNumber(r.total_streams)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
