import type { CareerDifficulty, DepartmentName, EmployeeCandidate } from '../src/types.ts';

export const DIFFICULTY_MODIFIERS: Record<
  CareerDifficulty,
  {
    label: string;
    streamMult: number;
    expenseMult: number;
    competitorAggression: number;
    viralChanceMult: number;
    crisisChanceMult: number;
  }
> = {
  easy: {
    label: 'Fácil',
    streamMult: 1.22,
    expenseMult: 0.85,
    competitorAggression: 0.72,
    viralChanceMult: 1.25,
    crisisChanceMult: 0.65,
  },
  normal: {
    label: 'Normal',
    streamMult: 1.0,
    expenseMult: 1.0,
    competitorAggression: 1.0,
    viralChanceMult: 1.0,
    crisisChanceMult: 1.0,
  },
  hard: {
    label: 'Difícil',
    streamMult: 0.84,
    expenseMult: 1.2,
    competitorAggression: 1.32,
    viralChanceMult: 0.82,
    crisisChanceMult: 1.35,
  },
};

export const EMPLOYEE_CANDIDATE_POOL: EmployeeCandidate[] = [
  {
    key: 'ar_1',
    name: 'Marina Vasconcelos',
    role: 'Diretora de A&R',
    department: 'A&R',
    experience: 8,
    skill_level: 84,
    efficiency: 1.34,
    monthly_salary: 8500,
    hiring_fee: 19000,
    history: ['Ex-Head de A&R em selo independente de São Paulo', 'Descobriu 4 artistas Top 20 nacional'],
  },
  {
    key: 'ar_2',
    name: 'Lucas Montenegro',
    role: 'Olheiro de Talentos',
    department: 'A&R',
    experience: 4,
    skill_level: 68,
    efficiency: 1.18,
    monthly_salary: 3800,
    hiring_fee: 8500,
    history: ['Especialista em cena urbana, trap e funk', 'Curador de festivais universitários'],
  },
  {
    key: 'mkt_1',
    name: 'Camila Andrade',
    role: 'Estrategista de Marketing Digital',
    department: 'Marketing',
    experience: 7,
    skill_level: 86,
    efficiency: 1.38,
    monthly_salary: 9000,
    hiring_fee: 21000,
    history: ['Liderou campanhas globais de lançamento pop', 'Especialista em algoritmos de streaming e vídeo curto'],
  },
  {
    key: 'mkt_2',
    name: 'Rafael Telles',
    role: 'Coordenador de Rádio & Playlists',
    department: 'Marketing',
    experience: 5,
    skill_level: 74,
    efficiency: 1.22,
    monthly_salary: 4800,
    hiring_fee: 10500,
    history: ['Relacionamento direto com programadores de rádio FM', 'Gestor de pitching editorial'],
  },
  {
    key: 'prod_1',
    name: 'Henrique Bastos',
    role: 'Produtor Executivo Sênior',
    department: 'Produção Musical',
    experience: 11,
    skill_level: 90,
    efficiency: 1.44,
    monthly_salary: 11500,
    hiring_fee: 26000,
    history: ['Engenheiro de mixagem premiado em 3 álbuns de Platina', 'Produção analógica e Dolby Atmos'],
  },
  {
    key: 'prod_2',
    name: 'Beatriz Salgado',
    role: 'Compositora & Engenheira de Áudio',
    department: 'Produção Musical',
    experience: 5,
    skill_level: 76,
    efficiency: 1.24,
    monthly_salary: 5200,
    hiring_fee: 11500,
    history: ['Coautora de sucessos R&B e Pop contemporâneo', 'Especialista em arranjos vocais'],
  },
  {
    key: 'pr_1',
    name: 'Juliana Ferraz',
    role: 'Diretora de Relações Públicas',
    department: 'Relações Públicas',
    experience: 9,
    skill_level: 85,
    efficiency: 1.36,
    monthly_salary: 8200,
    hiring_fee: 18000,
    history: ['Gestão de crises e imagem para grandes turnês', 'Forte trânsito na imprensa musical internacional'],
  },
  {
    key: 'pr_2',
    name: 'Thiago Nogueira',
    role: 'Assessor de Imprensa & Mídia',
    department: 'Relações Públicas',
    experience: 4,
    skill_level: 70,
    efficiency: 1.19,
    monthly_salary: 4100,
    hiring_fee: 9000,
    history: ['Produtor de pautas em podcasts, TV e entrevistas exclusivas'],
  },
  {
    key: 'fin_1',
    name: 'Eduardo Alencar',
    role: 'CFO / Diretor Financeiro',
    department: 'Financeiro',
    experience: 10,
    skill_level: 88,
    efficiency: 1.4,
    monthly_salary: 10200,
    hiring_fee: 23000,
    history: ['Auditor de direitos autorais e licenciamento internacional', 'Reestruturação de contratos de distribuição'],
  },
  {
    key: 'fin_2',
    name: 'Patrícia Lemos',
    role: 'Analista de Royalties & Sync',
    department: 'Financeiro',
    experience: 5,
    skill_level: 73,
    efficiency: 1.21,
    monthly_salary: 4600,
    hiring_fee: 10000,
    history: ['Controladoria de turnês, festivais e arrecadação internacional'],
  },
  {
    key: 'art_1',
    name: 'Valentina Rocha',
    role: 'Diretora de Arte & Conceito',
    department: 'Direção Artística',
    experience: 8,
    skill_level: 85,
    efficiency: 1.35,
    monthly_salary: 7900,
    hiring_fee: 17500,
    history: ['Direção visual de eras conceituais e turnês de arena', 'Design de capas e identidade estética'],
  },
  {
    key: 'art_2',
    name: 'Gabriel Moura',
    role: 'Coordenador Criativo de Projetos',
    department: 'Direção Artística',
    experience: 4,
    skill_level: 71,
    efficiency: 1.2,
    monthly_salary: 4200,
    hiring_fee: 9200,
    history: ['Planejamento de álbuns visuais e edições comemorativas'],
  },
];

