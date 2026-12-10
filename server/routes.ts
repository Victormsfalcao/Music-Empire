import { Router } from 'express';
import { db, addMonths, safeJsonParse } from './db.ts';
import { seedCareerWorld } from './seed.ts';
import { advanceCareerMonth } from './simulation.ts';
import type { CareerState } from '../src/types.ts';

export const apiRouter = Router();

function getHydratedCareerState(careerId: number): CareerState | null {
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) return null;

  const labelRow = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!labelRow) return null;

  const label = {
    ...labelRow,
    genres: safeJsonParse<string[]>(labelRow.genres_json, []),
    unlocked_territories: safeJsonParse<string[]>(labelRow.unlocked_territories_json, ['Mercado Nacional']),
    partnerships: safeJsonParse<string[]>(labelRow.partnerships_json, []),
  };

  const competitorsRaw = db.prepare('SELECT * FROM competitor_labels WHERE career_id = ? ORDER BY prestige DESC').all(careerId) as any[];
  const competitors = competitorsRaw.map((c) => {
    const stats = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM artists WHERE competitor_label_id = ?) as artist_count,
        (SELECT COUNT(*) FROM releases WHERE competitor_label_id = ?) as release_count,
        (SELECT COALESCE(SUM(total_streams), 0) FROM releases WHERE competitor_label_id = ?) as total_streams
    `).get(c.id, c.id, c.id) as any;
    return { ...c, ...stats };
  });

  const artistsRaw = db.prepare(`
    SELECT a.*, c.name as competitor_label_name
    FROM artists a
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
    ORDER BY a.popularity_overall DESC, a.id ASC
  `).all(careerId) as any[];

  const artists = artistsRaw.map((a) => ({
    ...a,
    genres: safeJsonParse<string[]>(a.genres_json, []),
    career_history: safeJsonParse<any[]>(a.career_history_json, []),
  }));

  const contracts = db.prepare(`
    SELECT * FROM contracts WHERE career_id = ? ORDER BY id DESC
  `).all(careerId) as any[];

  const releasesRaw = db.prepare(`
    SELECT r.*, a.stage_name as main_artist_name,
           COALESCE(l.name, c.name, 'Independente') as owner_label_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ?
    ORDER BY r.release_year DESC, r.release_month DESC, r.id DESC
  `).all(careerId) as any[];

  const allTracks = db.prepare('SELECT * FROM tracks WHERE career_id = ? ORDER BY track_number ASC').all(careerId) as any[];
  const tracksByRel = new Map<number, any[]>();
  for (const t of allTracks) {
    const arr = tracksByRel.get(t.release_id) || [];
    arr.push(t);
    tracksByRel.set(t.release_id, arr);
  }

  const releases = releasesRaw.map((r) => ({
    ...r,
    featured_artists: safeJsonParse<string[]>(r.featured_artists_json, []),
    producers: safeJsonParse<string[]>(r.producers_json, []),
    tracks: tracksByRel.get(r.id) || [],
  }));

  const monthlyStats = db.prepare(`
    SELECT * FROM monthly_stats WHERE career_id = ? ORDER BY year ASC, month ASC
  `).all(careerId) as any[];

  // Latest rankings & available ranking periods
  const rankingPeriods = db.prepare(`
    SELECT DISTINCT year, month FROM rankings WHERE career_id = ? ORDER BY year DESC, month DESC
  `).all(careerId) as Array<{ year: number; month: number }>;

  const latestRankPeriod = rankingPeriods[0];

  const rankings = latestRankPeriod
    ? (db.prepare(`
        SELECT * FROM rankings WHERE career_id = ? AND year = ? AND month = ?
        ORDER BY chart_name ASC, position ASC
      `).all(careerId, latestRankPeriod.year, latestRankPeriod.month) as any[])
    : [];

  const campaigns = db.prepare(`
    SELECT mc.*, a.stage_name as artist_name, r.title as release_title
    FROM marketing_campaigns mc
    JOIN artists a ON a.id = mc.artist_id
    LEFT JOIN releases r ON r.id = mc.release_id
    WHERE mc.career_id = ?
    ORDER BY mc.id DESC
  `).all(careerId) as any[];

  const festivalsRaw = db.prepare(`
    SELECT f.*,
      CASE WHEN f.organizer_type = 'player' THEN (SELECT name FROM labels WHERE id = f.organizer_id)
           ELSE (SELECT name FROM competitor_labels WHERE id = f.organizer_id) END as organizer_name
    FROM festivals f
    WHERE f.career_id = ?
    ORDER BY f.event_year DESC, f.event_month DESC, f.id DESC
  `).all(careerId) as any[];

  const allSlots = db.prepare(`
    SELECT fl.*, a.stage_name as artist_name, a.popularity_overall as artist_popularity
    FROM festival_lineups fl
    JOIN artists a ON a.id = fl.artist_id
    WHERE fl.career_id = ?
    ORDER BY fl.is_headliner DESC, fl.slot_order ASC
  `).all(careerId) as any[];
  const slotsByFest = new Map<number, any[]>();
  for (const s of allSlots) {
    const arr = slotsByFest.get(s.festival_id) || [];
    arr.push(s);
    slotsByFest.set(s.festival_id, arr);
  }

  const festivals = festivalsRaw.map((f) => ({
    ...f,
    sponsors: safeJsonParse<any[]>(f.sponsors_json, []),
    lineup: slotsByFest.get(f.id) || [],
  }));

  const toursRaw = db.prepare(`
    SELECT t.*, a.stage_name as artist_name
    FROM tours t
    JOIN artists a ON a.id = t.artist_id
    WHERE t.career_id = ?
    ORDER BY t.id DESC
  `).all(careerId) as any[];

  const allShows = db.prepare('SELECT * FROM tour_shows WHERE career_id = ? ORDER BY show_year ASC, show_month ASC, id ASC').all(careerId) as any[];
  const showsByTour = new Map<number, any[]>();
  for (const sh of allShows) {
    const arr = showsByTour.get(sh.tour_id) || [];
    arr.push(sh);
    showsByTour.set(sh.tour_id, arr);
  }

  const tours = toursRaw.map((t) => ({
    ...t,
    countries: safeJsonParse<string[]>(t.countries_json, []),
    cities: safeJsonParse<string[]>(t.cities_json, []),
    shows: showsByTour.get(t.id) || [],
  }));

  const awardsRaw = db.prepare(`
    SELECT * FROM awards WHERE career_id = ? ORDER BY award_year DESC, id ASC
  `).all(careerId) as any[];
  const awards = awardsRaw.map((aw) => ({
    ...aw,
    nominees: safeJsonParse<any[]>(aw.nominees_json, []),
  }));

  const transactions = db.prepare(`
    SELECT * FROM transactions WHERE career_id = ? ORDER BY id DESC LIMIT 150
  `).all(careerId) as any[];

  const news = db.prepare(`
    SELECT * FROM news WHERE career_id = ? ORDER BY year DESC, month DESC, id DESC LIMIT 60
  `).all(careerId) as any[];

  const syncOffers = db.prepare(`
    SELECT so.*, t.title as track_title, a.stage_name as artist_name
    FROM sync_offers so
    JOIN tracks t ON t.id = so.track_id
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    WHERE so.career_id = ?
    ORDER BY CASE WHEN so.status = 'pending' THEN 0 ELSE 1 END, so.id DESC
    LIMIT 20
  `).all(careerId) as any[];

  const sublabels = db.prepare(`
    SELECT * FROM sublabels WHERE career_id = ? ORDER BY id DESC
  `).all(careerId) as any[];

  return {
    career,
    label,
    competitors,
    artists,
    contracts,
    releases,
    monthlyStats,
    rankings,
    rankingPeriods,
    campaigns,
    festivals,
    tours,
    awards,
    transactions,
    news,
    syncOffers,
    sublabels,
  };
}

// List all careers
apiRouter.get('/careers', (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*, l.name as label_name, l.logo_color, l.logo_style, l.country, l.city, l.balance, l.equity, l.reputation, l.prestige_tier
    FROM careers c
    JOIN labels l ON l.career_id = c.id
    ORDER BY c.updated_at DESC, c.id DESC
  `).all();
  res.json(rows);
});

