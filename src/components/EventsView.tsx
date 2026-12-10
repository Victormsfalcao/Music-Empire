import { useMemo, useState } from 'react';
import { Calendar, Plus, Ticket, Trash2, X } from 'lucide-react';
import type { CareerState } from '../types';
import { formatCurrency, formatMonthYear } from '../utils/format';

const EVENT_TYPES: Array<{ id: string; label: string }> = [
  { id: 'single_show', label: 'Show Individual' },
  { id: 'national_tour', label: 'Turnê Nacional' },
  { id: 'international_tour', label: 'Turnê Internacional' },
  { id: 'world_tour', label: 'Turnê Mundial' },
  { id: 'residency', label: 'Residência em Cidade' },
  { id: 'award_show', label: 'Apresentação em Premiação' },
  { id: 'charity', label: 'Show Beneficente' },
  { id: 'guest_slot', label: 'Participação Especial' },
];

interface EventsViewProps {
  state: CareerState;
  onCreateFestival: (payload: any) => Promise<void>;
  onAddFestivalSlot: (festivalId: number, payload: any) => Promise<void>;
  onRemoveFestivalSlot: (festivalId: number, slotId: number) => Promise<void>;
  onSubmitToRivalFestival: (festivalId: number, artistId: number) => Promise<void>;
  onCreateTour: (payload: any) => Promise<void>;
  onAddTourShow: (tourId: number, city: string, country: string) => Promise<void>;
}

