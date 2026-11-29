import { Response } from 'express';
import { QuotesRepository, CustomersRepository, MaterialsRepository, ServicesRepository } from '../database/db.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';

export function getDashboardData(req: AuthenticatedRequest, res: Response): void {
  try {
    const quotes = QuotesRepository.findAll();
    
    // Summary Cards
    const totalQuotesCount = quotes.length;
    const openQuotes = quotes.filter(q => ['RASCUNHO', 'ENVIADO', 'EM_ANALISE'].includes(q.status));
    const approvedQuotes = quotes.filter(q => ['APROVADO', 'CONCLUIDO'].includes(q.status));
    const rejectedQuotes = quotes.filter(q => ['RECUSADO', 'CANCELADO'].includes(q.status));

    const totalQuotedValue = quotes.reduce((acc, q) => acc + q.final_total, 0);
    const approvedValue = approvedQuotes.reduce((acc, q) => acc + q.final_total, 0);
    const totalCost = quotes.reduce((acc, q) => acc + q.total_cost, 0);
    const estimatedProfit = quotes.reduce((acc, q) => acc + q.profit_amount, 0);

    // Monthly breakdown (last 6 months)
    const monthsMap: Record<string, { month: string; quotes: number; revenue: number; profit: number }> = {};
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    
    // Seed current and previous months
    const d = new Date();
    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const key = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[monthDate.getMonth()]}/${String(monthDate.getFullYear()).slice(-2)}`;
      monthsMap[key] = { month: label, quotes: 0, revenue: 0, profit: 0 };
    }

    quotes.forEach(q => {
      const ym = q.issue_date?.slice(0, 7);
      if (monthsMap[ym]) {
        monthsMap[ym].quotes += 1;
        if (['APROVADO', 'CONCLUIDO'].includes(q.status)) {
          monthsMap[ym].revenue += q.final_total;
          monthsMap[ym].profit += q.profit_amount;
        }
      }
    });

    const monthlyData = Object.values(monthsMap);

    // Top Materials used in quote items
    const materialUsage: Record<string, { name: string; count: number; area: number }> = {};
    const serviceUsage: Record<string, { name: string; count: number }> = {};

    quotes.forEach(q => {
      (q.items || []).forEach(item => {
        const matName = item.material_name || 'Granito';
        if (!materialUsage[matName]) {
          materialUsage[matName] = { name: matName, count: 0, area: 0 };
        }
        materialUsage[matName].count += item.quantity || 1;
        materialUsage[matName].area += item.total_area_m2 || 0;

        (item.services || []).forEach(s => {
          if (!serviceUsage[s.name]) {
            serviceUsage[s.name] = { name: s.name, count: 0 };
          }
          serviceUsage[s.name].count += s.quantity || 1;
        });
      });
    });

    const topMaterials = Object.values(materialUsage)
      .sort((a, b) => b.area - a.area)
      .slice(0, 5)
      .map(m => ({ ...m, area: Math.round(m.area * 100) / 100 }));

    const topServices = Object.values(serviceUsage)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Recent Quotes (last 8)
    const recentQuotes = quotes.slice(0, 8);

    res.json({
      cards: {
        total_quotes: totalQuotesCount,
        open_quotes: openQuotes.length,
        approved_quotes: approvedQuotes.length,
        rejected_quotes: rejectedQuotes.length,
        total_quoted_value: Math.round(totalQuotedValue * 100) / 100,
        approved_value: Math.round(approvedValue * 100) / 100,
        total_cost: Math.round(totalCost * 100) / 100,
        estimated_profit: Math.round(estimatedProfit * 100) / 100
      },
      charts: {
        monthly: monthlyData.map(m => ({
          ...m,
          revenue: Math.round(m.revenue * 100) / 100,
          profit: Math.round(m.profit * 100) / 100
        })),
        top_materials: topMaterials,
        top_services: topServices
      },
      recent_quotes: recentQuotes
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}
