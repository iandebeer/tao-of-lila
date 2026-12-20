// Retired preview links lead to the main game; no preview application is served.
export default {
  async fetch(request){
    const url=new URL(request.url);
    if(url.hostname!=='leela.day'||!(url.pathname==='/preview'||url.pathname.startsWith('/preview/')))return new Response('Not found',{status:404});
    return new Response(null,{status:['GET','HEAD'].includes(request.method)?308:303,headers:{Location:'https://play.leela.day/','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive'}});
  }
};
