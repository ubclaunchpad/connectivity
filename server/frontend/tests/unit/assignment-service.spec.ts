import { expect, test } from "@playwright/test";

import { Module } from "node:module";
import type {
  SaveAssignmentInput,
  SaveAssignmentResult,
  SaveProbeAssignment,
} from "../../server/assignments/types";

// Load the service with fake data access before its real server-only dependency loads.
let saveAssignment: SaveProbeAssignment;
const dataPath = require.resolve("../../server/assignments/data");
const originalData = require.cache[dataPath];
const fakeData = new Module(dataPath);
fakeData.filename = dataPath;
fakeData.exports = {
  saveProbeAssignment: (input: SaveAssignmentInput) => saveAssignment(input),
};
fakeData.loaded = true;
require.cache[dataPath] = fakeData;

function loadService(): typeof import("../../server/assignments/service") {
  try {
    return require("../../server/assignments/service");
  } finally {
    if (originalData) require.cache[dataPath] = originalData;
    else delete require.cache[dataPath];
  }
}

const { AssignmentNotFoundError, InvalidAssignmentInputError, setProbeAssignment } =
  loadService();

const probeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const revisionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function fakeSave(saveResult: SaveAssignmentResult) {
  const saves: SaveAssignmentInput[] = [];
  saveAssignment = async (input) => {
    saves.push(input);
    return saveResult;
  };
  return { saves };
}

test("sets the 300-second interval and clears both assignment fields", async () => {
  const assigned = fakeSave({
    kind: "saved",
    assignment: { testRevisionId: revisionId },
  });
  expect(
    await setProbeAssignment(probeId, revisionId),
  ).toEqual({ testRevisionId: revisionId });
  expect(assigned.saves[0]).toEqual({
    probeId,
    testRevisionId: revisionId,
    intervalSeconds: 300,
  });

  const cleared = fakeSave({
    kind: "saved",
    assignment: { testRevisionId: null },
  });
  expect(await setProbeAssignment(probeId, null)).toBeNull();
  expect(cleared.saves[0]).toEqual({
    probeId,
    testRevisionId: null,
    intervalSeconds: null,
  });
});

test("rejects invalid IDs before accessing data", async () => {
  const fake = fakeSave({ kind: "probe_not_found" });

  await expect(
    setProbeAssignment("invalid", null),
  ).rejects.toBeInstanceOf(InvalidAssignmentInputError);
  await expect(
    setProbeAssignment(probeId, "invalid"),
  ).rejects.toBeInstanceOf(InvalidAssignmentInputError);
  expect(fake.saves).toHaveLength(0);
});

test("reports unknown probes and revisions", async () => {
  for (const result of [
    { kind: "probe_not_found" },
    { kind: "revision_not_found" },
  ] satisfies SaveAssignmentResult[]) {
    fakeSave(result);
    await expect(
      setProbeAssignment(probeId, revisionId),
    ).rejects.toBeInstanceOf(AssignmentNotFoundError);
  }
});
