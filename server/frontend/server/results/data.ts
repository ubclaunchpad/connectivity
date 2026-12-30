import { createSupabaseClient } from "@/server/supabase/client";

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

export type MeasurementResult = {
  id: string;
  probe_name: string;
  test_name: string;
  revision_number: number;
  started_at: string;
  status: string;
  metrics: Record<
    string,
    {
      label: string;
      unit: string;
      value: unknown;
    }
  >;
};

const measurementColumns = [
  "id",
  "started_at",
  "status",
  "result_data",
  "probes!measurements_probe_id_fkey(name)",
  "test_revisions!measurements_test_revision_id_fkey(version_number,definition,tests(name))",
].join(",");

export async function fetchRecentMeasurements(): Promise<MeasurementResult[]> {
  const supabase = createSupabaseClient();
  const { data, error } = await supabase
    .from("measurements")
    .select(measurementColumns)
    .order("received_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);

  if (error) throw error;

  return ((data ?? []) as unknown as MeasurementRow[]).map((measurement) => {
    const definitions = measurement.test_revisions.definition.metrics;
    const values = measurement.result_data;

    const metrics: MeasurementResult["metrics"] = Object.create(null);
    for (const name of Object.keys(values)) {
      if (!Object.hasOwn(definitions, name)) {
        continue;
      }

      metrics[name] = {
        label: definitions[name].label,
        unit: definitions[name].unit,
        value: values[name],
      };
    }

    return {
      id: measurement.id,
      probe_name: measurement.probes.name,
      test_name: measurement.test_revisions.tests.name,
      revision_number: measurement.test_revisions.version_number,
      started_at: measurement.started_at,
      status: measurement.status,
      metrics,
    };
  });
}
