import {brand} from '../src/brand.js'

// Adapt the website entry for an iframe mounted at any directory depth.
// Reuse the platform's size-optimized audio files without re-encoding.
export function portalHtml(html,mediaPath=file=>file){
 return html.replace(/^<(?:link rel="canonical"|meta (?:property="og:|name="twitter:))[^>]*>\n?/gm,'')
  .replace(/href="(manifest.webmanifest|icon-192\.png\?v=[a-f0-9]{24})"/g,'href="./$1"')
  .replace(/const ASSETS=(\{.*?\});/,(_,json)=>{
   const assets=JSON.parse(json)
   assets.site=false
   const relative=file=>'./'+mediaPath(file)
   for(const k of ['portraits','images','songs','models'])assets[k]=assets[k].map(relative)
   assets.lobby=relative(assets.lobby)
   return 'const ASSETS='+JSON.stringify(assets)+';'
  }).replaceAll(brand.repoUrl,'')
}
