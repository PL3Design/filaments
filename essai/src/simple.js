/* ===== INTERFACE « SIMPLE » : remplace l'affichage, garde la logique de l'app ===== */
/* Bobine à plat : le filament rétrécit vers le centre. Plusieurs couleurs = pointes de tarte. */
function spool(s,pct){var p=Math.max(0,Math.min(100,pct==null?+s.pct||0:pct)),R=Math.sqrt(400+1625*p/100),h=swHx(s),k=h.length,o="";if(!k)h=["#888888"];
 if(k<2)o='<circle cx="50" cy="50" r="'+R.toFixed(1)+'" fill="'+esc(h[0])+'"/>';
 else o=h.map(function(c,i){var a=2*Math.PI*i/k-Math.PI/2,b=2*Math.PI*(i+1)/k-Math.PI/2,pt=function(t){return(50+R*Math.cos(t)).toFixed(2)+" "+(50+R*Math.sin(t)).toFixed(2)};return'<path fill="'+esc(c)+'" d="M50 50L'+pt(a)+"A"+R.toFixed(2)+" "+R.toFixed(2)+" 0 0 1 "+pt(b)+'Z"/>'}).join("");
 var ring=function(f,c){return R<24?"":'<circle cx="50" cy="50" r="'+(20+(R-20)*f).toFixed(1)+'" fill="none" stroke="'+c+'" stroke-width="1.5"/>'};
 return'<svg class="sp" viewBox="0 0 100 100" aria-hidden="true"><circle class="fl" cx="50" cy="50" r="48" stroke-width="1.5"/>'+(p>0?o+'<circle cx="50" cy="50" r="'+R.toFixed(1)+'" fill="none" stroke="#00000055"/>'+ring(.72,"#ffffff55")+ring(.38,"#00000022"):"")+'<circle class="fl" cx="50" cy="50" r="18" stroke-width="1.5"/><circle class="hb" cx="50" cy="50" r="9"/></svg>'}
function gOf(s){return Math.round((+s.net||0)*(+s.pct||0)/100)}
function gTxt(g){return g>=1000?(Math.round(g/100)/10).toFixed(1).replace(".",",")+" kg":g+" g"}
function isPale(h){var c=hx(h);return!!c&&Math.min(c[0],c[1],c[2])>205}
function prNm(k){return qPrinter(k).n.replace(/^Bambu Lab /,"")}
/* bobine → imprimante et emplacement */
function places(){var o={};QC.printers.forEach(function(p){var la=PLIVE[p.k]&&PLIVE[p.k].d,n=la&&la.plateaux&&la.plateaux.length?la.plateaux.length:nSl(p.k);for(var i=0;i<n;i++){var f=plSlot(p.k,i).f;if(f&&!o[f.id])o[f.id]={k:p.k,n:i}}});return o}

