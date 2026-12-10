import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  Calendar,
  Compass,
  Disc3,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Menu,
  Mic2,
  Newspaper,
  Ticket,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { api, type CareerSummary } from './api';
import type { CareerState, MonthlyReport } from './types';
import { formatCurrency, formatMonthYear } from './utils/format';
import { LabelLogo } from './components/LabelLogo';
import { CareerSetupModal } from './components/CareerSetupModal';
import { MonthlyReportModal } from './components/MonthlyReportModal';
import { DashboardView } from './components/DashboardView';
import { ContractsHubView } from './components/ContractsHubView';
import { ArtistsView } from './components/ArtistsView';
import { MercadoMusicalView } from './components/MercadoMusicalView';
import { ReleasesView } from './components/ReleasesView';
import { ChartsAndMarketView } from './components/ChartsAndMarketView';
import { EventsView } from './components/EventsView';
import { FinanceView } from './components/FinanceView';
import { ExpansionView, NewsView } from './components/ExpansionAndNewsView';
import { InsightsHubView } from './components/InsightsHubView';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'contracts', label: 'Contratações', icon: UserPlus },
  { id: 'artists', label: 'Artistas & Contratos', icon: Mic2 },
  { id: 'market', label: 'Mercado Musical', icon: Globe },
  { id: 'releases', label: 'Lançamentos & Mkt', icon: Disc3 },
  { id: 'charts', label: 'Paradas & Mercado', icon: BarChart3 },
  { id: 'events', label: 'Festivais & Turnês', icon: Ticket },
  { id: 'finance', label: 'Financeiro', icon: Wallet },
  { id: 'expansion', label: 'Expansão & Equipe', icon: Building2 },
  { id: 'insights', label: 'Inteligência & Relatórios', icon: Compass },
  { id: 'news', label: 'Notícias', icon: Newspaper },
];

