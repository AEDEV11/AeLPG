-- The local PostGIS package auto-installs these dependencies when postgis is
-- created. Record them explicitly so Prisma's migration history matches the
-- database without resetting the existing development database.
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;
CREATE EXTENSION IF NOT EXISTS postgis_tiger_geocoder;
CREATE EXTENSION IF NOT EXISTS postgis_topology;
