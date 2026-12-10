import { useMemo, useState } from 'react';
import { Award, CalendarDays, Compass, FileBarChart, GitCompare, History, Sparkles, Trophy } from 'lucide-react';
import type { CareerState } from '../types';
import { formatCompactNumber, formatCurrency, formatMonthYear } from '../utils/format';

interface InsightsHubViewProps {
  state: CareerState;
  onNavigate: (tab: string) => void;
}

const ACHIEVEMENT_CATALOG = [
  { code: 'FIRST_SIGN', title: 'Primeiro Contrato', description: 'Contratou o primeiro artista para o elenco oficial da gravadora.' },
  { code: 'FIRST_RELEASE', title: 'Nas Plataformas', description: 'Lançou o primeiro projeto musical produzido pela gravadora.' },
  { code: 'FIRST_GOLD', title: 'Disco de Ouro', description: 'Conquistou a primeira certificação oficial de Ouro.' },
  { code: 'FIRST_PLATINUM', title: 'Multi-Platina', description: 'Ultrapassou a marca de Platina em um lançamento.' },
  { code: 'TOP_10_HIT', title: 'Top 10 nas Paradas', description: 'Colocou uma música ou álbum no Top 10 dos rankings.' },
  { code: 'NUMBER_ONE', title: 'Número 1 Oficial', description: 'Alcançou o 1º lugar em uma das paradas principais.' },
  { code: 'FULL_STAFF', title: 'Estrutura Completa', description: 'Contratou profissionais em todos os 6 departamentos da gravadora.' },
  { code: 'OWN_DISTRO', title: 'Distribuição Própria', description: 'Inaugurou a rede proprietária de distribuição musical.' },
  { code: 'FIRST_ACQUISITION', title: 'Expansão por Aquisição', description: 'Adquiriu um catálogo musical ou gravadora concorrente.' },
  { code: 'MAJOR_TIER', title: 'Potência Major', description: 'Elevou a gravadora ao Porte 5 (Major Global).' },
  { code: 'AWARD_WINNER', title: 'Noite de Gala', description: 'Venceu uma categoria no Music Empire Awards.' },
  { code: 'MILLIONAIRE_PROFIT', title: 'Caixa Bilionário em Construção', description: 'Atingiu $5,000,000 de patrimônio líquido.' },
];

