-- The container creates gaming_atlas (dev) from POSTGRES_DB.
-- This adds a second, separate database that the test suite resets freely.
CREATE DATABASE gaming_atlas_test OWNER atlas;