/* ---- filtres et tri ---- */
var FX={st:"",hue:"",tri:"c",grp:true},VW="t";
try{var fx0=JSON.parse(LS.getItem("vue")||"{}");if(fx0.v)VW=fx0.v;if(fx0.tri)FX.tri=fx0.tri;if(fx0.grp===false)FX.grp=false}catch(e){}
function fxSave(){LS.setItem("vue",JSON.stringify({v:VW,tri:FX.tri,grp:FX.grp}))}
var HUES=[["rouge","Rouge","#d8232a"],["orange","Orange","#f57c00"],["jaune","Jaune","#fbc400"],["vert","Vert","#1f8f3d"],["turquoise","Turquoise","#14a5ad"],["bleu","Bleu","#1f61c4"],["violet","Violet","#6b3fc0"],["rose","Rose","#ee6fa0"],["brun","Brun","#80502f"],["beige","Beige","#dcc5a1"],["noir","Noir","#17191a"],["gris","Gris","#8b9090"],["blanc","Blanc","#ffffff"]];
function fam(h){var c=hx(h);if(!c)return"";var r=c[0]/255,g=c[1]/255,b=c[2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2,H=0;
 if(mx<.2)return"noir";if(d<.09)return l>.86?"blanc":l<.22?"noir":"gris";
 H=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;H*=60;if(H<0)H+=360;
 if(d<.13&&l<.62)return"gris";
 if(H>=12&&H<65&&d<.4&&l>.62)return l>.93?"blanc":"beige";
 if(H>=12&&H<52&&mx<.7)return"brun";
 if(H>=345||H<12)return l>.66?"rose":"rouge";
 return H<40?"orange":H<66?"jaune":H<165?"vert":H<196?"turquoise":H<250?"bleu":H<290?"violet":"rose"}
function famsOf(s){return swHx(s).map(fam)}
var STS=[["","Toutes"],["neuve","Neuves"],["ent","Entamées"],["low","Presque vides"],["vide","Vides"],["imp","Dans une imprimante"],["res","Réservées"]];
var fF0=fF;
fF=function(){var L=fF0();if(M!=="f")return L;var pl=FX.st==="imp"?places():null;
 return L.filter(function(s){var p=+s.pct||0;return(!FX.hue||famsOf(s).indexOf(FX.hue)>=0)&&(!FX.st||(FX.st==="neuve"?p>=98:FX.st==="ent"?p>0&&p<98:FX.st==="low"?p<=20:FX.st==="vide"?p<=0:FX.st==="imp"?!!pl[s.id]:resv(s.id)>0))})};
var TRIS=[["c","Couleur"],["r","Moins de filament d’abord"],["n","Nom de la couleur"],["m","Fabricant"],["d","Ajoutées récemment"]];
function hueCmp(a,b){var p=hue(a.hex),r=hue(b.hex);return p[0]-r[0]||p[1]-r[1]||r[2]-p[2]}

/* ---- onglet Bobines ---- */
function tileKey(s){return FX.grp?"r:"+rk(s):"i:"+s.id}
var cgOf0=cgOf;
cgOf=function(k){return/^[ri]:/.test(k)?fF().filter(function(x){return(k.charAt(0)==="r"?"r:"+rk(x):"i:"+x.id)===k}):cgOf0(k)};
function chip(on,attr,t){return'<button type="button" class="chip'+(on?" on":"")+'" aria-pressed="'+!!on+'" '+attr+">"+esc(t)+"</button>"}
function fTop(L){var m=$("fm").value,g=0,has={};L.forEach(function(x){g+=gOf(x)});S.forEach(function(s){famsOf(s).forEach(function(f){has[f]=1})});
 var act=FX.hue||FX.st||m||$("fb").value||$("q").value.trim();
 return'<div id="rHue" class="rail">'+HUES.filter(function(h){return has[h[0]]}).map(function(h){return'<button type="button" class="hue'+(FX.hue===h[0]?" on":"")+'" aria-pressed="'+(FX.hue===h[0])+'" data-hue="'+h[0]+'" aria-label="'+h[1]+'" title="'+h[1]+'"><u style="background:'+h[2]+'"></u></button>'}).join("")+'</div><div id="rMat" class="rail">'+chip(!m,'data-mat=""',"Toutes")+uniq("mat").map(function(x){return chip(m===x,'data-mat="'+esc(x)+'"',x)}).join("")+'</div><div class="sumr"><span>'+plur(L.length,"bobine","bobines")+" · "+gTxt(g)+(FX.st?" · "+STS.filter(function(x){return x[0]===FX.st})[0][1].toLowerCase():"")+"</span>"+(act?'<button type="button" data-clr="1">Tout voir</button>':"")+"</div>"}
function fEmpty(){return'<div class="empty">'+(S.length?"Aucune bobine ne correspond.":"Aucune bobine. Touche + pour en ajouter une.")+"</div>"}
function renderT(){var L=fF(),G={},ks=[],pl=places();
 L.forEach(function(s){var k=tileKey(s);if(!G[k]){G[k]=[];ks.push(k)}G[k].push(s)});
 var A=ks.map(function(k){var a=G[k],g=0,n=0;a.forEach(function(x){g+=gOf(x);n+=+x.net||0});return{k:k,a:a,s:a[0],g:g,p:n?Math.round(g/n*100):0,i:a.map(function(x){return String(x.id)}).sort().pop()}}),nm=function(x){return String(x.s.color||"").toLowerCase()};
 A.sort(function(x,y){return(FX.tri==="r"?x.g-y.g:FX.tri==="n"?nm(x).localeCompare(nm(y)):FX.tri==="m"?String(x.s.brand).localeCompare(String(y.s.brand)):FX.tri==="d"?y.i.localeCompare(x.i):0)||hueCmp(x.s,y.s)||nm(x).localeCompare(nm(y))});
 $("list").innerHTML=fTop(L)+(A.length?'<div class="tiles">'+A.map(function(t){var s=t.s,n=t.a.length,r=0,w=t.a.map(function(x){r+=resv(x.id);return pl[x.id]?prNm(pl[x.id].k):""}).filter(function(x,i,z){return x&&z.indexOf(x)===i});
  return'<div class="cs tl'+(t.p<=20?" low":"")+(t.g<=0?" void":"")+(isPale(s.hex)?" pale":"")+csSt(t.a)+'" role="button" tabindex="0" data-k="'+esc(t.k)+'" data-id="'+esc(s.id)+'" data-n="'+n+'"><span class="tw" style="--c:'+esc(s.hex||"#888888")+'">'+spool(s,t.p)+"</span>"+(n>1?'<em class="tag1">×'+n+"</em>":"")+(w.length?'<em class="tag2">'+esc(w.join(", "))+"</em>":"")
   +'<span class="bx"><span class="nm">'+esc(s.color||"Sans nom")+'</span><span class="sb">'+esc([s.mat,s.brand].filter(Boolean).join(" · "))+'</span><span class="pg"><span class="bar"><u style="width:'+t.p+'%"></u></span>'+gTxt(t.g)+"</span>"+(r?'<span class="sb">'+Math.round(r)+" g réservés</span>":"")+"</span></div>"}).join("")+"</div>":fEmpty())}
var render0=render,renderC0=renderC,cgShow0=cgShow;
function renderL(){var a=FC;FC=false;render0();FC=a;var L=fF();
 $("list").querySelectorAll(".card").forEach(function(c){var s=S.filter(function(x){return x.id===c.dataset.id})[0],w=c.querySelector(".sw");if(s&&w)w.outerHTML=spool(s);var i=c.querySelector(".bar i");if(s&&i)i.style.background=s.pct<=20?"var(--bad)":"var(--ac)";
  /* le groupe dit déjà fabricant et matière : la couleur devient le titre */
  var ti=c.querySelector(".t"),su=c.querySelector(".s"),co=esc(s?s.color:"");if(co&&su&&su.innerHTML.indexOf(co)===0){ti.innerHTML=co;su.innerHTML=su.innerHTML.slice(co.length).replace(/^ · /,"")||esc(s.mat)}});
 $("list").insertAdjacentHTML("afterbegin",fTop(L))}
renderC=function(){renderC0();
 $("list").querySelectorAll(".cs").forEach(function(c){var g=cgOf(c.dataset.k),a=0,n=0;g.forEach(function(x){a+=gOf(x);n+=+x.net||0});var w=c.querySelector(":scope>i");if(g[0]&&w)w.outerHTML=spool(g[0],n?a/n*100:0)});
 $("list").insertAdjacentHTML("afterbegin",fTop(fF()))};
render=function(){if(M!=="f"){render0();navUp();return}
 oBadge();opts($("fb"),"Tous les fabricants",uniq("brand"));opts($("fm"),"Toutes matières",uniq("mat"));
 $("brands").innerHTML=uniq("brand").map(function(b){return'<option value="'+esc(b)+'">'}).join("");
 var sc={};["rHue","rMat"].forEach(function(i){if($(i))sc[i]=$(i).scrollLeft});
 if(VW==="l")renderL();else if(VW==="c")renderC();else{renderT();if($("mCg").classList.contains("on"))cgShow(curCg,true)}
 for(var i in sc)if($(i))$(i).scrollLeft=sc[i];
 $("count").textContent="";filUpd();navUp()};
cgShow=function(k,r){cgShow0(k,r);var g=cgOf(k);if(!g.length)return;
 $("cgSheet").querySelectorAll(".card").forEach(function(c){var s=S.filter(function(x){return x.id===c.dataset.id})[0];if(s){c.querySelector(".sw").outerHTML=spool(s);c.querySelector(".bar i").style.background=s.pct<=20?"var(--bad)":"var(--ac)"}});
 $("cgClose").insertAdjacentHTML("beforebegin",'<div class="row" style="margin-top:4px"><button type="button" id="cgLab" style="flex:1"><i data-ic=tag></i>Étiquettes</button><button type="button" id="cgAdd" style="flex:1"><i data-ic=plus></i>Une identique</button></div>')};
var cgClick=$("cgSheet").onclick;
$("cgSheet").onclick=function(e){var g=cgOf(curCg);
 if(e.target.closest("#cgLab")){$("mCg").classList.remove("on");labMany(g);return}
 if(e.target.closest("#cgAdd")){$("mCg").classList.add("hid");openForm(null,"",g[0]);return}
 cgClick(e)};
function labMany(L){LABS=L.map(function(s){return{a:((s.brand||"")+" "+(s.mat||"")).trim(),b:lbC(s),id:s.id}});
 $("labels").innerHTML=L.map(function(s){return'<div class="lab">'+qrSvg(s.id)+"<div><b>"+esc(s.brand)+" "+esc(s.mat)+"</b></div><div>"+esc(lbC(s))+"</div><div>"+s.id+"</div></div>"}).join("");$("mLab").classList.add("on")}
/* touches ajoutées à la liste : couleurs, matières, tout voir */
$("list").addEventListener("click",function(e){if(M!=="f")return;var b=e.target.closest("[data-hue],[data-mat],[data-clr]");if(!b)return;e.stopImmediatePropagation();
 if(b.dataset.hue)FX.hue=FX.hue===b.dataset.hue?"":b.dataset.hue;else if(b.dataset.clr)fClr();else $("fm").value=b.dataset.mat;OP={};render()},true);
$("list").addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.classList.contains("tl")){e.preventDefault();e.target.click()}});
function fClr(){FX.hue=FX.st="";$("fm").value=$("fb").value=$("q").value=""}
/* vues : tuiles, liste, couleurs */
$("bFc").insertAdjacentHTML("beforebegin",'<span id="seg" role="group" aria-label="Affichage"><button type="button" data-v="t" aria-label="Tuiles"><i data-ic=grid></i></button><button type="button" data-v="l" aria-label="Liste par fabricant"><i data-ic=list></i></button><button type="button" data-v="c" aria-label="Couleurs"><i data-ic=palette></i></button></span>');
$("seg").onclick=function(e){var b=e.target.closest("button");if(!b)return;VW=b.dataset.v;fxSave();render();window.scrollTo(0,0)};
/* feuille Filtrer et trier */
function filR(){var b=$("fb").value,m=$("fm").value,sec=function(t,h){return'<div class="h2" style="font-size:17px;margin:16px 2px 8px">'+t+'</div><div class="flt">'+h+"</div>"};
 $("filB").innerHTML=sec("État",STS.map(function(x){return chip(FX.st===x[0],'data-f="st" data-v="'+x[0]+'"',x[1])}).join(""))
  +sec("Fabricant",chip(!b,'data-f="fb" data-v=""',"Tous")+uniq("brand").map(function(x){return chip(b===x,'data-f="fb" data-v="'+esc(x)+'"',x)}).join(""))
  +sec("Matière",chip(!m,'data-f="fm" data-v=""',"Toutes")+uniq("mat").map(function(x){return chip(m===x,'data-f="fm" data-v="'+esc(x)+'"',x)}).join(""))
  +sec("Trier les tuiles par",TRIS.map(function(x){return chip(FX.tri===x[0],'data-f="tri" data-v="'+x[0]+'"',x[1])}).join(""))
  +'<label class="ntr" style="margin-top:12px;border:0"><span>Regrouper les bobines identiques<small>Une seule tuile avec leur nombre</small></span><input type="checkbox" role="switch" id="filG"'+(FX.grp?" checked":"")+"></label>";
 var n=fF().length;$("filOk").textContent=n?"Voir "+plur(n,"bobine","bobines"):"Aucune bobine"}