export default function App() {
  const [careers, setCareers] = useState<CareerSummary[]>([]);
  const [state, setState] = useState<CareerState | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [showCareerModal, setShowCareerModal] = useState(false);
  const [monthlyReport, setMonthlyReport] = useState<MonthlyReport | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [toastError, setToastError] = useState('');

  const refreshCareerList = useCallback(async () => {
    const list = await api.listCareers();
    setCareers(list);
    return list;
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const list = await refreshCareerList();
        const savedId = Number(localStorage.getItem('music_empire_active_career') || 0);
        const match = list.find((c) => c.id === savedId) || list[0];
        if (match) {
          const loaded = await api.getCareerState(match.id);
          setState(loaded);
          localStorage.setItem('music_empire_active_career', String(match.id));
        } else {
          setShowCareerModal(true);
        }
      } catch (err: any) {
        setToastError(err.message || 'Erro ao carregar carreiras.');
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshCareerList]);

  const handleSelectCareer = async (careerId: number) => {
    setLoading(true);
    try {
      const loaded = await api.getCareerState(careerId);
      setState(loaded);
      localStorage.setItem('music_empire_active_career', String(careerId));
      setShowCareerModal(false);
      setActiveTab('dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCareer = async (payload: any) => {
    const created = await api.createCareer(payload);
    setState(created);
    localStorage.setItem('music_empire_active_career', String(created.career.id));
    await refreshCareerList();
    setShowCareerModal(false);
    setActiveTab('dashboard');
  };

  const handleDeleteCareer = async (careerId: number) => {
    await api.deleteCareer(careerId);
    const updated = await refreshCareerList();
    if (state?.career.id === careerId) {
      if (updated[0]) {
        await handleSelectCareer(updated[0].id);
      } else {
        setState(null);
        localStorage.removeItem('music_empire_active_career');
      }
    }
  };

  const handleAdvanceMonth = async () => {
    if (!state || advancing) return;
    setAdvancing(true);
    setToastError('');
    try {
      const { report, state: nextState } = await api.advanceMonth(state.career.id);
      setState(nextState);
      setMonthlyReport(report);
      refreshCareerList().catch(() => {});
    } catch (err: any) {
      setToastError(err.message || 'Erro ao avançar mês.');
    } finally {
      setAdvancing(false);
    }
  };

  if (loading && !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090B12] text-slate-300">
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-semibold text-white">Music Empire</p>
          <p className="text-xs text-slate-400">Carregando banco de dados da indústria musical...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090B12] text-slate-100 flex">
      {/* Desktop Sidebar */}
      {state && (
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-800/90 bg-[#0B0E17]">
          <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-4">
            <LabelLogo
              name={state.label.name}
              style={state.label.logo_style}
              color={state.label.logo_color}
              size="md"
            />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">{state.label.name}</p>
              <p className="text-xs text-slate-400 truncate">
                {state.label.city}, {state.label.country}
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-violet-600/20 text-white border border-violet-500/40'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-violet-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Reputação</span>
              <span className="font-mono font-semibold text-blue-300 tabular-nums">{state.label.reputation}/100</span>
            </div>
            <button
              type="button"
              onClick={() => {
                refreshCareerList();
                setShowCareerModal(true);
              }}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#101420] px-3 py-2 text-xs font-medium text-slate-300 hover:border-violet-500/50 hover:text-white transition-colors"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              Gerenciar Carreiras
            </button>
          </div>
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && state && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-50 flex w-64 flex-col bg-[#0B0E17] border-r border-slate-800 p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <span className="font-display text-sm font-bold text-white">{state.label.name}</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium ${
                      active ? 'bg-violet-600/20 text-white' : 'text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowCareerModal(true);
              }}
              className="mt-4 rounded-lg border border-slate-800 px-3 py-2 text-xs text-slate-300"
            >
              Trocar Carreira
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {state && (
          <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-800/90 bg-[#090B12]/90 px-4 py-3 backdrop-blur-md lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg border border-slate-800 p-2 text-slate-300"
                aria-label="Abrir menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="font-display text-sm font-bold text-white whitespace-nowrap shrink-0">
                Music Empire
              </span>
              <span className="hidden sm:inline text-xs text-slate-500">·</span>
              <span className="hidden sm:inline text-xs text-slate-400 truncate">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden md:flex items-center gap-4 text-xs font-mono tabular-nums">
                <span className="text-slate-300">
                  {formatMonthYear(state.career.current_year, state.career.current_month, true)}
                </span>
                <span className="text-slate-600">|</span>
                <span className={state.label.balance >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                  {formatCurrency(state.label.balance)}
                </span>
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNotifications((v) => !v)}
                  aria-label="Central de Notificações"
                  className="relative flex items-center justify-center rounded-lg border border-slate-800 bg-[#101420] p-2 text-slate-300 hover:border-violet-500/60 hover:text-white transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {state.notifications.filter((n) => !n.is_read).length > 0 && (
                    <span className="ml-1 font-mono text-[11px] font-bold text-violet-300 tabular-nums">
                      {state.notifications.filter((n) => !n.is_read).length}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-800 bg-[#101420] p-4 shadow-2xl z-50 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="font-display text-xs font-bold text-white">Central de Notificações</span>
                      <div className="flex items-center gap-3">
                        {state.notifications.some((n) => !n.is_read) && (
                          <button
                            type="button"
                            onClick={async () => {
                              setState(await api.markAllNotificationsRead(state.career.id));
                            }}
                            className="text-[11px] text-blue-400 hover:text-blue-300"
                          >
                            Marcar lidas
                          </button>
                        )}
                        <button type="button" onClick={() => setShowNotifications(false)} className="text-slate-400 hover:text-white">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {state.notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">Nenhuma notificação registrada.</p>
                    ) : (
                      <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                        {state.notifications.slice(0, 15).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(n.action_tab || 'dashboard');
                              setShowNotifications(false);
                            }}
                            className={`w-full text-left rounded-lg border p-2.5 text-xs transition-colors ${
                              n.is_read
                                ? 'border-slate-800/70 bg-[#0B0E17]/70 text-slate-400'
                                : 'border-violet-500/40 bg-[#0B0E17] text-slate-100 hover:border-violet-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white truncate">{n.title}</span>
                              <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                {formatMonthYear(n.year, n.month, true)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">{n.message}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleAdvanceMonth}
                disabled={advancing}
                className="flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Calendar className="h-3.5 w-3.5" />
                {advancing ? 'Avançando...' : 'Avançar Mês'}
              </button>
            </div>
          </header>
        )}

        <main className="flex-1 px-4 py-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {toastError && (
            <div className="mb-4 flex items-center justify-between rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">
              <span>{toastError}</span>
              <button type="button" onClick={() => setToastError('')} className="text-red-300 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {state && activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={setActiveTab}
              onAdvanceMonth={handleAdvanceMonth}
              advancing={advancing}
            />
          )}

          {state && activeTab === 'contracts' && (
            <ContractsHubView
              state={state}
              onStateUpdate={setState}
            />
          )}

          {state && activeTab === 'artists' && (
            <ArtistsView
              state={state}
              onStateUpdate={setState}
              onNavigateToReleases={() => setActiveTab('releases')}
              onNavigateToMarket={() => setActiveTab('market')}
            />
          )}

          {state && activeTab === 'market' && (
            <MercadoMusicalView
              state={state}
              onStateUpdate={setState}
              onNavigateToReleases={() => setActiveTab('releases')}
            />
          )}

          {state && activeTab === 'releases' && (
            <ReleasesView
              state={state}
              onCreateRelease={async (p) => setState(await api.createRelease(state.career.id, p))}
              onUpdateReleaseStatus={async (rid, st) => setState(await api.updateReleaseStatus(state.career.id, rid, st))}
              onCreateCampaign={async (p) => setState(await api.createCampaign(state.career.id, p))}
              onPromoteTrack={async (tid) => setState(await api.promoteTrackToSingle(state.career.id, tid))}
              onPitchPlaylist={async (pid, tid) => setState(await api.pitchToPlaylist(state.career.id, pid, tid))}
            />
          )}

          {state && activeTab === 'charts' && (
            <ChartsAndMarketView
              state={state}
              onUpdateCertConfig={async (p) => setState(await api.updateCertConfig(state.career.id, p))}
              onNavigateToMarket={() => setActiveTab('market')}
            />
          )}

          {state && activeTab === 'events' && (
            <EventsView
              state={state}
              onCreateFestival={async (p) => setState(await api.createFestival(state.career.id, p))}
              onAddFestivalSlot={async (fid, p) => setState(await api.addFestivalSlot(state.career.id, fid, p))}
              onRemoveFestivalSlot={async (fid, sid) => setState(await api.removeFestivalSlot(state.career.id, fid, sid))}
              onSubmitToRivalFestival={async (fid, aid) => setState(await api.submitArtistToRivalFestival(state.career.id, fid, aid))}
              onCreateTour={async (p) => setState(await api.createTour(state.career.id, p))}
              onAddTourShow={async (tid, city, country) => setState(await api.addTourShow(state.career.id, tid, city, country))}
            />
          )}

          {state && activeTab === 'finance' && <FinanceView state={state} />}

          {state && activeTab === 'expansion' && (
            <ExpansionView
              state={state}
              onStateUpdate={setState}
              onExpand={async (action, target) => setState(await api.expandLabel(state.career.id, action, target))}
              onRespondSync={async (offerId, accept) => setState(await api.respondSyncOffer(state.career.id, offerId, accept))}
              onCreateSublabel={async (name, focusGenre) => setState(await api.createSublabel(state.career.id, name, focusGenre))}
            />
          )}

          {state && activeTab === 'insights' && (
            <InsightsHubView state={state} onNavigate={setActiveTab} />
          )}

          {state && activeTab === 'news' && <NewsView state={state} />}
        </main>
      </div>

      {showCareerModal && (
        <CareerSetupModal
          careers={careers}
          onSelectCareer={handleSelectCareer}
          onCreateCareer={handleCreateCareer}
          onDeleteCareer={handleDeleteCareer}
          canClose={Boolean(state)}
          onClose={() => setShowCareerModal(false)}
        />
      )}

      {monthlyReport && (
        <MonthlyReportModal report={monthlyReport} onClose={() => setMonthlyReport(null)} />
      )}
    </div>
  );
}
