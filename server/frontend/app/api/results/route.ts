import { fetchRecentMeasurements } from "@/server/results/data";

/**
 * GET /api/results
 *
 * Lists recent measurements for the local results view.
 *
 * @returns A `results` array or `500` on failure.
 */
export async function GET() {
  try {
    return Response.json({ results: await fetchRecentMeasurements() });
  } catch (error) {
    console.error("Unable to list recent measurements", error);
    return Response.json(
      { error: "Failed to retrieve measurement" },
      { status: 500 },
    );
  }
}