// Create a new career & label
apiRouter.post('/careers', (req, res) => {
  const {
    careerName,
    labelName,
    logoStyle = 'vinyl',
    logoColor = '#7C3AED',
    country = 'Brasil',
    city = 'São Paulo',
    foundedYear = 2025,
    startingCapital = 500000,
    genres = ['Pop', 'Hip-Hop/Rap'],
  } = req.body;

  if (!labelName || String(labelName).trim().length < 2) {
    res.status(400).json({ error: 'Informe um nome válido para a gravadora.' });
    return;
  }

  const capital = Math.max(150000, Math.min(5000000, Number(startingCapital) || 500000));
  const year = Math.max(1980, Math.min(2035, Number(foundedYear) || 2025));

  db.exec('BEGIN TRANSACTION;');
  try {
    const careerRes = db.prepare(`
      INSERT INTO careers (name, current_year, current_month)
      VALUES (?, ?, 1)
    `).run(careerName || `${labelName} — CEO`, year);
    const careerId = Number(careerRes.lastInsertRowid);

    const labelRes = db.prepare(`
      INSERT INTO labels (
        career_id, name, logo_style, logo_color, country, city, founded_year,
        balance, equity, reputation, prestige_tier, genres_json,
        unlocked_territories_json, partnerships_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 20, 'Independente Emergente', ?, ?, '[]')
    `).run(
      careerId,
      String(labelName).trim(),
      logoStyle,
      logoColor,
      country,
      city,
      year,
      capital,
      capital,
      JSON.stringify(Array.isArray(genres) && genres.length > 0 ? genres : ['Pop']),
      JSON.stringify([`Mercado Nacional (${country})`])
    );
    const labelId = Number(labelRes.lastInsertRowid);

    seedCareerWorld(careerId, labelId, year, 1, String(labelName).trim(), capital, country);
    db.exec('COMMIT;');

    const state = getHydratedCareerState(careerId);
    res.status(201).json(state);
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message || 'Erro ao criar carreira.' });
  }
});

// Get full career state
apiRouter.get('/careers/:id/state', (req, res) => {
  const careerId = Number(req.params.id);
  const state = getHydratedCareerState(careerId);
  if (!state) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }
  res.json(state);
});

// Delete a career
apiRouter.delete('/careers/:id', (req, res) => {
  const careerId = Number(req.params.id);
  db.prepare('DELETE FROM careers WHERE id = ?').run(careerId);
  res.json({ ok: true });
});

// Register a custom/real artist
apiRouter.post('/careers/:id/artists', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    stageName,
    realName = '',
    nationality = 'Brasil',
    genres = ['Pop'],
    popularity = 40,
    talent = 78,
    potential = 88,
    photoUrl = '',
  } = req.body;

  if (!stageName || String(stageName).trim().length < 2) {
    res.status(400).json({ error: 'Nome artístico é obrigatório.' });
    return;
  }

  const pop = Math.max(10, Math.min(95, Number(popularity) || 40));
  const tal = Math.max(30, Math.min(99, Number(talent) || 75));
  const pot = Math.max(tal, Math.min(99, Number(potential) || 85));
  const marketVal = Math.round((pop * 4200) + (tal * 1500));

  const career = db.prepare('SELECT current_year, current_month FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }

  db.prepare(`
    INSERT INTO artists (
      career_id, stage_name, real_name, photo_url, nationality, genres_json,
      popularity_overall, popularity_national, popularity_international,
      talent, potential, reputation, fan_engagement, market_value,
      career_earnings, career_history_json, status, is_custom
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'free_agent', 1)
  `).run(
    careerId,
    String(stageName).trim(),
    String(realName).trim(),
    photoUrl,
    nationality,
    JSON.stringify(Array.isArray(genres) && genres.length > 0 ? genres : ['Pop']),
    pop,
    Math.min(99, pop + 8),
    Math.max(5, pop - 12),
    tal,
    pot,
    Math.round((pop + tal) / 2),
    Math.min(95, pop + 15),
    marketVal,
    JSON.stringify([{ year: career.current_year, month: career.current_month, event: 'Cadastrado no catálogo da indústria' }])
  );

  res.status(201).json(getHydratedCareerState(careerId));
});

