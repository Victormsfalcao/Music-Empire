import { useMemo, useState } from 'react';
import { Disc3, ListMusic, Megaphone, Plus, Trash2, X } from 'lucide-react';
import type { CareerState, Release, ReleaseType } from '../types';
import {
  COVER_PRESETS,
  formatCompactNumber,
  formatCurrency,
  formatDuration,
  formatMonthYear,
  GENRE_OPTIONS,
} from '../utils/format';
import { MediaAvatar } from './LabelLogo';
import { ChartCanvas } from './ChartCanvas';

interface ReleasesViewProps {
  state: CareerState;
  onCreateRelease: (payload: any) => Promise<void>;
  onUpdateReleaseStatus: (releaseId: number, status: string) => Promise<void>;
  onCreateCampaign: (payload: any) => Promise<void>;
  onPromoteTrack: (trackId: number) => Promise<void>;
  onPitchPlaylist: (playlistId: number, trackId: number) => Promise<void>;
}

const RELEASE_TYPES: Array<{ id: ReleaseType; label: string; defaultTracks: number }> = [
  { id: 'single', label: 'Single', defaultTracks: 1 },
  { id: 'ep', label: 'EP', defaultTracks: 5 },
  { id: 'album', label: 'Álbum de Estúdio', defaultTracks: 10 },
  { id: 'deluxe', label: 'Álbum Deluxe', defaultTracks: 14 },
  { id: 'live', label: 'Álbum ao Vivo', defaultTracks: 12 },
  { id: 'compilation', label: 'Compilação', defaultTracks: 12 },
];

const CAMPAIGN_CHANNELS: Array<{
  id: 'marketing' | 'radio' | 'media';
  label: string;
  types: string[];
}> = [
  {
    id: 'marketing',
    label: 'Marketing Digital & Viral',
    types: [
      'Publicidade Digital',
      'Redes Sociais & Viral',
      'Videoclipe Oficial',
      'Estratégia de Lançamento 360',
    ],
  },
  {
    id: 'radio',
    label: 'Rádio Nacional & Internacional',
    types: [
      'Jabá & Programação FM Nacional',
      'Circuito Pop/Urban Rádio EUA & Europa',
      'Estreia Simultânea em Redes de Rádio',
    ],
  },
  {
    id: 'media',
    label: 'Mídia: TV, Podcasts & Imprensa',
    types: [
      'Entrevistas & Imprensa Musical',
      'Participação em Podcasts & Programas de TV',
      'Capa de Revista & Documentário Curto',
    ],
  },
];

const LAUNCH_STRATEGIES = [
  'Lançamento Completo Tradicional',
  'Surpresa (Shadow Drop)',
  'Singles Antes do Álbum',
  'Dividido em Partes (Volumes)',
  'Edição Deluxe',
  'Álbum Colaborativo',
  'Relançamento Comemorativo',
];

const VISUAL_IDENTITIES = [
  'Minimalista Contemporâneo',
  'Neon Noir Futurista',
  'Analógico Retrô 70s/80s',
  'Editorial Alta-Costura',
  'Urbano Street & Grafite',
];

