// Supabase-backed storage for measurement uploads. Uses the service-role
// client, the only role with access to these tables. Measurements are
// insert-only: an existing row is never updated.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import type { Measurement } from "./types.ts";

export type InsertOutcome = "inserted" | "exists" | "unknown_revision";

export interface StoredMeasurement {
  id: string;
  schema_version: number;
  probe_id: string;
  test_revision_id: string;
  started_at: string;
  finished_at: string;
  status: string;
  result_code: number | null;
  result_data: unknown;
  location: unknown;
}

export interface MeasurementStore {
  /** The revision's definition, or null if no such revision exists. */
  getRevisionDefinition(revisionId: string): Promise<{ definition: unknown } | null>;
  /** Inserts the row unless its ID already exists. Never updates a row. */
  insertIfAbsent(measurement: Measurement): Promise<InsertOutcome>;
  getMeasurement(id: string): Promise<StoredMeasurement | null>;
}

const FOREIGN_KEY_VIOLATION = "23503";
const REVISION_FOREIGN_KEY = "measurements_test_revision_id_fkey";

const MEASUREMENT_COLUMNS = [
  "id",
  "schema_version",
  "probe_id",
  "test_revision_id",
  "started_at",
  "finished_at",
  "status",
  "result_code",
  "result_data",
  "location",
].join(", ");

export function createSupabaseStore(client: SupabaseClient): MeasurementStore {
  return {
    async getRevisionDefinition(revisionId) {
      const { data, error } = await client
        .from("test_revisions")
        .select("definition")
        .eq("id", revisionId)
        .maybeSingle();
      if (error) throw new Error("revision lookup failed");
      return data ? { definition: data.definition } : null;
    },

    async insertIfAbsent(measurement: Measurement): Promise<InsertOutcome> {
      // INSERT ... ON CONFLICT (id) DO NOTHING. received_at is left to the
      // column default so the server, not the probe, records receipt time.
      const { data, error } = await client
        .from("measurements")
        .upsert(measurement, { onConflict: "id", ignoreDuplicates: true })
        .select("id");
      if (error) {
        // PostgREST names the violated constraint as a quoted identifier.
        if (
          error.code === FOREIGN_KEY_VIOLATION &&
          typeof error.message === "string" &&
          error.message.includes(`"${REVISION_FOREIGN_KEY}"`)
        ) {
          return "unknown_revision";
        }
        throw new Error("measurement insert failed");
      }
      return data.length > 0 ? "inserted" : "exists";
    },

    async getMeasurement(id) {
      const { data, error } = await client
        .from("measurements")
        .select(MEASUREMENT_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error("measurement lookup failed");
      return data as StoredMeasurement | null;
    },
  };
}
