# Pont imprimantes Bambu Lab -> app « Mes filaments 3D ».
# Écoute les imprimantes sur ton réseau et envoie leur état à ton compte. Il ne commande rien aux imprimantes.
# Au premier lancement, il pose quelques questions, puis garde les réponses dans pont_config.json, à côté de ce fichier.
# Ne partage jamais pont_config.json : il contient ton code personnel et les codes d'accès de tes imprimantes.
import datetime, json, os, re, socket, ssl, subprocess, sys, threading, time, urllib.error, urllib.request

URL = "https://pptqioprphtbaqmjlmkn.supabase.co"
CLE = "sb_publishable_1OL0UABuKK4p5McysXpWNg_jTZ-eGI9"  # clé publique de l'app, la même pour tout le monde
MODELES = ["A1 mini", "A1", "A2L", "P1P", "P1S", "P2S", "P3C", "X1", "X1C", "X1E", "X2D", "H2S", "H2D", "H2D Pro", "H2C", "H3C"]
MAXIMUM = 10  # imprimantes par compte
ICI = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(ICI, "pont_config.json")
PORT = int(os.environ.get("PONT_PORT", "8883"))
VERROU = int(os.environ.get("PONT_VERROU", "47831"))
URL = os.environ.get("PONT_URL", URL)
ENVOI_MIN = 10      # secondes entre deux envois
RAFRAICHIR = 300    # redemande l'état complet à l'imprimante
etats = {}
verrou = threading.Lock()


def ident(nom):
    """« A1 mini » -> « a1-mini », la clé utilisée par l'app."""
    return nom.lower().replace(" ", "-")


def log(msg):
    print(datetime.datetime.now().strftime("%H:%M:%S"), msg, flush=True)


def fin(msg):
    print("\n" + msg)
    try:
        input("Appuie sur Entrée pour fermer.")
    except (EOFError, KeyboardInterrupt):
        pass
    sys.exit(1)


def charger_mqtt():
    """Le seul module à ajouter à Python : installé tout seul la première fois."""
    try:
        import paho.mqtt.client as m
        return m
    except ImportError:
        pass
    print("Installation du module de connexion (une seule fois)…")
    r = subprocess.call([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "paho-mqtt"])
    try:
        import importlib, site
        importlib.invalidate_caches()
        if site.getusersitepackages() not in sys.path:
            sys.path.append(site.getusersitepackages())
        import paho.mqtt.client as m
        return m
    except ImportError:
        fin("Le module paho-mqtt ne s'est pas installé (code %s). Vérifie ta connexion Internet, puis relance." % r)


# ---------- envoi vers l'app ----------
class CodeRefuse(Exception):
    pass