$("filB").onclick=function(e){var c=e.target.closest(".chip");if(!c)return;var f=c.dataset.f,v=c.dataset.v;if(f==="st"||f==="tri")FX[f]=v;else $(f).value=v;OP={};fxSave();render();filR()};
$("filB").onchange=function(e){if(e.target.id==="filG"){FX.grp=e.target.checked;fxSave();render()}};
$("filR").onclick=function(){fClr();render();filR()};$("filOk").onclick=function(){$("mFil").classList.remove("on")};
var bFil0=$("bFil").onclick;$("bFil").onclick=function(){if(M==="f"){filR();$("mFil").classList.add("on")}else bFil0()};
var filUpd0=filUpd;filUpd=function(){filUpd0();if(M!=="f")return;$("hT2").style.display="none";var n=($("fb").value?1:0)+($("fm").value?1:0)+(FX.st?1:0),b=$("bFil");b.classList.toggle("on",n>0);b.lastElementChild.textContent=n?"Filtrer ("+n+")":"Filtrer"};
/* sélection : les étiquettes sont dans la barre */
var selBar0=selBar;selBar=function(){selBar0();var n=Object.keys(SEL).length,b=$("sbNone");if(SELM&&b&&n&&!$("sbLab")){b.classList.remove("p");b.insertAdjacentHTML("beforebegin",'<button type="button" id="sbLab" class="p"><i data-ic=tag></i>Étiquettes</button>')}};
$("selBar").addEventListener("click",function(e){if(e.target.closest("#sbLab"))$("bLab").onclick()});

