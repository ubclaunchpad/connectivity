import { expect, test } from "@playwright/test";

const completedMeasurementId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const nullLatencyMeasurementId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

test("GET /api/results returns seeded Ping measurements with null latency preserved", async ({
  request,
}) => {
  const response = await request.get("/api/results");

  expect(response.ok()).toBeTruthy();
  const { results } = await response.json();

  expect(results).toEqual(
    expect.arrayContaining([
      {
        id: completedMeasurementId,
        probe_name: "Local synthetic ping probe",
        test_name: "Ping",
        revision_number: 1,
        started_at: "2026-11-14T00:00:00+00:00",
        status: "completed",
        metrics: {
          rtt_avg_ms: {
            label: "Average latency",
            unit: "ms",
            value: 18.4,
          },
          packet_loss_pct: {
            label: "Packet loss",
            unit: "%",
            value: 0,
          },
        },
      },
      {
        id: nullLatencyMeasurementId,
        probe_name: "Local synthetic ping probe",
        test_name: "Ping",
        revision_number: 1,
        started_at: "2026-11-14T00:01:00+00:00",
        status: "completed",
        metrics: {
          rtt_avg_ms: {
            label: "Average latency",
            unit: "ms",
            value: null,
          },
          packet_loss_pct: {
            label: "Packet loss",
            unit: "%",
            value: 100,
          },
        },
      },
    ]),
  );
});
