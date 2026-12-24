-- Two CAPWATCH files the Hub did not read before. Same mirror rules as
-- 001_capwatch.sql: no keys, and the ingest swap recreates each table with its
-- indexes.
--
-- safety_education keeps who and when, not what the briefing was.
-- unit_places keeps the town and position of where a unit meets. Street
-- addresses are dropped, and so are mailing addresses, which are often homes.

CREATE TABLE safety_education (
  capid integer,
  date_completed date
);
CREATE INDEX safety_education_capid_idx ON safety_education (capid);

CREATE TABLE unit_places (
  orgid integer,
  type text,
  priority text,
  city text,
  state text,
  latitude text,
  longitude text
);
CREATE INDEX unit_places_orgid_idx ON unit_places (orgid);
