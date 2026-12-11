// Mount only /preview and descendants. Authentication is enforced by the
// preview origin for HTML, assets and every API request, including direct URLs.
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.hostname!=='leela.day'||!(url.pathname==='/preview'||url.pathname.startsWith('/preview/')))return new Response('Not found',{status:404});
    let origin;
    try{origin=new URL(env.PREVIEW_ORIGIN);}catch{return new Response('Preview unavailable',{status:503});}
    if(origin.protocol!=='https:'||!origin.hostname.endsWith('.up.railway.app')||origin.pathname!=='/')return new Response('Preview configuration unavailable',{status:503});
    const target=new URL(url.pathname+url.search,origin);
    const headers=new Headers(request.headers);
    headers.delete('Host');
    headers.set('X-Forwarded-Host','leela.day');
    headers.set('X-Forwarded-Proto','https');
    const result=await fetch(target,{method:request.method,headers,body:['GET','HEAD'].includes(request.method)?undefined:request.body,redirect:'manual'});
    const responseHeaders=new Headers(result.headers);
    const location=responseHeaders.get('Location');
    if(location){const redirect=new URL(location,origin);if(redirect.origin===origin.origin)responseHeaders.set('Location',redirect.pathname+redirect.search+redirect.hash);}
    responseHeaders.set('Cache-Control','no-store');
    responseHeaders.set('X-Robots-Tag','noindex, nofollow, noarchive');
    return new Response(result.body,{status:result.status,headers:responseHeaders});
  }
};
