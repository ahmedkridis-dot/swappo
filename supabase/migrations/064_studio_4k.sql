-- ============================================
-- Swappo — Migration 064: 4K version of a Studio film, on request
-- Apply BEFORE deploying the matching version of the "studio" function.
-- Safe to re-run.
-- ============================================
alter table public.studio_orders add column if not exists with_4k boolean not null default false;
