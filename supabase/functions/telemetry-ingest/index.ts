import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const boundedText = (v: unknown, n: number) => typeof v === "string" ? v.slice(0, n) : null;
const finite = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? v : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Sign in required" }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Server is not configured" }, 500);

  const caller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: { user }, error: userError } = await caller.auth.getUser();
  if (userError || !user) return json({ error: "Invalid session" }, 401);

  let input: Record<string, unknown>;
  try {
    if (Number(req.headers.get("content-length") || 0) > 16000) return json({ error: "Payload too large" }, 413);
    input = await req.json();
  } catch { return json({ error: "Invalid JSON" }, 400); }

  const speed = finite(input.speed_kmh);
  const latitude = finite(input.latitude);
  const longitude = finite(input.longitude);
  if (speed !== null && (speed < 0 || speed > 300)) return json({ error: "Invalid speed" }, 400);
  if ((latitude === null) !== (longitude === null)) return json({ error: "Both coordinates are required together" }, 400);
  if (latitude !== null && (latitude < -90 || latitude > 90 || longitude! < -180 || longitude! > 180)) return json({ error: "Invalid coordinates" }, 400);
  const game = input.game === "ATS" ? "ATS" : input.game === "ETS2" ? "ETS2" : null;
  if (!game) return json({ error: "Unsupported game" }, 400);

  const event = {
    driver_id: user.id,
    game,
    speed_kmh: speed,
    truck_name: boundedText(input.truck_name, 100),
    job_source: boundedText(input.job_source, 100),
    job_destination: boundedText(input.job_destination, 100),
    latitude,
    longitude,
    event_payload: {},
  };
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { error } = await admin.from("telemetry_events").insert(event);
  if (error) {
    console.error("Telemetry insert failed", error.message);
    return json({ error: "Could not store telemetry" }, 500);
  }
  return json({ ok: true, received_at: new Date().toISOString() }, 201);
});
