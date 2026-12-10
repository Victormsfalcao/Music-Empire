import { useState } from 'react';
import { Building2, Plus, Trash2, ArrowRight } from 'lucide-react';
import type { CareerSummary } from '../api';
import type { CareerDifficulty } from '../types';
import { formatCurrency, formatMonthYear, GENRE_OPTIONS } from '../utils/format';
import { LabelLogo } from './LabelLogo';

interface CareerSetupModalProps {
  careers: CareerSummary[];
  onSelectCareer: (careerId: number) => void;
  onCreateCareer: (payload: any) => Promise<void>;
  onDeleteCareer: (careerId: number) => Promise<void>;
  canClose?: boolean;
  onClose?: () => void;
}

const LOGO_STYLES = [
  { id: 'vinyl', label: 'Vinil' },
  { id: 'waveform', label: 'Ondas' },
  { id: 'monogram', label: 'Monograma' },
  { id: 'crown', label: 'Coroa' },
];

const LOGO_COLORS = ['#7C3AED', '#3B82F6', '#6366F1', '#0EA5E9', '#A855F7'];

const CAPITAL_PRESETS = [
  { label: 'Garagem ($250K)', value: 250000 },
  { label: 'Independente ($500K)', value: 500000 },
  { label: 'Investidor Anjo ($1.2M)', value: 1200000 },
];