/* ---- fiche d'une bobine ---- */
(function(){var f=$("fTitle"),h=document.createElement("div");h.id="fTop";h.innerHTML='<div id="fHero"></div><div class="hd"><div style="min-width:0"><h2 id="hdN"></h2><p id="hdS"></p></div><strong id="hdG"></strong></div>';f.after(h);
 var r=document.createElement("div");r.id="fRest";var p=$("fPct"),lb=p.previousElementSibling,st=document.createElement("div");st.className="stp";
 var mk=function(t,l,d){var b=document.createElement("button");b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.onclick=function(){p.value=+p.value+d;estimate()};return b};
 p.setAttribute("aria-label","Restant");st.append(mk("−","Un pour cent de moins",-1),p,mk("+","Un pour cent de plus",1));
 var u=document.createElement("div");u.className="use";u.innerHTML='<span>J’ai utilisé</span><button type="button" data-u="10">10 g</button><button type="button" data-u="50">50 g</button><button type="button" data-u="100">100 g</button><button type="button" data-u="p">Peser</button>';
 u.onclick=function(e){var b=e.target.closest("button");if(!b)return;if(b.dataset.u==="p"){$("fsPx").open=true;setTimeout(function(){$("fWeigh").focus()},60);return}var n=+$("fNet").value||1000;p.value=Math.max(0,Math.round((n*p.value/100-b.dataset.u)/n*100));estimate()};
 r.append(lb,st,$("estim"),u);
 var w=document.createElement("div");w.id="fWhere";w.innerHTML='<button type="button" id="fPut" class="p"></button>';
 /* identité de la bobine : tout ce qui reste entre le titre et le restant */
 var d=document.createElement("details");d.className="sec";d.id="fsId";d.innerHTML='<summary><i data-ic=spool></i>Identité<span class="sei" id="fsIdI"></span></summary><div class="in"></div>';var box=d.lastElementChild,n=h.nextElementSibling,end=$("fOrd");
 while(n&&n!==end){var x=n.nextElementSibling;box.append(n);n=x}
 h.after(r,w,end,d);$("fSave").parentElement.id="fBar"})();
