# Personal finance (December 2026)

## User entry points

Bottom navigation **Финансы** contains **Обзор / Цели / Операции / Бюджет**.
The existing Services → Goals entry uses the same savings component and still includes personal goals. Existing debts, payments, history, cumulative chart, date filters, account separation and appearance settings remain.

## Data compatibility

- Income/expense records remain in `lumi-items`, amounts remain rubles for compatibility. New amounts are rounded to integer kopecks before storage; finance reports sum integer kopecks.
- Savings remain in `lumi-goals-v1`. Legacy goals are read without a write. On first savings mutation `amount` becomes the immutable opening baseline (`openingBalanceCents`) plus an initially empty `contributions` ledger. All visible totals derive from this ledger at the app read boundary, never from a sync-conflicted scalar total.
- Each deposit has a stable UUID, integer `amountCents`, local-calendar `date`, optional `note`, and `createdAt`. A correction sets `voided: true`; no fabricated past history. Future-dated deposits are not accepted. Existing future dates in imported data are excluded until that day.
- Metadata edits merge into the **current** record at save time so a deposit/reminder received while an editor is open is preserved. Separate-device entries merge by ID through the existing CAS three-way merge.
- Personal goals keep their previous schema. There is no destructive bulk migration.
- Custom categories and recurring monthly budgets live in an additive `finance` object under the already allowlisted `lumi-reminder-settings-v1`. Other settings are retained. The old daily-reminder API receives only its actual settings, not the finance object.
- Guest/account storage boundaries and explicit legacy import are unchanged. No new server allowlist or database migration is needed. No balances or goal names are added to public rankings.

## Calculation contract

- Deadline includes today and deadline day. Daily slots are every day, weekly slots are today + multiples of 7, monthly slots are anchored to today's day and clamp to each month's last day. These are three alternative plans, not three simultaneous payments. Amounts round UP to kopecks.
- Remaining amount and required contribution recalculate from today's date and actual non-voided deposits. An overdue target requires the remaining amount now or a changed deadline; it never becomes a negative payment.
- Forecast uses actual deposits from the last 30 days, excluding opening balance. It requires two deposits and at least seven elapsed calendar days. Predictions longer than 100 years are withheld. It is an estimate, not guaranteed return/income.
- Monthly report uses calendar months and excludes future transactions. Comparison is against the entire preceding calendar month; the UI explicitly warns when this month is incomplete.
- Feasibility sums the daily needs of **all** active dated goals and compares with the current month's observed daily income minus expense only if at least seven days and three transactions are available. Missing/outstanding costs are not assumed known.
- Budget alerts at 80%, exact exhaustion and overrun are distinct. A 10% category reduction is explicitly a hypothetical scenario, not an imposed recommendation or essential-spending cut.

## Notifications

- Per-goal reminders default OFF. User selects daily/weekly/monthly, starting date, device-local time and delivery channel.
- In-app reminders show only while LUMI is open and skip a goal already completed or contributed to on that day.
- Telegram is an explicit separate per-goal opt-in available only after verified Telegram entry. Task reminders retain their separate existing opt-in. Savings and tasks are globally sorted and capped to 300 in ONE replacement queue.
- Jobs contain only an opaque goal ID and timestamps, no amount or goal title. Existing bot wording is generic (`Скоро событие в LUMI`), not a detailed savings message.
- Goal due time is the requested time; `event_at = due + 15 minutes` is a transport expiration compatible with the existing SQL contract/12-minute catch-up window.
- Queue covers 60 days and refreshes when LUMI opens/syncs. It is not an unlimited always-on schedule. Stop/delete/completion updates on next successful sync. Previously delivered/claimed messages cannot be retracted.
- A serialized writer prevents older in-flight HTTP replacement from landing after a newer desired state. Failed sends retry while the app remains open. Actual delivery still depends on deployed bot/cron, chat permission, connectivity and server availability.

## Verification

`npm test` includes finance date/cent math, inclusive plans, month-end/leap boundaries, missed-day increase, overdue/completed goals, legacy migration idempotence, concurrent deposits and stale-editor race, cancellation tombstones, forecasts, calendar reports, budget equality/all-goal feasibility, reminder consent/skip/expiry and serialized queue race tests. `npm run build` verifies production compilation.

Browser QA uses synthetic data only. See the accompanying delivery report for exact tested widths/flows. A desktop-emulated Android viewport is not a physical-device test. Real Telegram delivery and cross-device live Supabase sync require an authenticated owner session and were not claimed verified by these unit tests.
