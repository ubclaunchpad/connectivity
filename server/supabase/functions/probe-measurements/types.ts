// Shared measurement upload shapes.

export type JsonObject = Record<string, unknown>;

export const STATUSES = ["completed", "failed", "timeout"] as const;
export type MeasurementStatus = (typeof STATUSES)[number];

export interface Location {
  latitude: number;
  longitude: number;
  accuracy_m?: number;
}

export interface Measurement {
  schema_version: number;
  id: string;
  probe_id: string;
  test_revision_id: string;
  started_at: string;
  finished_at: string;
  status: MeasurementStatus;
  result_code: number | null;
  result_data: JsonObject;
  location: Location | null;
}
