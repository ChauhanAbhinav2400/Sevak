#!/bin/bash
set -euo pipefail
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$IDENTITY_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_identity LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_identity OWNER sevak_identity;
REVOKE ALL ON DATABASE sevak_identity FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_identity TO sevak_identity;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$BAZAAR_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_bazaar LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_bazaar OWNER sevak_bazaar;
REVOKE ALL ON DATABASE sevak_bazaar FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_bazaar TO sevak_bazaar;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$ORDER_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_order LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_order OWNER sevak_order;
REVOKE ALL ON DATABASE sevak_order FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_order TO sevak_order;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$GEOSPATIAL_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_geospatial LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_geospatial OWNER sevak_geospatial;
REVOKE ALL ON DATABASE sevak_geospatial FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_geospatial TO sevak_geospatial;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$RIDE_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_ride LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_ride OWNER sevak_ride;
REVOKE ALL ON DATABASE sevak_ride FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_ride TO sevak_ride;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$DELIVERY_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_delivery LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_delivery OWNER sevak_delivery;
REVOKE ALL ON DATABASE sevak_delivery FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_delivery TO sevak_delivery;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$NOTIFICATION_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_notification LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_notification OWNER sevak_notification;
REVOKE ALL ON DATABASE sevak_notification FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_notification TO sevak_notification;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$TRUST_SAFETY_DB_PASSWORD" <<'SQL'
CREATE ROLE sevak_trust_safety LOGIN PASSWORD :'pw';
CREATE DATABASE sevak_trust_safety OWNER sevak_trust_safety;
REVOKE ALL ON DATABASE sevak_trust_safety FROM PUBLIC;
GRANT CONNECT ON DATABASE sevak_trust_safety TO sevak_trust_safety;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname sevak_geospatial -c 'CREATE EXTENSION IF NOT EXISTS postgis'
