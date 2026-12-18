// report links and exact official export validation; no network or storage.
export const NQ_JOB_KEY='flowNqJobsV1';
export const NQ_MAX_TEXT=1048576;
export function nqReportURL(value){
 if(typeof value!=='string')throw Error('请输入 NQ/TQ 报告链接。');
 let url;try{url=new URL(value.trim());}catch{throw Error('请输入完整的 NQ/TQ 报告链接。');}
 const known=url.origin==='https://nodequality.com'&&/^\/r\/[A-Za-z0-9]{32}\/?$/.test(url.pathname)||url.origin==='https://tcpquality.ibsgss.uk'&&/^\/r\/[A-Za-z0-9_-]{10}\/?$/.test(url.pathname);
 if(!known||url.username||url.password||url.search||url.hash)throw Error('请使用完整的 NQ/TQ 官方报告链接。');
 return url.origin+url.pathname.replace(/\/$/,'');
}
export function nqOfficialText(text,url){
 if(typeof text!=='string'||text.length>NQ_MAX_TEXT||new TextEncoder().encode(text).length>NQ_MAX_TEXT)return false;
 let normalized;try{normalized=nqReportURL(url);}catch{return false;}
 // Keep the original bytes; only normalize a validation copy, as CM5 does on insertion.
 const check=text.replace(/\r\n?/g,'\n');
 if(normalized.startsWith('https://tcpquality.ibsgss.uk/'))return tqOfficialText(check,normalized);
 if(nqTerminalReport(check,normalized))return true;
 // Earlier exports use images for the last two sections.
 return check.startsWith(':::: tabs\n')&&check.endsWith(`[NodeQuality链接](${normalized})\n`)
  &&(check.match(/^::: tab-item /gm)||[]).length===4&&(check.match(/^```ansi$/gm)||[]).length===2
  &&(check.match(/^!\[image\]\(https:\/\/[^\s<>]+\)$/gm)||[]).length===2;
}
function nqTerminalReport(text,url){
 const suffix='::::\n\n[NodeQuality链接]('+url+')\n';
 if(!text.startsWith(':::: tabs\n')||!text.endsWith(suffix))return false;
 const lines=text.slice(0,-suffix.length).split('\n');
 let at=1;
 for(const label of ['💻基本信息','🎬IP质量','🌐网络质量','📍回程路由']){
  if(lines[at++]!=='::: tab-item '+label||lines[at++]!=='```ansi')return false;
  const start=at;
  while(at<lines.length&&!lines[at].startsWith('```'))at++;
  if(at===start||lines[at++]!=='```'||lines[at++]!==':::')return false;
 }
 return at===lines.length-1&&lines[at]==='';
}
// Accept only complete, distinct sections belonging to this report.
function tqOfficialText(text,url){
 const prefix=':::: tabs\n',suffix='\n::::\n\n报告链接：'+url;
 if(!text.startsWith(prefix)||!text.endsWith(suffix))return false;
 const labels={ipv4:'IPv4回程',large4:'IPv4大包回程',ipv6:'IPv6回程',cernet:'教育网回程',udp_route:'UDP回程',intl:'国际互联',speedtest:'单线程测速'};
 const blocks=text.slice(prefix.length,-suffix.length).split('\n\n'),seen=new Set();
 if(!blocks.length||blocks.length>Object.keys(labels).length)return false;
 for(const block of blocks){
  const match=/^::: tab-item ([^\n]+)\n!\[\]\((https:\/\/[^\s<>]+)\)\n:::$/.exec(block);
  if(!match)return false;
  const section=Object.keys(labels).find(key=>labels[key]===match[1]);
  if(!section||seen.has(section)||match[2]!==url+'.png?section='+section)return false;
  seen.add(section);
 }
 return true;
}
export function nqJobId(value){return typeof value==='string'&&/^[a-z0-9-]{36}$/.test(value);}
// Read only actual image blocks outside ANSI fences; never alter the export.
export function nqOfficialImages(text){
 const images=[];let section='',fenced=false;
 for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
  if(line.startsWith('```')){fenced=!fenced;continue;}if(fenced)continue;
  if(line.startsWith('::: tab-item ')){section=line.endsWith('网络质量')?'网络质量':line.endsWith('回程路由')?'回程路由':'';continue;}
  if(line===':::'){section='';continue;}
  const match=section&&line.match(/^!\[image\]\((https:\/\/[^\s<>]+)\)$/);if(match)images.push({section,url:match[1]});
 }
 return images.slice(0,2);
}
