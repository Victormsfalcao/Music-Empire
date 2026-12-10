import { useMemo } from 'react';
import type { CareerState } from '../types';
import { formatCurrency, formatMonthYear } from '../utils/format';
import { ChartCanvas } from './ChartCanvas';

interface FinanceViewProps {
  state: CareerState;
}

export function FinanceView({ state }: FinanceViewProps) {
  const { label, transactions, monthlyStats, artists } = state;

  const roster = useMemo(() => artists.filter((a) => a.label_id === label.id), [artists, label.id]);

  const totals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    const byCat: Record<string, number> = {};
    for (const tx of transactions) {
      if (tx.type === 'income') {
        inc += tx.amount;
        byCat[tx.category] = (byCat[tx.category] || 0) + tx.amount;
      } else {
        exp += tx.amount;
      }
    }
    return { inc, exp, byCat };
  }, [transactions]);

  const categoryChart = useMemo(() => {
    const labels = Object.keys(totals.byCat);
    const data = Object.values(totals.byCat);
    return {
      type: 'doughnut' as const,
      data: {
        labels: labels.length > 0 ? labels : ['Sem receitas ainda'],
        datasets: [
          {
            data: data.length > 0 ? data : [1],
            backgroundColor: data.length > 0 ? ['#7C3AED', '#3B82F6', '#0EA5E9', '#6366F1', '#10B981'] : ['#1E293B'],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' as const, labels: { color: '#94A3B8', font: { size: 11 } } },
        },
      },
    };
  }, [totals.byCat]);

  const equityChart = useMemo(() => {
    const slice = monthlyStats.slice(-12);
    return {
      type: 'line' as const,
      data: {
        labels: slice.map((s) => formatMonthYear(s.year, s.month)),
        datasets: [
          {
            label: 'Patrimônio (Equity)',
            data: slice.map((s) => s.label_equity),
            borderColor: '#7C3AED',
            backgroundColor: 'rgba(124, 58, 237, 0.15)',
            fill: true,
            tension: 0.3,
          },
          {
            label: 'Saldo em Caixa',
            data: slice.map((s) => s.label_balance),
            borderColor: '#3B82F6',
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#94A3B8', font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#64748B', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
          y: { ticks: { color: '#64748B', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
        },
      },
    };
  }, [monthlyStats]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Sistema Financeiro</h2>
        <p className="text-sm text-slate-400">
          Contabilidade corporativa da gravadora separada das receitas individuais de cada artista.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Saldo em Caixa</p>
          <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">{formatCurrency(label.balance)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Patrimônio Total</p>
          <p className="mt-1 font-mono text-lg font-bold text-violet-300 tabular-nums">{formatCurrency(label.equity)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Receitas Registradas</p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">{formatCurrency(totals.inc)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Despesas Registradas</p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-400 tabular-nums">{formatCurrency(totals.exp)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101420] p-4">
          <p className="text-xs text-slate-400">Custo Fixo Mensal</p>
          <p className="mt-1 font-mono text-lg font-bold text-blue-300 tabular-nums">
            {formatCurrency(label.monthly_fixed_cost)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Evolução de Caixa & Patrimônio</h3>
          <ChartCanvas config={equityChart} height={240} />
        </div>
        <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Fontes de Receita</h3>
          <ChartCanvas config={categoryChart} height={240} />
        </div>
      </div>

      {/* Separated Artist Earnings vs Label Ledger */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-3">Histórico de Transações da Gravadora</h3>
          {transactions.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma movimentação registrada ainda.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2 font-medium">Data</th>
                    <th className="pb-2 font-medium">Categoria</th>
                    <th className="pb-2 font-medium">Descrição</th>
                    <th className="pb-2 font-medium text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 font-mono text-slate-400 whitespace-nowrap pr-3">
                        {formatMonthYear(tx.year, tx.month)}
                      </td>
                      <td className="py-2 text-slate-300 pr-3">{tx.category}</td>
                      <td className="py-2 text-slate-200 pr-3">{tx.description}</td>
                      <td
                        className={`py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#101420] p-5">
          <h3 className="font-display text-sm font-semibold text-white mb-1">Finanças Individuais (Elenco)</h3>
          <p className="text-xs text-slate-400 mb-3">Recebimentos pessoais acumulados por cada artista.</p>
          {roster.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhum artista contratado no elenco.</p>
          ) : (
            <div className="space-y-2.5">
              {roster.map((a) => (
                <div key={a.id} className="flex items-center justify-between border-b border-slate-800/70 pb-2 text-xs last:border-0">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{a.stage_name}</p>
                    <p className="text-slate-500 truncate">Valor de mercado: {formatCurrency(a.market_value)}</p>
                  </div>
                  <span className="font-mono font-semibold text-blue-300 tabular-nums ml-2 shrink-0">
                    {formatCurrency(a.career_earnings)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