def appeler(secret, pid, data):
    req = urllib.request.Request(URL + "/rest/v1/rpc/bridge_push",
        data=json.dumps({"p_secret": secret, "p_id": pid, "p_data": data}).encode(),
        headers={"apikey": CLE, "Authorization": "Bearer " + CLE, "Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=15).read()
    except urllib.error.HTTPError as ex:
        texte = ex.read().decode("utf-8", "replace")
        if "non autoris" in texte:
            raise CodeRefuse()
        raise RuntimeError(texte[:200] or str(ex))


def code_valide(secret):
    """Le nom d'imprimante vide est toujours refusé, mais seulement après la vérification du code : rien n'est écrit."""
    try:
        appeler(secret, "", {})
    except CodeRefuse:
        return False
    except RuntimeError as ex:
        if "id invalide" not in str(ex):
            raise
    return True


# ---------- lecture des imprimantes ----------
def plateaux(e):
    """Liste à plat des emplacements d'AMS, dans l'ordre : AMS 0, 1, 2…, puis AMS HT (128+)."""
    out = []
    for (a, t) in sorted(e["ams"], key=lambda k: (int(k[0]), int(k[1]))):
        v = e["ams"][(a, t)]
        col = (v.get("tray_color") or "")[:6]
        typ = v.get("tray_type") or ""
        out.append({"a": int(a), "i": int(t), "type": typ, "sub": v.get("tray_sub_brands") or "",
                    "color": ("#" + col.lower()) if col else "", "remain": v.get("remain"), "vide": not typ and not col})
    return out


def charge(e):
    p = e["etat"]
    ext = [{"type": v.get("tray_type") or "", "sub": v.get("tray_sub_brands") or "",
            "color": ("#" + v["tray_color"][:6].lower()) if v.get("tray_color") else "", "remain": v.get("remain")}
           for v in e["ext"].values() if v.get("tray_type") or v.get("tray_color")]
    return {"etat": p.get("gcode_state", ""), "pct": p.get("mc_percent"), "reste_min": p.get("mc_remaining_time"),
            "tache": p.get("subtask_name") or "", "couche": p.get("layer_num"), "couches": p.get("total_layer_num"),
            "buse": p.get("nozzle_temper"), "lit": p.get("bed_temper"), "buse_cible": p.get("nozzle_target_temper"),
            "lit_cible": p.get("bed_target_temper"), "chambre": p.get("chamber_temper"), "vitesse": p.get("spd_lvl"),
            "wifi": p.get("wifi_signal"), "erreur": p.get("print_error"), "plateaux": plateaux(e), "externes": ext}


CHAMPS = ("gcode_state", "mc_percent", "mc_remaining_time", "nozzle_temper", "bed_temper", "subtask_name", "layer_num",
          "total_layer_num", "nozzle_target_temper", "bed_target_temper", "chamber_temper", "spd_lvl", "wifi_signal", "print_error")
TIROIR = ("tray_type", "tray_sub_brands", "tray_color", "remain")


def fusion(e, d):
    pr = d.get("print")
    if not isinstance(pr, dict):
        return
    for k in CHAMPS:
        if k in pr:
            e["etat"][k] = pr[k]
    exts = [pr["vt_tray"]] if isinstance(pr.get("vt_tray"), dict) else []
    if isinstance(pr.get("vir_slot"), list):
        exts += [x for x in pr["vir_slot"] if isinstance(x, dict)]
    for t in exts:
        cur = e["ext"].setdefault(str(t.get("id", "254")), {})
        cur.update({k: t[k] for k in TIROIR if k in t})
    ams = pr.get("ams")
    for a in (ams.get("ams") or []) if isinstance(ams, dict) else []:
        for t in a.get("tray", []):
            cur = e["ams"].setdefault((a.get("id"), t.get("id")), {})
            cur.update({k: t[k] for k in TIROIR if k in t})
            # un emplacement vidé n'envoie parfois que son identifiant : on le considère vide
            if "tray_type" not in t and "tray_color" not in t and len(t) <= 2:
                cur.clear()


def neuf():
    return {"etat": {}, "ams": {}, "ext": {}, "dernier": None, "envoye": 0, "recu": 0}


def client(p, e, dit):
    """Prépare la connexion à une imprimante. dit(quoi) reçoit « ok », « refus » ou « perdue »."""
    rapport, demande = "device/%s/report" % p["serie"], "device/%s/request" % p["serie"]
    nom = "pont-%s-%d" % (ident(p["nom"]), os.getpid())
    try:
        c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=nom)
    except AttributeError:
        c = mqtt.Client(client_id=nom)
    c.username_pw_set("bblp", p["code"])
    # l'imprimante a un certificat maison, sur ton réseau local
    c.tls_set(cert_reqs=ssl.CERT_NONE)
    c.tls_insecure_set(True)
    c.reconnect_delay_set(min_delay=2, max_delay=60)
    c.tout = lambda: c.publish(demande, json.dumps({"pushing": {"sequence_id": "1", "command": "pushall"}}))

    def on_connect(cl, u, f, rc, *a):
        if str(rc) not in ("0", "Success"):
            dit("refus")
            return
        dit("ok")
        cl.subscribe(rapport)
        c.tout()

    def on_message(cl, u, m):
        try:
            d = json.loads(m.payload)
            with verrou:
                fusion(e, d)
                e["recu"] = time.time()
        except Exception:
            pass
    c.on_connect, c.on_message, c.on_disconnect = on_connect, on_message, lambda *a: dit("perdue")
    return c


def essayer(p, attente=15):
    """Vérifie une imprimante pendant l'installation. Renvoie (réussi, explication)."""
    e, vu = neuf(), []
    c = client(p, e, vu.append)
    try:
        socket.create_connection((p["ip"], PORT), 6).close()
        c.connect(p["ip"], PORT, 30)
    except Exception:
        return False, "Aucune réponse à l'adresse %s. Vérifie l'adresse IP, que l'imprimante est allumée et sur le même réseau que ce PC." % p["ip"]
    c.loop_start()
    fin_attente = time.time() + attente
    while time.time() < fin_attente and not e["recu"] and "refus" not in vu:
        time.sleep(.2)
    c.disconnect()
    c.loop_stop()
    if "refus" in vu:
        return False, "L'imprimante refuse le code d'accès. Relis-le sur son écran."
    if not e["recu"]:
        return False, "L'imprimante répond, mais n'envoie rien. Le numéro de série est probablement inexact."
    return True, ""


# ---------- premier lancement ----------
def demander(question, regle, erreur, net=lambda t: t):
    while True:
        r = net(input(question).strip().strip('"'))
        if re.fullmatch(regle, r):
            return r
        print("  " + erreur)


def oui(question):
    return demander(question + " (o/n) : ", "[oOnN].*", "Réponds o ou n.").lower().startswith("o")


def questions_imprimante(deja):
    reste = [m for m in MODELES if m not in deja]
    print("\nQuel modèle ?")
    for i in range(0, len(reste), 4):
        print("  " + "".join(("%2d = %s" % (j + 1, reste[j])).ljust(15) for j in range(i, min(i + 4, len(reste)))))
    n = demander("Numéro : ", "|".join(str(i + 1) for i in range(len(reste))), "Écris un des numéros proposés.")
    p = {"nom": reste[int(n) - 1]}
    while True:
        p["ip"] = demander("Adresse IP (ex. 192.168.1.50) : ", r"\d{1,3}(\.\d{1,3}){3}", "Il faut quatre nombres séparés par des points.")
        p["serie"] = demander("Numéro de série : ", "[0-9A-Z]{10,20}", "Il a 15 caractères, des chiffres et des lettres, sans espace.",
                              lambda t: t.upper().replace(" ", ""))
        p["code"] = demander("Code d'accès (8 caractères) : ", r"\S{6,20}", "Il est sur l'écran de l'imprimante.")
        print("Essai de connexion…")
        bon, pourquoi = essayer(p)
        if bon:
            print("  ✓ %s connectée." % p["nom"])
            return p
        print("  ✗ " + pourquoi)
        if not oui("Recommencer pour la %s ?" % p["nom"]):
            return None


def sauver(cfg):
    tmp = CONFIG + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=1)
    os.replace(tmp, CONFIG)