export const SEED_PLAYLISTS: Array<{
  name: string;
  playlist_type: 'Editorial' | 'Independente' | 'Popular' | 'Gênero';
  genre: string;
  followers: number;
  min_popularity: number;
}> = [
  { name: 'Top Hits Brasil', playlist_type: 'Popular', genre: 'Pop', followers: 4800000, min_popularity: 68 },
  { name: 'Global Pop Radar', playlist_type: 'Editorial', genre: 'Pop', followers: 6200000, min_popularity: 72 },
  { name: 'Fluxo Urbano & Trap', playlist_type: 'Gênero', genre: 'Trap', followers: 2900000, min_popularity: 54 },
  { name: 'Baile & Funk Atual', playlist_type: 'Gênero', genre: 'Funk', followers: 3400000, min_popularity: 56 },
  { name: 'Noite Eletrônica', playlist_type: 'Gênero', genre: 'Eletrônica', followers: 2200000, min_popularity: 52 },
  { name: 'Essência MPB & Brasilidades', playlist_type: 'Editorial', genre: 'MPB', followers: 1850000, min_popularity: 48 },
  { name: 'Vozes R&B & Soul', playlist_type: 'Gênero', genre: 'R&B', followers: 2100000, min_popularity: 50 },
  { name: 'Guitarra Alternativa & Rock', playlist_type: 'Gênero', genre: 'Rock', followers: 2600000, min_popularity: 55 },
  { name: 'Descobertas Independentes', playlist_type: 'Independente', genre: 'Indie', followers: 920000, min_popularity: 30 },
  { name: 'Sertanejo em Alta', playlist_type: 'Popular', genre: 'Sertanejo', followers: 3900000, min_popularity: 60 },
];

export const ACHIEVEMENT_DEFINITIONS = [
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
  { code: 'MILLIONAIRE_PROFIT', title: 'Caixa Bilionário em Construção', description: 'Atingiu US$ 5,000,000 de patrimônio líquido.' },
];

export const LABEL_SIZE_TIERS = [
  { tier: 1, name: '1. Independente', minEquity: 0, minRep: 0, minArtists: 0 },
  { tier: 2, name: '2. Pequena Gravadora', minEquity: 600000, minRep: 28, minArtists: 2 },
  { tier: 3, name: '3. Média Gravadora', minEquity: 2500000, minRep: 45, minArtists: 4 },
  { tier: 4, name: '4. Grande Gravadora', minEquity: 12000000, minRep: 65, minArtists: 6 },
  { tier: 5, name: '5. Major Global', minEquity: 45000000, minRep: 82, minArtists: 9 },
];

export function computeDepartmentBonuses(employees: Array<{ department: string; skill_level: number; efficiency: number }>) {
  const byDept: Record<DepartmentName, number> = {
    'A&R': 0,
    Marketing: 0,
    'Produção Musical': 0,
    'Relações Públicas': 0,
    Financeiro: 0,
    'Direção Artística': 0,
  };

  for (const emp of employees) {
    const dept = emp.department as DepartmentName;
    if (dept in byDept) {
      byDept[dept] += (emp.skill_level / 100) * (emp.efficiency - 0.85);
    }
  }

  return {
    arBonus: Math.min(0.65, byDept['A&R'] * 0.35),
    marketingBonus: Math.min(0.75, byDept.Marketing * 0.4),
    productionQualityBonus: Math.min(14, Math.round(byDept['Produção Musical'] * 12)),
    prCrisisReduction: Math.min(0.6, byDept['Relações Públicas'] * 0.38),
    financeSavings: Math.min(0.28, byDept.Financeiro * 0.18),
    artisticBonus: Math.min(12, Math.round(byDept['Direção Artística'] * 10)),
    departmentsCovered: new Set(employees.map((e) => e.department)).size,
  };
}

export function generateCriticReview(criticScore: number, artistName: string, title: string, concept: string): string {
  const outlets = ['Som & Crítica', 'Pulse Review', 'Frequência Global', 'Revista Acorde'];
  const outlet = outlets[(artistName.length + title.length) % outlets.length];
  const conceptBit = concept ? ` com foco no conceito "${concept}"` : '';
  if (criticScore >= 88) {
    return `${outlet} (${criticScore}/100): Obra de referência na carreira de ${artistName}${conceptBit}; produção refinada e apelo imediato.`;
  }
  if (criticScore >= 74) {
    return `${outlet} (${criticScore}/100): "${title}" entrega consistência sonora${conceptBit} e consolida o momento comercial de ${artistName}.`;
  }
  if (criticScore >= 58) {
    return `${outlet} (${criticScore}/100): Projeto irregular, porém com faixas competitivas para rádio e playlists.`;
  }
  return `${outlet} (${criticScore}/100): Recepção dividida da crítica; execução abaixo do potencial esperado para ${artistName}.`;
}
