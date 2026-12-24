// Notifications de l'app filaments (Web Push).
// Appelée par la base (déclencheur sur printer_status, en-tête x-notif-secret) ou par l'app (clé publique, test).
// Aucun secret ici : ils sont dans la table push_config, lisible seulement par le serveur.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as webpush from "npm:web-push@4.0.0";
import { HOTES, message } from "./message.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const rep = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const cleServeur = () => {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
    if (k) return k as string;
  } catch { /* ancienne clé plus bas */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, cleServeur(), { auth: { persistSession: false } });

async function config() {
  const lire = async () => {
    const r = await db.from("push_config").select("secret,vapid_public,vapid_private").eq("id", 1).single();
    if (r.error) throw r.error;
    return r.data;
  };
  let c = await lire();
  if (!c.vapid_public) {
    // Première utilisation : la paire de clés est créée ici et ne sort jamais du serveur.
    const k = webpush.generateVAPIDKeys();
    const r = await db.from("push_config").update({ vapid_public: k.publicKey, vapid_private: k.privateKey })
      .eq("id", 1).is("vapid_public", null);
    if (r.error) throw r.error;
    c = await lire();
  }
  return c;
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

async function envoyer(c: { vapid_public: string; vapid_private: string }, s: Sub, m: object, ttl: number) {
  let statut = 0, err: string | null = null;
  try {
    if (!HOTES.test(new URL(s.endpoint).hostname)) throw new Error("service de notifications inconnu");
    const d = webpush.generateRequestDetails(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      JSON.stringify(m),
      {
        vapidDetails: { subject: "https://pl3design.github.io/filaments/", publicKey: c.vapid_public, privateKey: c.vapid_private },
        TTL: ttl,
        urgency: "high",
      },
    );
    const h = { ...d.headers } as Record<string, string>;
    delete h["Content-Length"];
    const r = await fetch(d.endpoint, { method: "POST", headers: h, body: d.body, redirect: "manual", signal: AbortSignal.timeout(15000) });
    statut = r.status;
    if (!r.ok) err = `${r.status} ${(await r.text()).slice(0, 200)}`;
  } catch (e) {
    err = String((e as Error)?.message ?? e).slice(0, 200);
  }
  if (statut === 404 || statut === 410) await db.from("push_subs").delete().eq("id", s.id); // appareil désabonné
  else await db.from("push_subs").update(err ? { derniere_erreur: err } : { dernier_envoi: new Date().toISOString(), derniere_erreur: null }).eq("id", s.id);
  if (err) console.error("envoi", s.id, err);
  return { ok: !err, statut };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return rep({ erreur: "méthode" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.action === "cle") return rep({ cle: (await config()).vapid_public });

    if (b.action === "test") {
      const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      const u = await db.auth.getUser(jwt);
      if (u.error || !u.data.user) return rep({ erreur: "non autorisé" }, 401);
      const s = await db.from("push_subs").select("id,endpoint,p256dh,auth").eq("user_id", u.data.user.id)
        .eq("endpoint", String(b.endpoint ?? "")).maybeSingle();
      if (s.error) throw s.error;
      if (!s.data) return rep({ erreur: "appareil non inscrit" }, 404);
      const r = await envoyer(await config(), s.data, message({ type: "test" }), 300);
      return rep(r, r.ok ? 200 : 502);
    }

    const c = await config();
    if (!c.secret || req.headers.get("x-notif-secret") !== c.secret) return rep({ erreur: "non autorisé" }, 401);
    if (!["fini", "pause", "echec"].includes(b.type) || !b.user_id) return rep({ erreur: "demande invalide" }, 400);
    const l = await db.from("push_subs").select("id,endpoint,p256dh,auth").eq("user_id", b.user_id)
      .eq(b.type === "fini" ? "fini" : "arret", true);
    if (l.error) throw l.error;
    const m = message(b);
    const r = await Promise.all(l.data.map((s) => envoyer(c, s, m, 12 * 3600)));
    return rep({ appareils: r.length, envoyes: r.filter((x) => x.ok).length });
  } catch (e) {
    console.error(e);
    return rep({ erreur: "erreur interne" }, 500);
  }
});
