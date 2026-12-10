import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Disc3,
  Film,
  Flame,
  Globe,
  Handshake,
  Layers,
  Newspaper,
  Radio,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../api';
import type { CareerState, DepartmentName, EmployeeCandidate } from '../types';
import { formatCurrency, formatMonthYear, GENRE_OPTIONS } from '../utils/format';

interface ExpansionViewProps {
  state: CareerState;
  onStateUpdate: (next: CareerState) => void;
  onExpand: (action: string, target?: string) => Promise<void>;
  onRespondSync: (offerId: number, accept: boolean) => Promise<void>;
  onCreateSublabel: (name: string, focusGenre: string) => Promise<void>;
}

const TERRITORIES = [
  'América do Norte',
  'Europa Ocidental',
  'América Latina',
  'Ásia-Pacífico',
  'África & Oriente Médio',
];

const DISTRIBUTORS = [
  { name: 'IndiStream Digital', cost: 0, desc: '85% repasse · alcance padrão' },
  { name: 'Pulse Global Distro', cost: 95000, desc: '88% repasse · +18% alcance' },
  { name: 'Aether Worldwide', cost: 280000, desc: '91% repasse · +38% alcance' },
  { name: 'Sovereign Master Network', cost: 650000, desc: '94% repasse · +62% alcance' },
];

const PARTNERSHIPS = [
  'Plataforma de Streaming Premium',
  'Rede de Rádios Nacionais',
  'Marca Global de Áudio & Fones',
  'Estúdio de Sincronização Cinema/Games',
];

const LABEL_TIERS = [
  { tier: 1, name: '1. Independente', minEquity: 0, minRep: 0, minArtists: 0 },
  { tier: 2, name: '2. Pequena Gravadora', minEquity: 850000, minRep: 28, minArtists: 2 },
  { tier: 3, name: '3. Média Gravadora', minEquity: 2500000, minRep: 45, minArtists: 4 },
  { tier: 4, name: '4. Grande Gravadora', minEquity: 7500000, minRep: 65, minArtists: 6 },
  { tier: 5, name: '5. Major Global', minEquity: 20000000, minRep: 82, minArtists: 9 },
];

const DEPARTMENTS: DepartmentName[] = [
  'A&R',
  'Marketing',
  'Produção Musical',
  'Relações Públicas',
  'Financeiro',
  'Direção Artística',
];

