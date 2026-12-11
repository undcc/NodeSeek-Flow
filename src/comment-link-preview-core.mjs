const POST_HOSTS=new Set(['nodeseek.com','www.nodeseek.com']);
export function commentPreviewURL(href,base){
  try{
    const origin=new URL(base),url=new URL(href,origin),match=/^\/post-([1-9]\d*)-([1-9]\d*)\/?$/.exec(url.pathname);
    if(origin.protocol!=='https:'||!POST_HOSTS.has(origin.hostname)||origin.port||url.protocol!=='https:'||!POST_HOSTS.has(url.hostname)||url.port||url.username||url.password||!match)return null;
    const postId=Number(match[1]),page=Number(match[2]);
    if(!Number.isSafeInteger(postId)||!Number.isSafeInteger(page))return null;
    return {postId,href:url.href,readURL:origin.origin+'/post-'+postId+'-1'};
  }catch{return null;}
}
function previewConfig(fragment,win){
  const encoded=fragment.querySelector('script#temp-script')?.textContent.trim();
  if(!encoded||!/^[A-Za-z0-9+/=\s]+$/.test(encoded))return null;
  try{return JSON.parse(decodeURIComponent(Array.from(win.atob(encoded),c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join('')));}catch{return null;}
}
function previewText(node,{notice=false}={}){
  let value='';
  const block=/^(P|DIV|LI|H[1-6]|PRE|BLOCKQUOTE|TR|SECTION|ARTICLE)$/;
  const walk=n=>{
    if(n.nodeType===3){value+=n.textContent;return;}
    if(n.nodeType!==1||n.matches('script,style,template,noscript,svg,iframe,object,[hidden],[inert]'))return;
    if(n.tagName==='BR'){value+='\n';return;}
    if(block.test(n.tagName))value+=notice?'\n':' ';
    for(const child of n.childNodes)walk(child);
    if(block.test(n.tagName))value+=notice?'\n':' ';
  };
  walk(node);
  return notice?value.replace(/^[\t \r\n]+|[\t \r\n]+$/g,''):value.replace(/\s+/g,' ').trim();
}
export function commentPreviewResponse(doc,response,{postId,account}){
  const html=response?.text;
  if(typeof html!=='string'||new TextEncoder().encode(html).byteLength>2097152)throw Error('读取失败');
  // Template contents stay inert, including images and embedded documents.
  const template=doc.createElement('template');template.innerHTML=html;
  const fragment=template.content,config=previewConfig(fragment,doc.defaultView),post=config?.postData;
  if(config?.pageType==='error'&&!post){
    const left=fragment.querySelector('#nsk-body-left');
    const candidates=left?[...left.children].filter(n=>!n.id&&!n.className&&n.textContent.trim()):[];
    if(candidates.length===1&&!candidates[0].querySelector('a,button,form,input,textarea,script,img,iframe')){
      const text=previewText(candidates[0],{notice:true});if(text)return {kind:'notice',text};
    }
    throw Error('读取失败');
  }
  const owner=config?.user===null?'guest':Number.isSafeInteger(config?.user?.member_id)&&config.user.member_id>0?String(config.user.member_id):null;
  if(!response.ok||response.challenge||!account||owner!==account||config?.pageType!=='post'||post?.postId!==postId||post.postPage!==1||!Array.isArray(post.comments))throw Error('读取失败');
  const mains=post.comments.filter(c=>c.floorIndex===0),main=mains[0];
  if(mains.length!==1||!Number.isSafeInteger(main.commentId)||main.commentId<1||typeof main.markdown!=='string'||typeof post.title!=='string'||!post.title.trim())throw Error('读取失败');
  const row=fragment.querySelector('.nsk-post > .content-item[id="0"]'),body=row?.querySelector(':scope > .post-content');
  if(!body||row.getAttribute('data-comment-id')!==String(main.commentId))throw Error('读取失败');
  if(!Number.isSafeInteger(main.poster?.uid)||main.poster.uid<1||main.poster.uid!==post.op?.uid||typeof main.poster.name!=='string'||typeof post.categoryWord!=='string')throw Error('读取失败');
  const time=main.time?.createdDateFormated;
  if(typeof time!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/.test(time))throw Error('读取失败');
  const chars=Array.from(previewText(body));
  const excerpt=chars.length?chars.slice(0,220).join('')+(chars.length>220?'…':''):body.querySelector('video,audio')?'正文仅包含媒体，点击查看原帖。':body.querySelector('img')?'正文仅包含图片，点击查看原帖。':'正文暂无文字，点击查看原帖。';
  return {kind:'post',title:post.title,meta:[main.poster.name,post.categoryWord,time.slice(0,16)],excerpt};
}
