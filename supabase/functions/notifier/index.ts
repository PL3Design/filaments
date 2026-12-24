// Notifications de l'app filaments (Web Push).
// Appelée par la base (déclencheur sur printer_status, en-tête x-notif-secret) ou par l'app (clé publique, test).
// Aucun secret ici : ils sont dans la table push_config, lisible seulement par le serveur.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as webpush from "npm:web-push@4.0.0";
import { HOTES, message } from "./message.ts";
import { type Bobine, bobinesBasses, type Commande, type Ligne, messageStock, nouvelles, type Piece, piecesBasses } from "./stock.ts";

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

// Lit toutes les lignes (le serveur en rend 1000 à la fois), sans les photos.
async function toutes(table: string, champs: string, user: string, kind?: string) {
  const out: unknown[] = [];
  for (let i = 0;; i += 1000) {
    let q = db.from(table).select(champs).eq("user_id", user);
    if (kind) q = q.eq("data->>kind", kind);
    const r = await q.order("id").range(i, i + 999);
    if (r.error) throw r.error;
    out.push(...r.data);
    if (r.data.length < 1000) return out;
  }
}

/** Résumé quotidien : seulement ce qui est devenu bas depuis le dernier résumé reçu. essai : montre le résumé sans rien envoyer. */
async function resumeStock(c: { vapid_public: string; vapid_private: string }, essai: boolean) {
  const l = await db.from("push_subs").select("id,user_id,endpoint,p256dh,auth,stock_fil,stock_elec").or("stock_fil.eq.true,stock_elec.eq.true");
  if (l.error) throw l.error;
  const bilan = [];
  for (const u of new Set(l.data.map((s) => s.user_id as string))) {
    const subs = l.data.filter((s) => s.user_id === u);
    const b = "id,brand:data->>brand,mat:data->>mat,color:data->>color,cv:data->>cv,hex:data->>hex";
    const [S, O, E, v] = await Promise.all([
      toutes("spools", b + ",pct:data->>pct", u) as Promise<Bobine[]>,
      toutes("quotes", b + ",st:data->>st", u, "ord") as Promise<Commande[]>,
      toutes("electronics", "id,name:data->>name,qty:data->>qty,low:data->>low", u) as Promise<Piece[]>,
      db.from("stock_vu").select("fil,elec").eq("user_id", u).maybeSingle(),
    ]);
    if (v.error) throw v.error;
    const bas = { fil: bobinesBasses(S, O), elec: piecesBasses(E) };
    const vu = { fil: (v.data?.fil ?? []) as string[], elec: (v.data?.elec ?? []) as string[] };
    const neuf = { fil: nouvelles(bas.fil, vu.fil), elec: nouvelles(bas.elec, vu.elec) };
    if (essai) {
      bilan.push({ essai: messageStock(neuf.fil, neuf.elec), lignes: [S.length, O.length, E.length] });
      continue;
    }
    const recu = { fil: false, elec: false };
    let envoyes = 0;
    for (const s of subs) {
      const f: Ligne[] = s.stock_fil ? neuf.fil : [], e: Ligne[] = s.stock_elec ? neuf.elec : [];
      if (!f.length && !e.length) continue;
      if ((await envoyer(c, s, messageStock(f, e), 12 * 3600)).ok) {
        envoyes++;
        if (f.length) recu.fil = true;
        if (e.length) recu.elec = true;
      }
    }
    // On retient ce qui est encore bas ; les nouveautés seulement si un appareil les a reçues.
    const garder = (k: "fil" | "elec") => bas[k].map((x) => x.id).filter((id) => recu[k] || vu[k].includes(id));
    const r = await db.from("stock_vu").upsert({ user_id: u, fil: garder("fil"), elec: garder("elec"), maj: new Date().toISOString() });
    if (r.error) throw r.error;
    bilan.push({ bobines: neuf.fil.length, pieces: neuf.elec.length, envoyes });
  }
  return bilan;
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
    if (b.type === "stock") return rep({ bilan: await resumeStock(c, b.essai === true) });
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
