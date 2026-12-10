// Noor family groups: tiny shared-prayer-progress service (Netlify Functions + Blobs).
// One blob per member, so two people updating at once never overwrite each other.
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes } from "node:crypto";

export const config = { path: "/api/family" };

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
const fail = (msg, status = 400) => json({ error: msg }, status);

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
const MAX_MEMBERS = 12;
const KEEP_DAYS = 14;
const sha = (s) => createHash("sha256").update(s).digest("hex");
const newCode = () => Array.from(randomBytes(6), (b) => ALPHA[b % ALPHA.length]).join("");
const newToken = () => randomBytes(24).toString("hex");
const newId = () => randomBytes(6).toString("hex");
const cleanName = (s, d) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 24) || d;
const cleanCode = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
const dateRe = /^\d{4}-\d{2}-\d{2}$/;

function store() {
  return globalThis.__NOOR_STORE__ || getStore({ name: "noor-family", consistency: "strong" });
}
const metaKey = (c) => `g/${c}/meta`;
const memKey = (c, id) => `g/${c}/m/${id}`;

async function members(st, code) {
  const { blobs } = await st.list({ prefix: `g/${code}/m/` });
  const out = [];
  for (const b of blobs) {
    const m = await st.get(b.key, { type: "json" });
    if (m) out.push(m);
  }
  return out;
}
const publicView = (meta, list, me) => ({
  code: meta.code,
  groupName: meta.name,
  ownerId: meta.ownerId,
  you: me,
  serverTime: Date.now(),
  members: list
    .sort((a, b) => a.joined - b.joined)
    .map((m) => ({ id: m.id, name: m.name, days: m.days || {}, joined: m.joined, updated: m.updated || 0 })),
});

function sanitizeDays(days) {
  const out = {};
  if (days && typeof days === "object") {
    for (const [d, v] of Object.entries(days)) {
      if (dateRe.test(d)) out[d] = Math.max(0, Math.min(31, Number(v) | 0));
    }
  }
  return out;
}
function mergeDays(old, inc) {
  const all = { ...(old || {}), ...inc };
  const keys = Object.keys(all).sort().slice(-KEEP_DAYS);
  const out = {};
  for (const k of keys) out[k] = all[k];
  return out;
}

async function auth(st, body) {
  const code = cleanCode(body.code);
  if (code.length !== 6) return { err: fail("Invalid code") };
  const meta = await st.get(metaKey(code), { type: "json" });
  if (!meta) return { err: fail("Group not found", 404) };
  const m = await st.get(memKey(code, String(body.id || "")), { type: "json" });
  if (!m || m.th !== sha(String(body.token || ""))) return { err: fail("Not allowed", 403) };
  return { code, meta, m };
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return fail("POST only", 405);
  let body;
  try {
    const txt = await req.text();
    if (txt.length > 8000) return fail("Too large", 413);
    body = JSON.parse(txt);
  } catch {
    return fail("Bad request");
  }
  const st = store();
  const act = body.action;

  if (act === "create") {
    let code;
    for (let i = 0; i < 6; i++) {
      const c = newCode();
      if (!(await st.get(metaKey(c)))) { code = c; break; }
    }
    if (!code) return fail("Try again", 503);
    const id = newId(), token = newToken(), now = Date.now();
    const meta = { code, name: cleanName(body.groupName, "Family"), ownerId: id, created: now };
    const me = { id, name: cleanName(body.name, "Me"), th: sha(token), joined: now, updated: now, days: sanitizeDays(body.days) };
    await st.setJSON(metaKey(code), meta);
    await st.setJSON(memKey(code, id), me);
    return json({ ...publicView(meta, [me], id), id, token });
  }

  if (act === "join") {
    const code = cleanCode(body.code);
    const meta = code.length === 6 ? await st.get(metaKey(code), { type: "json" }) : null;
    if (!meta) return fail("Group not found. Check the code.", 404);
    const list = await members(st, code);
    if (list.length >= MAX_MEMBERS) return fail("This group is full", 409);
    const id = newId(), token = newToken(), now = Date.now();
    const me = { id, name: cleanName(body.name, "Member"), th: sha(token), joined: now, updated: now, days: sanitizeDays(body.days) };
    await st.setJSON(memKey(code, id), me);
    return json({ ...publicView(meta, [...list, me], id), id, token });
  }

  const a = await auth(st, body);
  if (a.err) return a.err;
  const { code, meta, m } = a;

  if (act === "sync") {
    if (body.name !== undefined) m.name = cleanName(body.name, m.name);
    if (body.days) m.days = mergeDays(m.days, sanitizeDays(body.days));
    m.updated = Date.now();
    await st.setJSON(memKey(code, m.id), m);
    if (body.groupName !== undefined && meta.ownerId === m.id) {
      meta.name = cleanName(body.groupName, meta.name);
      await st.setJSON(metaKey(code), meta);
    }
  } else if (act === "remove") {
    const target = String(body.targetId || "");
    if (meta.ownerId !== m.id || target === m.id) return fail("Only the group owner can remove others", 403);
    await st.delete(memKey(code, target));
  } else if (act === "leave") {
    await st.delete(memKey(code, m.id));
    const rest = await members(st, code);
    if (!rest.length) await st.delete(metaKey(code));
    else if (meta.ownerId === m.id) {
      meta.ownerId = rest.sort((x, y) => x.joined - y.joined)[0].id;
      await st.setJSON(metaKey(code), meta);
    }
    return json({ ok: true });
  } else if (act !== "state") {
    return fail("Unknown action");
  }

  const list = await members(st, code);
  return json(publicView(meta, list, m.id));
};
