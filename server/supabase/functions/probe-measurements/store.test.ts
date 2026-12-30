// Store tests use the real Supabase client with synthetic HTTP responses, so
// no backend is needed.

import assert from "node:assert/strict";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { createSupabaseStore } from "./store.ts";
import type { Measurement } from "./types.ts";

const MEASUREMENT: Measurement = {
  schema_version: 1,
  id: "11111111-1111-4111-8111-111111111111",
  probe_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  test_revision_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  started_at: "2026-11-09T20:00:00Z",
  finished_at: "2026-11-09T20:00:05Z",
  status: "completed",
  result_code: 0,
  result_data: { throughput_mbps: 94.2 },
  location: null,
};

function storeWithInsertResponse(status: number, body: unknown) {
  const client = createClient("http://localhost", "synthetic-key", {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: () =>
        Promise.resolve(
          new Response(JSON.stringify(body), {
            status,
            headers: { "Content-Type": "application/json" },
          }),
        ),
    },
  });
  return createSupabaseStore(client);
}

Deno.test("maps only the revision foreign key violation to unknown_revision", async () => {
  const store = storeWithInsertResponse(409, {
    code: "23503",
    message:
      'insert or update on table "measurements" violates foreign key constraint "measurements_test_revision_id_fkey"',
    details: 'Key (test_revision_id)=(dddddddd-dddd-4ddd-8ddd-dddddddddddd) is not present in table "test_revisions".',
    hint: null,
  });
  assert.equal(await store.insertIfAbsent(MEASUREMENT), "unknown_revision");
});

Deno.test("treats other foreign key violations as internal errors", async () => {
  for (
    const message of [
      'insert or update on table "measurements" violates foreign key constraint "measurements_probe_id_fkey"',
      "insert or update on table \"measurements\" violates foreign key constraint measurements_test_revision_id_fkey",
    ]
  ) {
    const store = storeWithInsertResponse(409, {
      code: "23503",
      message,
      details: "synthetic details",
      hint: null,
    });
    await assert.rejects(store.insertIfAbsent(MEASUREMENT), (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "measurement insert failed");
      return true;
    });
  }
});