export function ExpansionView({
  state,
  onStateUpdate,
  onExpand,
  onRespondSync,
  onCreateSublabel,
}: ExpansionViewProps) {
  const { label } = state;
  const [subTab, setSubTab] = useState<'infra' | 'staff' | 'ma' | 'crises'>('infra');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sublabelName, setSublabelName] = useState('');
  const [sublabelGenre, setSublabelGenre] = useState(label.genres[0] || GENRE_OPTIONS[0]);

  const [candidates, setCandidates] = useState<EmployeeCandidate[]>([]);
  const [deptFilter, setDeptFilter] = useState<string>('Todos');
  const [sellReleaseId, setSellReleaseId] = useState<number>(0);

  useEffect(() => {
    api.listEmployeeCandidates().then(setCandidates).catch(() => {});
  }, []);

  const pendingSync = state.syncOffers.filter((s) => s.status === 'pending');
  const historySync = state.syncOffers.filter((s) => s.status !== 'pending');
  const openCrises = state.crises.filter((c) => c.status === 'open');
  const resolvedCrises = state.crises.filter((c) => c.status === 'resolved');
  const activeCompetitors = state.competitors.filter((c) => !c.is_acquired);
  const marketCatalogs = state.catalogs.filter((c) => c.for_sale === 1 && c.owner_type !== 'player');
  const playerCatalogs = state.catalogs.filter((c) => c.owner_type === 'player');
  const eligibleReleasesToSell = useMemo(
    () => state.releases.filter((r) => r.label_id === label.id && r.status === 'released'),
    [state.releases, label.id]
  );

  const currentTier = LABEL_TIERS.find((t) => t.tier === (label.size_tier || 1)) || LABEL_TIERS[0];
  const nextTier = LABEL_TIERS.find((t) => t.tier === currentTier.tier + 1) || null;
  const playerArtistCount = state.artists.filter((a) => a.label_id === label.id).length;

  const monthlyPayroll = state.employees.reduce((s, e) => s + e.monthly_salary, 0);

  const runAsync = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (err: any) {
      setError(err.message || 'Erro ao executar operação.');
    } finally {
      setBusy(false);
    }
  };

  const handleAction = (action: string, target?: string) => runAsync(() => onExpand(action, target));
  const handleSyncDecision = (offerId: number, accept: boolean) =>
    runAsync(() => onRespondSync(offerId, accept));

  const handleCreateSublabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sublabelName.trim()) {
      setError('Informe um nome para o sub-selo.');
      return;
    }
    await runAsync(async () => {
      await onCreateSublabel(sublabelName.trim(), sublabelGenre);
      setSublabelName('');
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Expansão Corporativa, Equipe & Mercado</h2>
          <p className="text-sm text-slate-400">
            Gerencie os 6 departamentos, evolua o porte da gravadora, adquira catálogos/rivais e conduza crises de imagem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#101420] p-1">
          {[
            { id: 'infra', label: 'Porte & Infraestrutura' },
            { id: 'staff', label: `Equipe (${state.employees.length})` },
            { id: 'ma', label: `Fusões & Catálogos (${marketCatalogs.length})` },
            { id: 'crises', label: `Crises & Rivalidades (${openCrises.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">{error}</div>
      )}

      {/* SUB-TAB 1: PORTE, INFRAESTRUTURA, DISTRIBUIÇÃO & LICENCIAMENTO */}
      {subTab === 'infra' && (
        <div className="space-y-6">
          {/* 5-Tier Label Scale Progress */}
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-violet-400" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Escala Corporativa: {label.prestige_tier} (Nível {currentTier.tier}/5)
                </h3>
              </div>
              {nextTier ? (
                <span className="font-mono text-xs text-blue-300 tabular-nums">
                  Próximo porte ({nextTier.name}): Patrimônio {formatCurrency(nextTier.minEquity)} · Rep {nextTier.minRep} ·{' '}
                  {nextTier.minArtists} artistas
                </span>
              ) : (
                <span className="font-mono text-xs text-emerald-400">Porte Máximo Alcançado</span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              {LABEL_TIERS.map((tier) => {
                const reached = (label.size_tier || 1) >= tier.tier;
                return (
                  <div
                    key={tier.tier}
                    className={`rounded-lg border p-3 text-xs ${
                      reached ? 'border-violet-500/60 bg-violet-600/15 text-white' : 'border-slate-800 bg-[#0B0E17] text-slate-500'
                    }`}
                  >
                    <p className="font-semibold">{tier.name}</p>
                    <p className="mt-1 font-mono text-[11px] tabular-nums">
                      {tier.tier === 1
                        ? 'Ponto de partida'
                        : `${formatCurrency(tier.minEquity)} · ${tier.minArtists} art.`}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs text-slate-400">
              <span>
                Patrimônio atual: <strong className="font-mono text-white tabular-nums">{formatCurrency(label.equity)}</strong> ·
                Elenco: <strong className="font-mono text-white tabular-nums">{playerArtistCount}</strong> · Reputação:{' '}
                <strong className="font-mono text-white tabular-nums">{label.reputation}/100</strong>
              </span>
              {label.acquired_labels.length > 0 && (
                <span className="text-blue-300">Gravadoras incorporadas: {label.acquired_labels.join(', ')}</span>
              )}
            </div>
          </section>

          {/* Corporate Infrastructure & Advanced Divisions */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Building2 className="h-5 w-5 text-violet-400" />
                  <span className="font-mono text-xs text-blue-300 tabular-nums">Nível {label.studio_level}</span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-white">Estúdio de Gravação</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Aumenta a qualidade base de todos os álbuns e singles produzidos internamente.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('upgrade_studio')}
                className="w-full rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                Expandir ({formatCurrency(label.studio_level * 180000)})
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Radio className="h-5 w-5 text-blue-400" />
                  <span className="font-mono text-xs text-blue-300 tabular-nums">Nível {label.marketing_dept_level}</span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-white">Estrutura de Marketing</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Multiplica a eficiência de campanhas digitais, rádio, TV e ações promocionais.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('upgrade_marketing')}
                className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                Ampliar ({formatCurrency(label.marketing_dept_level * 140000)})
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Disc3 className="h-5 w-5 text-emerald-400" />
                  <span className="font-mono text-xs text-emerald-300">
                    {label.has_own_distributor ? 'Ativa (98% repasse)' : 'Opcional'}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-white">Rede Própria de Distribuição</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Elimina intermediários, eleva o repasse para 98% e gera receita mensal de distribuição externa.
                </p>
              </div>
              {label.has_own_distributor ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-center font-mono text-xs text-emerald-300">
                  Operação Proprietária Ativa
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAction('own_distributor')}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  Construir ({formatCurrency(850000)})
                </button>
              )}
            </div>
          </section>

          {/* Agency Division + Staff Quick Upgrade */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Users className="h-5 w-5 text-violet-400" />
                  <span className="font-mono text-xs text-blue-300">
                    {label.has_agency_division ? 'Divisão Ativa' : 'Expansão 360'}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-white">Divisão de Agenciamento & Carreiras</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Administre turnês, contratos comerciais e campanhas publicitárias de artistas, gerando comissões mensais recorrentes.
                </p>
              </div>
              {label.has_agency_division ? (
                <div className="rounded-lg border border-violet-500/30 bg-violet-950/20 px-3 py-2 text-center font-mono text-xs text-violet-300">
                  Gerando comissões mensais por artista
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAction('agency_division')}
                  className="w-full rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  Fundar Divisão ({formatCurrency(420000)})
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Building2 className="h-5 w-5 text-slate-300" />
                  <span className="font-mono text-xs text-violet-300 tabular-nums">{label.staff_count} profissionais</span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-white">Suporte Operacional de Base</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Amplie o quadro geral de operações para comportar elencos maiores e turnês simultâneas.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('hire_staff')}
                className="w-full rounded-lg border border-slate-700 bg-[#171C2C] px-4 py-2 text-xs font-semibold text-white hover:border-violet-500/60 disabled:opacity-50"
              >
                Contratar +3 Operacionais ({formatCurrency(45000)})
              </button>
            </div>
          </section>

          {/* International Markets & Distributors */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-blue-400" />
                  <h3 className="font-display text-sm font-semibold text-white">Mercados Internacionais</h3>
                </div>
                <span className="font-mono text-xs text-violet-300 tabular-nums">Alcance Global: {label.international_reach}/100</span>
              </div>
              <div className="space-y-2">
                {TERRITORIES.map((ter) => {
                  const unlocked = label.unlocked_territories.includes(ter);
                  return (
                    <div key={ter} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-xs">
                      <span className="text-slate-200 font-medium">{ter}</span>
                      {unlocked ? (
                        <span className="font-mono text-emerald-400">Operando</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAction('unlock_territory', ter)}
                          className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                        >
                          Abrir Filial ({formatCurrency(220000)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">Distribuição Digital & Física</h3>
              <div className="space-y-2">
                {DISTRIBUTORS.map((d) => {
                  const active = label.active_distributor === d.name;
                  return (
                    <div key={d.name} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-white">{d.name}</p>
                        <p className="text-slate-400">{d.desc}</p>
                      </div>
                      {active ? (
                        <span className="font-mono text-violet-300 font-semibold">Ativa</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAction('set_distributor', d.name)}
                          className="rounded-md border border-slate-700 px-3 py-1 text-xs font-medium text-white hover:border-violet-500"
                        >
                          {d.cost === 0 ? 'Selecionar' : `Assinar (${formatCurrency(d.cost)})`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Sync & Licensing + Specialized Sublabels */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-violet-400" />
                  <h3 className="font-display text-sm font-semibold text-white">Licenciamento & Sync</h3>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {pendingSync.length} pendente{pendingSync.length === 1 ? '' : 's'}
                </span>
              </div>

              {state.syncOffers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 bg-[#0B0E17] p-4 text-xs text-slate-400">
                  Nenhuma proposta de trilha sonora no momento. Lance músicas e avance os meses para receber convites.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {pendingSync.map((offer) => (
                    <div key={offer.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 text-xs space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-white">{offer.track_title} · {offer.artist_name}</p>
                          <p className="text-slate-400 mt-0.5">
                            {offer.client_name} · {offer.media_type} · Expira em {formatMonthYear(offer.expires_year, offer.expires_month, true)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-semibold text-emerald-400 tabular-nums">{formatCurrency(offer.payout)}</p>
                          <p className="font-mono text-[11px] text-blue-300 tabular-nums">+{offer.popularity_boost} pop.</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSyncDecision(offer.id, true)}
                          className="flex-1 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                        >
                          Aceitar Sync (75% gravadora)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSyncDecision(offer.id, false)}
                          className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/60 hover:text-rose-200 disabled:opacity-50"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ))}

                  {historySync.slice(0, 4).map((offer) => (
                    <div key={offer.id} className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-[#0B0E17]/60 px-3.5 py-2 text-xs">
                      <span className="text-slate-400 truncate">
                        {offer.track_title} · {offer.client_name} ({offer.media_type})
                      </span>
                      <span className={`font-mono shrink-0 ml-2 ${offer.status === 'accepted' ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {offer.status === 'accepted' ? `Fechado (${formatCurrency(offer.payout)})` : 'Recusada'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-400" />
                  <h3 className="font-display text-sm font-semibold text-white">Sub-selos Especializados (Imprints)</h3>
                </div>
                <span className="font-mono text-xs text-violet-300 tabular-nums">{state.sublabels.length} ativo{state.sublabels.length === 1 ? '' : 's'}</span>
              </div>
              <p className="text-xs text-slate-400">
                Cada sub-selo focado em um gênero garante +12% de streams e +6 de qualidade base aos lançamentos daquele estilo.
              </p>

              <form onSubmit={handleCreateSublabel} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={sublabelName}
                  onChange={(e) => setSublabelName(e.target.value)}
                  placeholder="Nome do sub-selo (ex: NovaTrap)"
                  className="sm:col-span-5 rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
                <select
                  value={sublabelGenre}
                  onChange={(e) => setSublabelGenre(e.target.value)}
                  className="sm:col-span-4 rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="sm:col-span-3 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  Fundar ({formatCurrency(350000)})
                </button>
              </form>

              {state.sublabels.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 bg-[#0B0E17] p-3.5 text-xs text-slate-500">
                  Nenhum sub-selo fundado ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {state.sublabels.map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-white">{sub.name}</p>
                        <p className="text-slate-400">
                          Foco: {sub.focus_genre} · Fundado em {formatMonthYear(sub.created_year, sub.created_month, true)}
                        </p>
                      </div>
                      <span className="font-mono text-emerald-400 tabular-nums">+12% streams · +6 qual.</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Strategic Partnerships */}
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Handshake className="h-4 w-4 text-violet-400" />
              <h3 className="font-display text-sm font-semibold text-white">Parcerias Corporativas</h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PARTNERSHIPS.map((p) => {
                const active = label.partnerships.includes(p);
                return (
                  <div key={p} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-4 py-3 text-xs">
                    <span className="text-slate-200 font-medium">{p}</span>
                    {active ? (
                      <span className="font-mono text-emerald-400">Ativa</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('add_partnership', p)}
                        className="rounded-md bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        Firmar ({formatCurrency(110000)})
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: FUNCIONÁRIOS & 6 DEPARTAMENTOS */}
      {subTab === 'staff' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white">Quadro de Executivos & Departamentos</h3>
                <p className="text-xs text-slate-400">
                  Salários são descontados automaticamente a cada mês. Cada área fortalece contratos, campanhas, produção, finanças, PR e direção criativa.
                </p>
              </div>
              <span className="font-mono text-xs text-rose-300 tabular-nums">
                Folha Mensal: {formatCurrency(monthlyPayroll)}/mês
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {DEPARTMENTS.map((dept) => {
                const count = state.employees.filter((e) => e.department === dept).length;
                return (
                  <div key={dept} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3 text-xs">
                    <p className="text-slate-400 truncate">{dept}</p>
                    <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">{count} exec.</p>
                  </div>
                );
              })}
            </div>

            {state.employees.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 bg-[#0B0E17] p-6 text-center text-xs text-slate-400">
                Nenhum executivo contratado ainda. Recrute especialistas abaixo para fortalecer cada departamento.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {state.employees.map((emp) => (
                  <div key={emp.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-violet-300 font-medium">{emp.department}</p>
                        <h4 className="font-display text-sm font-bold text-white">{emp.name}</h4>
                        <p className="text-slate-400">{emp.role} · {emp.experience} anos exp.</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-blue-300 font-semibold">Hab {emp.skill_level}/99</p>
                        <p className="text-slate-400">Eficiência {emp.efficiency.toFixed(2)}x</p>
                        <p className="text-rose-300">{formatCurrency(emp.monthly_salary)}/mês</p>
                      </div>
                    </div>
                    {emp.history.length > 0 && (
                      <p className="text-[11px] text-slate-500">{emp.history.join(' · ')}</p>
                    )}
                    <div className="flex items-center gap-2 border-t border-slate-800/80 pt-2.5">
                      <button
                        type="button"
                        disabled={busy || emp.skill_level >= 99}
                        onClick={() =>
                          runAsync(async () => onStateUpdate(await api.trainEmployee(state.career.id, emp.id)))
                        }
                        className="flex-1 rounded-md bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
                      >
                        Capacitar (+4 Hab · {formatCurrency(18000)})
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAsync(async () => onStateUpdate(await api.dismissEmployee(state.career.id, emp.id)))
                        }
                        className="rounded-md border border-slate-700 px-3 py-1.5 text-slate-300 hover:border-rose-500/60 hover:text-rose-200 disabled:opacity-40"
                      >
                        Desligar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recruitment Market */}
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-blue-400" />
                <h3 className="font-display text-sm font-semibold text-white">Mercado de Talentos Executivos</h3>
              </div>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-1.5 text-xs text-white"
              >
                <option value="Todos">Todos os Departamentos</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {candidates
                .filter((c) => deptFilter === 'Todos' || c.department === deptFilter)
                .map((cand) => {
                  const hired = state.employees.some((e) => e.name === cand.name);
                  return (
                    <div key={cand.key} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-blue-300 font-medium">{cand.department}</p>
                          <p className="font-display text-sm font-bold text-white">{cand.name}</p>
                          <p className="text-slate-400">{cand.role} · {cand.experience} anos exp.</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="text-white font-semibold">Hab {cand.skill_level}</p>
                          <p className="text-slate-400">{cand.efficiency.toFixed(2)}x ef.</p>
                          <p className="text-amber-300">{formatCurrency(cand.monthly_salary)}/mês</p>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400">{cand.history.join(' · ')}</p>
                      <button
                        type="button"
                        disabled={busy || hired}
                        onClick={() =>
                          runAsync(async () => onStateUpdate(await api.hireEmployee(state.career.id, cand.key)))
                        }
                        className="w-full rounded-md bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                      >
                        {hired ? 'Já Contratado' : `Contratar (Luvas ${formatCurrency(cand.hiring_fee)})`}
                      </button>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: FUSÕES & MERCADO DE CATÁLOGOS */}
      {subTab === 'ma' && (
        <div className="space-y-6">
          {/* Acquire Competitor Labels */}
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">Fusões & Aquisições de Gravadoras</h3>
              <p className="text-xs text-slate-400">
                Compre gravadoras concorrentes para incorporar imediatamente todo o elenco e catálogo delas ao seu império.
              </p>
            </div>

            {activeCompetitors.length === 0 ? (
              <p className="text-xs text-emerald-400">Todas as gravadoras concorrentes iniciais já foram adquiridas.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeCompetitors.map((comp) => {
                  const acquisitionCost = Math.max(1500000, Math.round(comp.budget * 0.55 + comp.prestige * 28000));
                  return (
                    <div key={comp.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-bold text-white">{comp.name}</p>
                          <p className="text-slate-400">
                            {comp.city}, {comp.country} · Estratégia {comp.strategy} · Prestígio {comp.prestige}
                          </p>
                          <p className="mt-1 text-slate-400">
                            Elenco: {comp.artist_count ?? 0} artista(s) · Lançamentos: {comp.release_count ?? 0}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-blue-300 tabular-nums">
                          {formatCurrency(acquisitionCost)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAsync(async () => onStateUpdate(await api.acquireCompetitor(state.career.id, comp.id)))
                        }
                        className="w-full rounded-md bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                      >
                        Adquirir Gravadora ({formatCurrency(acquisitionCost)})
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Buy & Sell Music Catalogs */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">Catálogos Disponíveis para Compra</h3>
                <p className="text-xs text-slate-400">Adquira masters de terceiros para receber royalties mensais passivos.</p>
              </div>
              {marketCatalogs.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum catálogo à venda neste momento.</p>
              ) : (
                <div className="space-y-2.5">
                  {marketCatalogs.map((cat) => (
                    <div key={cat.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-white">{cat.title}</p>
                          <p className="text-slate-400">
                            {cat.genre} · {cat.track_count} faixas · {cat.owner_name}
                          </p>
                          <p className="text-[11px] text-slate-500">Obras: {cat.original_artist_names}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <p className="text-white font-semibold">{formatCurrency(cat.valuation)}</p>
                          <p className="text-emerald-400">+{formatCurrency(cat.monthly_royalties)}/mês</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAsync(async () => onStateUpdate(await api.buyCatalog(state.career.id, cat.id)))
                        }
                        className="w-full rounded-md bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
                      >
                        Comprar Direitos de Catálogo
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">Seus Catálogos & Monetização de Masters</h3>
                <p className="text-xs text-slate-400">
                  Venda os direitos de um álbum/single já lançado para levantar caixa imediato, ou acompanhe seus acervos adquiridos.
                </p>
              </div>

              {eligibleReleasesToSell.length > 0 && (
                <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 space-y-2.5 text-xs">
                  <label className="block text-slate-300 font-medium">Vender Direitos de Lançamento Próprio</label>
                  <div className="flex gap-2">
                    <select
                      value={sellReleaseId || eligibleReleasesToSell[0].id}
                      onChange={(e) => setSellReleaseId(Number(e.target.value))}
                      className="flex-1 rounded-lg border border-slate-800 bg-[#101420] px-2.5 py-2 text-xs text-white"
                    >
                      {eligibleReleasesToSell.map((r) => {
                        const val = Math.max(80000, Math.round(r.total_revenue * 2.1 + r.quality_score * 1400));
                        return (
                          <option key={r.id} value={r.id}>
                            {r.title} ({r.main_artist_name}) — {formatCurrency(val)}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAsync(async () =>
                          onStateUpdate(
                            await api.sellReleaseCatalog(state.career.id, sellReleaseId || eligibleReleasesToSell[0].id)
                          )
                        )
                      }
                      className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2 font-semibold text-amber-200 hover:bg-amber-950/40 whitespace-nowrap"
                    >
                      Vender Masters
                    </button>
                  </div>
                </div>
              )}

              {playerCatalogs.length === 0 ? (
                <p className="text-xs text-slate-500">Você ainda não adquiriu catálogos externos.</p>
              ) : (
                <div className="space-y-2">
                  {playerCatalogs.map((cat) => (
                    <div key={cat.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-white">{cat.title}</p>
                        <p className="text-slate-400">{cat.genre} · {cat.track_count} faixas</p>
                      </div>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        +{formatCurrency(cat.monthly_royalties)}/mês
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 4: CRISES & RIVALIDADES */}
      {subTab === 'crises' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <h3 className="font-display text-sm font-semibold text-white">Gestão de Crises ({openCrises.length} aberta(s))</h3>
            </div>

            {openCrises.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 bg-[#0B0E17] p-6 text-center text-xs text-slate-400">
                Nenhuma crise ativa no momento. Uma equipe forte de Relações Públicas reduz a frequência e severidade de crises.
              </p>
            ) : (
              <div className="space-y-3">
                {openCrises.map((cr) => (
                  <div key={cr.id} className="rounded-lg border border-rose-500/40 bg-[#0B0E17] p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-rose-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {cr.title}
                        </p>
                        <p className="mt-1 text-slate-300">{cr.description}</p>
                        <p className="mt-1 text-slate-500">
                          {cr.artist_name ? `${cr.artist_name} · ` : ''}
                          {formatMonthYear(cr.year, cr.month, true)} · Severidade {cr.severity}/10
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAsync(async () =>
                            onStateUpdate(await api.resolveCrisis(state.career.id, cr.id, 'positive_campaign'))
                          )
                        }
                        className="rounded-md bg-violet-600 px-2.5 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                      >
                        Campanha Positiva ($45k)
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAsync(async () =>
                            onStateUpdate(await api.resolveCrisis(state.career.id, cr.id, 'pr_statement'))
                          )
                        }
                        className="rounded-md bg-blue-600 px-2.5 py-2 font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
                      >
                        Nota Oficial PR ($15k)
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAsync(async () =>
                            onStateUpdate(await api.resolveCrisis(state.career.id, cr.id, 'settle'))
                          )
                        }
                        className="rounded-md border border-slate-700 px-2.5 py-2 text-slate-300 hover:border-rose-500/60"
                      >
                        Absorver Impacto ($0)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {resolvedCrises.length > 0 && (
              <div className="border-t border-slate-800 pt-3 space-y-2">
                <p className="text-xs font-medium text-slate-400">Histórico de Crises Resolvidas</p>
                {resolvedCrises.slice(0, 4).map((cr) => (
                  <div key={cr.id} className="flex items-center justify-between text-xs text-slate-400">
                    <span className="truncate">{cr.title}</span>
                    <span className="text-emerald-400 shrink-0 ml-2">{cr.resolution_choice}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-white">Rivalidades na Indústria ({state.rivalries.length})</h3>
            </div>
            {state.rivalries.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 bg-[#0B0E17] p-6 text-center text-xs text-slate-400">
                Nenhuma rivalidade declarada até o momento. Disputas diretas nos rankings e premiações podem gerar rivalidades entre gravadoras e artistas.
              </p>
            ) : (
              <div className="space-y-2.5">
                {state.rivalries.map((riv) => (
                  <div key={riv.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-white">
                        {riv.entity_a_name} vs. {riv.entity_b_name}
                      </p>
                      <span className="font-mono text-amber-300 tabular-nums">Intensidade {riv.intensity}/10</span>
                    </div>
                    <p className="text-slate-400">{riv.reason}</p>
                    <p className="text-[11px] text-slate-500">
                      Início em {formatMonthYear(riv.started_year, riv.started_month, true)} · {riv.entity_type === 'label' ? 'Gravadoras' : 'Artistas'}
                    </p>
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

export function NewsView({ state }: { state: CareerState }) {
  const [filterCat, setFilterCat] = useState('Todas');
  const categories = ['Todas', ...Array.from(new Set(state.news.map((n) => n.category)))];

  const filtered = state.news.filter((n) => filterCat === 'Todas' || n.category === filterCat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Notícias & Acontecimentos</h2>
          <p className="text-sm text-slate-400">Cobertura em tempo real dos impactos comerciais, contratos e eventos da indústria.</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setFilterCat(c)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                filterCat === c
                  ? 'border-violet-500 bg-violet-600/20 text-white'
                  : 'border-slate-800 bg-[#101420] text-slate-400 hover:text-white'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-10 text-center">
          <Newspaper className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-2 text-sm text-slate-300">Sem notícias registradas nesta categoria.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <article key={n.id} className="rounded-xl border border-slate-800 bg-[#101420] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-xs font-medium ${
                    n.impact_type === 'positive'
                      ? 'text-emerald-400'
                      : n.impact_type === 'negative'
                        ? 'text-rose-400'
                        : 'text-blue-300'
                  }`}
                >
                  {n.category} · {formatMonthYear(n.year, n.month, true)}
                </span>
              </div>
              <h3 className="mt-1 font-display text-base font-bold text-white">{n.headline}</h3>
              <p className="mt-1 text-sm text-slate-400">{n.summary}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
