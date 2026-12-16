// Shared pure shortcode codec. No storage, requests, or editor mutations.
export function createCodec(groups,{resolveImage=()=>null}={}) {
    const byCode=new Map(),byUrl=new Map();
    // Native pages remove ordinary image shadows for this exact URL fragment.
    const sentUrl=url=>/^https:\/\/[^#]+$/.test(url)?url+'#noshadow':url;
    for(const group of groups)for(const item of group.items){
      if(byCode.has(item.shortcode))throw Error('Duplicate sticker shortcode: '+item.shortcode);
      byCode.set(item.shortcode,item);
      for(const url of [item.url,sentUrl(item.url),item.previewPath,...(item.urlAliases||[])].filter(Boolean))if(!byUrl.has(url))byUrl.set(url,item);
    }
    function readLink(text,start) {
      const image=text[start]==='!',open=image?start+1:start;if(text[open]!=='[')return null;
      let depth=1,end=open+1;
      for(;end<text.length&&depth;end++){if(text[end]==='\\'){end++;continue;}if(text[end]==='[')depth++;if(text[end]===']')depth--;}
      if(depth)return null;
      if(text[end]==='('){const begin=end+1;depth=1;end++;
        for(;end<text.length&&depth;end++){if(text[end]==='\\'){end++;continue;}if(text[end]==='(')depth++;if(text[end]===')')depth--;}
        if(!depth)return {raw:text.slice(start,end),url:text.slice(begin,end-1),image};
      }else if(text[end]==='['&&!byCode.has(text.slice(start,end))){const close=text.indexOf(']',end+1);if(close>=0)return {raw:text.slice(start,close+1),image};}
      return null;
    }
    function segments(value) {
      const text=String(value),parts=[];let i=0,plain='';
      const references=new Set([...text.matchAll(/^ {0,3}(\[[^\]\n]+\]):[^\n]*$/gm)].map(m=>m[1].toLowerCase()));
      const flush=()=>{if(plain){parts.push({text:plain});plain='';}};
      while(i<text.length){
        // Fenced code is kept intact, including unclosed fences.
        if(i===0||text[i-1]==='\n'){
          const fence=/^(?: {0,3}>[ \t]?)* {0,3}(?:[-+*] |\d+[.)] )?(`{3,}|~{3,})[^\n]*(?:\n|$)/.exec(text.slice(i));
          if(fence){
            const marker=fence[1][0],length=fence[1].length;let end=i+fence[0].length;
            while(end<text.length){const lineEnd=text.indexOf('\n',end),stop=lineEnd<0?text.length:lineEnd+1;const line=text.slice(end,stop);end=stop;if(new RegExp('^(?: {0,3}>[ \\t]?)* {0,3}'+marker+'{'+length+',}[ \\t]*(?:\\n|$)').test(line))break;}
            plain+=text.slice(i,end);i=end;continue;
          }
          const definition=/^ {0,3}\[[^\]\n]+\]:[^\n]*(?:\n|$)/.exec(text.slice(i));
          if(definition){plain+=definition[0];i+=definition[0].length;continue;}
          const indented=/^(?: {0,3}>[ \t]?)*(?: {4}|\t)[^\n]*(?:\n|$)/.exec(text.slice(i));
          if(indented){plain+=indented[0];i+=indented[0].length;continue;}
        }
        if(text.startsWith('<!--',i)){let end=text.indexOf('-->',i+4);end=end<0?text.length:end+3;plain+=text.slice(i,end);i=end;continue;}
        if(text[i]==='<'){
          const tag=/^<(?:"[^"]*"|'[^']*'|[^'">])*>/.exec(text.slice(i));
          if(tag){
            const literal=/^<(pre|code|kbd|samp|script|style|textarea|a)(?=[\s>])/i.exec(tag[0]);
            if(literal&&!/\/\s*>$/.test(tag[0])){
              // HTML literal/link bodies are not Markdown shortcode input.
              const end=new RegExp('</'+literal[1]+'\\s*>','ig');end.lastIndex=i+tag[0].length;
              const closing=end.exec(text),stop=closing?end.lastIndex:text.length;
              plain+=text.slice(i,stop);i=stop;continue;
            }
            plain+=tag[0];i+=tag[0].length;continue;
          }
        }
        if(text[i]==='\\'){plain+=text.slice(i,i+2);i+=2;continue;}
        if(text[i]==='`'){
          const ticks=/^`+/.exec(text.slice(i))[0];let end=text.indexOf(ticks,i+ticks.length);
          while(end>=0&&(text[end-1]==='`'||text[end+ticks.length]==='`'))end=text.indexOf(ticks,end+ticks.length);
          if(end>=0){end+=ticks.length;plain+=text.slice(i,end);i=end;continue;}
        }
        const link=readLink(text,i);
        if(link){const item=link.image&&(byUrl.get(link.url)||resolveImage(link.url));if(item){flush();parts.push({item,raw:link.raw,legacy:true});}else plain+=link.raw;i+=link.raw.length;continue;}
        const code=/^\[(?:tb|wb|hs|bl|pop):[^\]\n]+\]/.exec(text.slice(i));
        if(code&&byCode.has(code[0])&&!references.has(code[0].toLowerCase())){flush();parts.push({item:byCode.get(code[0]),raw:code[0],legacy:false});i+=code[0].length;continue;}
        plain+=text[i++];
      }
      flush();return parts;
    }
    function encode(value){const unresolved=[];const markdown=segments(value).map(part=>{
      if(!part.item||part.legacy)return part.text??part.raw;
      if(!part.item.url||!/^https:\/\//.test(part.item.url)){unresolved.push(part.item.shortcode);return part.raw;}
      return '!['+part.item.name.replace(/[\\\[\]]/g,'\\$&')+']('+sentUrl(part.item.url)+')';
    }).join('');return {markdown,unresolved};}
    function decode(value){return segments(value).map(part=>part.item&&part.legacy&&!part.item.custom?part.item.shortcode:(part.text??part.raw)).join('');}
    return {segments,encode,decode,byCode,byUrl};
  }
