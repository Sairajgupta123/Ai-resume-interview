import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isEmployerAuthenticated } from "@/lib/auth";
import { buildEmployerAnalyticsFromAggregates, buildEmployerAnalyticsWeekWindows, summarizeEmployerAnalyticsReports } from "@/lib/employer-analytics-policy.mjs";

export const runtime = "nodejs";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  if (!(await isEmployerAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers });
  }
  try {
    const now = new Date();
    const windows = buildEmployerAnalyticsWeekWindows(now);
    const weeklyQueries = windows.map(async (window, index) => {
      const dateFilter = index === windows.length - 1
        ? { gte: window.start, lte: now }
        : { gte: window.start, lt: window.end };
      const [total, completed] = await Promise.all([
        db.interview.count({ where: { isPractice: false, createdAt: dateFilter } }),
        db.interview.count({ where: { isPractice: false, createdAt: dateFilter, status: "completed" } })
      ]);
      return { total, completed };
    });
    const [statusGroups, decisionGroups, roleGroups, weeklyCounts] = await Promise.all([
      db.interview.groupBy({ by: ["status"], where: { isPractice: false }, _count: { _all: true } }),
      db.interview.groupBy({ by: ["employerDecision"], where: { isPractice: false }, _count: { _all: true } }),
      db.interview.groupBy({ by: ["role"], where: { isPractice: false }, _count: { _all: true } }),
      Promise.all(weeklyQueries)
    ]);

    // Keep each report read bounded; reportJson can contain large evidence
    // payloads, so never issue one unbounded query for every completed report.
    const completedReportSummary = { scoredCount: 0, scoreTotal: 0, scoreBands: [0, 0, 0] };
    let lastReportId: string | null = null;
    while (true) {
      const batch: Array<{ id: string; reportJson: string | null }> = await db.interview.findMany({
        where: {
          isPractice: false,
          status: "completed",
          reportJson: { not: null },
          ...(lastReportId ? { id: { gt: lastReportId } } : {})
        },
        orderBy: { id: "asc" },
        take: 100,
        select: { id: true, reportJson: true }
      });
      if (batch.length === 0) break;
      const batchSummary = summarizeEmployerAnalyticsReports(batch);
      completedReportSummary.scoredCount += batchSummary.scoredCount;
      completedReportSummary.scoreTotal += batchSummary.scoreTotal;
      for (let index = 0; index < completedReportSummary.scoreBands.length; index += 1) {
        completedReportSummary.scoreBands[index] += batchSummary.scoreBands[index] || 0;
      }
      lastReportId = batch[batch.length - 1].id;
      if (batch.length < 100) break;
    }
    const statusCounts = Object.fromEntries(statusGroups.map(row => [row.status, row._count._all]));
    const decisionCounts = Object.fromEntries(decisionGroups.map(row => [row.employerDecision ?? "__null__", row._count._all]));
    const roleCounts = roleGroups.map(row => ({ role: row.role, count: row._count._all }));
    const analytics = buildEmployerAnalyticsFromAggregates({
      statusCounts, decisionCounts, roleCounts, weeklyCounts, completedReportSummary
    }, now);
    return NextResponse.json({ analytics }, { headers });
  } catch {
    return NextResponse.json({ error: "Could not load employer analytics." }, { status: 500, headers });
  }
}
