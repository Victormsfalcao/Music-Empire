import { useMemo } from 'react';
import { ArrowRight, Calendar, Disc3, Mic2, TrendingUp } from 'lucide-react';
import type { CareerState } from '../types';
import { formatCompactNumber, formatCurrency, formatMonthYear } from '../utils/format';
import { ChartCanvas } from './ChartCanvas';
import { MediaAvatar } from './LabelLogo';

interface DashboardViewProps {
  state: CareerState;
  onNavigate: (tab: string) => void;
  onAdvanceMonth: () => void;
  advancing: boolean;
}

export function DashboardView({ state, onNavigate, onAdvanceMonth, advancing }: DashboardViewProps) {
  const { label, career, artists, releases, monthlyStats, rankings, festivals, tours, news } = state;
  const latestStat = monthlyStats[monthlyStats.length - 1] || {
    revenue: 0,
    expenses: 0,
    profit: 0,
    total_streams: 0,
  };

  const roster = useMemo(() => artists.filter((a) => a.label_id === label.id), [artists, label.id]);
  const playerReleases = useMemo(
    () => releases.filter((r) => r.label_id === label.id),
    [releases, label.id]
  );

  const topTracks = useMemo(
    () => rankings.filter((r) => r.chart_name === 'Billboard Hot 100').slice(0, 5),
    [rankings]
  );
  const topArtists = useMemo(
    () => rankings.filter((r) => r.chart_name === 'Top Artistas').slice(0, 5),
    [rankings]
  );

  const upcomingEvents = useMemo(() => {
    const fests = festivals
      .filter((f) => f.status === 'planned')
      .map((f) => ({
        id: `f-${f.id}`,
        title: f.name,
        subtitle: `Festival · ${f.location}`,
        date: formatMonthYear(f.event_year, f.event_month),
        tab: 'events',
      }));
    const tList = tours
      .filter((t) => t.status !== 'completed')
      .map((t) => ({
        id: `t-${t.id}`,
        title: t.name,
        subtitle: `Turnê · ${t.artist_name}`,
        date: formatMonthYear(t.start_year, t.start_month),
        tab: 'events',
      }));
    return [...fests, ...tList].slice(0, 4);
  }, [festivals, tours]);

  const financeChartConfig = useMemo(() => {
    const slice = monthlyStats.slice(-10);
    return {
      type: 'bar' as const,
      data: {
        labels: slice.map((s) => formatMonthYear(s.year, s.month)),
        datasets: [
          {
            label: 'Receita',
            data: slice.map((s) => s.revenue),
            backgroundColor: '#3B82F6',
            borderRadius: 4,
          },
          {
            label: 'Despesas',
            data: slice.map((s) => s.expenses),
            backgroundColor: '#334155',
            borderRadius: 4,
          },
          {
            label: 'Lucro Líquido',
            data: slice.map((s) => s.profit),
            type: 'line' as const,
            borderColor: '#A855F7',
            backgroundColor: 'rgba(168, 85, 247, 0.15)',
            tension: 0.3,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#94A3B8', font: { size: 11 } },
          },
        },
        scales: {
          x: {
            ticks: { color: '#64748B', font: { size: 11 } },
            grid: { color: 'rgba(148, 163, 184, 0.06)' },
          },
          y: {
            ticks: { color: '#64748B', font: { size: 11 } },
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
          },
        },
      },
    };
  }, [monthlyStats]);

  const streamsChartConfig = useMemo(() => {
    const slice = monthlyStats.slice(-10);
    return {
      type: 'line' as const,
      data: {
        labels: slice.map((s) => formatMonthYear(s.year, s.month)),
        datasets: [
          {
            label: 'Streams Mensais da Gravadora',
            data: slice.map((s) => s.total_streams),
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139, 92, 246, 0.18)',
            fill: true,
            tension: 0.35,
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#94A3B8', font: { size: 11 } },
          },
        },
        scales: {
          x: {
            ticks: { color: '#64748B', font: { size: 11 } },
            grid: { color: 'rgba(148, 163, 184, 0.06)' },
          },
          y: {
            ticks: { color: '#64748B', font: { size: 11 } },
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
          },
        },
      },
    };
  }, [monthlyStats]);

  return (
    <div className="space-y-6">
      {/* Executive Studio Focal Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#101420]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-violet-300">
                {label.prestige_tier} · {label.city}, {label.country}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
                {label.name}
              </h2>
              <p className="mt-2 max-w-xl text-sm text-slate-400 leading-relaxed">
                Sede em operação desde {label.founded_year} · Reputação global {label.reputation}/100 · Distribuidora {label.active_distributor}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onAdvanceMonth}
                disabled={advancing}
                className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Calendar className="h-4 w-4" />
                {advancing ? 'Processando Mês...' : `Avançar para ${formatMonthYear(career.current_month === 12 ? career.current_year + 1 : career.current_year, career.current_month === 12 ? 1 : career.current_month + 1)}`}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('releases')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161B2A] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 transition-colors whitespace-nowrap"
              >
                <Disc3 className="h-4 w-4 text-blue-400" />
                Novo Lançamento
              </button>
              <button
                type="button"
                onClick={() => onNavigate('artists')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161B2A] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-violet-500/60 transition-colors whitespace-nowrap"
              >
                <Mic2 className="h-4 w-4 text-violet-400" />
                Contratar Artistas
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-[180px]">
            <img
              src="/src/assets/images/label_hq_studio_1796931290229.jpg"
              alt={`Estúdio principal da ${label.name}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#101420] via-[#101420]/30 to-transparent" />
          </div>
        </div>
      </section>

      {/* 6 Primary KPI Strip */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Saldo Disponível</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-white tabular-nums">{formatCurrency(label.balance)}</p>
          <p className="mt-1 text-xs text-slate-500">Caixa operacional</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Patrimônio Total</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-violet-300 tabular-nums">{formatCurrency(label.equity)}</p>
          <p className="mt-1 text-xs text-slate-500">Ativos + elenco</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Receita Mensal</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-emerald-400 tabular-nums">{formatCurrency(latestStat.revenue)}</p>
          <p className="mt-1 text-xs text-slate-500">Último fechamento</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Despesas Mensais</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-rose-400 tabular-nums">{formatCurrency(latestStat.expenses)}</p>
          <p className="mt-1 text-xs text-slate-500">Fixo + salários</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Lucro / Prejuízo</p>
          <p className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${latestStat.profit >= 0 ? 'text-blue-300' : 'text-rose-400'}`}>
            {formatCurrency(latestStat.profit)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{latestStat.profit >= 0 ? 'Superávit' : 'Déficit'}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Artistas Contratados</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-white tabular-nums">{roster.length}</p>
          <p className="mt-1 text-xs text-slate-500">{playerReleases.length} projetos no catálogo</p>
        </div>
      </section>

      {/* Performance Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">Desempenho Financeiro</h3>
              <p className="text-xs text-slate-400">Receitas, despesas e lucro líquido por mês</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Ver livro-razão
            </button>
          </div>
          <ChartCanvas config={financeChartConfig} height={220} />
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">Tração de Streams</h3>
              <p className="text-xs text-slate-400">Volume mensal de reproduções do elenco</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('charts')}
              className="text-xs font-medium text-violet-400 hover:text-violet-300"
            >
              Explorar paradas
            </button>
          </div>
          <ChartCanvas config={streamsChartConfig} height={220} />
        </div>
      </section>

      {/* Catalog Releases + Charts Snapshot */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Recent Releases */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Lançamentos Recentes</h3>
            <button
              type="button"
              onClick={() => onNavigate('releases')}
              className="flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300"
            >
              Estúdio
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {playerReleases.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center">
              <p className="text-sm text-slate-300">Nenhum lançamento da gravadora ainda.</p>
              <p className="mt-1 text-xs text-slate-500">Contrate um artista e produza seu primeiro single ou álbum.</p>
              <button
                type="button"
                onClick={() => onNavigate('releases')}
                className="mt-3 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Planejar Primeiro Lançamento
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {playerReleases.slice(0, 4).map((rel) => (
                <div key={rel.id} className="flex items-center gap-3.5 border-b border-slate-800/70 pb-3 last:border-0 last:pb-0">
                  <MediaAvatar src={rel.cover_url} name={rel.title} size="lg" shape="square" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{rel.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {rel.main_artist_name} · {rel.type.toUpperCase()} · {rel.genre}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-blue-300 tabular-nums">
                      {rel.status === 'released'
                        ? `${formatCompactNumber(rel.total_streams)} streams · ${rel.certification}`
                        : `Em ${rel.status === 'planning' ? 'Planejamento' : rel.status === 'production' ? 'Produção' : 'Divulgação'} (${formatMonthYear(rel.release_year, rel.release_month)})`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Tracks */}
        <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Melhores Músicas (Hot 100)</h3>
            <button
              type="button"
              onClick={() => onNavigate('charts')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Ver ranking
            </button>
          </div>
          <div className="space-y-2.5">
            {topTracks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 border-b border-slate-800/70 pb-2.5 last:border-0 last:pb-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-5 font-mono text-xs font-bold text-slate-400 tabular-nums">#{t.position}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{t.entity_name}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {t.artist_name} · {t.label_name}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs text-violet-300 tabular-nums shrink-0">
                  {formatCompactNumber(t.streams_or_sales)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Artists */}
        <div className="lg:col-span-3 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Melhores Artistas</h3>
            <TrendingUp className="h-4 w-4 text-violet-400" />
          </div>
          <div className="space-y-2.5">
            {topArtists.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2.5 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    <span className="font-mono text-slate-400 mr-1.5">#{a.position}</span>
                    {a.entity_name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{a.label_name}</p>
                </div>
                <span className="font-mono text-xs text-blue-300 tabular-nums shrink-0">{a.streams_or_sales} pop</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming Events & Industry News */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Próximos Eventos</h3>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="text-xs font-medium text-violet-400 hover:text-violet-300"
            >
              Turnês & Festivais
            </button>
          </div>
          {upcomingEvents.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-5 text-center">
              <p className="text-xs text-slate-400">Nenhum festival ou turnê agendado para os próximos meses.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onNavigate(ev.tab)}
                  className="w-full flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-left hover:border-violet-500/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{ev.title}</p>
                    <p className="text-xs text-slate-400 truncate">{ev.subtitle}</p>
                  </div>
                  <span className="font-mono text-xs text-blue-300 shrink-0 ml-2">{ev.date}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Notícias Recentes da Indústria</h3>
            <button
              type="button"
              onClick={() => onNavigate('news')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Feed completo
            </button>
          </div>
          <div className="space-y-3">
            {news.slice(0, 4).map((n) => (
              <div key={n.id} className="border-b border-slate-800/70 pb-3 last:border-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">{n.headline}</p>
                  <span className="font-mono text-xs text-slate-500 shrink-0">
                    {formatMonthYear(n.year, n.month)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{n.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
