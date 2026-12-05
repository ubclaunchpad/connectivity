import {
  fetchProbes,
  fetchTestRevisions,
  saveProbeAssignment,
} from "./data";
import type { SavedAssignment, SaveProbeAssignment } from "./types";

const assignmentIntervalSeconds = 300;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class InvalidAssignmentInputError extends Error {}
export class AssignmentNotFoundError extends Error {}

export function listProbes() {
  return fetchProbes();
}

export function listTestRevisions() {
  return fetchTestRevisions();
}

export async function setProbeAssignment(
  probeId: string,
  testRevisionId: string | null,
  saveAssignment: SaveProbeAssignment = saveProbeAssignment,
): Promise<SavedAssignment | null> {
  if (!uuidPattern.test(probeId)) {
    throw new InvalidAssignmentInputError("Invalid probe ID");
  }
  if (testRevisionId !== null && !uuidPattern.test(testRevisionId)) {
    throw new InvalidAssignmentInputError("Invalid test revision ID");
  }

  const result = await saveAssignment({
    probeId,
    testRevisionId,
    intervalSeconds: testRevisionId === null ? null : assignmentIntervalSeconds,
  });

  if (result.kind === "probe_not_found") {
    throw new AssignmentNotFoundError("Unknown probe");
  }
  if (result.kind === "revision_not_found") {
    throw new AssignmentNotFoundError("Unknown test revision");
  }

  return result.assignment.testRevisionId === null ? null : result.assignment;
}