function hero(){var s=mcPut({hex:$("fHex").value}),p=+$("fPct").value,n=+$("fNet").value||0,g=Math.round(n*p/100),H=$("fHero");H.style.setProperty("--c",s.hex);H.className=isPale(s.hex)?"pale":"";H.innerHTML=spool(s,p);
 $("hdN").textContent=$("fColor").value.trim()||(cur?"Sans nom":"Couleur à choisir");$("hdS").textContent=[$("fMat").value,$("fBrand").value].filter(Boolean).join(" · ");$("hdG").textContent=g+" g";$("hdG").className=p<=20?"lowt":"";
 $("fsIdI").textContent="· "+[$("fCode").value.trim(),$("fDia").value+" mm",n+" g"].filter(Boolean).join(" · ");
 $("fWhere").style.display=cur?"":"none";if(cur){var w=places()[cur.id];$("fPut").innerHTML="<i data-ic=printer></i>"+(w?"Dans la "+esc(prNm(w.k))+", emplacement "+(w.n+1):"Mettre dans une imprimante");$("fPut").className=w?"":"p"}}
var estimate0=estimate;estimate=function(){estimate0();var r=cur?resv(cur.id):0;$("estim").textContent=$("pctTxt").textContent.replace("%"," %")+" · "+$("estim").textContent.replace(/^≈ \d+ g restants, /,"")+(r?" "+Math.round(r)+" g réservés pour des projets.":"");hero()};
$("fPct").oninput=$("fNet").oninput=$("fMat").onchange=$("fDia").onchange=function(){estimate()};
$("mForm").addEventListener("input",function(){hero()});$("mForm").addEventListener("change",function(){hero()});
var openForm0=openForm;openForm=function(id,c,t){openForm0(id,c,t);var ed=!!cur,d=$("fsId"),r=$("fRest");d.open=!ed;$("fTitle").style.display=ed?"none":"";if(ed)$("fTop").after(r);else d.after(r);estimate()};
setInterval(function(){if($("mForm").classList.contains("on")&&$("fHero").style.getPropertyValue("--c")!==$("fHex").value)hero()},400);
/* mettre dans une imprimante : même enregistrement que le choix fait depuis l'accueil */
function putR(){var w=places()[cur.id];$("putB").innerHTML=QC.printers.map(function(p){return'<div class="h2" style="font-size:17px;margin:12px 2px 0">'+esc(prNm(p.k))+'</div><div class="pr"><div style="height:10px"></div>'+prOne(p)+"</div>"}).join("");
 $("putOut").style.display=w?"":"none";$("putOut").textContent=w?"Retirer de la "+prNm(w.k):""}
