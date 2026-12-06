self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const PIECE = 8388608;
const cache = new Map();
async function chunk(base, k, SIZE) {
  const key = base + '.' + String(k).padStart(3,'0') + '.bin';
  if (cache.has(key)) { const p = cache.get(key); cache.delete(key); cache.set(key,p); return p; }
  const p = (async () => { const r = await fetch(key); if (!r.ok) throw Error('Chunk HTTP '+r.status); const a = new Uint8Array(await r.arrayBuffer()); if(a.length !== Math.min(PIECE,SIZE-k*PIECE)) throw Error('Chunk length mismatch'); return a; })();
  cache.set(key,p); while(cache.size>1) cache.delete(cache.keys().next().value);
  try { return await p; } catch(e) { if(cache.get(key)===p) cache.delete(key); throw e; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if(u.origin!==self.location.origin) return;
  const model = u.pathname.endsWith('/models/gta3.img');
  const audio = u.pathname.endsWith('/audio/sfx.raw');
  if(!model && !audio) return;
  const SIZE = model ? 328308736 : 340245502;
  const range=e.request.headers.get('Range');
  if(e.request.method==='HEAD') { e.respondWith(new Response(null,{headers:{'Content-Length':String(SIZE),'Accept-Ranges':'bytes'}})); return; }
  if(e.request.method!=='GET'||!range) return;
  e.respondWith((async()=>{
    const m=/^bytes=(\d+)-(\d*)$/.exec(range);
    const a=m?Number(m[1]):-1,b=m?Math.min(m[2]?Number(m[2]):SIZE-1,SIZE-1):-1;
    if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||a>b||a>=SIZE) return new Response(null,{status:416,headers:{'Content-Range':`bytes */${SIZE}`}});
    const base=u.origin+(model ? u.pathname.replace(/\/models\/gta3\.img$/,'/chunks/gta3.img') : u.pathname.replace(/\/audio\/sfx\.raw$/,'/chunks/sfx.raw'));
    try {
      const out=new Uint8Array(b-a+1);
      for(let k=Math.floor(a/PIECE);k<=Math.floor(b/PIECE);k++) { const c=await chunk(base,k,SIZE); const from=Math.max(a,k*PIECE),to=Math.min(b+1,k*PIECE+c.length); out.set(c.subarray(from-k*PIECE,to-k*PIECE),from-a); }
      return new Response(out,{status:206,headers:{'Content-Range':`bytes ${a}-${b}/${SIZE}`,'Content-Length':String(out.length),'Accept-Ranges':'bytes','Content-Type':'application/octet-stream'}});
    } catch(e) { return new Response(String(e),{status:502}); }
  })());
});
