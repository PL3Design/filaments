/* ===== VERSION D'ESSAI : isolement =====
   1. LS : tout ce que l'essai garde sur l'appareil porte le préfixe « essai: », à part de l'app actuelle.
   2. essFetch : la base est en lecture seule. Seules les lectures et la connexion passent.
   3. Les changements restent dans « pend » et sont posés par-dessus le vrai inventaire par merge(). */
var LS={getItem:function(k){return localStorage.getItem("essai:"+k)},setItem:function(k,v){localStorage.setItem("essai:"+k,v)},removeItem:function(k){localStorage.removeItem("essai:"+k)}};
LS.setItem("mig3d","1");LS.setItem("migq3d","1");
var ESS_MSG="Version d’essai : rien n’est envoyé à ton vrai inventaire.";
function essFetch(u,o){var url=typeof u==="string"?u:u.url||String(u),m=String((o&&o.method)||u.method||"GET").toUpperCase(),p=new URL(url,location.href).pathname;
 if(m==="GET"||m==="HEAD"||p==="/auth/v1/token"||p.indexOf("/storage/v1/object/sign/")===0)return fetch(u,o);
 return Promise.resolve(new Response(JSON.stringify({message:ESS_MSG,error:ESS_MSG}),{status:403,headers:{"Content-Type":"application/json"}}))}
/* Photos ajoutées pendant l'essai : en mémoire seulement, jusqu'à la fermeture de la page */
var ESS_PH={};
function essClient(url,key){var c=supabase.createClient(url,key,{global:{fetch:essFetch}}),real=c.storage;
 Object.defineProperty(c,"storage",{value:{from:function(b){var r=real.from(b);return{
  upload:async function(p,f){ESS_PH[p]=f;return{data:{path:p},error:null}},
  remove:async function(){return{data:[],error:null}},
  download:async function(p){return ESS_PH[p]?{data:ESS_PH[p],error:null}:r.download(p)},
  createSignedUrls:async function(ps,t){var far=ps.filter(function(p){return!ESS_PH[p]}),x=far.length?await r.createSignedUrls(far,t):{data:[],error:null};if(x.error)return x;
   return{data:ps.map(function(p){return ESS_PH[p]?{path:p,signedUrl:URL.createObjectURL(ESS_PH[p]),error:null}:x.data.filter(function(d){return d.path===p})[0]||{path:p,signedUrl:"",error:"absente"}}),error:null}}}}}});
 return c}
function essReset(){Object.keys(localStorage).forEach(function(k){if(k.indexOf("essai:")===0&&k!=="essai:vu"&&k!=="essai:vue")localStorage.removeItem(k)});location.reload()}