function prOne(p){var a=QC.printers;QC.printers=[p];try{return prHtml()}finally{QC.printers=a}}
$("fPut").onclick=function(){putR();$("mPut").classList.add("on")};$("putX").onclick=function(){$("mPut").classList.remove("on")};
function putOff(id){QC.load=QC.load||{};QC.printers.forEach(function(p){var L=prLoad(p.k);L.forEach(function(x,i){if(x===id)L[i]=""});QC.load[p.k]=L;var m=QC.man&&QC.man[p.k];if(m)Object.keys(m).forEach(function(i){if(m[i]===id)delete m[i]})})}
$("putB").onclick=function(e){var s=e.target.closest("[data-go=slot]");if(!s)return;putOff(cur.id);slK=s.dataset.k;slN=+s.dataset.n;slSet(cur.id);$("mPut").classList.remove("on");hero();
 var w=places()[cur.id];toast(w&&w.k===slK&&w.n===slN?"Placée dans la "+prNm(slK)+", emplacement "+(slN+1):"Noté, mais l’imprimante détecte une autre couleur à cet emplacement")};
$("putOut").onclick=function(){putOff(cur.id);saveQ();push("quotes",QC);$("mPut").classList.remove("on");hero();toast(places()[cur.id]?"L’imprimante détecte encore cette couleur":"Bobine retirée de l’imprimante")};

/* ---- accueil ---- */
var PX="";
function ring(p){var c=2*Math.PI*22;return'<svg class="ring" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22" fill="none" stroke="var(--trk)" stroke-width="6"/>'+(p>0?'<circle cx="26" cy="26" r="22" fill="none" stroke="var(--ac)" stroke-width="6" stroke-linecap="round" stroke-dasharray="'+(c*p/100).toFixed(1)+" "+c.toFixed(1)+'" transform="rotate(-90 26 26)"/>':"")+'<g transform="translate(15 15) scale(.92)" fill="none" stroke="var(--tx)" stroke-width="2" stroke-linejoin="round"><path d="M3 3h18v18H3zM3 8h18M12 8v5M9 13h6"/></g></svg>'}
function prCard(p){var lv=plFresh(p.k),la=PLIVE[p.k]&&PLIVE[p.k].d,n=la&&la.plateaux&&la.plateaux.length?la.plateaux.length:nSl(p.k),dots="",run=lv&&/^(RUNNING|PAUSE|PREPARE)$/.test(lv.etat),t="",op=PX===p.k,c=0;
 for(var i=0;i<n;i++){var o=plSlot(p.k,i),col=o.t?(o.t.vide?(o.f?o.f.hex:""):o.t.color||(o.f&&o.f.hex)):o.f?o.f.hex:"";if(col&&c++<5)dots+='<u style="background:'+esc(col)+'"></u>'}
 if(run)t=(lv.etat==="PAUSE"?"En pause · ":"")+esc(pdClean(lv.tache)||"Impression")+(lv.reste_min?", encore "+qTime(lv.reste_min/60):"");
 else if(lv)t=esc(lv.etat==="FINISH"?"Libre, dernière impression terminée":lv.etat==="FAILED"?"Dernière impression échouée":"Libre");else t=la?"Hors ligne":"Touche pour voir les bobines";
 return'<div class="pr"><button type="button" class="prh" data-go="px" data-k="'+esc(p.k)+'" aria-expanded="'+op+'">'+ring(run?+lv.pct||0:0)+'<span class="m"><b>'+esc(prNm(p.k))+(run&&lv.pct!=null?" · "+lv.pct+" %":"")+"</b><span>"+t+'</span></span><span class="dots">'+dots+"</span></button>"+(op?prOne(p)+(pont()?'<div style="padding:0 14px 14px"><button type="button" data-go="pinfo" data-k="'+esc(p.k)+'" style="width:100%">Températures et détails</button></div>':""):"")+"</div>"}
