PRAGMA foreign_keys=ON;
BEGIN;
CREATE TABLE IF NOT EXISTS tenancy(
 id TEXT PRIMARY KEY NOT NULL, unit_id TEXT NOT NULL, tenant_id TEXT NOT NULL,
 starts TEXT NOT NULL, ends TEXT NOT NULL, CHECK(starts<=ends)
);
CREATE TRIGGER IF NOT EXISTS prevent_overlap BEFORE INSERT ON tenancy
 WHEN EXISTS(SELECT 1 FROM tenancy WHERE unit_id=NEW.unit_id AND starts<=NEW.ends AND ends>=NEW.starts)
 BEGIN SELECT RAISE(ABORT,'overlapping tenancy'); END;
CREATE TABLE IF NOT EXISTS bill(
 id TEXT PRIMARY KEY NOT NULL, lease TEXT NOT NULL REFERENCES tenancy,
 due TEXT NOT NULL, original INTEGER NOT NULL CHECK(original>=0),
 discount INTEGER NOT NULL DEFAULT 0 CHECK(discount BETWEEN 0 AND original),
 UNIQUE(lease,due)
);
CREATE TABLE IF NOT EXISTS movement(
 id TEXT PRIMARY KEY NOT NULL, lease TEXT NOT NULL REFERENCES tenancy,
 day TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('receipt','convert','refund','deduct','opening')),
 request TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS allocation(
 movement TEXT NOT NULL REFERENCES movement, bucket TEXT NOT NULL
 CHECK(bucket IN ('reservation','security','rent')), cents INTEGER NOT NULL
 CHECK(typeof(cents)='integer' AND cents<>0), PRIMARY KEY(movement,bucket)
);
CREATE VIEW IF NOT EXISTS cash AS
 SELECT m.id,m.lease,m.day,sum(a.cents) AS cents FROM movement m
 JOIN allocation a ON m.id=a.movement WHERE m.kind IN ('receipt','refund') GROUP BY m.id;
PRAGMA user_version=1;
COMMIT;
