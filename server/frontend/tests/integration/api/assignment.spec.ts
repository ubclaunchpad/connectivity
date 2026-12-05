import { expect, test } from "@playwright/test";

const probeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const testId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const revisionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const assignmentPath = `/api/probes/${probeId}/assignment`;

test("GET /api/probes returns probes with their assignments", async ({
  request,
}) => {
  const probesResponse = await request.get("/api/probes");
  expect(probesResponse.ok()).toBeTruthy();
  expect((await probesResponse.json()).probes).toEqual(
    expect.arrayContaining([
      {
        id: probeId,
        name: "Local synthetic ping probe",
        assignment: {
          test_revision_id: revisionId,
          test_name: "Ping",
          version_number: 1,
        },
      },
    ]),
  );
});

test("GET /api/test-revisions returns available revisions", async ({
  request,
}) => {
  const revisionsResponse = await request.get("/api/test-revisions");
  expect(revisionsResponse.ok()).toBeTruthy();
  expect((await revisionsResponse.json()).test_revisions).toEqual(
    expect.arrayContaining([
      {
        id: revisionId,
        test_id: testId,
        test_name: "Ping",
        version_number: 1,
      },
    ]),
  );
});

test("PUT /api/probes/:probeId/assignment clears an assignment", async ({
  request,
}) => {
  try {
    await test.step("clear the assignment", async () => {
      const clearResponse = await request.put(assignmentPath, {
        data: { test_revision_id: null },
      });
      expect(clearResponse.ok()).toBeTruthy();
      expect(await clearResponse.json()).toEqual({ assignment: null });
    });

    await test.step("verify the probe is unassigned", async () => {
      const clearedProbesResponse = await request.get("/api/probes");
      expect(clearedProbesResponse.ok()).toBeTruthy();
      expect((await clearedProbesResponse.json()).probes).toEqual(
        expect.arrayContaining([
          {
            id: probeId,
            name: "Local synthetic ping probe",
            assignment: null,
          },
        ]),
      );
    });
  } finally {
    await test.step("restore the seeded assignment", async () => {
      const restoreResponse = await request.put(assignmentPath, {
        data: { test_revision_id: revisionId },
      });
      expect(restoreResponse.ok()).toBeTruthy();
    });
  }
});