renderH=function(){$("count").textContent="";plFetch();var now=new Date(),hr=now.getHours();$("ttl").innerHTML='<span class="tt">'+(hr<5||hr>=18?"Bonsoir":hr<12?"Bonjour":"Bon après-midi")+"</span>";
 var pl=places(),kg=0;S.forEach(function(x){kg+=gOf(x)});
 var low=S.filter(function(x){return x.pct<=20}).sort(function(a,b){return gOf(b)>0&&gOf(a)>0?gOf(a)-gOf(b):gOf(b)-gOf(a)}),lowE=E.filter(function(e){return+e.low>0&&+e.qty<=+e.low}),
  by=function(a,b){return String(b.date).localeCompare(String(a.date))},todo=Q.filter(function(x){return x.ts!=="done"}).sort(by),done=Q.filter(function(x){return x.ts==="done"}).sort(by).slice(0,4);
 function qrow(x){var h=(x.lines||[]).map(function(l){var z=S.filter(function(y){return y.id===l.sid})[0];return z?z.hex:"#888888"}),sn=x.snap||{};
  return'<div class="hrow" data-go="q" data-i="'+esc(x.id)+'">'+spool({hex:h[0]||"#888888",hex2:h[1],hex3:h[2]},100)+'<div class="m"><div>'+esc(x.name||"Impression")+"</div><small>"+esc(prNm(x.printer))+" · "+qTime(qHours(x))+" · "+num1(sn.g||0)+" g</small></div><b>"+money(sn.price||0)+"</b></div>"}
 var h='<div class="dat">'+now.toLocaleDateString("fr-CA",{weekday:"long",day:"numeric",month:"long"})+'</div><button type="button" class="find" data-go="find"><i data-ic=search></i>Chercher une bobine</button>'
  +'<div class="h2">Mes imprimantes</div><div class="prs">'+QC.printers.map(prCard).join("")+"</div>";
 if(low.length)h+='<div class="h2">Bientôt vides'+(low.length>2?'<button type="button" data-go="lows">Voir les '+low.length+'</button>':"")+'</div><div class="rail">'+low.slice(0,10).map(function(x){var w=pl[x.id];return'<div class="lo1" data-go="fs" data-i="'+esc(x.id)+'">'+spool(x)+"<b>"+esc(x.color||x.mat)+"</b><small>"+gOf(x)+" g"+(w?" · "+esc(prNm(w.k))+" "+(w.n+1):" · "+esc(x.mat))+"</small>"+oNote(x)+"</div>"}).join("")+"</div>";
 if(lowE.length)h+='<div class="h2">Composants à racheter</div>'+lowE.slice(0,5).map(function(e){return'<div class="hrow" data-go="ee" data-i="'+esc(e.id)+'"><div class="m"><div>'+esc(e.name)+"</div><small>"+esc(e.cat||"")+'</small></div><b class="lowt">'+num1(+e.qty)+" "+esc(e.unit||"")+"</b></div>"}).join("")+(lowE.length>5?'<button type="button" data-go="e" style="width:100%">Voir les '+lowE.length+"</button>":"");
 h+='<div class="h2">À imprimer<button type="button" data-go="qnew"><i data-ic=plus></i>Soumission</button></div>'+(todo.length?todo.slice(0,6).map(qrow).join("")+(todo.length>6?'<button type="button" data-go="q" style="width:100%">Voir les '+todo.length+"</button>":""):'<div class="hint" style="padding:0 2px">Rien en attente.</div>');
 h+='<div class="hgrid" style="margin-top:22px"><div class="htile" data-go="f"><small>Bobines</small><b>'+S.length+"</b><small>"+gTxt(kg)+' restants</small></div><div class="htile" data-go="e"><small>Électronique</small><b>'+E.length+"</b><small>références</small></div></div>";
 if(done.length)h+=hSec("done","checkCircle","Terminées récemment",done.length,done.map(qrow).join(""));
 var act=[];try{act=JSON.parse(LS.getItem("act3d")||"[]")}catch(e){}act=act.filter(function(a){return a.l}).slice(0,8);
 if(act.length)h+=hSec("act","clock","Mes changements d’essai",act.length,act.map(function(a){return'<div class="hrow" data-go="'+(a.t==="spools"?"fs":a.t==="electronics"?"ee":"q")+'" data-i="'+esc(a.id)+'"><div class="m"><div>'+esc(a.l)+"</div><small>"+agoTxt(a.ts)+"</small></div></div>"}).join(""));
 $("list").innerHTML=h};
