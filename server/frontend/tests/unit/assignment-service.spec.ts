import { expect, test } from "@playwright/test";

import {
  AssignmentNotFoundError,
  InvalidAssignmentInputError,
  setProbeAssignment,
} from "../../server/assignments/service";
import type {
  SaveAssignmentInput,
  SaveAssignmentResult,
  SaveProbeAssignment,
} from "../../server/assignments/types";

const probeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const revisionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function fakeSave(saveResult: SaveAssignmentResult) {
  const saves: SaveAssignmentInput[] = [];
  const save: SaveProbeAssignment = async (input) => {
    saves.push(input);
    return saveResult;
  };
  return { save, saves };
}

test("sets the 300-second interval and clears both assignment fields", async () => {
  const assigned = fakeSave({
    kind: "saved",
    assignment: { testRevisionId: revisionId },
  });
  expect(
    await setProbeAssignment(probeId, revisionId, assigned.save),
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
  expect(await setProbeAssignment(probeId, null, cleared.save)).toBeNull();
  expect(cleared.saves[0]).toEqual({
    probeId,
    testRevisionId: null,
    intervalSeconds: null,
  });
});

test("rejects invalid IDs before accessing data", async () => {
  const fake = fakeSave({ kind: "probe_not_found" });

  await expect(
    setProbeAssignment("invalid", null, fake.save),
  ).rejects.toBeInstanceOf(InvalidAssignmentInputError);
  await expect(
    setProbeAssignment(probeId, "invalid", fake.save),
  ).rejects.toBeInstanceOf(InvalidAssignmentInputError);
  expect(fake.saves).toHaveLength(0);
});

test("reports unknown probes and revisions", async () => {
  for (const result of [
    { kind: "probe_not_found" },
    { kind: "revision_not_found" },
  ] satisfies SaveAssignmentResult[]) {
    const fake = fakeSave(result);
    await expect(
      setProbeAssignment(probeId, revisionId, fake.save),
    ).rejects.toBeInstanceOf(AssignmentNotFoundError);
  }
});