export function InsightsHubView({ state, onNavigate }: InsightsHubViewProps) {
  const [tab, setTab] = useState<'trends' | 'annual' | 'calendar' | 'compare' | 'history'>('trends');
  const [calFilter, setCalFilter] = useState<'all' | 'releases' | 'events' | 'contracts'>('all');

  // Side-by-side comparison state
  const [compareMode, setCompareMode] = useState<'artists' | 'releases' | 'labels'>('artists');
  const [artistAId, setArtistAId] = useState<number>(state.artists[0]?.id || 0);
  const [artistBId, setArtistBId] = useState<number>(state.artists[1]?.id || state.artists[0]?.id || 0);
  const [relAId, setRelAId] = useState<number>(state.releases[0]?.id || 0);
  const [relBId, setRelBId] = useState<number>(state.releases[1]?.id || state.releases[0]?.id || 0);
  const [compLabelId, setCompLabelId] = useState<number>(state.competitors[0]?.id || 0);

  const activeTrends = state.trends.filter((t) => t.status === 'active');
  const endedTrends = state.trends.filter((t) => t.status !== 'active');

  const ytdStats = useMemo(() => {
    const yearRows = state.monthlyStats.filter((m) => m.year === state.career.current_year);
    return yearRows.reduce(
      (acc, r) => ({
        revenue: acc.revenue + r.revenue,
        expenses: acc.expenses + r.expenses,
        profit: acc.profit + r.profit,
        streams: acc.streams + r.total_streams,
        months: acc.months + 1,
      }),
      { revenue: 0, expenses: 0, profit: 0, streams: 0, months: 0 }
    );
  }, [state.monthlyStats, state.career.current_year]);

  const calendarItems = useMemo(() => {
    const items: Array<{
      id: string;
      year: number;
      month: number;
      kind: 'releases' | 'events' | 'contracts' | 'awards';
      title: string;
      detail: string;
      actionTab: string;
    }> = [];

    const curScore = state.career.current_year * 12 + state.career.current_month;

    for (const rel of state.releases) {
      if (rel.status !== 'released' && rel.label_id === state.label.id) {
        items.push({
          id: `rel-${rel.id}`,
          year: rel.release_year,
          month: rel.release_month,
          kind: 'releases',
          title: `Lançamento: ${rel.title}`,
          detail: `${rel.main_artist_name} · ${rel.type.toUpperCase()} (${rel.launch_strategy || 'Tradicional'})`,
          actionTab: 'releases',
        });
      }
    }

    for (const t of state.tours) {
      if (t.status !== 'completed') {
        items.push({
          id: `tour-${t.id}`,
          year: t.start_year,
          month: t.start_month,
          kind: 'events',
          title: `Evento/Turnê: ${t.name}`,
          detail: `${t.artist_name} · ${t.total_shows} data(s) · ${t.countries.join(', ')}`,
          actionTab: 'events',
        });
      }
    }

    for (const f of state.festivals) {
      if (f.status === 'planned') {
        items.push({
          id: `fest-${f.id}`,
          year: f.event_year,
          month: f.event_month,
          kind: 'events',
          title: `Festival: ${f.name}`,
          detail: `${f.location} · ${f.organizer_type === 'player' ? 'Próprio' : f.organizer_name}`,
          actionTab: 'events',
        });
      }
    }

    for (const c of state.contracts) {
      if (c.status === 'active' || c.status === 'expiring') {
        const artist = state.artists.find((a) => a.id === c.artist_id);
        items.push({
          id: `contract-${c.id}`,
          year: c.end_year,
          month: c.end_month,
          kind: 'contracts',
          title: `Término de Contrato: ${artist?.stage_name || 'Artista'}`,
          detail: `${c.auto_renew ? 'Renovação automática ativa' : `Restam ${c.months_remaining} mese(s)`}`,
          actionTab: 'artists',
        });
      }
    }

    // Annual December Awards
    items.push({
      id: `awards-${state.career.current_year}`,
      year: state.career.current_year,
      month: 12,
      kind: 'awards',
      title: `Music Empire Awards ${state.career.current_year}`,
      detail: 'Cerimônia oficial de premiação anual e encerramento do exercício fiscal.',
      actionTab: 'charts',
    });

    return items
      .filter((it) => {
        if (calFilter !== 'all' && it.kind !== calFilter) return false;
        return it.year * 12 + it.month >= curScore;
      })
      .sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  }, [state, calFilter]);

  const artistA = state.artists.find((a) => a.id === artistAId) || state.artists[0];
  const artistB = state.artists.find((a) => a.id === artistBId) || state.artists[1] || state.artists[0];
  const relA = state.releases.find((r) => r.id === relAId) || state.releases[0];
  const relB = state.releases.find((r) => r.id === relBId) || state.releases[1] || state.releases[0];
  const compLabel = state.competitors.find((c) => c.id === compLabelId) || state.competitors[0];

  const unlockedMap = useMemo(() => {
    const map = new Map<string, { year: number; month: number }>();
    for (const ach of state.achievements) {
      map.set(ach.code, { year: ach.unlocked_year, month: ach.unlocked_month });
    }
    return map;
  }, [state.achievements]);

  const playerReleaseCount = state.releases.filter((r) => r.label_id === state.label.id).length;
  const playerTotalStreams = state.releases
    .filter((r) => r.label_id === state.label.id)
    .reduce((s, r) => s + r.total_streams, 0);
  const playerRosterCount = state.artists.filter((a) => a.label_id === state.label.id).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Inteligência de Mercado, Relatórios & História</h2>
          <p className="text-sm text-slate-400">
            Acompanhe tendências virais, relatórios anuais, agenda estratégica, comparativos e conquistas da gravadora.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#101420] p-1">
          {[
            { id: 'trends', label: 'Tendências & Crítica', icon: Sparkles },
            { id: 'annual', label: 'Relatório Anual', icon: FileBarChart },
            { id: 'calendar', label: 'Calendário', icon: CalendarDays },
            { id: 'compare', label: 'Comparações', icon: GitCompare },
            { id: 'history', label: 'História & Conquistas', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === t.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: TRENDS & PRESS REVIEWS */}
      {tab === 'trends' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-violet-400" />
                <h3 className="font-display text-base font-bold text-white">Tendências & Movimentos Virais Ativos</h3>
              </div>
              <span className="font-mono text-xs text-blue-300 tabular-nums">{activeTrends.length} ativa(s)</span>
            </div>

            {activeTrends.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhuma tendência ativa neste mês. Avance os meses para detectar novas ondas.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {activeTrends.map((tr) => (
                  <div key={tr.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-violet-300">{tr.trend_type}</span>
                      <span className="font-mono text-blue-300 tabular-nums">{tr.months_remaining}m rest.</span>
                    </div>
                    <h4 className="font-display text-sm font-bold text-white">{tr.title}</h4>
                    <p className="text-slate-400">
                      Gênero: <strong className="text-slate-200">{tr.target_genre}</strong> · Região: {tr.region}
                    </p>
                    <p className="font-mono text-emerald-400 tabular-nums">Intensidade +{tr.intensity}% alcance</p>
                  </div>
                ))}
              </div>
            )}

            {endedTrends.length > 0 && (
              <div className="border-t border-slate-800 pt-3">
                <p className="text-xs font-medium text-slate-400 mb-2">Tendências Anteriores</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {endedTrends.slice(0, 6).map((tr) => (
                    <div key={tr.id} className="flex items-center justify-between text-xs text-slate-500">
                      <span className="truncate">{tr.title} ({tr.target_genre})</span>
                      <span className="font-mono shrink-0 ml-2">{formatMonthYear(tr.start_year, tr.start_month, true)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">Recepção da Crítica Especializada</h3>
            {state.releases.filter((r) => r.review_summary).length === 0 ? (
              <p className="text-xs text-slate-400">As resenhas críticas serão publicadas à medida que novos projetos forem lançados.</p>
            ) : (
              <div className="space-y-2.5">
                {state.releases
                  .filter((r) => r.review_summary)
                  .slice(0, 8)
                  .map((rel) => (
                    <div key={rel.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          {rel.title} — {rel.main_artist_name} ({rel.owner_label_name})
                        </span>
                        <span className="font-mono font-bold text-blue-300 tabular-nums">{rel.critic_score}/100</span>
                      </div>
                      <p className="text-slate-300">{rel.review_summary}</p>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: ANNUAL RETROSPECTIVE REPORTS */}
      {tab === 'annual' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Exercício Atual em Andamento — {state.career.current_year}
              </h3>
              <span className="font-mono text-xs text-blue-300 tabular-nums">{ytdStats.months} mês(es) consolidado(s)</span>
            </div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
                <p className="text-xs text-slate-400">Receita Acumulada</p>
                <p className="mt-1 font-mono text-base font-bold text-emerald-400 tabular-nums">{formatCurrency(ytdStats.revenue)}</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
                <p className="text-xs text-slate-400">Despesas Acumuladas</p>
                <p className="mt-1 font-mono text-base font-bold text-rose-300 tabular-nums">{formatCurrency(ytdStats.expenses)}</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
                <p className="text-xs text-slate-400">Resultado Líquido</p>
                <p className={`mt-1 font-mono text-base font-bold tabular-nums ${ytdStats.profit >= 0 ? 'text-white' : 'text-rose-400'}`}>
                  {formatCurrency(ytdStats.profit)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
                <p className="text-xs text-slate-400">Streams no Ano</p>
                <p className="mt-1 font-mono text-base font-bold text-blue-300 tabular-nums">{formatCompactNumber(ytdStats.streams)}</p>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Relatórios Anuais Consolidados ({state.annualReports.length})
            </h3>
            {state.annualReports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-8 text-center text-xs text-slate-400">
                Os relatórios anuais completos são gerados automaticamente ao encerrar dezembro de cada ano.
              </div>
            ) : (
              state.annualReports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <h4 className="font-display text-lg font-bold text-white">Retrospectiva {rep.year}</h4>
                    <span className="font-mono text-xs text-violet-300 tabular-nums">
                      {rep.summary.releases_count} lançamento(s) · {rep.summary.awards_won} prêmio(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                    <div>
                      <p className="text-slate-400">Receita Anual</p>
                      <p className="font-mono text-sm font-bold text-emerald-400 tabular-nums">{formatCurrency(rep.summary.revenue)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Despesas</p>
                      <p className="font-mono text-sm font-bold text-rose-300 tabular-nums">{formatCurrency(rep.summary.expenses)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Lucro Líquido</p>
                      <p className="font-mono text-sm font-bold text-white tabular-nums">{formatCurrency(rep.summary.profit)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Streams Totais</p>
                      <p className="font-mono text-sm font-bold text-blue-300 tabular-nums">{formatCompactNumber(rep.summary.total_streams)}</p>
                    </div>
                  </div>
                  {(rep.summary.top_release || rep.summary.top_artist) && (
                    <p className="text-xs text-slate-300">
                      {rep.summary.top_artist ? `Artista destaque: ${rep.summary.top_artist}` : ''}
                      {rep.summary.top_artist && rep.summary.top_release ? ' · ' : ''}
                      {rep.summary.top_release ? `Projeto líder: ${rep.summary.top_release}` : ''}
                    </p>
                  )}
                  {rep.summary.highlights.length > 0 && (
                    <ul className="space-y-1 text-xs text-slate-400">
                      {rep.summary.highlights.map((h, i) => (
                        <li key={i}>• {h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 3: INTERACTIVE CALENDAR */}
      {tab === 'calendar' && (
        <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">Agenda de Lançamentos, Turnês & Contratos</h3>
              <p className="text-xs text-slate-400">Compromissos futuros a partir de {formatMonthYear(state.career.current_year, state.career.current_month, true)}.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'releases', label: 'Lançamentos' },
                { id: 'events', label: 'Festivais & Turnês' },
                { id: 'contracts', label: 'Contratos' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCalFilter(f.id as any)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    calFilter === f.id
                      ? 'border-blue-500 bg-blue-600/20 text-white'
                      : 'border-slate-800 bg-[#0B0E17] text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {calendarItems.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">Nenhum compromisso futuro neste filtro.</p>
          ) : (
            <div className="space-y-2.5">
              {calendarItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onNavigate(item.actionTab)}
                  className="cursor-pointer flex flex-col gap-1 rounded-lg border border-slate-800 bg-[#0B0E17] px-4 py-3 hover:border-violet-500/50 transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{item.title}</p>
                    <p className="text-xs text-slate-400">{item.detail}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums shrink-0">
                    {formatMonthYear(item.year, item.month, true)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: SIDE-BY-SIDE COMPARISONS */}
      {tab === 'compare' && (
        <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-white">Comparação Lado a Lado</h3>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0E17] p-1">
              {[
                { id: 'artists', label: 'Artistas' },
                { id: 'releases', label: 'Lançamentos' },
                { id: 'labels', label: 'Gravadoras' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCompareMode(m.id as any)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    compareMode === m.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {compareMode === 'artists' && artistA && artistB && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={artistA.id}
                  onChange={(e) => setArtistAId(Number(e.target.value))}
                  className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                >
                  {state.artists.map((a) => (
                    <option key={a.id} value={a.id}>{a.stage_name}</option>
                  ))}
                </select>
                <select
                  value={artistB.id}
                  onChange={(e) => setArtistBId(Number(e.target.value))}
                  className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                >
                  {state.artists.map((a) => (
                    <option key={a.id} value={a.id}>{a.stage_name}</option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B0E17]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="px-4 py-2.5 text-left">Indicador</th>
                      <th className="px-4 py-2.5 text-right text-violet-300">{artistA.stage_name}</th>
                      <th className="px-4 py-2.5 text-right text-blue-300">{artistB.stage_name}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                    {[
                      ['Popularidade Geral', `${artistA.popularity_overall}`, `${artistB.popularity_overall}`],
                      ['Popularidade Nacional', `${artistA.popularity_national}`, `${artistB.popularity_national}`],
                      ['Popularidade Internacional', `${artistA.popularity_international}`, `${artistB.popularity_international}`],
                      ['Talento', `${artistA.talent}`, `${artistB.talent}`],
                      ['Engajamento de Fãs', `${artistA.fan_engagement}`, `${artistB.fan_engagement}`],
                      ['Relevância Cultural', `${artistA.cultural_relevance ?? artistA.reputation}`, `${artistB.cultural_relevance ?? artistB.reputation}`],
                      ['Valor de Mercado', formatCurrency(artistA.market_value), formatCurrency(artistB.market_value)],
                      ['Ganhos Simulados', formatCurrency(artistA.career_earnings), formatCurrency(artistB.career_earnings)],
                    ].map(([label, va, vb]) => (
                      <tr key={label}>
                        <td className="px-4 py-2.5 font-sans text-slate-300">{label}</td>
                        <td className="px-4 py-2.5 text-right text-white">{va}</td>
                        <td className="px-4 py-2.5 text-right text-white">{vb}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {compareMode === 'releases' && (
            state.releases.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum lançamento simulado disponível para comparar.</p>
            ) : relA && relB && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    value={relA.id}
                    onChange={(e) => setRelAId(Number(e.target.value))}
                    className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {state.releases.map((r) => (
                      <option key={r.id} value={r.id}>{r.title} ({r.main_artist_name})</option>
                    ))}
                  </select>
                  <select
                    value={relB.id}
                    onChange={(e) => setRelBId(Number(e.target.value))}
                    className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {state.releases.map((r) => (
                      <option key={r.id} value={r.id}>{r.title} ({r.main_artist_name})</option>
                    ))}
                  </select>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B0E17]">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="px-4 py-2.5 text-left">Indicador</th>
                        <th className="px-4 py-2.5 text-right text-violet-300">{relA.title}</th>
                        <th className="px-4 py-2.5 text-right text-blue-300">{relB.title}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                      {[
                        ['Streams Totais', formatCompactNumber(relA.total_streams), formatCompactNumber(relB.total_streams)],
                        ['Streams no Mês', formatCompactNumber(relA.monthly_streams), formatCompactNumber(relB.monthly_streams)],
                        ['Vendas Digitais', relA.digital_sales.toLocaleString('pt-BR'), relB.digital_sales.toLocaleString('pt-BR')],
                        ['Receita Bruta', formatCurrency(relA.total_revenue), formatCurrency(relB.total_revenue)],
                        ['Qualidade', `${relA.quality_score}/100`, `${relB.quality_score}/100`],
                        ['Nota Crítica', `${relA.critic_score || '—'}`, `${relB.critic_score || '—'}`],
                        ['Certificação', relA.certification, relB.certification],
                      ].map(([label, va, vb]) => (
                        <tr key={label}>
                          <td className="px-4 py-2.5 font-sans text-slate-300">{label}</td>
                          <td className="px-4 py-2.5 text-right text-white">{va}</td>
                          <td className="px-4 py-2.5 text-right text-white">{vb}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {compareMode === 'labels' && compLabel && (
            <div className="space-y-4">
              <select
                value={compLabel.id}
                onChange={(e) => setCompLabelId(Number(e.target.value))}
                className="w-full sm:w-80 rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
              >
                {state.competitors.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.country})</option>
                ))}
              </select>
              <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B0E17]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="px-4 py-2.5 text-left">Indicador Corporativo</th>
                      <th className="px-4 py-2.5 text-right text-violet-300">{state.label.name}</th>
                      <th className="px-4 py-2.5 text-right text-blue-300">{compLabel.name}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                    {[
                      ['Reputação / Prestígio', `${state.label.reputation}/100`, `${compLabel.reputation}/100`],
                      ['Caixa / Orçamento', formatCurrency(state.label.balance), formatCurrency(compLabel.budget)],
                      ['Artistas no Elenco', `${playerRosterCount}`, `${compLabel.artist_count ?? 0}`],
                      ['Projetos Lançados', `${playerReleaseCount}`, `${compLabel.release_count ?? 0}`],
                      ['Streams Acumulados', formatCompactNumber(playerTotalStreams), formatCompactNumber(compLabel.total_streams ?? 0)],
                    ].map(([label, va, vb]) => (
                      <tr key={label}>
                        <td className="px-4 py-2.5 font-sans text-slate-300">{label}</td>
                        <td className="px-4 py-2.5 text-right text-white">{va}</td>
                        <td className="px-4 py-2.5 text-right text-white">{vb}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: LABEL HISTORY & ACHIEVEMENTS */}
      {tab === 'history' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-400" />
                <h3 className="font-display text-sm font-semibold text-white">Linha do Tempo da Gravadora</h3>
              </div>
              <span className="font-mono text-xs text-slate-400">
                Dificuldade: {state.career.difficulty === 'easy' ? 'Fácil' : state.career.difficulty === 'hard' ? 'Difícil' : 'Normal'}
              </span>
            </div>

            {state.label.history.length === 0 ? (
              <p className="text-xs text-slate-400">Os marcos corporativos aparecerão aqui ao longo da carreira.</p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {state.label.history.map((h, i) => (
                  <div key={i} className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="text-violet-300 font-medium">{h.category || 'Marco'}</span>
                      <span className="font-mono tabular-nums">{formatMonthYear(h.year, h.month, true)}</span>
                    </div>
                    <p className="mt-1 text-white">{h.event}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-sm font-semibold text-white">Conquistas & Marcos</h3>
              </div>
              <span className="font-mono text-xs text-emerald-400 tabular-nums">
                {state.achievements.length}/{ACHIEVEMENT_CATALOG.length} desbloqueadas
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 max-h-96 overflow-y-auto pr-1">
              {ACHIEVEMENT_CATALOG.map((def) => {
                const unlocked = unlockedMap.get(def.code);
                return (
                  <div
                    key={def.code}
                    className={`rounded-lg border p-3 text-xs ${
                      unlocked ? 'border-emerald-500/40 bg-emerald-950/15' : 'border-slate-800 bg-[#0B0E17] opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-white flex items-center gap-1.5">
                        <Award className={`h-3.5 w-3.5 ${unlocked ? 'text-emerald-400' : 'text-slate-500'}`} />
                        {def.title}
                      </p>
                      {unlocked && (
                        <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
                          {formatMonthYear(unlocked.year, unlocked.month, true)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-400">{def.description}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
