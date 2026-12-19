/** Next time a daily job at `hourUtc` runs, strictly after `now`. */
export function nextDailyRun(now: Date, hourUtc: number): Date {
  const run = new Date(now);
  run.setUTCHours(hourUtc, 0, 0, 0);
  if (run <= now) run.setUTCDate(run.getUTCDate() + 1);
  return run;
}
