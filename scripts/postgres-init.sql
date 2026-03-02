-- PostgreSQL initialization script
-- Runs once when the container is first created

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_trgm;    -- Trigram similarity for fuzzy search
CREATE EXTENSION IF NOT EXISTS unaccent;   -- Remove accents for search normalization

-- Performance: create pg_trgm indexes (created by Prisma separately)
-- These are used as fallback if FTS returns no results

COMMENT ON DATABASE zimclassifieds IS 'ZimClassifieds marketplace database';
