// The Scoop: anonymous opt-in notifications when a new issue goes live, and opt-in halfway reminders.
// No names, emails, locations or reading lists are stored: only the browser's push address and keys, whether
// reminders are on, and the number of the latest issue that device got halfway through.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
import { daysLeft, reminderText, ukNow } from "./reminder.ts";

const APP = "https://sami4290.github.io/the-scoop/";
const ORIGIN = "https://sami4290.github.io";
const PUSH_HOSTS = [/\.googleapis\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /\.mozilla\.com$/, /\.mozaws\.net$/, /\.notify\.windows\.com$/];
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function config() {
  let { data: c, error } = await db.from("push_config").select("*").eq("id", 1).single();
  if (error) throw error;
  if (!c.vapid_public) {
    const k = webpush.generateVAPIDKeys();
    await db.from("push_config").update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).eq("id", 1).is("vapid_public", null);
    ({ data: c } = await db.from("push_config").select("*").eq("id", 1).single());
  }
  webpush.setVapidDetails(APP, c.vapid_public, c.vapid_private);
  return c;
}

function okEndpoint(e: unknown) {
  if (typeof e !== "string" || e.length > 1000) return false;
  try { const u = new URL(e); return u.protocol === "https:" && PUSH_HOSTS.some((r) => r.test(u.hostname)); } catch { return false; }
}

// Why a send failed: status code and the push service's short reason. No device details are kept.
function reason(e: unknown, endpoint: string) {
  const x = e as { statusCode?: number; body?: string; message?: string };
  let host = ""; try { host = new URL(endpoint).hostname; } catch { /* ignore */ }
  return { code: x.statusCode ?? null, host, why: String(x.body || x.message || e).slice(0, 200) };
}

type Sub = { endpoint: string; p256dh: string; auth: string; remind: boolean; half_issue: number | null };

/** Sends one message to every subscribed device that `want` accepts. */
async function sendAll(message: Record<string, unknown>, ttl: number, want: (s: Sub) => boolean = () => true) {
  const payload = JSON.stringify(message);
  // The whole list is read before anything is sent, so removing dead addresses can't shift later pages.
  const all: Sub[] = [];
  for (let from = 0; ; from += 500) {
    const { data: subs, error } = await db.from("push_subs").select("endpoint,p256dh,auth,remind,half_issue").order("endpoint").range(from, from + 499);
    if (error) throw error;
    all.push(...(subs ?? []) as Sub[]);
    if (!subs || subs.length < 500) break;
  }
  const list = all.filter(want);
  let sent = 0, gone = 0, failed = 0;
  const errors: ReturnType<typeof reason>[] = [];
  for (let i = 0; i < list.length; i += 500) {
    await Promise.all(list.slice(i, i + 500).map(async (s) => {
      try {
        // No Topic header: Apple's push service rejects it (BadWebPushTopic).
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: ttl, urgency: "normal" });
        sent++;
        await db.from("push_subs").update({ last_sent: new Date().toISOString() }).eq("endpoint", s.endpoint);
      } catch (e) {
        const r = reason(e, s.endpoint);
        console.error("push failed", JSON.stringify(r));
        if (r.code === 404 || r.code === 410) { gone++; await db.from("push_subs").delete().eq("endpoint", s.endpoint); } else { failed++; if (errors.length < 20) errors.push(r); }
      }
    }));
  }
  return { sent, gone, failed, errors };
}

async function liveIssue() {
  const r = await fetch(APP + "issue.json?t=" + Date.now(), { headers: { "Cache-Control": "no-cache" } });
  if (!r.ok) return { error: json({ error: "issue not reachable", status: r.status }, 502) };
  const d = await r.json();
  const n = Number(d.issue);
  if (d.status !== "published" || !Number.isInteger(n)) return { error: json({ skipped: "not a published issue" }) };
  return { n, weekOf: d.weekOf };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const c = await config();
    if (req.method === "GET") return json({ key: c.vapid_public });
    const b = await req.json().catch(() => ({}));
    if (b.action === "subscribe") {
      const s = b.sub;
      if (!okEndpoint(s?.endpoint) || typeof s?.keys?.p256dh !== "string" || typeof s?.keys?.auth !== "string" || s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return json({ error: "bad subscription" }, 400);
      const row: Record<string, unknown> = { endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth };
      // Left out by older copies of the app, in which case what is stored stays as it is.
      if (typeof b.remind === "boolean") {
        row.remind = b.remind;
        row.half_issue = b.remind && Number.isInteger(b.half) && b.half > 0 && b.half < 100000 ? b.half : null;
      }
      const { error } = await db.from("push_subs").upsert(row);
      return error ? json({ error: "save failed" }, 500) : json({ ok: true });
    }
    if (b.action === "unsubscribe") {
      if (!okEndpoint(b.endpoint)) return json({ error: "bad endpoint" }, 400);
      await db.from("push_subs").delete().eq("endpoint", b.endpoint);
      return json({ ok: true });
    }
    if (b.action === "check") {
      // Safe for anyone to call: it only sends when a newer issue is live, and only once per issue.
      const { n, error } = await liveIssue();
      if (error) return error;
      if (c.last_issue == null) { await db.from("push_config").update({ last_issue: n }).eq("id", 1).is("last_issue", null); return json({ baseline: n }); }
      if (n <= c.last_issue) return json({ current: n, already: c.last_issue });
      const { data: claimed } = await db.from("push_config").update({ last_issue: n }).eq("id", 1).lt("last_issue", n).select("id");
      if (!claimed?.length) return json({ current: n, raced: true });
      return json({ issue: n, ...(await sendAll({ title: "The Scoop", body: `📰 Issue ${n} is out! Your week, served fresh.`, url: APP, tag: `issue-${n}` }, 172800)) });
    }
    if (b.action === "remind") {
      // Safe for anyone to call: it only sends at 4pm UK on the last three days of an issue, and only once a day.
      const now = new Date();
      const { n, weekOf, error } = await liveIssue();
      if (error) return error;
      const left = daysLeft(weekOf, now);
      if (!left) return json({ skipped: "no reminder due" });
      const today = ukNow(now).date;
      const { data: claimed } = await db.from("push_config").update({ last_remind: today }).eq("id", 1).or(`last_remind.is.null,last_remind.lt.${today}`).select("id");
      if (!claimed?.length) return json({ skipped: "already sent today" });
      // Kept for four hours only, so a phone that was switched off never gets it late at night.
      return json({ issue: n, left, ...(await sendAll({ title: "The Scoop", body: reminderText(n!, left), url: APP + "#home", tag: "halfway", renotify: true }, 14400, (s) => s.remind && (s.half_issue ?? 0) < n!)) });
    }
    if (b.action === "test") {
      if (typeof b.token !== "string" || b.token !== c.admin_token) return json({ error: "forbidden" }, 403);
      const { count } = await db.from("push_subs").select("*", { count: "exact", head: true });
      if (b.dry) return json({ subscribers: count });
      const payload = JSON.stringify({ title: "The Scoop", body: "🔔 Test: notifications are working. Your next Scoop will arrive like this.", url: APP, tag: "test" });
      let sent = 0, failed = 0;
      const errors: ReturnType<typeof reason>[] = [];
      const { data: subs } = await db.from("push_subs").select("endpoint,p256dh,auth").limit(20);
      for (const s of subs ?? []) { try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 }); sent++; } catch (e) { failed++; errors.push(reason(e, s.endpoint)); } }
      return json({ subscribers: count, sent, failed, errors });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "server error" }, 500);
  }
});
