-- Habit Tracker DB Schema (SQLite via libsql)
-- See requirements.md sections 1, 3, 4, 5, 6, 8bis.3 for full functional context.

PRAGMA foreign_keys = ON;

-- ============================================================
-- CATEGORIES
-- ============================================================
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,          -- hex color, e.g. "#FF6B6B"
    icon_id TEXT NOT NULL,        -- references icon catalog key (see src/lib/icons)
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================
-- HABITS
-- ============================================================
-- value_type: 'boolean' | 'numeric'
-- threshold_comparator: 'min' | 'max' (only relevant for numeric)
-- unit: 'km' | 'minutes' | 'times' | custom name string (only relevant for numeric)
-- recurrence_period: 'day' | 'week' | 'month' (MANDATORY — every habit repeats, see req 1.2)
-- recurrence_times: integer, times per recurrence_period (MANDATORY, > 0)
-- threshold_mode: 'accumulated' | 'individual' (only relevant when numeric + recurrence_times > 1)
-- status: 'active' | 'archived'
CREATE TABLE IF NOT EXISTS habits (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    quote TEXT,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    icon_id TEXT NOT NULL,

    -- Per-habit pastel accent colour (requirement 1.1 / 8bis.1), independent of the category
    -- colour. Stored as a hex string (e.g. "#B5EAD7"). NOT NULL with a sensible pastel DEFAULT
    -- so pre-existing rows in a dev DB backfill cleanly when the column is added (see the
    -- idempotent ADD COLUMN migration in client.ts) and no insert path can leave it empty.
    color TEXT NOT NULL DEFAULT '#B5EAD7',

    value_type TEXT NOT NULL CHECK (value_type IN ('boolean', 'numeric')),
    numeric_unit TEXT,                         -- required if value_type = numeric
    numeric_threshold REAL,                    -- required if value_type = numeric
    threshold_comparator TEXT CHECK (threshold_comparator IN ('min', 'max')),
    threshold_mode TEXT CHECK (threshold_mode IN ('accumulated', 'individual')),

    -- Recurrence is mandatory for every habit (requirement 1.2): both columns are NOT NULL.
    -- Safe to enforce NOT NULL: the dev DB is empty and every insert path now supplies both.
    recurrence_period TEXT NOT NULL CHECK (recurrence_period IN ('day', 'week', 'month')),
    recurrence_times INTEGER NOT NULL CHECK (recurrence_times > 0),  -- X times per recurrence_period
    manual_weekdays TEXT,                      -- JSON array of ISO weekday numbers [1-7] if manually assigned, else NULL (auto-assign)

    end_date TEXT,                             -- optional ISO date, habit stops being planned after this date

    reminder_hours TEXT,                       -- JSON array of "HH:MM" strings, optional

    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    archived_at TEXT,                          -- set when status = archived; used as the cutoff for stats/affinity

    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_habits_category ON habits(category_id);
CREATE INDEX IF NOT EXISTS idx_habits_status ON habits(status);

-- ============================================================
-- TASKS (planned occurrences of a habit on a specific date)
-- ============================================================
-- A task represents a single planned (or manually assigned) occurrence of a habit on a given date.
-- source: 'auto' (system-assigned) | 'manual' (user-assigned/moved)
-- status: 'pending' | 'completed' | 'failed' (explicit "no voy a completar esta tarea")
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date TEXT NOT NULL,                        -- ISO date (YYYY-MM-DD), natural-period-local
    source TEXT NOT NULL DEFAULT 'auto' CHECK (source IN ('auto', 'manual')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_habit ON tasks(habit_id);
CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tasks_habit_date ON tasks(habit_id, date);

-- ============================================================
-- RECORDS (actual logged values, linked to a task OR free-standing/unplanned)
-- ============================================================
-- A record is created whenever the user logs progress on a habit — either by completing
-- a planned task (task_id set) or by logging a free/unplanned entry (task_id NULL).
-- value: 1/0 for boolean habits (completed/not), numeric amount for numeric habits.
-- counted_in_period: whether this record counts toward period fulfillment
--   (false for "excess" individual-mode records beyond the required X occurrences — see requirements 1.3).
CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    date TEXT NOT NULL,                        -- ISO date (YYYY-MM-DD) the record applies to
    value REAL NOT NULL,                       -- 1/0 for boolean, exact quantity for numeric
    meets_threshold INTEGER NOT NULL DEFAULT 0, -- boolean (0/1): did this individual record meet the habit's threshold
    counted_in_period INTEGER NOT NULL DEFAULT 1, -- boolean (0/1)
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_records_habit ON records(habit_id);
CREATE INDEX IF NOT EXISTS idx_records_date ON records(date);
CREATE INDEX IF NOT EXISTS idx_records_task ON records(task_id);

-- ============================================================
-- PERIOD RESULTS (cached/materialized fulfillment result per habit per natural period)
-- ============================================================
-- Computed by the centralized compliance manager (requirements 1.4). One row per habit per
-- closed-or-in-progress natural period (day/week/month). Used for streaks, affinity, stats.
-- period_key: e.g. "2026-08-27" (day), "2026-W35" (week, ISO week), "2026-08" (month)
CREATE TABLE IF NOT EXISTS period_results (
    id TEXT PRIMARY KEY,
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    period_key TEXT NOT NULL,
    period_start TEXT NOT NULL,                -- ISO date
    period_end TEXT NOT NULL,                  -- ISO date
    fulfilled INTEGER NOT NULL DEFAULT 0,      -- boolean (0/1)
    progress_ratio REAL NOT NULL DEFAULT 0,    -- 0..1+ , used for affinity partial-progress calc
    is_closed INTEGER NOT NULL DEFAULT 0,      -- boolean (0/1): has this period fully ended
    computed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_period_results_habit_period ON period_results(habit_id, period_key);
CREATE INDEX IF NOT EXISTS idx_period_results_habit ON period_results(habit_id);

-- ============================================================
-- AFFINITY SNAPSHOTS (daily point-in-time affinity history — requirement 6)
-- ============================================================
-- Goal affinity is computed "on the fly" over a rolling 14-day window (see
-- src/lib/business/affinity.ts). That gives the CURRENT value but no history, so there is no
-- way to chart how affinity has EVOLVED over the weeks. This table persists one snapshot per
-- day of the affinity value as it stood that day, so a historical line chart can be drawn.
-- History is only built going FORWARD from the first capture — past days cannot be
-- reconstructed because the underlying window shifts each day.
--
-- habit_id NULL  → the account-level GLOBAL affinity snapshot for that date.
-- habit_id set   → that habit's individual affinity snapshot for that date.
-- affinity_value → 0..1 (the same scale the affinity module returns before percent formatting).
--
-- This is a brand-new table (not a column added to an existing one), so a plain
-- CREATE TABLE IF NOT EXISTS here is sufficient — no additive column migration is needed
-- (contrast with the habits.color migration in client.ts).
CREATE TABLE IF NOT EXISTS affinity_snapshots (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,                        -- ISO date (YYYY-MM-DD) the snapshot is for
    habit_id TEXT REFERENCES habits(id) ON DELETE CASCADE,  -- NULL = global (account-level) snapshot
    affinity_value REAL NOT NULL,              -- 0..1 affinity value captured that day
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One snapshot per (date, habit). COALESCE(habit_id, '') collapses the NULL global rows to a
-- single concrete key so SQLite's unique index (which treats NULLs as distinct) still forbids
-- duplicate GLOBAL snapshots for the same day. The upsert's ON CONFLICT target matches this
-- exact expression, making re-captures on the same day idempotent (update, not duplicate).
CREATE UNIQUE INDEX IF NOT EXISTS uq_affinity_snapshots_date_habit
    ON affinity_snapshots(date, COALESCE(habit_id, ''));
CREATE INDEX IF NOT EXISTS idx_affinity_snapshots_habit ON affinity_snapshots(habit_id);
CREATE INDEX IF NOT EXISTS idx_affinity_snapshots_date ON affinity_snapshots(date);

-- ============================================================
-- SETTINGS (single-row config table: theme, palette, email)
-- ============================================================
CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),     -- enforce single row
    theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
    accent_color TEXT NOT NULL DEFAULT '#58CC02',   -- Duolingo-esque green default
    secondary_color TEXT NOT NULL DEFAULT '#1CB0F6',
    danger_color TEXT NOT NULL DEFAULT '#FF4B4B',
    notification_email TEXT,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO settings (id) VALUES (1);
