import { CheckCircle2, Award, TrendingUp, Disc3 } from 'lucide-react';
import type { MonthlyReport } from '../types';
import { formatCompactNumber, formatCurrency, formatMonthYear } from '../utils/format';

interface MonthlyReportModalProps {
  report: MonthlyReport;
  onClose: () => void;
}

export function MonthlyReportModal({ report, onClose }: MonthlyReportModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#101420] p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-medium text-blue-400">Fechamento Operacional</p>
            <h2 className="font-display text-xl font-bold text-white">
              Relatório Mensal — {formatMonthYear(report.year, report.month, true)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
          >
            Continuar
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
            <p className="text-xs text-slate-400">Receita</p>
            <p className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums">
              {formatCurrency(report.revenue)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
            <p className="text-xs text-slate-400">Despesas</p>
            <p className="mt-1 font-mono text-base font-semibold text-rose-400 tabular-nums">
              {formatCurrency(report.expenses)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
            <p className="text-xs text-slate-400">Resultado Líquido</p>
            <p
              className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                report.profit >= 0 ? 'text-blue-300' : 'text-rose-400'
              }`}
            >
              {formatCurrency(report.profit)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0B0E17] p-3.5">
            <p className="text-xs text-slate-400">Streams do Mês</p>
            <p className="mt-1 font-mono text-base font-semibold text-violet-300 tabular-nums">
              {formatCompactNumber(report.total_monthly_streams)}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E17] px-4 py-3 text-xs text-slate-300">
            <span>Novo Saldo em Caixa</span>
            <span className="font-mono font-semibold text-white tabular-nums">{formatCurrency(report.new_balance)}</span>
          </div>

          {report.releases_launched.length > 0 && (
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-2">
                <Disc3 className="h-3.5 w-3.5 text-violet-400" />
                Lançamentos Entregues
              </h3>
              <ul className="space-y-1 text-xs text-slate-300">
                {report.releases_launched.map((item, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.certifications_earned.length > 0 && (
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-2">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                Certificações Conquistadas
              </h3>
              <ul className="space-y-1 text-xs text-amber-200">
                {report.certifications_earned.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {report.highlights.length > 0 && (
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-2">
                <TrendingUp className="h-3.5 w-3.5 text-blue-400" />
                Destaques do Mês
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {report.highlights.map((h, i) => (
                  <li key={i} className="border-b border-slate-800/60 pb-1.5 last:border-0">
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
