import { useState } from 'react';
import { Globe, Newspaper, Building2, Radio, Handshake, Film, Layers } from 'lucide-react';
import type { CareerState } from '../types';
import { formatCurrency, formatMonthYear, GENRE_OPTIONS } from '../utils/format';

interface ExpansionViewProps {
  state: CareerState;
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

export function ExpansionView({ state, onExpand, onRespondSync, onCreateSublabel }: ExpansionViewProps) {
  const { label } = state;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sublabelName, setSublabelName] = useState('');
  const [sublabelGenre, setSublabelGenre] = useState(label.genres[0] || GENRE_OPTIONS[0]);

  const pendingSync = state.syncOffers.filter((s) => s.status === 'pending');
  const historySync = state.syncOffers.filter((s) => s.status !== 'pending');

  const handleAction = async (action: string, target?: string) => {
    setError('');
    setBusy(true);
    try {
      await onExpand(action, target);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncDecision = async (offerId: number, accept: boolean) => {
    setError('');
    setBusy(true);
    try {
      await onRespondSync(offerId, accept);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSublabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sublabelName.trim()) {
      setError('Informe um nome para o sub-selo.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onCreateSublabel(sublabelName.trim(), sublabelGenre);
      setSublabelName('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Expansão Empresarial & Mercados Globais</h2>
        <p className="text-sm text-slate-400">
          Amplie infraestrutura, desbloqueie territórios internacionais, crie sub-selos e feche acordos de licenciamento.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">{error}</div>
      )}

      {/* Corporate Infrastructure Upgrades */}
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
            <h3 className="mt-3 font-display text-base font-bold text-white">Departamento de Marketing</h3>
            <p className="mt-1 text-xs text-slate-400">
              Multiplica a eficiência de campanhas digitais, videoclipes e ações promocionais.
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
              <Building2 className="h-5 w-5 text-slate-300" />
              <span className="font-mono text-xs text-violet-300 tabular-nums">{label.staff_count} profissionais</span>
            </div>
            <h3 className="mt-3 font-display text-base font-bold text-white">Equipe de A&R e Operações</h3>
            <p className="mt-1 text-xs text-slate-400">
              Contrata olheiros e produtores executivos para suportar elencos maiores.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction('hire_staff')}
            className="w-full rounded-lg border border-slate-700 bg-[#171C2C] px-4 py-2 text-xs font-semibold text-white hover:border-violet-500/60 disabled:opacity-50"
          >
            Contratar +3 ({formatCurrency(45000)})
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
        {/* Sync & Licensing Offers */}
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
              Nenhuma proposta de trilha sonora no momento. Lance músicas e avance os meses para receber convites de cinema, séries, games e marcas.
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

        {/* Specialized Sublabels / Imprints */}
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-400" />
              <h3 className="font-display text-sm font-semibold text-white">Sub-selos Especializados (Imprints)</h3>
            </div>
            <span className="font-mono text-xs text-violet-300 tabular-nums">{state.sublabels.length} ativo{state.sublabels.length === 1 ? '' : 's'}</span>
          </div>
          <p className="text-xs text-slate-400">
            Cada sub-selo focado em um gênero garante +12% de streams e +6 de qualidade base aos lançamentos daquele estilo, além de +4 de reputação corporativa.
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
