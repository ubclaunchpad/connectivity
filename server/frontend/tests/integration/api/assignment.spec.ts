import { expect, test } from "@playwright/test";

const probeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const testId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const revisionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const distinctRevisionId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const unknownRevisionId = "99999999-9999-4999-8999-999999999999";
const unknownProbeId = "99999999-9999-4999-8999-999999999998";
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
      {
        id: distinctRevisionId,
        test_id: testId,
        test_name: "Ping",
        version_number: 2,
      },
    ]),
  );
});

test("PUT /api/probes/:probeId/assignment assigns, rejects unknown revisions, clears, and restores", async ({
  request,
}) => {
  async function expectProbeAssignment(
    expected:
      | {
          test_revision_id: string;
          test_name: string;
          version_number: number;
        }
      | null,
  ) {
    const probesResponse = await request.get("/api/probes");
    expect(probesResponse.ok()).toBeTruthy();
    expect((await probesResponse.json()).probes).toEqual(
      expect.arrayContaining([
        {
          id: probeId,
          name: "Local synthetic ping probe",
          assignment: expected,
        },
      ]),
    );
  }

  try {
    await test.step("assign a distinct synthetic revision", async () => {
      const assignResponse = await request.put(assignmentPath, {
        data: { test_revision_id: distinctRevisionId },
      });
      expect(assignResponse.ok()).toBeTruthy();
      expect(await assignResponse.json()).toEqual({
        assignment: { test_revision_id: distinctRevisionId },
      });
    });

    await test.step("read back the assigned revision", async () => {
      await expectProbeAssignment({
        test_revision_id: distinctRevisionId,
        test_name: "Ping",
        version_number: 2,
      });
    });

    await test.step("reject an unknown revision and preserve the assignment", async () => {
      const unknownRevisionResponse = await request.put(assignmentPath, {
        data: { test_revision_id: unknownRevisionId },
      });
      expect(unknownRevisionResponse.status()).toBe(404);
      expect(await unknownRevisionResponse.json()).toEqual({
        error: "Unknown test revision",
      });
      await expectProbeAssignment({
        test_revision_id: distinctRevisionId,
        test_name: "Ping",
        version_number: 2,
      });
    });

    await test.step("reject an unknown probe and preserve the assignment", async () => {
      const unknownProbeResponse = await request.put(
        `/api/probes/${unknownProbeId}/assignment`,
        { data: { test_revision_id: distinctRevisionId } },
      );
      expect(unknownProbeResponse.status()).toBe(404);
      expect(await unknownProbeResponse.json()).toEqual({
        error: "Unknown probe",
      });
      await expectProbeAssignment({
        test_revision_id: distinctRevisionId,
        test_name: "Ping",
        version_number: 2,
      });
    });

    await test.step("clear the assignment", async () => {
      const clearResponse = await request.put(assignmentPath, {
        data: { test_revision_id: null },
      });
      expect(clearResponse.ok()).toBeTruthy();
      expect(await clearResponse.json()).toEqual({ assignment: null });
    });

    await test.step("read back the cleared assignment", async () => {
      await expectProbeAssignment(null);
    });
  } finally {
    await test.step("restore the seeded assignment", async () => {
      const restoreResponse = await request.put(assignmentPath, {
        data: { test_revision_id: revisionId },
      });
      expect(restoreResponse.ok()).toBeTruthy();
      expect(await restoreResponse.json()).toEqual({
        assignment: { test_revision_id: revisionId },
      });
      await expectProbeAssignment({
        test_revision_id: revisionId,
        test_name: "Ping",
        version_number: 1,
      });
    });
  }
});