export function EventsView({
  state,
  onCreateFestival,
  onAddFestivalSlot,
  onRemoveFestivalSlot,
  onSubmitToRivalFestival,
  onCreateTour,
  onAddTourShow,
}: EventsViewProps) {
  const [tab, setTab] = useState<'festivals' | 'tours'>('festivals');
  const [showNewFest, setShowNewFest] = useState(false);
  const [showNewTour, setShowNewTour] = useState(false);
  const [lineupFestId, setLineupFestId] = useState<number | null>(null);
  const [rivalFestId, setRivalFestId] = useState<number | null>(null);
  const [extraShowTourId, setExtraShowTourId] = useState<number | null>(null);

  const roster = useMemo(() => state.artists.filter((a) => a.label_id === state.label.id), [state.artists, state.label.id]);

  // Festival form
  const [festName, setFestName] = useState('');
  const [festLocation, setFestLocation] = useState('São Paulo, Brasil');
  const [festYear, setFestYear] = useState(state.career.current_year);
  const [festMonth, setFestMonth] = useState(state.career.current_month === 12 ? 1 : state.career.current_month + 2);
  const [festDays, setFestDays] = useState(2);
  const [festCapacity, setFestCapacity] = useState(15000);
  const [festStages, setFestStages] = useState(2);
  const [festBudget, setFestBudget] = useState(120000);
  const [festTicketPrice, setFestTicketPrice] = useState(180);
  const [festSponsorName, setFestSponsorName] = useState('SoundTech Audio');
  const [festSponsorValue, setFestSponsorValue] = useState(60000);

  // Lineup slot form
  const [slotArtistId, setSlotArtistId] = useState<number>(state.artists[0]?.id || 0);
  const [slotStage, setSlotStage] = useState('Palco Principal');
  const [slotDay, setSlotDay] = useState(1);
  const [slotHeadliner, setSlotHeadliner] = useState(true);
  const [slotTime, setSlotTime] = useState('22:00');

  // Rival festival submission
  const [rivalArtistId, setRivalArtistId] = useState<number>(roster[0]?.id || 0);

  // Tour / Event form
  const [tourArtistId, setTourArtistId] = useState<number>(roster[0]?.id || 0);
  const [eventType, setEventType] = useState<string>('national_tour');
  const [tourName, setTourName] = useState('');
  const [tourCountries, setTourCountries] = useState('Brasil, Portugal');
  const [tourCities, setTourCities] = useState('São Paulo, Rio de Janeiro, Belo Horizonte, Lisboa');
  const [tourDuration, setTourDuration] = useState(2);
  const [tourCapacity, setTourCapacity] = useState(5000);
  const [tourTicketPrice, setTourTicketPrice] = useState(120);
  const [tourStructure, setTourStructure] = useState('Arena');
  const [tourBudget, setTourBudget] = useState(75000);
  const [selectedSetlist, setSelectedSetlist] = useState<string[]>([]);

  const selectedArtistTracks = useMemo(() => {
    const aid = tourArtistId || roster[0]?.id;
    const list: string[] = [];
    for (const rel of state.releases) {
      if (rel.main_artist_id === aid && rel.status === 'released') {
        for (const tr of rel.tracks || []) list.push(tr.title);
      }
    }
    return Array.from(new Set(list));
  }, [state.releases, tourArtistId, roster]);

  // Extra tour show form
  const [extraCity, setExtraCity] = useState('Porto Alegre');
  const [extraCountry, setExtraCountry] = useState('Brasil');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreateFest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onCreateFestival({
        name: festName,
        location: festLocation,
        eventYear: festYear,
        eventMonth: festMonth,
        durationDays: festDays,
        capacity: festCapacity,
        stagesCount: festStages,
        budget: festBudget,
        ticketPrice: festTicketPrice,
        sponsors: festSponsorName.trim() ? [{ name: festSponsorName.trim(), value: festSponsorValue }] : [],
      });
      setShowNewFest(false);
      setFestName('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lineupFestId) return;
    setError('');
    setBusy(true);
    try {
      await onAddFestivalSlot(lineupFestId, {
        artistId: slotArtistId || state.artists[0]?.id,
        stageName: slotStage,
        dayNumber: slotDay,
        isHeadliner: slotHeadliner,
        performanceTime: slotTime,
      });
      setLineupFestId(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRival = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rivalFestId) return;
    setError('');
    setBusy(true);
    try {
      await onSubmitToRivalFestival(rivalFestId, rivalArtistId || roster[0]?.id);
      setRivalFestId(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTour = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onCreateTour({
        artistId: tourArtistId || roster[0]?.id,
        eventType,
        name: tourName,
        countries: tourCountries.split(',').map((s) => s.trim()).filter(Boolean),
        cities: tourCities.split(',').map((s) => s.trim()).filter(Boolean),
        startYear: state.career.current_year,
        startMonth: state.career.current_month === 12 ? 1 : state.career.current_month + 1,
        durationMonths: tourDuration,
        venueCapacity: tourCapacity,
        ticketPrice: tourTicketPrice,
        showStructure: tourStructure,
        budget: tourBudget,
        setlist: selectedSetlist,
      });
      setShowNewTour(false);
      setTourName('');
      setSelectedSetlist([]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddExtraShow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraShowTourId) return;
    setError('');
    setBusy(true);
    try {
      await onAddTourShow(extraShowTourId, extraCity, extraCountry);
      setExtraShowTourId(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Festivais & Turnês</h2>
          <p className="text-sm text-slate-400">
            Organize festivais com line-up por dia, participe de eventos rivais e gerencie turnês com datas extras.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-800 bg-[#101420] p-1">
            <button
              type="button"
              onClick={() => setTab('festivals')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'festivals' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Festivais ({state.festivals.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tours')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'tours' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Shows & Turnês ({state.tours.length})
            </button>
          </div>

          {tab === 'festivals' ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowNewFest(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Criar Festival
            </button>
          ) : (
            <button
              type="button"
              disabled={roster.length === 0}
              onClick={() => {
                setTourArtistId(roster[0]?.id || 0);
                setError('');
                setShowNewTour(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Agendar Show / Turnê
            </button>
          )}
        </div>
      </div>

      {tab === 'festivals' && (
        <div className="space-y-4">
          {state.festivals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center">
              <Ticket className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm text-slate-300">Nenhum festival criado ainda.</p>
              <p className="mt-1 text-xs text-slate-500">Monte um festival próprio, defina palcos, ingressos, patrocínios e escale headliners.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {state.festivals.map((f) => {
                const isPlayer = f.organizer_type === 'player';
                return (
                  <div key={f.id} className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-violet-300">
                          {isPlayer ? 'Organização Própria' : `Organizado por ${f.organizer_name}`} ·{' '}
                          {formatMonthYear(f.event_year, f.event_month)} · {f.duration_days} dia(s) · {f.stages_count} palco(s)
                        </p>
                        <h3 className="mt-0.5 font-display text-lg font-bold text-white">{f.name}</h3>
                        <p className="text-xs text-slate-400">
                          {f.location} · Capacidade {f.capacity.toLocaleString('pt-BR')} · Ingresso {formatCurrency(f.ticket_price)}
                        </p>
                      </div>
                      {f.status === 'planned' ? (
                        isPlayer ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSlotArtistId(roster[0]?.id || state.artists[0]?.id || 0);
                              setSlotDay(1);
                              setError('');
                              setLineupFestId(f.id);
                            }}
                            className="rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/25 whitespace-nowrap"
                          >
                            + Escalar Atração
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={roster.length === 0}
                            onClick={() => {
                              setRivalArtistId(roster[0]?.id || 0);
                              setError('');
                              setRivalFestId(f.id);
                            }}
                            className="rounded-lg border border-violet-500/40 bg-violet-600/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/25 disabled:opacity-40 whitespace-nowrap"
                          >
                            Enviar Artista
                          </button>
                        )
                      ) : (
                        <span className="font-mono text-xs font-semibold text-emerald-400">Concluído</span>
                      )}
                    </div>

                    {/* Line-up */}
                    <div className="border-t border-slate-800/80 pt-3">
                      <p className="text-xs font-semibold text-slate-300 mb-2">Line-up Confirmado ({f.lineup?.length || 0})</p>
                      {!f.lineup || f.lineup.length === 0 ? (
                        <p className="text-xs text-slate-500">Nenhuma atração escalada. Adicione artistas para atrair público!</p>
                      ) : (
                        <div className="space-y-1.5">
                          {f.lineup.map((slot) => (
                            <div key={slot.id} className="flex items-center justify-between text-xs">
                              <span className="text-slate-200">
                                Dia {slot.day_number || 1} · {slot.artist_name} · {slot.stage_name} ({slot.performance_time})
                                {slot.is_headliner ? <strong className="ml-1.5 text-violet-300">Headliner</strong> : ''}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-slate-400 tabular-nums">{formatCurrency(slot.fee)}</span>
                                {isPlayer && f.status === 'planned' && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveFestivalSlot(f.id, slot.id)}
                                    className="text-slate-500 hover:text-rose-400"
                                    title="Remover atração"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Financial summary */}
                    <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3 text-xs">
                      <div>
                        <p className="text-slate-500">{f.status === 'completed' ? 'Público' : 'Patrocínio'}</p>
                        <p className="font-mono font-semibold text-white tabular-nums">
                          {f.status === 'completed'
                            ? `${f.attendance.toLocaleString('pt-BR')} / ${f.capacity.toLocaleString('pt-BR')}`
                            : formatCurrency(f.sponsorship_revenue)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">{f.status === 'completed' ? 'Receita Total' : 'Cachês'}</p>
                        <p className="font-mono font-semibold text-blue-300 tabular-nums">
                          {formatCurrency(f.status === 'completed' ? f.total_revenue : f.artist_fees_total)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-500">{f.status === 'completed' ? 'Lucro Líquido' : 'Orçamento'}</p>
                        <p
                          className={`font-mono font-semibold tabular-nums ${
                            f.status === 'completed'
                              ? f.net_profit >= 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                              : 'text-slate-200'
                          }`}
                        >
                          {formatCurrency(f.status === 'completed' ? f.net_profit : f.budget)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'tours' && (
        <div className="space-y-4">
          {state.tours.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center">
              <Calendar className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm text-slate-300">Nenhuma turnê agendada ainda.</p>
              <p className="mt-1 text-xs text-slate-500">Crie uma rota de shows para aumentar bilheteria e popularidade regional.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {state.tours.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-blue-300">
                        {EVENT_TYPES.find((et) => et.id === t.event_type)?.label || 'Turnê'} · {t.artist_name} ·{' '}
                        {t.show_structure} · Início {formatMonthYear(t.start_year, t.start_month)}
                      </p>
                      <h3 className="mt-0.5 font-display text-lg font-bold text-white">{t.name}</h3>
                      <p className="text-xs text-slate-400">
                        Países: {t.countries.join(', ')} · {t.total_shows} data(s)
                        {t.setlist && t.setlist.length > 0 ? ` · Setlist: ${t.setlist.slice(0, 4).join(', ')}${t.setlist.length > 4 ? '...' : ''}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right font-mono text-xs tabular-nums">
                        <p className="text-slate-400">Ingressos: {t.tickets_sold.toLocaleString('pt-BR')}</p>
                        <p className="text-emerald-400 font-semibold">Bruto: {formatCurrency(t.gross_revenue)}</p>
                      </div>
                      {t.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setExtraShowTourId(t.id);
                          }}
                          className="rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/25 whitespace-nowrap"
                        >
                          + Data Extra (14k)
                        </button>
                      )}
                    </div>
                  </div>

                  {t.shows && t.shows.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B0E17]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="px-3 py-2">Cidade / País</th>
                            <th className="px-3 py-2">Data</th>
                            <th className="px-3 py-2 text-right">Capacidade</th>
                            <th className="px-3 py-2 text-right">Vendidos</th>
                            <th className="px-3 py-2 text-right">Bilheteria</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {t.shows.map((sh) => (
                            <tr key={sh.id}>
                              <td className="px-3 py-2 text-white">
                                {sh.city}, {sh.country}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-400">
                                {formatMonthYear(sh.show_year, sh.show_month)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-slate-300 tabular-nums">
                                {sh.capacity.toLocaleString('pt-BR')}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-blue-300 tabular-nums">
                                {sh.tickets_sold > 0 ? sh.tickets_sold.toLocaleString('pt-BR') : 'Pendente'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-emerald-400 tabular-nums">
                                {sh.revenue > 0 ? formatCurrency(sh.revenue) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Festival Modal */}
      {showNewFest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-800 bg-[#101420] p-6 my-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Criar Festival Musical</h3>
              <button type="button" onClick={() => setShowNewFest(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateFest} className="mt-4 space-y-4">
              {error && <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nome do Festival</label>
                  <input
                    type="text"
                    required
                    value={festName}
                    onChange={(e) => setFestName(e.target.value)}
                    placeholder="Ex: Aurora Sound Fest"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Localização</label>
                  <input
                    type="text"
                    required
                    value={festLocation}
                    onChange={(e) => setFestLocation(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Mês do Evento</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={festMonth}
                    onChange={(e) => setFestMonth(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ano do Evento</label>
                  <input
                    type="number"
                    min={state.career.current_year}
                    max={state.career.current_year + 5}
                    value={festYear}
                    onChange={(e) => setFestYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Capacidade de Público</label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={festCapacity}
                    onChange={(e) => setFestCapacity(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ingresso Médio (USD)</label>
                  <input
                    type="number"
                    min={30}
                    step={10}
                    value={festTicketPrice}
                    onChange={(e) => setFestTicketPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Palcos / Duração (dias)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={festStages}
                      onChange={(e) => setFestStages(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                    />
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={festDays}
                      onChange={(e) => setFestDays(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Orçamento Base (USD)</label>
                  <input
                    type="number"
                    min={30000}
                    step={10000}
                    value={festBudget}
                    onChange={(e) => setFestBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Patrocinador Principal</label>
                  <input
                    type="text"
                    value={festSponsorName}
                    onChange={(e) => setFestSponsorName(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Cota Patrocínio (USD)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={festSponsorValue}
                    onChange={(e) => setFestSponsorValue(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  {busy ? 'Criando...' : 'Confirmar Festival'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Lineup Slot Modal */}
      {lineupFestId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#101420] p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-white">Escalar Atração no Line-up</h3>
              <button type="button" onClick={() => setLineupFestId(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddSlot} className="mt-4 space-y-3">
              {error && <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>}
              <div>
                <label className="block text-xs text-slate-300 mb-1">Artista</label>
                <select
                  value={slotArtistId}
                  onChange={(e) => setSlotArtistId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                >
                  {state.artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.stage_name} (Pop {a.popularity_overall} · Cachê ~{formatCurrency(Math.round(a.market_value * (a.label_id === state.label.id ? 0.04 : 0.14)))})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Palco</label>
                  <input
                    type="text"
                    value={slotStage}
                    onChange={(e) => setSlotStage(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Dia</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={slotDay}
                    onChange={(e) => setSlotDay(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Horário</label>
                  <input
                    type="text"
                    value={slotTime}
                    onChange={(e) => setSlotTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 font-mono text-xs text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={slotHeadliner} onChange={(e) => setSlotHeadliner(e.target.checked)} />
                Definir como Headliner do palco
              </label>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Confirmar Atração
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submit Artist to Rival Festival Modal */}
      {rivalFestId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#101420] p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-white">Enviar Artista para Festival Concorrente</h3>
              <button type="button" onClick={() => setRivalFestId(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitRival} className="mt-4 space-y-4">
              {error && <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>}
              <div>
                <label className="block text-xs text-slate-300 mb-1">Selecione um artista do seu elenco</label>
                <select
                  value={rivalArtistId}
                  onChange={(e) => setRivalArtistId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                >
                  {roster.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.stage_name} (Cachê estimado {formatCurrency(Math.round(a.market_value * 0.09))})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  Confirmar Participação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Extra Show to Tour Modal */}
      {extraShowTourId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#101420] p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-white">Adicionar Data Extra à Turnê</h3>
              <button type="button" onClick={() => setExtraShowTourId(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddExtraShow} className="mt-4 space-y-3">
              {error && <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>}
              <div>
                <label className="block text-xs text-slate-300 mb-1">Cidade</label>
                <input
                  type="text"
                  required
                  value={extraCity}
                  onChange={(e) => setExtraCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">País</label>
                <input
                  type="text"
                  required
                  value={extraCountry}
                  onChange={(e) => setExtraCountry(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Confirmar Data ($14,000)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Tour Modal */}
      {showNewTour && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#101420] p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Organizar Turnê</h3>
              <button type="button" onClick={() => setShowNewTour(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTour} className="mt-4 space-y-3">
              {error && <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Formato do Evento</label>
                  <select
                    value={eventType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEventType(val);
                      if (val === 'single_show' || val === 'award_show' || val === 'charity' || val === 'guest_slot') {
                        setTourDuration(1);
                        setTourCities('São Paulo');
                        setTourCountries('Brasil');
                        if (val === 'charity') setTourTicketPrice(0);
                      } else if (val === 'world_tour') {
                        setTourDuration(4);
                        setTourCountries('Brasil, EUA, Reino Unido, Japão');
                        setTourCities('São Paulo, Nova York, Londres, Tóquio');
                      } else if (val === 'residency') {
                        setTourDuration(3);
                        setTourCountries('EUA');
                        setTourCities('Las Vegas Noite 1, Las Vegas Noite 2, Las Vegas Noite 3');
                      }
                    }}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {EVENT_TYPES.map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Artista</label>
                  <select
                    value={tourArtistId}
                    onChange={(e) => {
                      setTourArtistId(Number(e.target.value));
                      setSelectedSetlist([]);
                    }}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {roster.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.stage_name} (Nac {a.popularity_national} / Intl {a.popularity_international})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nome do Show / Turnê</label>
                  <input
                    type="text"
                    required
                    value={tourName}
                    onChange={(e) => setTourName(e.target.value)}
                    placeholder="Ex: Horizonte Tour 2025"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Países (vírgula)</label>
                  <input
                    type="text"
                    value={tourCountries}
                    onChange={(e) => setTourCountries(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Cidades / Shows (vírgula)</label>
                  <input
                    type="text"
                    value={tourCities}
                    onChange={(e) => setTourCities(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Estrutura do Espetáculo</label>
                  <select
                    value={tourStructure}
                    onChange={(e) => setTourStructure(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    <option value="Padrão">Teatro / Clube (Padrão)</option>
                    <option value="Arena">Arena</option>
                    <option value="Megaprodução">Estádio (Megaprodução)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Duração (meses)</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={tourDuration}
                    onChange={(e) => setTourDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Capacidade por Show</label>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={tourCapacity}
                    onChange={(e) => setTourCapacity(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300 mb-1">Ingresso / Orçamento (USD)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={tourTicketPrice}
                      onChange={(e) => setTourTicketPrice(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 font-mono text-xs text-white tabular-nums"
                    />
                    <input
                      type="number"
                      min={8000}
                      step={5000}
                      value={tourBudget}
                      onChange={(e) => setTourBudget(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-2 font-mono text-xs text-white tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {selectedArtistTracks.length > 0 && (
                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                  <p className="text-xs font-medium text-slate-300 mb-2">
                    Setlist do Espetáculo ({selectedSetlist.length} selecionada(s))
                  </p>
                  <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                    {selectedArtistTracks.map((tr) => {
                      const active = selectedSetlist.includes(tr);
                      return (
                        <button
                          key={tr}
                          type="button"
                          onClick={() =>
                            setSelectedSetlist((prev) =>
                              prev.includes(tr) ? prev.filter((x) => x !== tr) : [...prev, tr]
                            )
                          }
                          className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                            active
                              ? 'border-violet-500 bg-violet-600/20 text-white'
                              : 'border-slate-800 bg-[#101420] text-slate-400 hover:text-white'
                          }`}
                        >
                          {tr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {busy ? 'Agendando...' : 'Confirmar Evento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
