import {appPath} from './paths.js?v=5da650aeb10c73c6';
import {esc} from './text.js?v=5da650aeb10c73c6';
let artwork={};
export const setArtwork=value=>{artwork=value||{};};
export const artworkPath=(kind,id)=>artwork[kind]?.[id];
export const safeArtworkPath=path=>typeof path==='string'&&/^\/assets\/[a-zA-Z0-9_./-]+$/.test(path)&&!path.includes('..')?path:null;
export function responsiveArtwork(path,alt,{className='card-front-art',thumbnail=false,priority='eager',sizes='(max-width: 568px) calc(100vw - 34px), 544px'}={}){
  const safe=safeArtworkPath(path);if(!safe)return null;
  const variants=(artwork.responsive?.[safe]||[]).filter(v=>safeArtworkPath(v.path)&&Number.isInteger(v.width)&&v.width>0);
  const chosen=thumbnail?variants[0]:variants.at(-1);
  const url=v=>appPath(v.path)+(v.version?`?v=${encodeURIComponent(v.version)}`:'');
  const src=chosen?url(chosen):appPath(safe);
  return `<img class="${esc(className)}" src="${esc(src)}"${chosen?` width="${chosen.width}" height="${chosen.height}"`:''}${variants.length?` srcset="${variants.map(v=>`${esc(url(v))} ${v.width}w`).join(', ')}" sizes="${esc(thumbnail?'96px':sizes)}"`:''} alt="${esc(alt)}" loading="${thumbnail?'lazy':priority}"${!thumbnail&&priority==='eager'?' fetchpriority="high"':''} decoding="async">`;
}
