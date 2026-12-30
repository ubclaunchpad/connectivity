import { expect, test } from "@playwright/test";
import { Module } from "node:module";

type MetricDefinition = {
  label: string;
  unit: string;
};

type MeasurementRow = {
  id: string;
  started_at: string;
  status: string;
  result_data: Record<string, unknown>;
  probes: {
    name: string;
  };
  test_revisions: {
    version_number: number;
    definition: {
      metrics: Record<string, MetricDefinition>;
    };
    tests: {
      name: string;
    };
  };
};

type QueryResult = {
  data: MeasurementRow[] | null;
  error: unknown;
};

let queryResult: QueryResult = { data: [], error: null };
const queryCalls = {
  table: "",
  select: "",
  orders: [] as Array<{ column: string; ascending?: boolean }>,
  limit: 0,
};

function resetQueryCalls() {
  queryCalls.table = "";
  queryCalls.select = "";
  queryCalls.orders = [];
  queryCalls.limit = 0;
}

function createFakeSupabaseClient() {
  const builder = {
    select(columns: string) {
      queryCalls.select = columns;
      return builder;
    },
    order(column: string, options?: { ascending?: boolean }) {
      queryCalls.orders.push({ column, ascending: options?.ascending });
      return builder;
    },
    limit(count: number) {
      queryCalls.limit = count;
      return Promise.resolve(queryResult);
    },
  };

  return {
    from(table: string) {
      queryCalls.table = table;
      return builder;
    },
  };
}

// Load the route with fake data access before its real server-only dependency loads.
const clientPath = require.resolve("../../server/supabase/client");
const originalClient = require.cache[clientPath];
const fakeClient = new Module(clientPath);
fakeClient.filename = clientPath;
fakeClient.exports = {
  createSupabaseClient() {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.SUPABASE_SECRET_KEY
    ) {
      throw new Error("Missing server-side Supabase configuration");
    }
    return createFakeSupabaseClient();
  },
};
fakeClient.loaded = true;
require.cache[clientPath] = fakeClient;

function loadRoute(): typeof import("../../app/api/results/route") {
  try {
    return require("../../app/api/results/route");
  } finally {
    if (originalClient) require.cache[clientPath] = originalClient;
    else delete require.cache[clientPath];
  }
}

const { GET } = loadRoute();

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.SUPABASE_SECRET_KEY;

// Sample Measurement Data
const measurement: MeasurementRow = {
  id: "measurement-1",
  started_at: "2026-11-23T10:00:00Z",
  status: "completed",
  result_data: {
    rtt_avg_ms: 7.7,
    packet_loss_pct: 0,
  },
  probes: {
    name: "My Test Probe",
  },
  test_revisions: {
    version_number: 1,
    definition: {
      metrics: {
        rtt_avg_ms: {
          label: "Average latency",
          unit: "ms",
        },
        packet_loss_pct: {
          label: "Packet loss",
          unit: "%",
        },
      },
    },
    tests: {
      name: "Ping",
    },
  },
};

test.beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
  process.env.SUPABASE_SECRET_KEY = "for-testing";
  queryResult = { data: [], error: null };
  resetQueryCalls();
});

test.afterEach(() => {
  if (originalUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  }

  if (originalKey === undefined) {
    delete process.env.SUPABASE_SECRET_KEY;
  } else {
    process.env.SUPABASE_SECRET_KEY = originalKey;
  }
});

// Missing URL
test("returns 500 when Supabase URL is missing", async () => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;

  const response = await GET();

  expect(response.status).toBe(500);
});

// No measurements
test("returns an empty list when no measurements exist", async () => {
  queryResult = { data: [], error: null };

  const response = await GET();

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    results: [],
  });
});

// Single measurement
test("returns a correctly formatted measurement", async () => {
  queryResult = { data: [measurement], error: null };

  const response = await GET();

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    results: [
      {
        id: "measurement-1",
        probe_name: "My Test Probe",
        test_name: "Ping",
        revision_number: 1,
        started_at: "2026-11-23T10:00:00Z",
        status: "completed",
        metrics: {
          rtt_avg_ms: {
            label: "Average latency",
            unit: "ms",
            value: 7.7,
          },
          packet_loss_pct: {
            label: "Packet loss",
            unit: "%",
            value: 0,
          },
        },
      },
    ],
  });
});

