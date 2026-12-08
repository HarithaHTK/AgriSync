/** Unit tests for describing the database connection on the health page (run after `nest build`). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDatabaseUrl, describeDatabaseUrl } from "../../dist/config/database-url.js";

describe("describeDatabaseUrl", () => {
  it("shows the host and port of a full URL", () => {
    assert.equal(describeDatabaseUrl("postgresql://agrisync:secret@db.example.com:6543/agrisync"), "db.example.com:6543");
  });

  it("defaults the port to 5432", () => {
    assert.equal(describeDatabaseUrl("postgresql://agrisync:secret@db.example.com/agrisync"), "db.example.com:5432");
  });

  it("ignores query parameters such as sslmode", () => {
    const url = "postgresql://u:p@agrisync.postgres.database.azure.com:5432/agrisync?sslmode=require";
    assert.equal(describeDatabaseUrl(url), "agrisync.postgres.database.azure.com:5432");
  });

  it("never includes credentials", () => {
    const shown = describeDatabaseUrl("postgresql://agrisync:s3cr3t-pw@db.example.com:5432/agrisync");
    assert.ok(!shown.includes("s3cr3t-pw"));
    assert.ok(!shown.includes("agrisync@"));
  });

  it("returns unknown for an unparseable URL", () => {
    assert.equal(describeDatabaseUrl("not a url"), "unknown");
  });

  it("matches DATABASE_URL over the POSTGRES_* vars", () => {
    const url = buildDatabaseUrl({ DATABASE_URL: "postgresql://u:p@remote.example.com:5433/x", POSTGRES_HOST: "localhost" });
    assert.equal(describeDatabaseUrl(url), "remote.example.com:5433");
  });
});