export function ReleasesView({
  state,
  onCreateRelease,
  onUpdateReleaseStatus,
  onCreateCampaign,
  onPromoteTrack,
  onPitchPlaylist,
}: ReleasesViewProps) {
  const roster = useMemo(() => state.artists.filter((a) => a.label_id === state.label.id), [state.artists, state.label.id]);
  const playerReleases = useMemo(
    () => state.releases.filter((r) => r.label_id === state.label.id),
    [state.releases, state.label.id]
  );

  const playerReleasedTracks = useMemo(() => {
    const out: Array<{ id: number; title: string; artistName: string; releaseTitle: string }> = [];
    for (const rel of playerReleases) {
      if (rel.status !== 'released') continue;
      for (const tr of rel.tracks || []) {
        out.push({
          id: tr.id,
          title: tr.title,
          artistName: rel.main_artist_name || '',
          releaseTitle: rel.title,
        });
      }
    }
    return out;
  }, [playerReleases]);

  const [showNewRelease, setShowNewRelease] = useState(false);
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const [selectedReleaseId, setSelectedReleaseId] = useState<number | null>(null);

  // Release form
  const [title, setTitle] = useState('');
  const [relType, setRelType] = useState<ReleaseType>('single');
  const [mainArtistId, setMainArtistId] = useState<number>(roster[0]?.id || 0);
  const [featInput, setFeatInput] = useState('');
  const [genre, setGenre] = useState('Pop');
  const [coverUrl, setCoverUrl] = useState(COVER_PRESETS[0].url);
  const [producers, setProducers] = useState('Estúdio Interno');
  const [songwriters, setSongwriters] = useState('');
  const [concept, setConcept] = useState('');
  const [visualIdentity, setVisualIdentity] = useState(VISUAL_IDENTITIES[0]);
  const [collabFee, setCollabFee] = useState(0);
  const [collabRevSplit, setCollabRevSplit] = useState(15);
  const [relYear, setRelYear] = useState(state.career.current_year);
  const [relMonth, setRelMonth] = useState(
    state.career.current_month === 12 ? 1 : state.career.current_month + 1
  );
  const [prodBudget, setProdBudget] = useState(30000);
  const [mktBudget, setMktBudget] = useState(20000);
  const [launchStrategy, setLaunchStrategy] = useState(LAUNCH_STRATEGIES[0]);
  const [tracks, setTracks] = useState<Array<{ title: string; feat_artist_name: string; is_single: boolean }>>([
    { title: 'Faixa Principal', feat_artist_name: '', is_single: true },
  ]);

  // Marketing campaign form
  const [campArtistId, setCampArtistId] = useState<number>(roster[0]?.id || 0);
  const [campReleaseId, setCampReleaseId] = useState<string>('');
  const [campChannel, setCampChannel] = useState<'marketing' | 'radio' | 'media'>('marketing');
  const [campType, setCampType] = useState(CAMPAIGN_CHANNELS[0].types[0]);
  const [campRegion, setCampRegion] = useState('Nacional');
  const [campTitle, setCampTitle] = useState('');
  const [campBudget, setCampBudget] = useState(35000);
  const [campDuration, setCampDuration] = useState(2);

  // Playlist pitching state
  const [pitchTrackId, setPitchTrackId] = useState<number>(0);
  const [pitchBusyId, setPitchBusyId] = useState<number | null>(null);
  const [pitchFeedback, setPitchFeedback] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const selectedRelease: Release | null = useMemo(
    () => state.releases.find((r) => r.id === selectedReleaseId) || null,
    [state.releases, selectedReleaseId]
  );

  const handleTypeChange = (newType: ReleaseType) => {
    setRelType(newType);
    const preset = RELEASE_TYPES.find((t) => t.id === newType);
    const count = preset?.defaultTracks || 1;
    setTracks(
      Array.from({ length: count }, (_, idx) => ({
        title: count === 1 ? title || 'Single Principal' : `Faixa ${idx + 1}`,
        feat_artist_name: '',
        is_single: idx === 0,
      }))
    );
  };

  const handleCreateRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const targetArtistId = mainArtistId || roster[0]?.id;
      const featuredArr = featInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onCreateRelease({
        title,
        type: relType,
        mainArtistId: targetArtistId,
        featuredArtists: featuredArr,
        coverUrl,
        genre,
        tracks,
        producers: producers
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        songwriters: songwriters
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        concept: concept.trim(),
        visualIdentity,
        collabTerms:
          featuredArr.length > 0
            ? {
                artist_name: featuredArr[0],
                fee: Math.max(0, collabFee),
                rev_split: Math.max(0, Math.min(50, collabRevSplit)) / 100,
              }
            : {},
        releaseYear: relYear,
        releaseMonth: relMonth,
        productionBudget: prodBudget,
        marketingBudget: mktBudget,
        distributor: state.label.active_distributor,
        initialStatus: 'production',
        launchStrategy,
      });
      setShowNewRelease(false);
      setTitle('');
      setConcept('');
      setSongwriters('');
      setCollabFee(0);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onCreateCampaign({
        artistId: campArtistId || roster[0]?.id,
        releaseId: campReleaseId ? Number(campReleaseId) : null,
        campaignType: campType,
        channelCategory: campChannel,
        targetRegion: campRegion,
        title: campTitle || campType,
        budget: campBudget,
        durationMonths: campDuration,
      });
      setShowNewCampaign(false);
      setCampTitle('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePitch = async (playlistId: number) => {
    const chosenTrackId = pitchTrackId || playerReleasedTracks[0]?.id;
    if (!chosenTrackId) return;
    setPitchBusyId(playlistId);
    setPitchFeedback('');
    try {
      await onPitchPlaylist(playlistId, chosenTrackId);
      setPitchFeedback('Faixa enviada com sucesso para a curadoria da playlist.');
    } catch (err: any) {
      setPitchFeedback(err.message);
    } finally {
      setPitchBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Produção Musical & Marketing</h2>
          <p className="text-sm text-slate-400">
            Planeje singles, EPs e álbuns, gerencie faixas individuais e lance campanhas de divulgação.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={roster.length === 0}
            onClick={() => {
              setCampArtistId(roster[0]?.id || 0);
              setError('');
              setShowNewCampaign(true);
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#141928] px-4 py-2.5 text-xs font-semibold text-blue-300 hover:border-blue-500/60 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Megaphone className="h-4 w-4" />
            Nova Campanha
          </button>
          <button
            type="button"
            disabled={roster.length === 0}
            onClick={() => {
              setMainArtistId(roster[0]?.id || 0);
              setRelYear(state.career.current_month === 12 ? state.career.current_year + 1 : state.career.current_year);
              setRelMonth(state.career.current_month === 12 ? 1 : state.career.current_month + 1);
              setError('');
              setShowNewRelease(true);
            }}
            className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Novo Projeto Musical
          </button>
        </div>
      </div>

      {roster.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-6 text-center">
          <p className="text-sm text-slate-300">Contrate pelo menos um artista na aba Artistas para iniciar produções musicais.</p>
        </div>
      )}

      {/* Releases Showcase */}
      <section className="space-y-3">
        <h3 className="font-display text-sm font-semibold text-white">Projetos da Gravadora ({playerReleases.length})</h3>
        {playerReleases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-[#101420] p-8 text-center">
            <Disc3 className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-2 text-sm text-slate-300">Seu catálogo ainda está vazio.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {playerReleases.map((rel) => (
              <div
                key={rel.id}
                onClick={() => setSelectedReleaseId(rel.id)}
                className="cursor-pointer rounded-xl border border-slate-800 bg-[#101420] p-4 hover:border-violet-500/60 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <MediaAvatar src={rel.cover_url} name={rel.title} size="xl" shape="square" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-violet-300">
                      {rel.type.toUpperCase()} · {rel.genre}
                    </p>
                    <h4 className="mt-0.5 font-display text-base font-bold text-white truncate">{rel.title}</h4>
                    <p className="text-xs text-slate-400 truncate">
                      {rel.main_artist_name} · {rel.track_count} faixa(s)
                    </p>
                    <p className="mt-2 font-mono text-xs text-blue-300 tabular-nums">
                      {rel.status === 'released'
                        ? `${formatCompactNumber(rel.total_streams)} streams · ${formatCurrency(rel.total_revenue)}`
                        : `Previsto: ${formatMonthYear(rel.release_year, rel.release_month)}`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs">
                  <span className="text-slate-400">
                    Status:{' '}
                    <strong className="text-white">
                      {rel.status === 'released'
                        ? 'Lançado'
                        : rel.status === 'promotion'
                          ? 'Divulgação'
                          : rel.status === 'production'
                            ? 'Em Produção'
                            : 'Planejamento'}
                    </strong>
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    Qualidade {rel.quality_score} · {rel.certification}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Marketing Campaigns */}
      <section className="rounded-xl border border-slate-800 bg-[#101420] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">Campanhas de Marketing</h3>
            <p className="text-xs text-slate-400">Investimentos em visibilidade, videoclipes, redes sociais e parcerias.</p>
          </div>
        </div>

        {state.campaigns.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma campanha ativa ou histórica ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2.5 font-medium">Campanha</th>
                  <th className="pb-2.5 font-medium">Artista / Projeto</th>
                  <th className="pb-2.5 font-medium">Canal / Região</th>
                  <th className="pb-2.5 font-medium text-right">Orçamento</th>
                  <th className="pb-2.5 font-medium text-right">Restante</th>
                  <th className="pb-2.5 font-medium text-right">Impacto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {state.campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 font-medium text-white">{c.title}</td>
                    <td className="py-2.5 text-slate-300">
                      {c.artist_name}
                      {c.release_title ? ` · ${c.release_title}` : ''}
                    </td>
                    <td className="py-2.5 text-slate-400">
                      {c.campaign_type}
                      {c.target_region ? ` (${c.target_region})` : ''}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-200 tabular-nums">{formatCurrency(c.budget)}</td>
                    <td className="py-2.5 text-right font-mono text-blue-300 tabular-nums">
                      {c.status === 'active' ? `${c.months_remaining}m` : 'Concluída'}
                    </td>
                    <td className="py-2.5 text-right font-mono text-violet-300 tabular-nums">+{c.impact_score}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Playlists & Curatorial Pitching */}
      <section className="rounded-xl border border-slate-800 bg-[#101420] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ListMusic className="h-4 w-4 text-blue-400" />
            <div>
              <h3 className="font-display text-sm font-semibold text-white">Playlists & Curadoria (Pitching)</h3>
              <p className="text-xs text-slate-400">
                Envie singles e faixas lançadas para playlists editoriais, independentes e de gênero para multiplicar streams.
              </p>
            </div>
          </div>

          {playerReleasedTracks.length > 0 && (
            <select
              value={pitchTrackId || playerReleasedTracks[0].id}
              onChange={(e) => setPitchTrackId(Number(e.target.value))}
              className="rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white max-w-xs"
            >
              {playerReleasedTracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {t.artistName}
                </option>
              ))}
            </select>
          )}
        </div>

        {pitchFeedback && (
          <div className="rounded-lg border border-blue-500/30 bg-blue-950/20 px-3.5 py-2 text-xs text-blue-200">
            {pitchFeedback}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {state.playlists.map((pl) => {
            const fee = Math.round(8000 + (pl.followers / 1000000) * 6500);
            const selectedId = pitchTrackId || playerReleasedTracks[0]?.id;
            const alreadyIn = Boolean(selectedId && pl.entries.some((e) => e.track_id === selectedId));
            return (
              <div key={pl.id} className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">{pl.name}</p>
                    <p className="text-slate-400">
                      {pl.playlist_type} · {pl.genre} · {formatCompactNumber(pl.followers)} seguidores · Mín. {pl.min_popularity} pop
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={playerReleasedTracks.length === 0 || alreadyIn || pitchBusyId === pl.id}
                    onClick={() => handlePitch(pl.id)}
                    className="rounded-md bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap"
                  >
                    {alreadyIn ? 'Na Playlist' : pitchBusyId === pl.id ? 'Enviando...' : `Pitch (${formatCurrency(fee)})`}
                  </button>
                </div>
                {pl.entries.length > 0 && (
                  <div className="border-t border-slate-800/70 pt-2 text-[11px] text-slate-400 space-y-1">
                    {pl.entries.slice(0, 3).map((en, i) => (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <span className={en.is_player ? 'text-violet-300 font-medium truncate' : 'truncate'}>
                          {en.track_title} — {en.artist_name}
                        </span>
                        <span className="font-mono text-slate-500 shrink-0">
                          {formatMonthYear(en.added_year, en.added_month, true)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Release Detail & Track-by-Track Performance Modal */}
      {selectedRelease && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#101420] p-6 my-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-4">
                <MediaAvatar src={selectedRelease.cover_url} name={selectedRelease.title} size="xl" shape="square" />
                <div>
                  <p className="text-xs text-violet-300">
                    {selectedRelease.type.toUpperCase()} · {selectedRelease.genre} · {selectedRelease.distributor}
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">{selectedRelease.title}</h3>
                  <p className="text-xs text-slate-400">
                    {selectedRelease.main_artist_name}
                    {selectedRelease.featured_artists.length > 0 ? ` feat. ${selectedRelease.featured_artists.join(', ')}` : ''} ·
                    Produtores: {selectedRelease.producers.join(', ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReleaseId(null)}
                className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Streams Totais</p>
                <p className="font-mono text-sm font-bold text-white tabular-nums">
                  {formatCompactNumber(selectedRelease.total_streams)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Vendas Digitais</p>
                <p className="font-mono text-sm font-bold text-blue-300 tabular-nums">
                  {selectedRelease.digital_sales.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Receita Bruta</p>
                <p className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  {formatCurrency(selectedRelease.total_revenue)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Nota Crítica</p>
                <p className="font-mono text-sm font-bold text-blue-300 tabular-nums">
                  {selectedRelease.critic_score ? `${selectedRelease.critic_score}/100` : 'Aguardando'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <p className="text-xs text-slate-400">Certificação</p>
                <p className="font-mono text-sm font-bold text-violet-300">{selectedRelease.certification}</p>
              </div>
            </div>

            {(selectedRelease.concept || selectedRelease.review_summary || (selectedRelease.country_certifications && Object.keys(selectedRelease.country_certifications).length > 0)) && (
              <div className="mt-4 rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5 text-xs space-y-1.5">
                {selectedRelease.concept && (
                  <p className="text-slate-300">
                    <strong className="text-white">Conceito & Direção Visual:</strong> {selectedRelease.concept}
                    {selectedRelease.visual_identity ? ` · ${selectedRelease.visual_identity}` : ''}
                  </p>
                )}
                {selectedRelease.songwriters && selectedRelease.songwriters.length > 0 && (
                  <p className="text-slate-400">
                    <strong className="text-slate-200">Compositores:</strong> {selectedRelease.songwriters.join(', ')}
                  </p>
                )}
                {selectedRelease.review_summary && (
                  <p className="text-blue-200">{selectedRelease.review_summary}</p>
                )}
                {selectedRelease.country_certifications && Object.keys(selectedRelease.country_certifications).length > 0 && (
                  <p className="text-emerald-300 font-mono">
                    Certificações Internacionais:{' '}
                    {Object.entries(selectedRelease.country_certifications)
                      .map(([country, cert]) => `${country}: ${cert}`)
                      .join(' · ')}
                  </p>
                )}
              </div>
            )}

            {selectedRelease.status === 'released' && (selectedRelease.tracks || []).length > 1 && (
              <div className="mt-4 rounded-lg border border-slate-800 bg-[#0B0E17] p-4">
                <p className="text-xs font-semibold text-slate-300 mb-2">Desempenho por Faixa (Streams Totais)</p>
                <ChartCanvas
                  height={160}
                  config={{
                    type: 'bar',
                    data: {
                      labels: (selectedRelease.tracks || []).map((t) => `#${t.track_number}`),
                      datasets: [
                        {
                          label: 'Streams',
                          data: (selectedRelease.tracks || []).map((t) => t.total_streams),
                          backgroundColor: (selectedRelease.tracks || []).map((t) => (t.is_single ? '#8B5CF6' : '#3B82F6')),
                          borderRadius: 4,
                        },
                      ],
                    },
                    options: {
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: { ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { display: false } },
                        y: { ticks: { color: '#64748B', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
                      },
                    },
                  }}
                />
              </div>
            )}

            {selectedRelease.status !== 'released' && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                <span className="text-xs text-slate-300">
                  Etapa atual: <strong className="text-white">{selectedRelease.status}</strong> · Estratégia:{' '}
                  {selectedRelease.launch_strategy || 'Campanha Tradicional'} · Lançamento:{' '}
                  {formatMonthYear(selectedRelease.release_year, selectedRelease.release_month)}
                </span>
                <div className="flex gap-2">
                  {selectedRelease.status === 'planning' && (
                    <button
                      type="button"
                      onClick={() => onUpdateReleaseStatus(selectedRelease.id, 'production')}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      Iniciar Produção
                    </button>
                  )}
                  {selectedRelease.status === 'production' && (
                    <button
                      type="button"
                      onClick={() => onUpdateReleaseStatus(selectedRelease.id, 'promotion')}
                      className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      Mover para Divulgação
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-5">
              <h4 className="text-xs font-semibold text-slate-300 mb-2">Lista de Faixas & Estatísticas Individuais</h4>
              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-800 bg-[#0B0E17]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Música</th>
                      <th className="px-3 py-2 text-right">Duração</th>
                      <th className="px-3 py-2 text-right">Qualidade</th>
                      <th className="px-3 py-2 text-right">Streams</th>
                      <th className="px-3 py-2 text-right">Receita</th>
                      <th className="px-3 py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(selectedRelease.tracks || []).map((tr) => (
                      <tr key={tr.id}>
                        <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">{tr.track_number}</td>
                        <td className="px-3 py-2 text-white">
                          {tr.title}
                          {tr.feat_artist_name ? ` (feat. ${tr.feat_artist_name})` : ''}
                          {tr.is_single ? <span className="ml-2 text-violet-400">· Single</span> : ''}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-400 tabular-nums">
                          {formatDuration(tr.duration_sec)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-blue-300 tabular-nums">{tr.quality_score}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-200 tabular-nums">
                          {formatCompactNumber(tr.total_streams)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-400 tabular-nums">
                          {formatCurrency(tr.revenue)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {!tr.is_single && selectedRelease.label_id === state.label.id ? (
                            <button
                              type="button"
                              onClick={() => onPromoteTrack(tr.id)}
                              className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                            >
                              Trabalhar Single (18k)
                            </button>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Release Builder Modal */}
      {showNewRelease && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#101420] p-6 my-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Planejar Lançamento Musical</h3>
              <button type="button" onClick={() => setShowNewRelease(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRelease} className="mt-4 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nome do Projeto</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Noites de Neon"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Formato</label>
                  <select
                    value={relType}
                    onChange={(e) => handleTypeChange(e.target.value as ReleaseType)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {RELEASE_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Artista Principal</label>
                  <select
                    value={mainArtistId}
                    onChange={(e) => setMainArtistId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {roster.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.stage_name} (Pop {a.popularity_overall})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Gênero Musical</label>
                  <select
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Participações Especiais</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={featInput}
                      onChange={(e) => setFeatInput(e.target.value)}
                      placeholder="Ex: Anitta, Alok, Bruno Mars"
                      className="flex-1 rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                    />
                    <select
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        setFeatInput((prev) => (prev.trim() ? `${prev}, ${e.target.value}` : e.target.value));
                      }}
                      className="w-32 rounded-lg border border-slate-800 bg-[#0B0E17] px-2 py-2 text-xs text-slate-300"
                    >
                      <option value="">+ Artista</option>
                      {state.artists.map((a) => (
                        <option key={a.id} value={a.stage_name}>
                          {a.stage_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Produtores</label>
                  <input
                    type="text"
                    value={producers}
                    onChange={(e) => setProducers(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Compositores (vírgula)</label>
                  <input
                    type="text"
                    value={songwriters}
                    onChange={(e) => setSongwriters(e.target.value)}
                    placeholder="Ex: Artista, Beatriz Salgado"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Identidade Visual</label>
                  <select
                    value={visualIdentity}
                    onChange={(e) => setVisualIdentity(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {VISUAL_IDENTITIES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Conceito do Projeto (opcional)</label>
                  <input
                    type="text"
                    value={concept}
                    onChange={(e) => setConcept(e.target.value)}
                    placeholder="Ex: Trilogia noturna sobre metrópoles digitais"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Estratégia de Lançamento</label>
                  <select
                    value={launchStrategy}
                    onChange={(e) => setLaunchStrategy(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {LAUNCH_STRATEGIES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {featInput.trim().length > 0 && (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#0B0E17] p-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Cachê de Colaboração / Feat (USD)</label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={collabFee}
                      onChange={(e) => setCollabFee(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#101420] px-3 py-1.5 font-mono text-xs text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Divisão de Receita Feat (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={collabRevSplit}
                      onChange={(e) => setCollabRevSplit(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#101420] px-3 py-1.5 font-mono text-xs text-white tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Arte da Capa</label>
                <div className="flex flex-wrap items-center gap-3">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCoverUrl(preset.url)}
                      className={`flex items-center gap-2 rounded-lg border p-1.5 pr-3 text-xs transition-colors ${
                        coverUrl === preset.url
                          ? 'border-violet-500 bg-violet-600/20 text-white'
                          : 'border-slate-800 bg-[#0B0E17] text-slate-400'
                      }`}
                    >
                      <img src={preset.url} alt={preset.label} className="h-8 w-8 rounded object-cover" referrerPolicy="no-referrer" />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mês Lançamento</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={relMonth}
                    onChange={(e) => setRelMonth(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Ano Lançamento</label>
                  <input
                    type="number"
                    min={state.career.current_year}
                    max={state.career.current_year + 5}
                    value={relYear}
                    onChange={(e) => setRelYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Orç. Produção (USD)</label>
                  <input
                    type="number"
                    min={5000}
                    step={5000}
                    value={prodBudget}
                    onChange={(e) => setProdBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Verba Marketing (USD)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={mktBudget}
                    onChange={(e) => setMktBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              {/* Tracklist editor */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">Lista de Músicas ({tracks.length})</label>
                  <button
                    type="button"
                    onClick={() =>
                      setTracks((prev) => [
                        ...prev,
                        { title: `Faixa ${prev.length + 1}`, feat_artist_name: '', is_single: false },
                      ])
                    }
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    + Adicionar Faixa
                  </button>
                </div>
                <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                  {tracks.map((tr, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-5 font-mono text-xs text-slate-500">{idx + 1}.</span>
                      <input
                        type="text"
                        value={tr.title}
                        onChange={(e) => {
                          const next = [...tracks];
                          next[idx].title = e.target.value;
                          setTracks(next);
                        }}
                        className="flex-1 rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-1.5 text-xs text-white"
                      />
                      <label className="flex items-center gap-1 text-xs text-slate-400 shrink-0">
                        <input
                          type="checkbox"
                          checked={tr.is_single}
                          onChange={(e) => {
                            const next = [...tracks];
                            next[idx].is_single = e.target.checked;
                            setTracks(next);
                          }}
                        />
                        Single
                      </label>
                      {tracks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setTracks((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  Custo total: {formatCurrency(prodBudget + mktBudget + (featInput.trim() ? collabFee : 0))}
                </span>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  {busy ? 'Criando...' : 'Aprovar Projeto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Marketing Campaign Modal */}
      {showNewCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#101420] p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Lançar Campanha de Marketing</h3>
              <button type="button" onClick={() => setShowNewCampaign(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCampaign} className="mt-4 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">{error}</div>
              )}
              <div>
                <label className="block text-xs text-slate-300 mb-1">Artista Alvo</label>
                <select
                  value={campArtistId}
                  onChange={(e) => setCampArtistId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                >
                  {roster.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.stage_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Projeto Vinculado (opcional)</label>
                <select
                  value={campReleaseId}
                  onChange={(e) => setCampReleaseId(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                >
                  <option value="">Campanha de Imagem do Artista</option>
                  {playerReleases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.main_artist_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Categoria / Frente</label>
                  <select
                    value={campChannel}
                    onChange={(e) => {
                      const ch = e.target.value as 'marketing' | 'radio' | 'media';
                      setCampChannel(ch);
                      const preset = CAMPAIGN_CHANNELS.find((c) => c.id === ch);
                      if (preset) setCampType(preset.types[0]);
                    }}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {CAMPAIGN_CHANNELS.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Região Alvo</label>
                  <select
                    value={campRegion}
                    onChange={(e) => setCampRegion(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    <option value="Nacional">Nacional</option>
                    <option value="América Latina">América Latina</option>
                    <option value="América do Norte">América do Norte</option>
                    <option value="Europa">Europa</option>
                    <option value="Global">Global</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ação Específica</label>
                  <select
                    value={campType}
                    onChange={(e) => setCampType(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  >
                    {(CAMPAIGN_CHANNELS.find((c) => c.id === campChannel)?.types || []).map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Nome da Campanha</label>
                  <input
                    type="text"
                    value={campTitle}
                    onChange={(e) => setCampTitle(e.target.value)}
                    placeholder="Ex: Virada Global Q2"
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Investimento (USD)</label>
                  <input
                    type="number"
                    min={5000}
                    step={5000}
                    value={campBudget}
                    onChange={(e) => setCampBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Duração (meses)</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={campDuration}
                    onChange={(e) => setCampDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B0E17] px-3 py-2 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {busy ? 'Iniciando...' : 'Ativar Campanha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