// Sign contract with an artist
apiRouter.post('/careers/:id/contracts/sign', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    artistId,
    durationMonths = 12,
    signingBonus = 50000,
    monthlySalary = 3500,
    royaltySplitArtist = 0.25,
    projectsRequired = 2,
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(Number(artistId), careerId) as any;

  if (!career || !label || !artist) {
    res.status(404).json({ error: 'Registro não encontrado.' });
    return;
  }
  if (artist.status !== 'free_agent') {
    res.status(400).json({ error: 'Este artista já possui contrato ativo com outra gravadora.' });
    return;
  }

  const dur = Math.max(6, Math.min(60, Number(durationMonths)));
  const proj = Math.max(1, Number(projectsRequired));
  // Rule: Obligations must respect remaining duration (at most 1 project per 3 months)
  const maxFeasibleProjects = Math.max(1, Math.floor(dur / 3));
  if (proj > maxFeasibleProjects) {
    res.status(400).json({
      error: `Prazo incompatível: um contrato de ${dur} meses comporta no máximo ${maxFeasibleProjects} projeto(s) obrigatório(s).`,
    });
    return;
  }

  const bonus = Math.max(0, Number(signingBonus));
  const salary = Math.max(0, Number(monthlySalary));
  const split = Math.max(0.1, Math.min(0.75, Number(royaltySplitArtist)));

  // Negotiation acceptance check based on market value
  const offerScore = bonus + salary * dur * 0.4 + split * 250000 + label.reputation * 1800;
  const requiredScore = artist.market_value * 0.72;
  if (offerScore < requiredScore) {
    res.status(400).json({
      error: `${artist.stage_name} recusou a proposta. Aumente o bônus, salário ou participação nos lucros (valor de mercado: R$ ${artist.market_value.toLocaleString('pt-BR')}).`,
    });
    return;
  }

  if (label.balance < bonus) {
    res.status(400).json({ error: 'Saldo insuficiente para pagar o valor de contratação.' });
    return;
  }

  const end = addMonths(career.current_year, career.current_month, dur);

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO contracts (
        career_id, artist_id, label_id, duration_months, signing_bonus, monthly_salary,
        royalty_split_artist, projects_required, projects_completed,
        start_year, start_month, end_year, end_month, months_remaining, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'active')
    `).run(
      careerId, artist.id, label.id, dur, bonus, salary, split, proj,
      career.current_year, career.current_month, end.year, end.month, dur
    );

    const hist = safeJsonParse<any[]>(artist.career_history_json, []);
    hist.unshift({ year: career.current_year, month: career.current_month, event: `Assinou contrato de ${dur} meses com ${label.name}` });

    db.prepare(`
      UPDATE artists SET label_id = ?, competitor_label_id = NULL, status = 'signed_player', career_history_json = ?
      WHERE id = ?
    `).run(label.id, JSON.stringify(hist.slice(0, 20)), artist.id);

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(bonus, label.id);

    if (bonus > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Contratos', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Luvas de contratação — ${artist.stage_name}`, bonus, artist.id);
    }

    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id)
      VALUES (?, ?, ?, ?, ?, 'Contratos', 'positive', ?)
    `).run(
      careerId, career.current_year, career.current_month,
      `${label.name} anuncia contratação de ${artist.stage_name}`,
      `O acordo de ${dur} meses reforça o elenco da gravadora com previsão de ${proj} projeto(s).`,
      artist.id
    );

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Renew contract
apiRouter.post('/careers/:id/contracts/:contractId/renew', (req, res) => {
  const careerId = Number(req.params.id);
  const contractId = Number(req.params.contractId);
  const { additionalMonths = 12, renewalBonus = 40000, monthlySalary, royaltySplitArtist, projectsRequired = 1 } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const contract = db.prepare('SELECT * FROM contracts WHERE id = ? AND career_id = ?').get(contractId, careerId) as any;
  if (!career || !label || !contract) {
    res.status(404).json({ error: 'Contrato não encontrado.' });
    return;
  }

  const addDur = Math.max(6, Math.min(48, Number(additionalMonths)));
  const newTotalRem = contract.months_remaining + addDur;
  const proj = Math.max(1, Number(projectsRequired));
  if (proj > Math.floor(newTotalRem / 3)) {
    res.status(400).json({ error: `O tempo total restante (${newTotalRem} meses) não comporta ${proj} novos projetos.` });
    return;
  }

  const bonus = Math.max(0, Number(renewalBonus));
  if (label.balance < bonus) {
    res.status(400).json({ error: 'Saldo insuficiente para o bônus de renovação.' });
    return;
  }

  const newEnd = addMonths(career.current_year, career.current_month, newTotalRem);
  const salary = monthlySalary !== undefined ? Math.max(0, Number(monthlySalary)) : contract.monthly_salary;
  const split = royaltySplitArtist !== undefined ? Math.max(0.1, Math.min(0.75, Number(royaltySplitArtist))) : contract.royalty_split_artist;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE contracts
      SET duration_months = duration_months + ?,
          months_remaining = ?,
          monthly_salary = ?,
          royalty_split_artist = ?,
          projects_required = projects_required + ?,
          end_year = ?, end_month = ?,
          status = 'active', renewal_requested = 0
      WHERE id = ?
    `).run(addDur, newTotalRem, salary, split, proj, newEnd.year, newEnd.month, contract.id);

    if (bonus > 0) {
      db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(bonus, label.id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Contratos', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, 'Bônus de renovação contratual', bonus, contract.artist_id);
    }

    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Terminate contract early
apiRouter.post('/careers/:id/contracts/:contractId/terminate', (req, res) => {
  const careerId = Number(req.params.id);
  const contractId = Number(req.params.contractId);
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const contract = db.prepare('SELECT * FROM contracts WHERE id = ? AND career_id = ?').get(contractId, careerId) as any;

  if (!career || !label || !contract) {
    res.status(404).json({ error: 'Contrato não encontrado.' });
    return;
  }

  const penalty = Math.round(contract.monthly_salary * Math.min(6, contract.months_remaining) * 0.5);
  if (label.balance < penalty) {
    res.status(400).json({ error: `Saldo insuficiente para multa rescisória (R$ ${penalty.toLocaleString('pt-BR')}).` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE contracts SET status = ?, months_remaining = 0 WHERE id = ?').run('terminated', contract.id);
    db.prepare('UPDATE artists SET label_id = NULL, status = ? WHERE id = ?').run('free_agent', contract.artist_id);
    if (penalty > 0) {
      db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(penalty, label.id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Contratos', 'Rescisão contratual antecipada', ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, penalty, contract.artist_id);
    }
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create musical release (single, ep, album, deluxe, live, compilation)
apiRouter.post('/careers/:id/releases', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    title,
    type = 'single',
    mainArtistId,
    featuredArtists = [],
    coverUrl = '/src/assets/images/album_cover_neon_noir_1796931289841.jpg',
    genre = 'Pop',
    tracks = [],
    producers = ['Produção Interna'],
    releaseYear,
    releaseMonth,
    productionBudget = 25000,
    marketingBudget = 15000,
    distributor,
    initialStatus = 'production',
    launchStrategy = 'Campanha Tradicional',
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ? AND label_id = ?').get(Number(mainArtistId), careerId, label?.id) as any;

  if (!career || !label || !artist) {
    res.status(400).json({ error: 'Selecione um artista contratado pela sua gravadora.' });
    return;
  }
  if (!title || String(title).trim().length < 2) {
    res.status(400).json({ error: 'Informe o título do lançamento.' });
    return;
  }

  const prodBudget = Math.max(5000, Number(productionBudget));
  const mktBudget = Math.max(0, Number(marketingBudget));
  const totalCost = prodBudget + mktBudget;

  if (label.balance < totalCost) {
    res.status(400).json({ error: 'Saldo insuficiente para cobrir produção e marketing do projeto.' });
    return;
  }

  const trackList: Array<{ title: string; feat_artist_name?: string; is_single?: boolean }> =
    Array.isArray(tracks) && tracks.length > 0
      ? tracks
      : [{ title: String(title).trim(), is_single: true }];

  const relYear = Number(releaseYear) || career.current_year;
  const relMonth = Number(releaseMonth) || (career.current_month === 12 ? 1 : career.current_month + 1);
  const actualYear = (relYear < career.current_year || (relYear === career.current_year && relMonth < career.current_month))
    ? career.current_year
    : relYear;
  const actualMonth = (relYear === career.current_year && relMonth < career.current_month)
    ? career.current_month
    : relMonth;

  db.exec('BEGIN TRANSACTION;');
  try {
    const resRel = db.prepare(`
      INSERT INTO releases (
        career_id, title, type, main_artist_id, featured_artists_json, label_id, competitor_label_id,
        cover_url, genre, track_count, producers_json, release_year, release_month,
        production_budget, marketing_budget, distributor, status, launch_strategy, quality_score, hype_score
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      careerId,
      String(title).trim(),
      type,
      artist.id,
      JSON.stringify(featuredArtists),
      label.id,
      coverUrl,
      genre,
      trackList.length,
      JSON.stringify(producers),
      actualYear,
      actualMonth,
      prodBudget,
      mktBudget,
      distributor || label.active_distributor,
      initialStatus,
      launchStrategy,
      Math.min(95, Math.round(artist.talent * 0.72 + label.studio_level * 3)),
      Math.min(90, Math.round(artist.popularity_overall * 0.6 + Math.sqrt(mktBudget / 1000) * 2))
    );
    const releaseId = Number(resRel.lastInsertRowid);

    const insTrack = db.prepare(`
      INSERT INTO tracks (career_id, release_id, track_number, title, duration_sec, feat_artist_name, quality_score, popularity, is_single)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    trackList.forEach((tr, idx) => {
      insTrack.run(
        careerId,
        releaseId,
        idx + 1,
        tr.title || `Faixa ${idx + 1}`,
        175 + ((idx * 19) % 70),
        tr.feat_artist_name || '',
        Math.min(95, Math.round(artist.talent * 0.7 + (tr.is_single ? 5 : 0))),
        artist.popularity_overall,
        tr.is_single || idx === 0 ? 1 : 0
      );
    });

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(totalCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
      VALUES (?, ?, ?, ?, 'expense', 'Produção', ?, ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Produção musical — ${title}`, prodBudget, artist.id, releaseId);

    if (mktBudget > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
        VALUES (?, ?, ?, ?, 'expense', 'Marketing', ?, ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Verba inicial de lançamento — ${title}`, mktBudget, artist.id, releaseId);
    }

    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
      VALUES (?, ?, ?, ?, ?, 'Lançamentos', 'positive', ?, ?)
    `).run(
      careerId, career.current_year, career.current_month,
      `${artist.stage_name} anuncia projeto "${title}"`,
      `Previsto para ${String(actualMonth).padStart(2, '0')}/${actualYear} pela ${label.name}.`,
      artist.id, releaseId
    );

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Advance release stage (planning -> production -> promotion)
apiRouter.patch('/careers/:id/releases/:releaseId/status', (req, res) => {
  const careerId = Number(req.params.id);
  const releaseId = Number(req.params.releaseId);
  const { status } = req.body;
  const allowed = ['planning', 'production', 'promotion'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Status inválido.' });
    return;
  }
  db.prepare('UPDATE releases SET status = ? WHERE id = ? AND career_id = ?').run(status, releaseId, careerId);
  res.json(getHydratedCareerState(careerId));
});

// Promote an album track to a focused promotional single
apiRouter.post('/careers/:id/tracks/:trackId/promote-single', (req, res) => {
  const careerId = Number(req.params.id);
  const trackId = Number(req.params.trackId);
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const track = db.prepare(`
    SELECT t.*, r.label_id, r.main_artist_id FROM tracks t
    JOIN releases r ON r.id = t.release_id
    WHERE t.id = ? AND t.career_id = ?
  `).get(trackId, careerId) as any;

  if (!career || !label || !track || track.label_id !== label.id) {
    res.status(404).json({ error: 'Faixa não encontrada no catálogo da sua gravadora.' });
    return;
  }
  const promoCost = 18000;
  if (label.balance < promoCost) {
    res.status(400).json({ error: 'Saldo insuficiente (R$ 18.000) para promover faixa a single de trabalho.' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE tracks SET is_single = 1, popularity = MIN(100, popularity + 8) WHERE id = ?').run(track.id);
    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(promoCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
      VALUES (?, ?, ?, ?, 'expense', 'Marketing', ?, ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Promoção de Single — ${track.title}`, promoCost, track.main_artist_id, track.release_id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Launch marketing campaign
apiRouter.post('/careers/:id/campaigns', (req, res) => {
  const careerId = Number(req.params.id);
  const { artistId, releaseId = null, campaignType, title, budget = 25000, durationMonths = 2 } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }

  const cost = Math.max(5000, Number(budget));
  const dur = Math.max(1, Math.min(6, Number(durationMonths)));
  if (label.balance < cost) {
    res.status(400).json({ error: 'Saldo insuficiente para esta campanha.' });
    return;
  }

  const impact = Math.min(45, Math.round(Math.sqrt(cost / 1000) * 3.8 + (campaignType === 'Videoclipe' ? 8 : campaignType === 'Parceria Promocional' ? 6 : 3)));

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO marketing_campaigns (
        career_id, label_id, artist_id, release_id, campaign_type, title,
        budget, duration_months, months_remaining, impact_score, status, start_year, start_month
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(
      careerId, label.id, Number(artistId), releaseId ? Number(releaseId) : null,
      campaignType, title || `${campaignType} Estratégica`, cost, dur, dur, impact,
      career.current_year, career.current_month
    );

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(cost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
      VALUES (?, ?, ?, ?, 'expense', 'Marketing', ?, ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Campanha: ${title || campaignType}`, cost, Number(artistId), releaseId ? Number(releaseId) : null);

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create Festival
apiRouter.post('/careers/:id/festivals', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    name,
    location = 'São Paulo, Brasil',
    eventYear,
    eventMonth,
    durationDays = 2,
    capacity = 15000,
    stagesCount = 2,
    budget = 120000,
    ticketPrice = 160,
    sponsors = [],
    logoColor = '#7C3AED',
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Carreira não encontrada.' });
    return;
  }

  const festBudget = Math.max(30000, Number(budget));
  if (label.balance < festBudget) {
    res.status(400).json({ error: 'Saldo insuficiente para o orçamento inicial do festival.' });
    return;
  }

  const sponsorArr = Array.isArray(sponsors) ? sponsors : [];
  const sponsorRev = sponsorArr.reduce((sum: number, s: any) => sum + (Number(s.value) || 0), 0);

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO festivals (
        career_id, organizer_type, organizer_id, name, logo_color, location,
        event_year, event_month, duration_days, capacity, stages_count,
        budget, ticket_price, sponsors_json, sponsorship_revenue, status
      ) VALUES (?, 'player', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned')
    `).run(
      careerId, label.id, name || 'Pulse Music Festival', logoColor, location,
      Number(eventYear) || career.current_year,
      Number(eventMonth) || Math.min(12, career.current_month + 2),
      Math.max(1, Number(durationDays)),
      Math.max(1000, Number(capacity)),
      Math.max(1, Number(stagesCount)),
      festBudget,
      Math.max(30, Number(ticketPrice)),
      JSON.stringify(sponsorArr),
      sponsorRev
    );

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(festBudget, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'Festivais', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Produção inicial — ${name || 'Festival'}`, festBudget);

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Add artist to festival lineup
apiRouter.post('/careers/:id/festivals/:festivalId/lineup', (req, res) => {
  const careerId = Number(req.params.id);
  const festivalId = Number(req.params.festivalId);
  const { artistId, stageName = 'Palco Principal', dayNumber = 1, isHeadliner = false, performanceTime = '22:00' } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const fest = db.prepare('SELECT * FROM festivals WHERE id = ? AND career_id = ?').get(festivalId, careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ?').get(Number(artistId), careerId) as any;

  if (!career || !label || !fest || !artist) {
    res.status(404).json({ error: 'Festival ou artista não encontrado.' });
    return;
  }

  const isOwnArtist = artist.label_id === label.id;
  const fee = isOwnArtist ? Math.round(artist.market_value * 0.04) : Math.round(artist.market_value * 0.14);

  if (label.balance < fee) {
    res.status(400).json({ error: `Saldo insuficiente para cachê (R$ ${fee.toLocaleString('pt-BR')}).` });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    const slotCount = (db.prepare('SELECT COUNT(*) as cnt FROM festival_lineups WHERE festival_id = ?').get(festivalId) as any).cnt;
    db.prepare(`
      INSERT INTO festival_lineups (career_id, festival_id, artist_id, stage_name, day_number, slot_order, is_headliner, fee, performance_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(careerId, festivalId, artist.id, stageName, Math.max(1, Number(dayNumber)), slotCount + 1, isHeadliner ? 1 : 0, fee, performanceTime);

    db.prepare('UPDATE festivals SET artist_fees_total = artist_fees_total + ? WHERE id = ?').run(fee, festivalId);
    if (fee > 0) {
      db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(fee, label.id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
        VALUES (?, ?, ?, ?, 'expense', 'Cachês', ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Cachê ${artist.stage_name} — ${fest.name}`, fee, artist.id);
    }

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Remove slot from planned festival lineup
apiRouter.delete('/careers/:id/festivals/:festivalId/lineup/:slotId', (req, res) => {
  const careerId = Number(req.params.id);
  const festivalId = Number(req.params.festivalId);
  const slotId = Number(req.params.slotId);
  const slot = db.prepare('SELECT * FROM festival_lineups WHERE id = ? AND festival_id = ? AND career_id = ?').get(slotId, festivalId, careerId) as any;
  if (!slot) {
    res.status(404).json({ error: 'Atração não encontrada no line-up.' });
    return;
  }
  db.prepare('DELETE FROM festival_lineups WHERE id = ?').run(slotId);
  db.prepare('UPDATE festivals SET artist_fees_total = MAX(0, artist_fees_total - ?) WHERE id = ?').run(slot.fee, festivalId);
  res.json(getHydratedCareerState(careerId));
});

// Submit player artist to perform at a competitor-organized festival
apiRouter.post('/careers/:id/festivals/:festivalId/submit-artist', (req, res) => {
  const careerId = Number(req.params.id);
  const festivalId = Number(req.params.festivalId);
  const { artistId } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const fest = db.prepare("SELECT * FROM festivals WHERE id = ? AND career_id = ? AND organizer_type = 'competitor' AND status = 'planned'").get(festivalId, careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ? AND label_id = ?').get(Number(artistId), careerId, label?.id) as any;

  if (!career || !label || !fest || !artist) {
    res.status(400).json({ error: 'Festival concorrente ou artista próprio inválido.' });
    return;
  }

  const already = db.prepare('SELECT id FROM festival_lineups WHERE festival_id = ? AND artist_id = ?').get(festivalId, artist.id);
  if (already) {
    res.status(400).json({ error: `${artist.stage_name} já está confirmado neste festival.` });
    return;
  }

  const payoutFee = Math.round(artist.market_value * 0.09);
  const labelCut = Math.round(payoutFee * 0.4);
  const artistCut = payoutFee - labelCut;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO festival_lineups (career_id, festival_id, artist_id, stage_name, day_number, slot_order, is_headliner, fee, performance_time)
      VALUES (?, ?, ?, 'Palco Convidados', 2, 3, 0, ?, '20:30')
    `).run(careerId, festivalId, artist.id, payoutFee);
    db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(labelCut, label.id);
    db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, popularity_overall = MIN(100, popularity_overall + 2) WHERE id = ?')
      .run(artistCut, artist.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'income', 'Cachês de Festivais', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Participação de ${artist.stage_name} em ${fest.name}`, labelCut, artist.id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create Artist Tour
apiRouter.post('/careers/:id/tours', (req, res) => {
  const careerId = Number(req.params.id);
  const {
    artistId,
    name,
    countries = ['Brasil'],
    cities = ['São Paulo', 'Rio de Janeiro', 'Belo Horizonte', 'Curitiba'],
    startYear,
    startMonth,
    durationMonths = 2,
    venueCapacity = 4500,
    ticketPrice = 110,
    showStructure = 'Arena',
    budget = 65000,
  } = req.body;

  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const artist = db.prepare('SELECT * FROM artists WHERE id = ? AND career_id = ? AND label_id = ?').get(Number(artistId), careerId, label?.id) as any;

  if (!career || !label || !artist) {
    res.status(400).json({ error: 'Selecione um artista contratado pela gravadora.' });
    return;
  }

  const tourBudget = Math.max(15000, Number(budget));
  if (label.balance < tourBudget) {
    res.status(400).json({ error: 'Saldo insuficiente para custear a estrutura da turnê.' });
    return;
  }

  const cityList = Array.isArray(cities) && cities.length > 0 ? cities : ['São Paulo', 'Rio de Janeiro'];
  const countryList = Array.isArray(countries) && countries.length > 0 ? countries : ['Brasil'];
  const dur = Math.max(1, Math.min(12, Number(durationMonths)));
  const sYear = Number(startYear) || career.current_year;
  const sMonth = Number(startMonth) || (career.current_month === 12 ? 1 : career.current_month + 1);
  const cap = Math.max(500, Number(venueCapacity));
  const tPrice = Math.max(25, Number(ticketPrice));

  db.exec('BEGIN TRANSACTION;');
  try {
    const resTour = db.prepare(`
      INSERT INTO tours (
        career_id, artist_id, label_id, name, countries_json, cities_json,
        start_year, start_month, duration_months, total_shows, venue_capacity,
        ticket_price, show_structure, budget, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned')
    `).run(
      careerId, artist.id, label.id, name || `${artist.stage_name} World Tour`,
      JSON.stringify(countryList), JSON.stringify(cityList),
      sYear, sMonth, dur, cityList.length, cap, tPrice, showStructure, tourBudget
    );
    const tourId = Number(resTour.lastInsertRowid);

    const insShow = db.prepare(`
      INSERT INTO tour_shows (career_id, tour_id, city, country, venue_name, capacity, ticket_price, show_month, show_year)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    cityList.forEach((city: string, idx: number) => {
      const monthOffset = Math.floor((idx / cityList.length) * dur);
      const d = addMonths(sYear, sMonth, monthOffset);
      const country = countryList[idx % countryList.length];
      insShow.run(careerId, tourId, city, country, `Arena ${city}`, cap, tPrice, d.month, d.year);
    });

    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(tourBudget, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'expense', 'Turnês', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Estrutura e logística — ${name || artist.stage_name}`, tourBudget, artist.id);

    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Corporate expansion, international markets, distributor & partnerships
apiRouter.post('/careers/:id/expand', (req, res) => {
  const careerId = Number(req.params.id);
  const { action, target } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Gravadora não encontrada.' });
    return;
  }

  let cost = 0;
  let desc = '';

  db.exec('BEGIN TRANSACTION;');
  try {
    if (action === 'upgrade_studio') {
      cost = label.studio_level * 180000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para expandir o estúdio.');
      desc = `Expansão do Estúdio para Nível ${label.studio_level + 1}`;
      db.prepare('UPDATE labels SET balance = balance - ?, studio_level = studio_level + 1, monthly_fixed_cost = monthly_fixed_cost + 4500 WHERE id = ?')
        .run(cost, label.id);
    } else if (action === 'upgrade_marketing') {
      cost = label.marketing_dept_level * 140000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para ampliar o departamento de marketing.');
      desc = `Ampliação do Departamento de Marketing (Nível ${label.marketing_dept_level + 1})`;
      db.prepare('UPDATE labels SET balance = balance - ?, marketing_dept_level = marketing_dept_level + 1, monthly_fixed_cost = monthly_fixed_cost + 3500 WHERE id = ?')
        .run(cost, label.id);
    } else if (action === 'hire_staff') {
      cost = 45000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para contratar equipe.');
      desc = 'Contratação de equipe de A&R e Gestão (+3 profissionais)';
      db.prepare('UPDATE labels SET balance = balance - ?, staff_count = staff_count + 3, monthly_fixed_cost = monthly_fixed_cost + 6000 WHERE id = ?')
        .run(cost, label.id);
    } else if (action === 'unlock_territory') {
      const territories = safeJsonParse<string[]>(label.unlocked_territories_json, []);
      if (territories.includes(target)) throw new Error('Território já desbloqueado.');
      cost = 220000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para abrir filial internacional.');
      territories.push(target);
      desc = `Abertura de operação internacional: ${target}`;
      db.prepare('UPDATE labels SET balance = balance - ?, unlocked_territories_json = ?, international_reach = MIN(100, international_reach + 15) WHERE id = ?')
        .run(cost, JSON.stringify(territories), label.id);
    } else if (action === 'set_distributor') {
      const distroCosts: Record<string, number> = {
        'IndiStream Digital': 0,
        'Pulse Global Distro': 95000,
        'Aether Worldwide': 280000,
        'Sovereign Master Network': 650000,
      };
      cost = distroCosts[target] ?? 100000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para assinar com esta distribuidora.');
      desc = `Contrato de distribuição com ${target}`;
      db.prepare('UPDATE labels SET balance = balance - ?, active_distributor = ? WHERE id = ?')
        .run(cost, target, label.id);
    } else if (action === 'add_partnership') {
      const parts = safeJsonParse<string[]>(label.partnerships_json, []);
      if (parts.includes(target)) throw new Error('Parceria já ativa.');
      cost = 110000;
      if (label.balance < cost) throw new Error('Saldo insuficiente para firmar parceria estratégica.');
      parts.push(target);
      desc = `Parceria estratégica firmada: ${target}`;
      db.prepare('UPDATE labels SET balance = balance - ?, partnerships_json = ?, reputation = MIN(100, reputation + 3) WHERE id = ?')
        .run(cost, JSON.stringify(parts), label.id);
    } else {
      throw new Error('Ação de expansão desconhecida.');
    }

    if (cost > 0) {
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
        VALUES (?, ?, ?, ?, 'expense', 'Expansão & Distribuição', ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, desc, cost);
    }

    db.prepare(`
      INSERT INTO news (career_id, year, month, headline, summary, category, impact_type)
      VALUES (?, ?, ?, ?, ?, 'Expansão', 'positive')
    `).run(careerId, career.current_year, career.current_month, `${label.name}: ${desc}`, `A gravadora amplia sua presença estratégica na indústria.`, );

    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: err.message });
  }
});

// Configure certification criteria
apiRouter.post('/careers/:id/certification-config', (req, res) => {
  const careerId = Number(req.params.id);
  const { goldStreams, platinumStreams, diamondStreams } = req.body;
  const g = Math.max(1000000, Number(goldStreams) || 10000000);
  const p = Math.max(g * 2, Number(platinumStreams) || 25000000);
  const d = Math.max(p * 2, Number(diamondStreams) || 100000000);

  db.prepare(`
    UPDATE careers SET cert_gold_streams = ?, cert_platinum_streams = ?, cert_diamond_streams = ?
    WHERE id = ?
  `).run(g, p, d, careerId);

  res.json(getHydratedCareerState(careerId));
});

// Query historical rankings for any year & month
apiRouter.get('/careers/:id/rankings', (req, res) => {
  const careerId = Number(req.params.id);
  const year = Number(req.query.year);
  const month = Number(req.query.month);
  if (!year || !month) {
    res.status(400).json({ error: 'Informe ano e mês.' });
    return;
  }
  const rows = db.prepare(`
    SELECT * FROM rankings WHERE career_id = ? AND year = ? AND month = ?
    ORDER BY chart_name ASC, position ASC
  `).all(careerId, year, month);
  res.json(rows);
});

// Add extra show date to an active/planned tour
apiRouter.post('/careers/:id/tours/:tourId/add-show', (req, res) => {
  const careerId = Number(req.params.id);
  const tourId = Number(req.params.tourId);
  const { city, country } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const tour = db.prepare("SELECT * FROM tours WHERE id = ? AND career_id = ? AND status != 'completed'").get(tourId, careerId) as any;

  if (!career || !label || !tour) {
    res.status(400).json({ error: 'Turnê não encontrada ou já encerrada.' });
    return;
  }
  const extraCost = 14000;
  if (label.balance < extraCost) {
    res.status(400).json({ error: 'Saldo insuficiente (R$ 14.000) para adicionar data extra.' });
    return;
  }

  const end = addMonths(tour.start_year, tour.start_month, tour.duration_months);
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO tour_shows (career_id, tour_id, city, country, venue_name, capacity, ticket_price, show_month, show_year)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(careerId, tour.id, city || 'Porto Alegre', country || 'Brasil', `Arena ${city || 'Extra'}`, tour.venue_capacity, tour.ticket_price, end.month, end.year);

    const cities = safeJsonParse<string[]>(tour.cities_json, []);
    cities.push(city || 'Porto Alegre');
    db.prepare('UPDATE tours SET total_shows = total_shows + 1, duration_months = duration_months + 1, budget = budget + ?, cities_json = ? WHERE id = ?')
      .run(extraCost, JSON.stringify(cities), tour.id);
    db.prepare('UPDATE labels SET balance = balance - ? WHERE id = ?').run(extraCost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id)
      VALUES (?, ?, ?, ?, 'expense', 'Turnês', ?, ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Data extra (${city}) — ${tour.name}`, extraCost, tour.artist_id);
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Respond to Sync & Licensing offer
apiRouter.post('/careers/:id/sync/:offerId/respond', (req, res) => {
  const careerId = Number(req.params.id);
  const offerId = Number(req.params.offerId);
  const { accept } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  const offer = db.prepare(`
    SELECT so.*, t.title as track_title, r.main_artist_id, r.id as release_id
    FROM sync_offers so
    JOIN tracks t ON t.id = so.track_id
    JOIN releases r ON r.id = t.release_id
    WHERE so.id = ? AND so.career_id = ? AND so.status = 'pending'
  `).get(offerId, careerId) as any;

  if (!career || !label || !offer) {
    res.status(404).json({ error: 'Oferta de licenciamento não encontrada.' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    if (accept) {
      db.prepare("UPDATE sync_offers SET status = 'accepted' WHERE id = ?").run(offer.id);
      const labelCut = Math.round(offer.payout * 0.75);
      const artistCut = offer.payout - labelCut;
      db.prepare('UPDATE labels SET balance = balance + ? WHERE id = ?').run(labelCut, label.id);
      db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, popularity_overall = MIN(100, popularity_overall + ?) WHERE id = ?')
        .run(artistCut, offer.popularity_boost, offer.main_artist_id);
      db.prepare(`
        INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
        VALUES (?, ?, ?, ?, 'income', 'Licenciamento', ?, ?, ?, ?)
      `).run(careerId, label.id, career.current_year, career.current_month, `Sync ${offer.media_type} (${offer.client_name}) — ${offer.track_title}`, labelCut, offer.main_artist_id, offer.release_id);
      db.prepare(`
        INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
        VALUES (?, ?, ?, ?, ?, 'Licenciamento', 'positive', ?, ?)
      `).run(careerId, career.current_year, career.current_month, `"${offer.track_title}" entra em ${offer.media_type} da ${offer.client_name}`, `Acordo de licenciamento rendeu R$ ${offer.payout.toLocaleString('pt-BR')} e ampliou a exposição da faixa.`, offer.main_artist_id, offer.release_id);
    } else {
      db.prepare("UPDATE sync_offers SET status = 'declined' WHERE id = ?").run(offer.id);
    }
    db.exec('COMMIT;');
    res.json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Create specialized Sublabel (Imprint)
apiRouter.post('/careers/:id/sublabels', (req, res) => {
  const careerId = Number(req.params.id);
  const { name, focusGenre = 'Pop' } = req.body;
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!career || !label) {
    res.status(404).json({ error: 'Gravadora não encontrada.' });
    return;
  }
  if (!name || String(name).trim().length < 2) {
    res.status(400).json({ error: 'Informe um nome para o sub-selo.' });
    return;
  }
  const cost = 350000;
  if (label.balance < cost) {
    res.status(400).json({ error: 'Saldo insuficiente (R$ 350.000) para fundar um sub-selo.' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO sublabels (career_id, parent_label_id, name, focus_genre, investment, reputation_bonus, created_year, created_month)
      VALUES (?, ?, ?, ?, ?, 4, ?, ?)
    `).run(careerId, label.id, String(name).trim(), focusGenre, cost, career.current_year, career.current_month);
    db.prepare('UPDATE labels SET balance = balance - ?, reputation = MIN(100, reputation + 4) WHERE id = ?').run(cost, label.id);
    db.prepare(`
      INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount)
      VALUES (?, ?, ?, ?, 'expense', 'Expansão & Distribuição', ?, ?)
    `).run(careerId, label.id, career.current_year, career.current_month, `Fundação do sub-selo ${String(name).trim()} (${focusGenre})`, cost);
    db.exec('COMMIT;');
    res.status(201).json(getHydratedCareerState(careerId));
  } catch (err: any) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: err.message });
  }
});

// Advance one month
apiRouter.post('/careers/:id/advance-month', (req, res) => {
  const careerId = Number(req.params.id);
  try {
    const report = advanceCareerMonth(careerId);
    const state = getHydratedCareerState(careerId);
    res.json({ report, state });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Erro ao avançar mês.' });
  }
});
