import { db, addMonths, safeJsonParse } from './db.ts';
import type { MonthlyReport } from '../src/types.ts';

const DISTRIBUTOR_MULTIPLIERS: Record<string, { reachMult: number; revShare: number }> = {
  'IndiStream Digital': { reachMult: 1.0, revShare: 0.85 },
  'Pulse Global Distro': { reachMult: 1.18, revShare: 0.88 },
  'Aether Worldwide': { reachMult: 1.38, revShare: 0.91 },
  'Sovereign Master Network': { reachMult: 1.62, revShare: 0.94 },
};

const COVER_POOL = [
  '/src/assets/images/album_cover_neon_noir_1796931289841.jpg',
  '/src/assets/images/album_cover_urban_gold_1796931290614.jpg',
  '/src/assets/images/album_cover_rock_analog_1796931290646.jpg',
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getPrestigeTier(reputation: number, equity: number): string {
  if (reputation >= 85 && equity >= 15000000) return 'Potência Global (Major)';
  if (reputation >= 65 && equity >= 5000000) return 'Gravadora Consolidada';
  if (reputation >= 45 && equity >= 1500000) return 'Selo em Ascensão';
  if (reputation >= 30) return 'Gravadora Regional Forte';
  return 'Independente Emergente';
}

export function advanceCareerMonth(careerId: number): MonthlyReport {
  const career = db.prepare('SELECT * FROM careers WHERE id = ?').get(careerId) as any;
  if (!career) throw new Error('Carreira não encontrada.');

  const label = db.prepare('SELECT * FROM labels WHERE career_id = ?').get(careerId) as any;
  if (!label) throw new Error('Gravadora não encontrada.');

  const next = addMonths(career.current_year, career.current_month, 1);
  const year = next.year;
  const month = next.month;

  let monthRevenue = 0;
  let monthExpenses = 0;
  let totalMonthlyStreams = 0;
  let totalDigitalSales = 0;
  const releasesLaunched: string[] = [];
  const certificationsEarned: string[] = [];
  const festivalsCompleted: string[] = [];
  const highlights: string[] = [];
  let awardsHeld = false;

  const insertTx = db.prepare(`
    INSERT INTO transactions (career_id, label_id, year, month, type, category, description, amount, artist_id, release_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNews = db.prepare(`
    INSERT INTO news (career_id, year, month, headline, summary, category, impact_type, related_artist_id, related_release_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Update active marketing campaigns & apply boosts
    const activeCampaigns = db.prepare(`
      SELECT * FROM marketing_campaigns WHERE career_id = ? AND status = 'active'
    `).all(careerId) as any[];

    const mktBonusByArtist = new Map<number, number>();
    const mktBonusByRelease = new Map<number, number>();

    for (const c of activeCampaigns) {
      const bonus = 1 + (c.impact_score / 100) * (1 + label.marketing_dept_level * 0.12);
      mktBonusByArtist.set(c.artist_id, (mktBonusByArtist.get(c.artist_id) || 0) + bonus * 0.25);
      if (c.release_id) {
        mktBonusByRelease.set(c.release_id, (mktBonusByRelease.get(c.release_id) || 0) + bonus * 0.45);
        db.prepare('UPDATE releases SET hype_score = MIN(100, hype_score + ?) WHERE id = ?')
          .run(Math.round(c.impact_score * 0.15), c.release_id);
      }

      db.prepare(`
        UPDATE artists
        SET popularity_overall = MIN(100, popularity_overall + ?),
            fan_engagement = MIN(100, fan_engagement + ?)
        WHERE id = ?
      `).run(c.impact_score >= 25 ? 2 : 1, 2, c.artist_id);

      const rem = c.months_remaining - 1;
      db.prepare('UPDATE marketing_campaigns SET months_remaining = ?, status = ? WHERE id = ?')
        .run(Math.max(0, rem), rem <= 0 ? 'completed' : 'active', c.id);
    }

    // 2. Launch scheduled releases whose date arrived
    const pendingReleases = db.prepare(`
      SELECT r.*, a.stage_name, a.talent, a.popularity_overall
      FROM releases r
      JOIN artists a ON a.id = r.main_artist_id
      WHERE r.career_id = ? AND r.status != 'released'
        AND (r.release_year < ? OR (r.release_year = ? AND r.release_month <= ?))
    `).all(careerId, year, year, month) as any[];

    const sublabels = db.prepare('SELECT focus_genre FROM sublabels WHERE career_id = ?').all(careerId) as Array<{ focus_genre: string }>;
    const sublabelGenres = new Set(sublabels.map((s) => s.focus_genre.toLowerCase()));

    for (const rel of pendingReleases) {
      const studioBonus = label.studio_level * 3;
      const budgetFactor = Math.min(18, Math.round(Math.sqrt(rel.production_budget / 1000) * 1.6));
      const mktFactor = Math.min(20, Math.round(Math.sqrt(rel.marketing_budget / 1000) * 1.8));
      const feats = safeJsonParse<string[]>(rel.featured_artists_json, []);
      const featBonus = Math.min(8, feats.length * 4);
      const sublabelBonus = sublabelGenres.has((rel.genre || '').toLowerCase()) ? 6 : 0;
      const strategy = rel.launch_strategy || 'Campanha Tradicional';
      const stratHypeBonus = strategy === 'Surpresa (Shadow Drop)' ? 12 : strategy === 'Campanha Massiva Global' ? 9 : 4;
      const stratCritBonus = strategy === 'Single Prévia + Álbum' ? 5 : 0;

      const finalQuality = clamp(Math.round(rel.talent * 0.68 + studioBonus + budgetFactor + sublabelBonus + (Math.random() * 8 - 3)), 40, 99);
      const finalHype = clamp(Math.round(rel.popularity_overall * 0.55 + mktFactor + 16 + featBonus + stratHypeBonus + (mktBonusByRelease.get(rel.id) || 0) * 10), 25, 100);
      const criticScore = clamp(Math.round(finalQuality * 0.78 + studioBonus * 0.6 + stratCritBonus + (Math.random() * 14 - 5)), 38, 99);

      db.prepare(`
        UPDATE releases SET status = 'released', quality_score = ?, hype_score = ?, critic_score = ?
        WHERE id = ?
      `).run(finalQuality, finalHype, criticScore, rel.id);

      // Update tracks quality & initial hype
      const relTracks = db.prepare('SELECT * FROM tracks WHERE release_id = ?').all(rel.id) as any[];
      for (const tr of relTracks) {
        const tQual = clamp(finalQuality + (tr.is_single ? 4 : Math.round(Math.random() * 10 - 5)), 35, 99);
        db.prepare('UPDATE tracks SET quality_score = ?, popularity = ? WHERE id = ?')
          .run(tQual, clamp(Math.round(finalHype * (tr.is_single ? 0.9 : 0.72)), 15, 99), tr.id);
      }

      if (rel.label_id === label.id) {
        releasesLaunched.push(`${rel.stage_name} — ${rel.title}`);
        highlights.push(`Lançamento oficial: "${rel.title}" de ${rel.stage_name} chegou às plataformas.`);

        // Update active contract obligation
        const contract = db.prepare(`
          SELECT * FROM contracts
          WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')
          ORDER BY id DESC LIMIT 1
        `).get(careerId, rel.main_artist_id, label.id) as any;

        if (contract) {
          db.prepare('UPDATE contracts SET projects_completed = projects_completed + 1 WHERE id = ?').run(contract.id);
        }

        // Add artist history & popularity bump
        const art = db.prepare('SELECT career_history_json FROM artists WHERE id = ?').get(rel.main_artist_id) as any;
        const hist = safeJsonParse<any[]>(art?.career_history_json, []);
        hist.unshift({ year, month, event: `Lançou ${rel.type.toUpperCase()} "${rel.title}"` });
        db.prepare(`
          UPDATE artists
          SET popularity_overall = MIN(100, popularity_overall + 3),
              popularity_national = MIN(100, popularity_national + 4),
              career_history_json = ?
          WHERE id = ?
        `).run(JSON.stringify(hist.slice(0, 20)), rel.main_artist_id);
      }
    }

    // 3. Simulate streams, digital sales & royalties for ALL released projects
    const territories = safeJsonParse<string[]>(label.unlocked_territories_json, ['Mercado Nacional']);
    const territoryReachBoost = 1 + (territories.length - 1) * 0.14;
    const distInfo = DISTRIBUTOR_MULTIPLIERS[label.active_distributor] || DISTRIBUTOR_MULTIPLIERS['IndiStream Digital'];

    const releasedProjects = db.prepare(`
      SELECT r.*, a.popularity_overall, a.popularity_national, a.popularity_international,
             a.fan_engagement, a.stage_name, a.genres_json
      FROM releases r
      JOIN artists a ON a.id = r.main_artist_id
      WHERE r.career_id = ? AND r.status = 'released'
    `).all(careerId) as any[];

    for (const rel of releasedProjects) {
      const ageMonths = Math.max(0, (year * 12 + month) - (rel.release_year * 12 + rel.release_month));
      const decayFactor = ageMonths === 0 ? 1.45 : Math.max(0.14, Math.pow(0.84, ageMonths));
      const isPlayerRel = rel.label_id === label.id;
      const feats = safeJsonParse<string[]>(rel.featured_artists_json, []);
      const featBoost = 1 + Math.min(0.22, feats.length * 0.11);
      const sublabelBoost = isPlayerRel && sublabelGenres.has((rel.genre || '').toLowerCase()) ? 1.12 : 1.0;
      const stratGlobalBoost = rel.launch_strategy === 'Campanha Massiva Global' ? 1.15 : 1.0;
      const mktMult = (1 + (mktBonusByArtist.get(rel.main_artist_id) || 0) + (mktBonusByRelease.get(rel.id) || 0)) * featBoost * sublabelBoost * stratGlobalBoost;
      const reachMult = isPlayerRel ? distInfo.reachMult * territoryReachBoost * (1 + label.international_reach / 200) : 1.28;

      const tracks = db.prepare('SELECT * FROM tracks WHERE release_id = ? ORDER BY track_number ASC').all(rel.id) as any[];
      let relMonthlyStreams = 0;
      let relDigitalSales = 0;
      let relMonthlyRevenue = 0;

      for (const tr of tracks) {
        // Viral chance on fresh tracks
        const viralRoll = Math.random();
        const viralMult = ageMonths <= 3 && viralRoll > 0.94 ? 2.25 : 1.0;

        const basePower =
          (rel.popularity_overall * 18000) +
          (tr.quality_score * 11000) +
          (rel.fan_engagement * 9000) +
          (rel.hype_score * 14000);

        const singleBoost = tr.is_single ? 1.55 : 0.62;
        const randomVariance = 0.85 + Math.random() * 0.34;
        const trackStreams = Math.max(
          4500,
          Math.round((basePower / Math.max(1, tracks.length * 0.55)) * decayFactor * singleBoost * mktMult * reachMult * viralMult * randomVariance)
        );
        const trackSales = Math.round(trackStreams * (0.0022 + (tr.quality_score / 100) * 0.0025));
        const trackGrossRev = (trackStreams * 0.0038 + trackSales * 1.15) * (isPlayerRel ? distInfo.revShare : 0.9);

        db.prepare(`
          UPDATE tracks
          SET monthly_streams = ?,
              total_streams = total_streams + ?,
              digital_sales = digital_sales + ?,
              revenue = revenue + ?,
              popularity = MIN(100, MAX(10, ROUND(popularity * 0.85 + (? / 120000.0))))
          WHERE id = ?
        `).run(trackStreams, trackStreams, trackSales, Math.round(trackGrossRev), trackStreams, tr.id);

        relMonthlyStreams += trackStreams;
        relDigitalSales += trackSales;
        relMonthlyRevenue += trackGrossRev;

        if (viralMult > 1.5 && isPlayerRel) {
          insertNews.run(
            careerId, year, month,
            `"${tr.title}" de ${rel.stage_name} viraliza nas redes sociais`,
            `A faixa teve um salto expressivo de reprodução orgânica neste mês, impulsionando o catálogo da ${label.name}.`,
            'Viral', 'positive', rel.main_artist_id, rel.id
          );
          db.prepare('UPDATE artists SET popularity_overall = MIN(100, popularity_overall + 4), fan_engagement = MIN(100, fan_engagement + 5) WHERE id = ?')
            .run(rel.main_artist_id);
          highlights.push(`Viral: "${tr.title}" (${rel.stage_name}) disparou nos streams!`);
        }
      }

      const newTotalStreams = rel.total_streams + relMonthlyStreams;
      let newCert = rel.certification || 'Nenhuma';
      if (newTotalStreams >= career.cert_diamond_streams) newCert = 'Diamante';
      else if (newTotalStreams >= career.cert_platinum_streams * 2) newCert = 'Platina Dupla';
      else if (newTotalStreams >= career.cert_platinum_streams) newCert = 'Platina';
      else if (newTotalStreams >= career.cert_gold_streams) newCert = 'Ouro';

      if (newCert !== rel.certification && isPlayerRel) {
        certificationsEarned.push(`${rel.stage_name} — "${rel.title}" (${newCert})`);
        highlights.push(`Certificação de ${newCert}: "${rel.title}" de ${rel.stage_name}.`);
        insertNews.run(
          careerId, year, month,
          `"${rel.title}" recebe certificação ${newCert}`,
          `O projeto de ${rel.stage_name} ultrapassou a marca oficial de streams e conquistou disco de ${newCert}.`,
          'Certificações', 'positive', rel.main_artist_id, rel.id
        );
      }

      db.prepare(`
        UPDATE releases
        SET monthly_streams = ?,
            total_streams = total_streams + ?,
            digital_sales = digital_sales + ?,
            total_revenue = total_revenue + ?,
            certification = ?,
            hype_score = MAX(15, ROUND(hype_score * 0.88))
        WHERE id = ?
      `).run(relMonthlyStreams, relMonthlyStreams, relDigitalSales, Math.round(relMonthlyRevenue), newCert, rel.id);

      if (isPlayerRel) {
        const contract = db.prepare(`
          SELECT royalty_split_artist FROM contracts
          WHERE career_id = ? AND artist_id = ? AND label_id = ? AND status IN ('active', 'expiring')
          ORDER BY id DESC LIMIT 1
        `).get(careerId, rel.main_artist_id, label.id) as any;

        const artistSplit = contract ? contract.royalty_split_artist : 0.25;
        const artistShare = Math.round(relMonthlyRevenue * artistSplit);
        const labelShare = Math.round(relMonthlyRevenue - artistShare);

        monthRevenue += labelShare;
        totalMonthlyStreams += relMonthlyStreams;
        totalDigitalSales += relDigitalSales;

        db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, market_value = ROUND(market_value * 1.015) WHERE id = ?')
          .run(artistShare, rel.main_artist_id);

        if (labelShare > 0) {
          insertTx.run(
            careerId, label.id, year, month, 'income', 'Streams & Vendas',
            `Royalties líquidos (${rel.title} — ${rel.stage_name})`,
            labelShare, rel.main_artist_id, rel.id
          );
        }
      } else if (rel.competitor_label_id) {
        db.prepare('UPDATE competitor_labels SET budget = budget + ? WHERE id = ?')
          .run(Math.round(relMonthlyRevenue * 0.72), rel.competitor_label_id);
      }
    }

    // 4. Process player contracts (salaries, duration, expiration, renewal requests)
    const activeContracts = db.prepare(`
      SELECT c.*, a.stage_name, a.popularity_overall
      FROM contracts c
      JOIN artists a ON a.id = c.artist_id
      WHERE c.career_id = ? AND c.label_id = ? AND c.status IN ('active', 'expiring')
    `).all(careerId, label.id) as any[];

    for (const c of activeContracts) {
      if (c.monthly_salary > 0) {
        monthExpenses += c.monthly_salary;
        insertTx.run(
          careerId, label.id, year, month, 'expense', 'Salários de Artistas',
          `Salário mensal — ${c.stage_name}`,
          c.monthly_salary, c.artist_id, null
        );
        db.prepare('UPDATE artists SET career_earnings = career_earnings + ? WHERE id = ?')
          .run(c.monthly_salary, c.artist_id);
      }

      const nextRem = c.months_remaining - 1;
      if (nextRem <= 0) {
        db.prepare('UPDATE contracts SET months_remaining = 0, status = ? WHERE id = ?').run('completed', c.id);
        db.prepare('UPDATE artists SET label_id = NULL, status = ? WHERE id = ?').run('free_agent', c.artist_id);
        insertNews.run(
          careerId, year, month,
          `Contrato de ${c.stage_name} chega ao fim`,
          `${c.stage_name} encerrou seu vínculo contratual com a ${label.name} e agora está livre no mercado.`,
          'Contratos', 'neutral', c.artist_id, null
        );
        highlights.push(`Contrato encerrado: ${c.stage_name} tornou-se agente livre.`);
      } else {
        const nextStatus = nextRem <= 3 ? 'expiring' : 'active';
        let renewalReq = c.renewal_requested;
        if (nextRem <= 3 && !renewalReq && c.popularity_overall >= 45 && Math.random() > 0.4) {
          renewalReq = 1;
          insertNews.run(
            careerId, year, month,
            `${c.stage_name} solicita proposta de renovação`,
            `Com contrato na reta final (${nextRem} meses), a equipe de ${c.stage_name} aguarda negociação de renovação.`,
            'Contratos', 'neutral', c.artist_id, null
          );
        }
        db.prepare('UPDATE contracts SET months_remaining = ?, status = ?, renewal_requested = ? WHERE id = ?')
          .run(nextRem, nextStatus, renewalReq, c.id);
      }
    }

    // 5. Process scheduled Festivals for (year, month)
    const dueFestivals = db.prepare(`
      SELECT * FROM festivals
      WHERE career_id = ? AND status = 'planned'
        AND (event_year < ? OR (event_year = ? AND event_month <= ?))
    `).all(careerId, year, year, month) as any[];

    for (const fest of dueFestivals) {
      const lineup = db.prepare(`
        SELECT fl.*, a.popularity_overall, a.fan_engagement, a.stage_name
        FROM festival_lineups fl
        JOIN artists a ON a.id = fl.artist_id
        WHERE fl.festival_id = ?
      `).all(fest.id) as any[];

      const lineupPower = lineup.reduce((acc, slot) => acc + slot.popularity_overall * (slot.is_headliner ? 1.45 : 1.0), 0);
      const pricePenalty = clamp(1.25 - (fest.ticket_price / 380), 0.35, 1.15);
      const fillRate = clamp((0.35 + (lineupPower / 420) * 0.65) * pricePenalty, 0.25, 1.0);
      const ticketsSold = Math.round(fest.capacity * fillRate);
      const attendance = Math.round(ticketsSold * 0.96);
      const ticketRev = Math.round(ticketsSold * fest.ticket_price);
      const merchFoodRev = Math.round(attendance * 26);
      const totalRev = ticketRev + merchFoodRev + fest.sponsorship_revenue;
      const securityInfraCost = Math.round(fest.capacity * 16 + fest.stages_count * 14000 * fest.duration_days);
      const netProfit = Math.round(totalRev - securityInfraCost - fest.artist_fees_total - fest.budget);

      db.prepare(`
        UPDATE festivals
        SET tickets_sold = ?, attendance = ?, merch_food_revenue = ?,
            security_infra_cost = ?, total_revenue = ?, net_profit = ?, status = 'completed'
        WHERE id = ?
      `).run(ticketsSold, attendance, merchFoodRev, securityInfraCost, totalRev, netProfit, fest.id);

      // Boost popularity of lineup artists
      for (const slot of lineup) {
        db.prepare('UPDATE artists SET popularity_overall = MIN(100, popularity_overall + 2), fan_engagement = MIN(100, fan_engagement + 2) WHERE id = ?')
          .run(slot.artist_id);
      }

      if (fest.organizer_type === 'player') {
        const cashImpact = totalRev - securityInfraCost;
        if (cashImpact >= 0) {
          monthRevenue += cashImpact;
          insertTx.run(
            careerId, label.id, year, month, 'income', 'Festivais',
            `Bilheteria, patrocínio e consumo — ${fest.name}`,
            totalRev, null, null
          );
          insertTx.run(
            careerId, label.id, year, month, 'expense', 'Infraestrutura',
            `Segurança e estrutura — ${fest.name}`,
            securityInfraCost, null, null
          );
          monthExpenses += securityInfraCost;
          monthRevenue += securityInfraCost; // keep net consistent: monthRevenue has totalRev, monthExpenses has securityInfraCost
        }
        festivalsCompleted.push(`${fest.name} (${attendance.toLocaleString('pt-BR')} presentes)`);
        highlights.push(`Festival ${fest.name}: ${fillRate >= 0.92 ? 'ESGOTADO' : `${Math.round(fillRate * 100)}% lotação`} · Lucro líquido R$ ${netProfit.toLocaleString('pt-BR')}`);

        if (fillRate >= 0.92) {
          insertNews.run(
            careerId, year, month,
            `Festival "${fest.name}" esgota ingressos`,
            `Com ${attendance.toLocaleString('pt-BR')} espectadores, o evento organizado pela ${label.name} foi um marco comercial.`,
            'Festivais', 'positive', null, null
          );
          db.prepare('UPDATE labels SET reputation = MIN(100, reputation + 4) WHERE id = ?').run(label.id);
        }
      }
    }

    // 6. Process Active/Due Tours for (year, month)
    const activeTours = db.prepare(`
      SELECT t.*, a.stage_name, a.nationality, a.popularity_national, a.popularity_international, a.fan_engagement
      FROM tours t
      JOIN artists a ON a.id = t.artist_id
      WHERE t.career_id = ? AND t.status IN ('planned', 'active')
        AND (t.start_year < ? OR (t.start_year = ? AND t.start_month <= ?))
    `).all(careerId, year, year, month) as any[];

    for (const tour of activeTours) {
      const end = addMonths(tour.start_year, tour.start_month, tour.duration_months - 1);
      const showsThisMonth = db.prepare(`
        SELECT * FROM tour_shows WHERE tour_id = ? AND show_year = ? AND show_month = ?
      `).all(tour.id, year, month) as any[];

      let tourMonthRev = 0;
      let tourMonthTickets = 0;

      for (const show of showsThisMonth) {
        const isDomestic = show.country.toLowerCase() === tour.nationality.toLowerCase();
        const regionalPop = isDomestic ? tour.popularity_national : tour.popularity_international;
        const priceFactor = clamp(1.22 - (show.ticket_price / 320), 0.4, 1.15);
        const structureBonus = tour.show_structure === 'Megaprodução' ? 1.2 : tour.show_structure === 'Arena' ? 1.1 : 1.0;
        const fillRate = clamp(((regionalPop / 100) * 0.85 + 0.18) * priceFactor * structureBonus, 0.22, 1.0);

        const sold = Math.round(show.capacity * fillRate);
        const rev = Math.round(sold * show.ticket_price);
        db.prepare('UPDATE tour_shows SET tickets_sold = ?, revenue = ?, regional_multiplier = ? WHERE id = ?')
          .run(sold, rev, Number(fillRate.toFixed(2)), show.id);

        tourMonthTickets += sold;
        tourMonthRev += rev;

        // Regional popularity growth
        if (isDomestic) {
          db.prepare('UPDATE artists SET popularity_national = MIN(100, popularity_national + 1) WHERE id = ?').run(tour.artist_id);
        } else {
          db.prepare('UPDATE artists SET popularity_international = MIN(100, popularity_international + 2) WHERE id = ?').run(tour.artist_id);
        }
      }

      if (tourMonthRev > 0) {
        const labelCut = Math.round(tourMonthRev * 0.65);
        const artistCut = tourMonthRev - labelCut;
        monthRevenue += labelCut;
        insertTx.run(
          careerId, label.id, year, month, 'income', 'Turnês',
          `Bilheteria mensal — ${tour.name} (${tour.stage_name})`,
          labelCut, tour.artist_id, null
        );
        db.prepare('UPDATE artists SET career_earnings = career_earnings + ?, popularity_overall = MIN(100, popularity_overall + 1) WHERE id = ?')
          .run(artistCut, tour.artist_id);
      }

      const isEnded = year > end.year || (year === end.year && month >= end.month);
      const allShowsStats = db.prepare('SELECT COALESCE(SUM(tickets_sold),0) as t, COALESCE(SUM(revenue),0) as r FROM tour_shows WHERE tour_id = ?').get(tour.id) as any;
      const newNetProfit = Math.round(allShowsStats.r - tour.budget);

      db.prepare(`
        UPDATE tours
        SET tickets_sold = ?, gross_revenue = ?, net_profit = ?, status = ?
        WHERE id = ?
      `).run(allShowsStats.t, allShowsStats.r, newNetProfit, isEnded ? 'completed' : 'active', tour.id);

      if (isEnded) {
        highlights.push(`Turnê concluída: "${tour.name}" (${tour.stage_name}) faturou R$ ${allShowsStats.r.toLocaleString('pt-BR')}.`);
        if (newNetProfit < 0) {
          insertNews.run(
            careerId, year, month,
            `Turnê "${tour.name}" fecha abaixo das expectativas`,
            `Os custos operacionais superaram a bilheteria na rota de ${tour.stage_name}, exigindo ajustes de mercado.`,
            'Turnês', 'negative', tour.artist_id, null
          );
        }
      }
    }

    // 7. Label Fixed Monthly Overhead
    const fixedCost = label.monthly_fixed_cost || 12000;
    monthExpenses += fixedCost;
    insertTx.run(
      careerId, label.id, year, month, 'expense', 'Funcionários & Estrutura',
      `Folha operacional, estúdio nível ${label.studio_level} e equipe (${label.staff_count} pessoas)`,
      fixedCost, null, null
    );

    // 8. Simulate AI Competitor Labels independently
    simulateCompetitors(careerId, year, month, insertNews);

    // 8b. Generate Sync & Licensing Offers for player tracks & expire old offers
    generateSyncOffers(careerId, label.id, year, month);

    // 9. Update Label Balance, Equity & Reputation
    const newBalance = Math.round(label.balance + monthRevenue - monthExpenses);
    const playerRosterStats = db.prepare(`
      SELECT COUNT(*) as cnt, COALESCE(SUM(market_value), 0) as total_val
      FROM artists WHERE career_id = ? AND label_id = ?
    `).get(careerId, label.id) as any;

    const repDelta = totalMonthlyStreams > 2000000 ? 2 : totalMonthlyStreams > 300000 ? 1 : 0;
    const newRep = clamp(label.reputation + repDelta + (certificationsEarned.length > 0 ? 2 : 0), 5, 100);
    const newEquity = Math.round(
      newBalance +
      playerRosterStats.total_val * 0.45 +
      label.studio_level * 180000 +
      label.marketing_dept_level * 140000 +
      newRep * 12000
    );
    const tier = getPrestigeTier(newRep, newEquity);

    db.prepare(`
      UPDATE labels
      SET balance = ?, equity = ?, reputation = ?, prestige_tier = ?
      WHERE id = ?
    `).run(newBalance, newEquity, newRep, tier, label.id);

    // 10. Update all 6 Charts with prev_position, peak & months_on_chart tracking
    updateRankings(careerId, year, month);

    // 11. Annual Music Awards in December
    if (month === 12) {
      awardsHeld = runAnnualAwards(careerId, year, insertNews);
      if (awardsHeld) {
        highlights.push(`Cerimônia Anual do Music Empire Awards ${year} realizada!`);
      }
    }

    // 12. Record Monthly Stats snapshot
    const relCount = db.prepare('SELECT COUNT(*) as cnt FROM releases WHERE career_id = ? AND label_id = ? AND status = ?')
      .get(careerId, label.id, 'released') as any;

    db.prepare(`
      INSERT INTO monthly_stats (
        career_id, year, month, label_balance, label_equity, revenue, expenses, profit,
        total_streams, digital_sales, contracted_artists, releases_count, reputation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      careerId, year, month, newBalance, newEquity,
      Math.round(monthRevenue), Math.round(monthExpenses), Math.round(monthRevenue - monthExpenses),
      totalMonthlyStreams, totalDigitalSales, playerRosterStats.cnt, relCount.cnt, newRep
    );

    // 13. Advance Career clock
    db.prepare(`
      UPDATE careers SET current_year = ?, current_month = ?, updated_at = datetime('now') WHERE id = ?
    `).run(year, month, careerId);

    db.exec('COMMIT;');

    return {
      year,
      month,
      revenue: Math.round(monthRevenue),
      expenses: Math.round(monthExpenses),
      profit: Math.round(monthRevenue - monthExpenses),
      new_balance: newBalance,
      new_equity: newEquity,
      total_monthly_streams: totalMonthlyStreams,
      total_digital_sales: totalDigitalSales,
      releases_launched: releasesLaunched,
      certifications_earned: certificationsEarned,
      festivals_completed: festivalsCompleted,
      awards_held: awardsHeld,
      highlights,
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function simulateCompetitors(
  careerId: number,
  year: number,
  month: number,
  insertNews: any
): void {
  const competitors = db.prepare('SELECT * FROM competitor_labels WHERE career_id = ?').all(careerId) as any[];
  const freeAgents = db.prepare(`
    SELECT * FROM artists WHERE career_id = ? AND status = 'free_agent' ORDER BY popularity_overall DESC
  `).all(careerId) as any[];

  for (const comp of competitors) {
    // Competitor signs a free agent occasionally
    if (freeAgents.length > 0 && comp.budget > 600000 && Math.random() > 0.72) {
      const target = freeAgents.shift();
      if (target && comp.budget >= target.market_value) {
        db.prepare('UPDATE artists SET competitor_label_id = ?, status = ? WHERE id = ?')
          .run(comp.id, 'signed_competitor', target.id);
        db.prepare('UPDATE competitor_labels SET budget = budget - ? WHERE id = ?')
          .run(target.market_value, comp.id);
        insertNews.run(
          careerId, year, month,
          `${comp.name} contrata ${target.stage_name}`,
          `A gravadora concorrente superou investidas do mercado e fechou acordo exclusivo com ${target.stage_name}.`,
          'Concorrência', 'neutral', target.id, null
        );
      }
    }

    // Competitor launches a new single/album occasionally
    if (Math.random() > 0.58) {
      const roster = db.prepare('SELECT * FROM artists WHERE career_id = ? AND competitor_label_id = ?').all(careerId, comp.id) as any[];
      if (roster.length > 0) {
        const star = roster[Math.floor(Math.random() * roster.length)];
        const genres = safeJsonParse<string[]>(star.genres_json, ['Pop']);
        const isAlbum = month % 4 === 0 && Math.random() > 0.5;
        const type = isAlbum ? 'album' : 'single';
        const trackCount = isAlbum ? 9 : 1;
        const suffixes = ['Echoes', 'Pulse', 'Mirage', 'Nocturne', 'Horizonte', 'Fênix', 'Prism', 'Veludo', 'Aurora', 'Gravity'];
        const title = `${suffixes[(year + month + star.id) % suffixes.length]} ${star.stage_name.split(' ')[0]}`;
        const cover = COVER_POOL[(star.id + month) % COVER_POOL.length];
        const quality = clamp(Math.round(star.talent * 0.85 + Math.random() * 12), 55, 97);
        const hype = clamp(Math.round(star.popularity_overall * 0.85 + 12), 45, 98);

        const res = db.prepare(`
          INSERT INTO releases (
            career_id, title, type, main_artist_id, featured_artists_json, label_id, competitor_label_id,
            cover_url, genre, track_count, producers_json, release_year, release_month,
            production_budget, marketing_budget, distributor, status, quality_score, hype_score,
            total_streams, monthly_streams, digital_sales, total_revenue, certification
          ) VALUES (?, ?, ?, ?, '[]', NULL, ?, ?, ?, ?, '["Executive Studio"]', ?, ?, 95000, 140000, 'GlobalStream Pro', 'released', ?, ?, 0, 0, 0, 0, 'Nenhuma')
        `).run(careerId, title, type, star.id, comp.id, cover, genres[0] || 'Pop', trackCount, year, month, quality, hype);

        const relId = Number(res.lastInsertRowid);
        const insTrack = db.prepare(`
          INSERT INTO tracks (career_id, release_id, track_number, title, duration_sec, feat_artist_name, quality_score, popularity, monthly_streams, total_streams, digital_sales, revenue, is_single)
          VALUES (?, ?, ?, ?, ?, '', ?, ?, 0, 0, 0, 0, ?)
        `);
        for (let t = 1; t <= trackCount; t++) {
          insTrack.run(careerId, relId, t, trackCount === 1 ? title : `${title} — Pt. ${t}`, 195 + t * 8, quality, hype, t === 1 ? 1 : 0);
        }

        insertNews.run(
          careerId, year, month,
          `${star.stage_name} lança ${isAlbum ? 'novo álbum' : 'novo single'} "${title}" pela ${comp.name}`,
          `O lançamento promete agitar as principais paradas globais neste mês.`,
          'Lançamentos', 'neutral', star.id, relId
        );
      }
    }

    // Competitor occasionally organizes a rival festival 2 months ahead
    const plannedRivalFests = (db.prepare(`
      SELECT COUNT(*) as cnt FROM festivals WHERE career_id = ? AND organizer_type = 'competitor' AND status = 'planned'
    `).get(careerId) as any).cnt;
    if (plannedRivalFests < 2 && Math.random() > 0.8) {
      const roster = db.prepare('SELECT * FROM artists WHERE career_id = ? AND competitor_label_id = ? ORDER BY popularity_overall DESC LIMIT 2').all(careerId, comp.id) as any[];
      if (roster.length > 0) {
        const festDate = addMonths(year, month, 2);
        const festNames = ['Global Sound Summit', 'Metro Wave Festival', 'Nocturne Live', 'Summer Pulse Arena'];
        const fName = `${festNames[(comp.id + month) % festNames.length]} ${festDate.year}`;
        const fRes = db.prepare(`
          INSERT INTO festivals (
            career_id, organizer_type, organizer_id, name, logo_color, location,
            event_year, event_month, duration_days, capacity, stages_count,
            budget, ticket_price, sponsorship_revenue, status
          ) VALUES (?, 'competitor', ?, ?, ?, ?, ?, ?, 2, 22000, 2, 240000, 190, 90000, 'planned')
        `).run(careerId, comp.id, fName, comp.color, `${comp.city}, ${comp.country}`, festDate.year, festDate.month);
        const fId = Number(fRes.lastInsertRowid);
        roster.forEach((art, idx) => {
          db.prepare(`
            INSERT INTO festival_lineups (career_id, festival_id, artist_id, stage_name, day_number, slot_order, is_headliner, fee, performance_time)
            VALUES (?, ?, ?, 'Palco Principal', 1, ?, ?, 45000, '22:30')
          `).run(careerId, fId, art.id, idx + 1, idx === 0 ? 1 : 0);
        });
        insertNews.run(
          careerId, year, month,
          `${comp.name} anuncia o festival "${fName}"`,
          `Evento marcado para ${String(festDate.month).padStart(2, '0')}/${festDate.year} em ${comp.city}, com vagas abertas para convidados.`,
          'Festivais', 'neutral', null, null
        );
      }
    }
  }
}

function generateSyncOffers(careerId: number, labelId: number, year: number, month: number): void {
  // Expire outdated pending offers
  db.prepare(`
    UPDATE sync_offers SET status = 'declined'
    WHERE career_id = ? AND status = 'pending'
      AND (expires_year < ? OR (expires_year = ? AND expires_month < ?))
  `).run(careerId, year, year, month);

  const pendingCount = (db.prepare(`
    SELECT COUNT(*) as cnt FROM sync_offers WHERE career_id = ? AND status = 'pending'
  `).get(careerId) as any).cnt;
  if (pendingCount >= 3) return;

  const playerTracks = db.prepare(`
    SELECT t.id, t.title, t.quality_score, t.total_streams, a.popularity_overall
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    WHERE t.career_id = ? AND r.label_id = ? AND r.status = 'released'
    ORDER BY t.monthly_streams DESC LIMIT 6
  `).all(careerId, labelId) as any[];

  if (playerTracks.length === 0 || Math.random() < 0.35) return;

  const track = playerTracks[Math.floor(Math.random() * playerTracks.length)];
  const clients = [
    { client: 'Lumina Pictures', media: 'Trilha de Cinema' },
    { client: 'StreamFlix Originals', media: 'Série Internacional' },
    { client: 'Apex Interactive', media: 'Videogame AAA' },
    { client: 'Veloce Motors', media: 'Campanha Publicitária Global' },
  ];
  const chosen = clients[Math.floor(Math.random() * clients.length)];
  const payout = Math.round((25000 + track.quality_score * 650 + track.popularity_overall * 900) * (0.9 + Math.random() * 0.4));
  const exp = addMonths(year, month, 2);

  db.prepare(`
    INSERT INTO sync_offers (career_id, track_id, client_name, media_type, payout, popularity_boost, expires_year, expires_month, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(careerId, track.id, chosen.client, chosen.media, payout, 3, exp.year, exp.month);
}

function updateRankings(careerId: number, year: number, month: number): void {
  const prev = addMonths(year, month, -1);
  const prevRows = db.prepare(`
    SELECT chart_name, entity_type, entity_id, position, peak_position, months_on_chart FROM rankings
    WHERE career_id = ? AND year = ? AND month = ?
  `).all(careerId, prev.year, prev.month) as Array<{
    chart_name: string; entity_type: string; entity_id: number; position: number;
    peak_position: number | null; months_on_chart: number | null;
  }>;

  const prevMap = new Map<string, { pos: number; peak: number; months: number }>();
  for (const r of prevRows) {
    prevMap.set(`${r.chart_name}:${r.entity_type}:${r.entity_id}`, {
      pos: r.position,
      peak: r.peak_position ?? r.position,
      months: r.months_on_chart ?? 1,
    });
  }

  db.prepare('DELETE FROM rankings WHERE career_id = ? AND year = ? AND month = ?').run(careerId, year, month);

  const insertRank = db.prepare(`
    INSERT INTO rankings (
      career_id, chart_name, year, month, position, prev_position, peak_position, months_on_chart,
      entity_type, entity_id, entity_name, artist_name, label_name, score, streams_or_sales
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const saveEntry = (
    chart: string,
    pos: number,
    entityType: 'track' | 'release' | 'artist',
    entityId: number,
    entityName: string,
    artistName: string,
    labelName: string,
    score: number,
    metric: number
  ) => {
    const p = prevMap.get(`${chart}:${entityType}:${entityId}`);
    const prevPos = p ? p.pos : null;
    const peakPos = p ? Math.min(p.peak, pos) : pos;
    const monthsOn = p ? p.months + 1 : 1;
    insertRank.run(careerId, chart, year, month, pos, prevPos, peakPos, monthsOn, entityType, entityId, entityName, artistName, labelName, score, metric);
  };

  const tracks = db.prepare(`
    SELECT t.id, t.title, t.monthly_streams, a.stage_name as artist_name, a.nationality,
           COALESCE(l.name, c.name, 'Independente') as label_name
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE t.career_id = ? AND r.status = 'released'
    ORDER BY t.monthly_streams DESC
  `).all(careerId) as any[];

  tracks.slice(0, 25).forEach((t, i) => {
    saveEntry('Billboard Hot 100', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, t.monthly_streams, t.monthly_streams);
    saveEntry('Spotify Global', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, t.monthly_streams, t.monthly_streams);
  });

  const labelRow = db.prepare('SELECT country FROM labels WHERE career_id = ?').get(careerId) as any;
  const homeCountry = (labelRow?.country || 'Brasil').toLowerCase();

  const brTracks = [...tracks].sort((a, b) => {
    const aBr = a.nationality === 'Brasil' ? 2.4 : 1;
    const bBr = b.nationality === 'Brasil' ? 2.4 : 1;
    return (b.monthly_streams * bBr) - (a.monthly_streams * aBr);
  });
  brTracks.slice(0, 25).forEach((t, i) => {
    const score = Math.round(t.monthly_streams * (t.nationality === 'Brasil' ? 1.7 : 0.72));
    saveEntry('Spotify Brasil', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, score, score);
  });

  const natTracks = [...tracks].sort((a, b) => {
    const aH = a.nationality.toLowerCase() === homeCountry ? 2.3 : 1;
    const bH = b.nationality.toLowerCase() === homeCountry ? 2.3 : 1;
    return (b.monthly_streams * bH) - (a.monthly_streams * aH);
  });
  natTracks.slice(0, 25).forEach((t, i) => {
    const score = Math.round(t.monthly_streams * (t.nationality.toLowerCase() === homeCountry ? 1.65 : 0.75));
    saveEntry('Ranking Nacional', i + 1, 'track', t.id, t.title, t.artist_name, t.label_name, score, score);
  });

  const albums = db.prepare(`
    SELECT r.id, r.title, r.monthly_streams, r.digital_sales,
           a.stage_name as artist_name, COALESCE(l.name, c.name, 'Independente') as label_name
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ? AND r.status = 'released' AND r.type != 'single'
    ORDER BY (r.monthly_streams + r.digital_sales * 150) DESC
  `).all(careerId) as any[];

  albums.slice(0, 25).forEach((r, i) => {
    const score = r.monthly_streams + r.digital_sales * 150;
    saveEntry('Billboard 200', i + 1, 'release', r.id, r.title, r.artist_name, r.label_name, score, r.monthly_streams);
  });

  const topArtists = db.prepare(`
    SELECT a.id, a.stage_name, a.popularity_overall, a.fan_engagement,
           COALESCE(l.name, c.name, 'Independente') as label_name
    FROM artists a
    LEFT JOIN labels l ON l.id = a.label_id
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
    ORDER BY (a.popularity_overall * 1000 + a.fan_engagement * 500) DESC
    LIMIT 25
  `).all(careerId) as any[];

  topArtists.forEach((a, i) => {
    const score = a.popularity_overall * 1000 + a.fan_engagement * 500;
    saveEntry('Top Artistas', i + 1, 'artist', a.id, a.stage_name, a.stage_name, a.label_name, score, a.popularity_overall);
  });
}

function runAnnualAwards(careerId: number, year: number, insertNews: any): boolean {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM awards WHERE career_id = ? AND award_year = ?').get(careerId, year) as any;
  if (existing.cnt > 0) return false;

  const insertAward = db.prepare(`
    INSERT INTO awards (career_id, award_year, ceremony_name, category, winner_entity_id, winner_name, artist_name, label_name, nominees_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const albums = db.prepare(`
    SELECT r.id, r.title, r.genre, r.total_streams, r.quality_score, a.stage_name as artist_name,
           COALESCE(l.name, c.name, 'Independente') as label_name,
           (r.total_streams / 100000.0 + r.quality_score * 2.2) as score
    FROM releases r
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE r.career_id = ? AND r.status = 'released' AND r.type != 'single'
    ORDER BY score DESC
  `).all(careerId) as any[];

  const tracks = db.prepare(`
    SELECT t.id, t.title, t.total_streams, t.quality_score, a.stage_name as artist_name,
           COALESCE(l.name, c.name, 'Independente') as label_name,
           (t.total_streams / 80000.0 + t.quality_score * 2.0) as score
    FROM tracks t
    JOIN releases r ON r.id = t.release_id
    JOIN artists a ON a.id = r.main_artist_id
    LEFT JOIN labels l ON l.id = r.label_id
    LEFT JOIN competitor_labels c ON c.id = r.competitor_label_id
    WHERE t.career_id = ? AND r.status = 'released'
    ORDER BY score DESC
  `).all(careerId) as any[];

  const artists = db.prepare(`
    SELECT a.id, a.stage_name, a.popularity_overall, a.reputation, a.potential,
           COALESCE(l.name, c.name, 'Independente') as label_name,
           (a.popularity_overall * 2 + a.reputation + a.fan_engagement) as score
    FROM artists a
    LEFT JOIN labels l ON l.id = a.label_id
    LEFT JOIN competitor_labels c ON c.id = a.competitor_label_id
    WHERE a.career_id = ?
    ORDER BY score DESC
  `).all(careerId) as any[];

  const pickCategory = (cat: string, pool: any[], nameKey: string, artistKey: string) => {
    if (pool.length === 0) return;
    const winner = pool[0];
    const nominees = pool.slice(0, 4).map((p) => ({
      name: p[nameKey],
      artist_name: p[artistKey],
      label_name: p.label_name,
      score: Math.round(p.score),
    }));
    insertAward.run(careerId, year, 'Music Empire Awards', cat, winner.id, winner[nameKey], winner[artistKey], winner.label_name, JSON.stringify(nominees));

    // Apply real prestige & popularity boost to winner
    const art = db.prepare('SELECT id, career_history_json, label_id FROM artists WHERE career_id = ? AND stage_name = ?').get(careerId, winner[artistKey]) as any;
    if (art) {
      const hist = safeJsonParse<any[]>(art.career_history_json, []);
      hist.unshift({ year, month: 12, event: `Venceu "${cat}" no Music Empire Awards ${year}` });
      db.prepare(`
        UPDATE artists
        SET popularity_overall = MIN(100, popularity_overall + 3),
            reputation = MIN(100, reputation + 4),
            market_value = ROUND(market_value * 1.08),
            career_history_json = ?
        WHERE id = ?
      `).run(JSON.stringify(hist.slice(0, 20)), art.id);
      if (art.label_id) {
        db.prepare('UPDATE labels SET reputation = MIN(100, reputation + 3) WHERE id = ?').run(art.label_id);
      }
    }
  };

  pickCategory('Álbum do Ano', albums, 'title', 'artist_name');
  pickCategory('Música do Ano', tracks, 'title', 'artist_name');
  pickCategory('Artista do Ano', artists, 'stage_name', 'stage_name');

  const newArtists = artists.filter((a) => a.potential >= 85 && a.popularity_overall <= 78);
  pickCategory('Revelação do Ano', newArtists.length > 0 ? newArtists : artists.slice(2), 'stage_name', 'stage_name');

  const popAlbums = albums.filter((a) => a.genre.toLowerCase().includes('pop'));
  pickCategory('Melhor Álbum Pop', popAlbums.length > 0 ? popAlbums : albums, 'title', 'artist_name');

  const rockAlbums = albums.filter((a) => a.genre.toLowerCase().includes('rock') || a.genre.toLowerCase().includes('indie'));
  pickCategory('Melhor Álbum Rock', rockAlbums.length > 0 ? rockAlbums : albums, 'title', 'artist_name');

  const rapAlbums = albums.filter((a) => a.genre.toLowerCase().includes('rap') || a.genre.toLowerCase().includes('hip-hop') || a.genre.toLowerCase().includes('funk'));
  pickCategory('Melhor Álbum Rap', rapAlbums.length > 0 ? rapAlbums : albums, 'title', 'artist_name');

  const collabs = tracks.filter((t) => t.title.includes('feat') || t.is_single);
  pickCategory('Melhor Colaboração', collabs.length > 0 ? collabs : tracks, 'title', 'artist_name');

  const tours = db.prepare(`
    SELECT t.id, t.name, t.gross_revenue as score, a.stage_name as artist_name, l.name as label_name
    FROM tours t
    JOIN artists a ON a.id = t.artist_id
    JOIN labels l ON l.id = t.label_id
    WHERE t.career_id = ?
    ORDER BY t.gross_revenue DESC
  `).all(careerId) as any[];
  if (tours.length > 0) {
    pickCategory('Melhor Turnê', tours, 'name', 'artist_name');
  } else {
    pickCategory('Melhor Turnê', artists, 'stage_name', 'stage_name');
  }

  if (artists[0]) {
    insertNews.run(
      careerId, year, 12,
      `${artists[0].stage_name} brilha no Music Empire Awards ${year}`,
      `A cerimônia anual consagrou os maiores destaques comerciais e críticos da indústria fonográfica.`,
      'Premiações', 'positive', artists[0].id, null
    );
  }
  return true;
}
