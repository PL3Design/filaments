#!/usr/bin/env python3
"""Fabrique essai/index.html à partir de l'app actuelle (../../index.html) et de l'habillage « Simple ».
Relancer après chaque changement de l'app : python3 essai/src/build.py"""
import pathlib
d = pathlib.Path(__file__).resolve().parent
t = (d.parents[1] / "index.html").read_text(encoding="utf-8")
lire = lambda n: (d / n).read_text(encoding="utf-8")


def rep(a, b, n=1):
    global t
    assert t.count(a) == n, (t.count(a), a[:80])
    t = t.replace(a, b)


rep("localStorage.", "LS.", t.count("localStorage."))
rep("supabase.createClient(SB_URL,SB_KEY)", "essClient(SB_URL,SB_KEY)")
rep('if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(function(){});', "")
rep('if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message"', 'if(false)navigator.serviceWorker.addEventListener("message"')
rep("<title>Mes filaments 3D</title>", '<title>Essai · Mes filaments 3D</title><meta name="robots" content="noindex">')
rep('<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#2563eb">',
    '<meta name="theme-color" content="#f3f5f3" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#121716" media="(prefers-color-scheme: dark)">')
rep('href="icon-192.png"', 'href="../icon-192.png"', 2)
rep('href="pont/pont.py"', 'href="../pont/pont.py"')
rep('fetch("pont/pont.py")', 'fetch("../pont/pont.py")')
rep('u="guides/"+', 'u="../guides/"+')
rep("family=Inter:wght@400;500;600;700", "family=Nunito:wght@400..900")
rep('mPi:1,mIm:1}', 'mPi:1,mIm:1,mPlus:1,mAdd:1,mFil:1,mPut:1,mEss:1,mCg:1,mLab:1,mNt:1}')
rep('var ORD=["h","f","e","q","p","s"]', 'var ORD=["h","f","q","e","o","p","s"]')
rep('var ICP={', 'var ICP={"grid":"<rect x=\\"3\\" y=\\"3\\" width=\\"7\\" height=\\"7\\" rx=\\"1.5\\"/><rect x=\\"14\\" y=\\"3\\" width=\\"7\\" height=\\"7\\" rx=\\"1.5\\"/><rect x=\\"3\\" y=\\"14\\" width=\\"7\\" height=\\"7\\" rx=\\"1.5\\"/><rect x=\\"14\\" y=\\"14\\" width=\\"7\\" height=\\"7\\" rx=\\"1.5\\"/>",')
rep("</style>\n</head>", lire("simple.css") + "</style>\n</head>")
rep('<div class="toast" id="toast"></div>', lire("parts.html") + '<div class="toast" id="toast"></div>')
rep("// ===== Icônes Lucide =====", lire("iso.js") + "// ===== Icônes Lucide =====")
rep('load();setM("h");initSync();measureHdr();', lire("simple.js") + 'load();setM("h");initSync();measureHdr();')
(d.parent / "index.html").write_text(t, encoding="utf-8")
print("essai/index.html", len(t))