// Multiple measurements
test("returns multiple measurements", async () => {
  queryResult = {
    data: [
      measurement,
      {
        ...measurement,
        id: "measurement-2",
        probes: {
          name: "My Test Probe 2",
        },
      },
    ],
    error: null,
  };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results).toHaveLength(2);
  expect(data.results[0].probe_name).toBe("My Test Probe");
  expect(data.results[1].probe_name).toBe("My Test Probe 2");
});

// Null metric value
test("preserves null metric values", async () => {
  queryResult = {
    data: [
      {
        ...measurement,
        result_data: {
          rtt_avg_ms: null,
          packet_loss_pct: 100,
        },
      },
    ],
    error: null,
  };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results[0].metrics.rtt_avg_ms.value).toBeNull();
});

// Zero metric value
test("preserves zero metric values", async () => {
  queryResult = { data: [measurement], error: null };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results[0].metrics.packet_loss_pct.value).toBe(0);
});

// Failed measurement
test("returns a failed measurement with empty metrics", async () => {
  queryResult = {
    data: [
      {
        ...measurement,
        status: "failed",
        result_data: {},
      },
    ],
    error: null,
  };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results[0].status).toBe("failed");
  expect(data.results[0].metrics).toEqual({});
});

// Different revision definitions
test("uses the metric definition from each revision", async () => {
  queryResult = {
    data: [
      measurement,
      {
        ...measurement,
        id: "measurement-2",
        result_data: {
          rtt_avg_ms: 0.02,
        },
        test_revisions: {
          ...measurement.test_revisions,
          version_number: 2,
          definition: {
            metrics: {
              rtt_avg_ms: {
                label: "Latency",
                unit: "s",
              },
            },
          },
        },
      },
    ],
    error: null,
  };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results[0].revision_number).toBe(1);
  expect(data.results[0].metrics.rtt_avg_ms.label).toBe("Average latency");
  expect(data.results[0].metrics.rtt_avg_ms.unit).toBe("ms");

  expect(data.results[1].revision_number).toBe(2);
  expect(data.results[1].metrics.rtt_avg_ms.label).toBe("Latency");
  expect(data.results[1].metrics.rtt_avg_ms.unit).toBe("s");
});

// Unused metric definition
test("only returns metrics with measured values", async () => {
  queryResult = {
    data: [
      {
        ...measurement,
        result_data: {
          rtt_avg_ms: 18.4,
        },
      },
    ],
    error: null,
  };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results[0].metrics).toEqual({
    rtt_avg_ms: {
      label: "Average latency",
      unit: "ms",
      value: 18.4,
    },
  });
});

// Missing metric definition
test("skips metrics without a matching own definition", async () => {
  queryResult = {
    data: [
      {
        ...measurement,
        result_data: {
          rtt_avg_ms: 18.4,
          undefined_metric: 10,
          toString: 1,
        },
      },
    ],
    error: null,
  };

  const response = await GET();
  const data = await response.json();

  expect(response.status).toBe(200);
  expect(data.results[0].metrics).toEqual({
    rtt_avg_ms: {
      label: "Average latency",
      unit: "ms",
      value: 18.4,
    },
  });
});

// Failed Supabase response
test("returns 500 when Supabase returns an error", async () => {
  queryResult = { data: null, error: new Error("Failed to fetch") };

  const response = await GET();

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: "Failed to retrieve measurement",
  });
});

// Query ordering and limit
test("requests the latest 100 measurements in stable order", async () => {
  queryResult = { data: [], error: null };

  const response = await GET();

  expect(response.status).toBe(200);
  expect(queryCalls.table).toBe("measurements");
  expect(queryCalls.select).toBe(
    [
      "id",
      "started_at",
      "status",
      "result_data",
      "probes!measurements_probe_id_fkey(name)",
      "test_revisions!measurements_test_revision_id_fkey(version_number,definition,tests(name))",
    ].join(","),
  );
  expect(queryCalls.orders).toEqual([
    { column: "received_at", ascending: false },
    { column: "id", ascending: false },
  ]);
  expect(queryCalls.limit).toBe(100);
});