export function CareerSetupModal({
  careers,
  onSelectCareer,
  onCreateCareer,
  onDeleteCareer,
  canClose = false,
  onClose,
}: CareerSetupModalProps) {
  const [mode, setMode] = useState<'list' | 'create'>(careers.length > 0 ? 'list' : 'create');
  const [labelName, setLabelName] = useState('');
  const [careerName, setCareerName] = useState('');
  const [logoStyle, setLogoStyle] = useState('vinyl');
  const [logoColor, setLogoColor] = useState('#7C3AED');
  const [country, setCountry] = useState('Brasil');
  const [city, setCity] = useState('São Paulo');
  const [foundedYear, setFoundedYear] = useState(2025);
  const [startingCapital, setStartingCapital] = useState(500000);
  const [difficulty, setDifficulty] = useState<CareerDifficulty>('normal');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(['Pop', 'Hip-Hop/Rap']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? (prev.length > 1 ? prev.filter((g) => g !== genre) : prev) : [...prev, genre]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (labelName.trim().length < 2) {
      setError('Digite o nome da sua gravadora.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateCareer({
        careerName: careerName.trim() || `${labelName.trim()} — CEO`,
        labelName: labelName.trim(),
        logoStyle,
        logoColor,
        country: country.trim() || 'Brasil',
        city: city.trim() || 'São Paulo',
        foundedYear,
        startingCapital,
        difficulty,
        genres: selectedGenres,
      });
    } catch (err: any) {
      setError(err.message || 'Erro ao fundar gravadora.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080F]/90 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-4xl rounded-xl border border-slate-800 bg-[#101420] overflow-hidden my-auto">
        <div className="relative h-36 w-full overflow-hidden border-b border-slate-800">
          <img
            src="/src/assets/images/label_hq_studio_1796931290229.jpg"
            alt="Estúdio sede Music Empire"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101420] via-[#101420]/70 to-transparent" />
          <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-violet-300">Simulador de Gravadora Musical</p>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">Music Empire</h1>
            </div>
            <div className="flex items-center gap-2">
              {careers.length > 0 && (
                <div className="flex items-center rounded-lg border border-slate-800 bg-[#0B0E17] p-1">
                  <button
                    type="button"
                    onClick={() => setMode('list')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      mode === 'list' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Carreiras Salvas ({careers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('create')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      mode === 'create' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Nova Gravadora
                  </button>
                </div>
              )}
              {canClose && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Fechar
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="p-6">
          {mode === 'list' && careers.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">Selecionar Carreira</h2>
                  <p className="text-sm text-slate-400">Todas as carreiras são salvas automaticamente no banco SQLite.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('create')}
                  className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Fundar Nova Gravadora
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {careers.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0B0E17] p-4 hover:border-violet-500/50 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <LabelLogo name={c.label_name} style={c.logo_style} color={c.logo_color} size="md" />
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-semibold text-white truncate">{c.label_name}</h3>
                        <p className="text-xs text-slate-400 truncate">
                          {c.city}, {c.country} · {formatMonthYear(c.current_year, c.current_month)}
                        </p>
                        <p className="mt-1 font-mono text-xs text-blue-300 tabular-nums">
                          Saldo {formatCurrency(c.balance)} · Rep {c.reputation} ·{' '}
                          {c.difficulty === 'easy' ? 'Fácil' : c.difficulty === 'hard' ? 'Difícil' : 'Normal'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDeleteCareer(c.id)}
                        title="Excluir carreira"
                        className="rounded-lg border border-slate-800 p-2 text-slate-500 hover:border-red-500/40 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectCareer(c.id)}
                        className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
                      >
                        Continuar
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center gap-4 border-b border-slate-800/80 pb-4">
                <LabelLogo name={labelName || 'Music Empire'} style={logoStyle} color={logoColor} size="lg" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">Fundar Nova Gravadora</h2>
                  <p className="text-sm text-slate-400">Defina a identidade, sede e capital inicial da sua empresa musical.</p>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Nome da Gravadora</label>
                  <input
                    type="text"
                    required
                    value={labelName}
                    onChange={(e) => setLabelName(e.target.value)}
                    placeholder="Ex: Aurora Records"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Nome do Save / Carreira</label>
                  <input
                    type="text"
                    value={careerName}
                    onChange={(e) => setCareerName(e.target.value)}
                    placeholder="Ex: Império Pop Brasil"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">País da Sede</label>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Cidade-Sede</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Ano de Fundação</label>
                  <input
                    type="number"
                    min={1980}
                    max={2035}
                    value={foundedYear}
                    onChange={(e) => setFoundedYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Capital Inicial</label>
                  <select
                    value={startingCapital}
                    onChange={(e) => setStartingCapital(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  >
                    {CAPITAL_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Estilo do Logotipo</label>
                  <div className="grid grid-cols-4 gap-2">
                    {LOGO_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setLogoStyle(st.id)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                          logoStyle === st.id
                            ? 'border-violet-500 bg-violet-600/20 text-white'
                            : 'border-slate-800 bg-[#0B0E17] text-slate-400 hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Cor Principal</label>
                  <div className="flex items-center gap-3 pt-1">
                    {LOGO_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setLogoColor(col)}
                        style={{ backgroundColor: col }}
                        className={`h-8 w-8 rounded-full border-2 transition-transform ${
                          logoColor === col ? 'border-white scale-110' : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                        aria-label={`Cor ${col}`}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Dificuldade da Simulação</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'easy', label: 'Fácil', hint: '+22% streams · -15% custos' },
                      { id: 'normal', label: 'Normal', hint: 'Mercado equilibrado' },
                      { id: 'hard', label: 'Difícil', hint: '-16% streams · rivais agressivos' },
                    ].map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDifficulty(d.id as CareerDifficulty)}
                        className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          difficulty === d.id
                            ? 'border-violet-500 bg-violet-600/20 text-white'
                            : 'border-slate-800 bg-[#0B0E17] text-slate-400 hover:text-white'
                        }`}
                      >
                        <p className="text-xs font-semibold">{d.label}</p>
                        <p className="text-[11px] text-slate-400 truncate">{d.hint}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">Gêneros Musicais de Atuação</label>
                <div className="flex flex-wrap gap-2">
                  {GENRE_OPTIONS.map((g) => {
                    const active = selectedGenres.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleGenre(g)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                            : 'border-slate-800 bg-[#0B0E17] text-slate-400 hover:text-white'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 transition-colors"
                >
                  <Building2 className="h-4 w-4" />
                  {submitting ? 'Fundando Gravadora...' : 'Iniciar Carreira de CEO'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