def demarrage_windows():
    dossier = os.path.join(os.environ.get("APPDATA", ""), "Microsoft", "Windows", "Start Menu", "Programs", "Startup")
    if os.name != "nt" or not os.path.isdir(dossier):
        return
    lanceur = os.path.join(ICI, "Lancer le pont.bat")
    # « mbcs » est l'alphabet de Windows pour les .bat : les accents d'un nom de dossier restent lisibles
    with open(lanceur, "w", encoding="mbcs", errors="replace") as f:
        f.write('@echo off\ntitle Pont imprimantes\ncd /d "%%~dp0"\n"%s" pont.py\n' % sys.executable.replace("%", "%%"))
    print("\nPour l'ouvrir plus tard : double-clique sur « Lancer le pont » dans ce dossier.")
    if oui("Démarrer le pont tout seul à l'ouverture de Windows ?"):
        with open(os.path.join(dossier, "Pont imprimantes.bat"), "w", encoding="mbcs", errors="replace") as f:
            f.write('@echo off\nstart "Pont imprimantes" /min "%s"\n' % lanceur.replace("%", "%%"))
        print("  ✓ C'est fait.")


def installer():
    print("=" * 56 + "\n  Pont imprimantes : première installation\n" + "=" * 56)
    print("Pour coller dans cette fenêtre : Ctrl+V, ou un clic droit.\n")
    while True:
        secret = demander("Ton code personnel (app : Paramètres, Installer le pont) : ", "[0-9a-f]{48}",
                          "Le code a 48 caractères. Touche « Copier mon code » dans l'app, puis colle-le ici.", str.lower)
        try:
            if code_valide(secret):
                break
            print("  Ce code n'est pas reconnu. Recopie-le depuis l'app.")
        except Exception as ex:
            print("  Impossible de joindre l'app (%s). Vérifie ta connexion Internet." % ex)
    print("  ✓ Code reconnu.")
    L = []
    while len(L) < MAXIMUM:
        p = questions_imprimante([x["nom"] for x in L])
        if p:
            L.append(p)
        if len(L) == MAXIMUM or not oui("\nAjouter une autre imprimante ?" if L else "\nEssayer avec une autre imprimante ?"):
            break
    if not L:
        fin("Aucune imprimante ajoutée. Relance le pont quand tu auras les informations.")
    cfg = {"secret": secret, "imprimantes": L}
    sauver(cfg)
    demarrage_windows()
    print()
    return cfg