var goH0=goH;goH=function(el){var g=el.dataset.go;
 if(g==="px"){PX=PX===el.dataset.k?"":el.dataset.k;var y=window.scrollY;renderH();window.scrollTo(0,y);return}
 if(g==="find"){setM("f");$("q").focus();return}
 if(g==="lows"){setM("f");FX.st="low";FX.hue="";render();return}
 goH0(el)};

/* ---- barre du bas, feuilles + et Plus ---- */
var TT={f:"Bobines",e:"Électronique",o:"À commander",q:"Projets",p:"Réglages",s:"Paramètres"};
function navUp(){document.body.dataset.m=M;document.querySelectorAll("#nav [data-m]").forEach(function(b){b.classList.toggle("on",b.dataset.m===M);if(b.dataset.m===M)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});$("nPlus").classList.toggle("on",/^[eops]$/.test(M));
 document.querySelectorAll(".nb").forEach(function(x){x.textContent=$("tOn").textContent});document.querySelectorAll("#seg button").forEach(function(b){b.classList.toggle("on",b.dataset.v===VW);b.setAttribute("aria-pressed",b.dataset.v===VW)})}
var setM0=setM;setM=function(m,v){FX.hue=FX.st="";setM0(m,v);if(TT[m])$("ttl").innerHTML='<span class="tt">'+TT[m]+"</span>";navUp();if(window.measureHdr)measureHdr()};
$("nav").onclick=function(e){var b=e.target.closest("button");if(!b)return;if(b.id==="nAdd"){$("mAdd").classList.add("on");return}if(b.id==="nPlus"){$("mPlus").classList.add("on");return}setM(b.dataset.m)};
$("plusL").onclick=function(e){var b=e.target.closest("button");if(!b)return;$("mPlus").classList.remove("on");if(b.dataset.m==="x")essOpen();else setM(b.dataset.m)};
$("addL").onclick=function(e){var b=e.target.closest("button");if(!b)return;var a=b.dataset.a;$("mAdd").classList.remove("on");
 if(a==="scan"){startScan(handleScan);return}if(M!==a)setM(a);({f:openForm,e:openFormE,q:openFormQ,o:openFormO,p:openFormP})[a]()};

/* ---- ce que l'essai ne fait pas pour vrai ---- */
flush=async function(){if(user)setSync("☁️✓")};
ntOpen=piOpen=function(){toast("Ça se règle dans l’app actuelle, pas dans l’essai")};
$("bSync").insertAdjacentHTML("beforebegin",'<button type="button" id="bEss">Essai</button>');
function essOpen(){var n=pend.length;$("essN").textContent=(n?plur(n,"fiche changée","fiches changées")+" dans l’essai. ":"Aucun changement dans l’essai pour l’instant. ")+"Les photos ajoutées ici s’effacent quand tu fermes la page.";$("essRst").style.display=n?"":"none";$("essIn").style.display=user?"none":"";$("mEss").classList.add("on")}
$("bEss").onclick=$("bSync").onclick=essOpen;
$("essOk").onclick=function(){$("mEss").classList.remove("on")};
$("essIn").onclick=function(){$("mEss").classList.remove("on");$("mAuth").classList.add("on")};
$("essRst").onclick=function(){if(this.dataset.sure!=="1"){this.dataset.sure="1";this.textContent="Confirmer : tout effacer dans l’essai";return}essReset()};
$("aUp").style.display="none";$("aSkip").textContent="Fermer";
var onUser0=onUser;onUser=async function(u){await onUser0(u);if(!LS.getItem("vu")){LS.setItem("vu","1");essOpen()}};