# ---------- fonctionnement normal ----------
def imprimante(p, secret):
    pid, nom = ident(p["nom"]), p["nom"]
    e = etats[pid] = neuf()
    MSG = {"ok": "connectée", "refus": "code d'accès refusé. Il a peut-être changé sur l'imprimante", "perdue": "déconnectée, nouvel essai…"}
    c = client(p, e, lambda q: log("%s : %s" % (nom, MSG[q])))

    def boucle_envoi():
        dernier = 0
        while True:
            time.sleep(2)
            if time.time() - dernier > RAFRAICHIR:
                dernier = time.time()
                try:
                    c.tout()
                except Exception:
                    pass
            with verrou:
                # imprimante éteinte : on n'envoie plus rien, l'app la montre « Hors ligne »
                if time.time() - e["recu"] > RAFRAICHIR * 2:
                    continue
                data = charge(e)
            texte = json.dumps(data, sort_keys=True)
            if texte != e["dernier"] or time.time() - e["envoye"] > 60:
                try:
                    appeler(secret, pid, data)
                    if not e["envoye"]:
                        log("%s : visible dans l'app" % nom)
                    e["dernier"], e["envoye"] = texte, time.time()
                except CodeRefuse:
                    log("Code personnel refusé. Efface pont_config.json, puis relance le pont.")
                    time.sleep(300)
                except Exception as ex:
                    log("%s : envoi impossible (%s)" % (nom, ex))
                    time.sleep(10)
            time.sleep(ENVOI_MIN - 2)
    threading.Thread(target=boucle_envoi, daemon=True).start()
    while True:
        try:
            c.connect(p["ip"], PORT, 30)
            c.loop_forever(retry_first_connection=True)
        except Exception as ex:
            log("%s : %s" % (nom, ex))
            time.sleep(15)


def main():
    global mqtt
    garde = socket.socket()
    try:
        garde.bind(("127.0.0.1", VERROU))
    except OSError:
        fin("Le pont est déjà ouvert dans une autre fenêtre.")
    mqtt = charger_mqtt()
    if os.path.exists(CONFIG):
        try:
            with open(CONFIG, encoding="utf-8") as f:
                cfg = json.load(f)
            cfg["secret"], cfg["imprimantes"][0]["ip"]
        except Exception:
            fin("pont_config.json est illisible. Efface-le, puis relance le pont pour refaire l'installation.")
    else:
        cfg = installer()
    log("Pont démarré. Laisse cette fenêtre ouverte (tu peux la réduire).")
    for p in cfg["imprimantes"]:
        threading.Thread(target=imprimante, args=(p, cfg["secret"]), daemon=True).start()
    while True:
        time.sleep(60)


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        pass
