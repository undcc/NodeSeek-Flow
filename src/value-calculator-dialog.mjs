import {installDateInputs} from './value-calculator-date-inputs.mjs';
import {installCalendar} from './value-calculator-calendar.mjs';
import {styles} from './value-calculator-styles.mjs';
import {createPreview} from './value-calculator-preview.mjs';
import {calculate, periods} from './value-calculator-core.mjs';
import {currencies, searchCurrencies} from './value-calculator-currencies.mjs';
import {localRate, validRate} from './value-calculator-rates.mjs';
export function valueCalculatorDialog(document,{api,uploads,trusted=e=>e.isTrusted}){
const window=document.defaultView,location=window.location,launcher=null;
const dialog = document.createElement('dialog'); dialog.className='vc-dialog';dialog.setAttribute('aria-labelledby','vc-title');
const field=(key,label,type='number',extra='')=>{
 const unit=['price','sale','premium'].includes(key)||/^fee\d+Amount$/.test(key),isDate=type==='date';
 const control=isDate?`<div class="vc-date"><input id="vc-${key}" name="${key}" type="hidden" data-date><div class="vc-date-parts" role="group" aria-labelledby="vc-label-${key}">${[['year','YYYY','年份',4],['month','MM','月份',2],['day','DD','日期',2]].map(([part,placeholder,title,length],i)=>`${i?'<span class="vc-date-separator" aria-hidden="true">-</span>':''}<input id="vc-${key}-${part}" data-date-part="${part}" type="text" inputmode="numeric" autocomplete="off" data-1p-ignore maxlength="${length}" placeholder="${placeholder}" aria-label="${label}${title}" aria-describedby="vc-error-${key}">`).join('')}</div><button type="button" class="vc-date-trigger" aria-label="选择${label}" aria-haspopup="dialog" aria-expanded="false" aria-controls="vc-calendar"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M6.5 2v5m7-5v5M3.5 9h13"/></svg></button></div>`:`${unit?'<div class="vc-amount">':''}<input id="vc-${key}" name="${key}" type="${type}" autocomplete="off" data-1p-ignore ${type==='number'?'inputmode="decimal"':''} ${extra} aria-describedby="vc-error-${key}${unit?' vc-unit-'+key:''}">${unit?`<span id="vc-unit-${key}" class="vc-unit">CNY</span></div>`:''}`;
 return `<div class="vc-field"><label class="vc-label" id="vc-label-${key}" for="vc-${key}${isDate?'-year':''}">${label}</label>${control}<span class="vc-error" id="vc-error-${key}"></span></div>`;
};
const currencySelect=(name,label,value='CNY')=>`<div class="vc-field"><label class="vc-label" for="vc-combo-${name}">${label}</label><input type="hidden" name="${name}" value="${value}"><div class="vc-combo"><input id="vc-combo-${name}" data-currency="${name}" type="text" autocomplete="off" data-1p-ignore spellcheck="false" role="combobox" aria-autocomplete="list" aria-controls="vc-currency-list" aria-expanded="false"><button type="button" class="vc-combo-arrow" data-currency-arrow="${name}" aria-label="展开${label}" tabindex="-1"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button></div></div>`;
dialog.innerHTML=`<header class="vc-heading"><div><h2 id="vc-title">剩余价值计算器</h2></div><button class="vc-close" type="button" aria-label="关闭剩余价值计算器">×</button></header>
<div class="vc-body"><form class="vc-form" novalidate>
<section class="vc-section" aria-label="VPS 与交易信息"><div class="vc-fields">
${field('price','续费金额','number','min="0" step="any" placeholder="续费金额"')}${currencySelect('currency','VPS 币种','USD')}
<div class="vc-field"><label class="vc-label" for="vc-period">付款周期</label><select id="vc-period" name="period"><option value="">请选择</option>${Object.entries(periods).map(([n,t])=>`<option value="${n}">${t.split(' · ')[0]}</option>`).join('')}<option value="custom">自定义天数</option></select><div id="vc-custom" hidden>${field('days','完整周期天数','number','min="1" max="36500" step="1" placeholder="例如 366"')}</div></div>
${field('expiry','到期日期','date')}
<div class="vc-field"><label class="vc-label" for="vc-method">交付方式</label><select id="vc-method" name="method" aria-describedby="vc-error-method"><option value="">请选择</option><option value="original">原邮</option><option value="email">改邮</option><option value="push">PUSH</option><option value="exchange">交易所</option><option value="root">ROOT</option><option value="other">其他</option></select><span class="vc-error" id="vc-error-method"></span></div>
${field('trade','交易日期','date')}
</div></section>
<section class="vc-section" aria-label="交易报价"><div class="vc-fields vc-pricing"><div class="vc-linked"><div class="vc-fields">${field('sale','交易金额','number','min="0" step="any" placeholder="交易金额"')}${field('premium','溢价','number','step="any" placeholder="可填负数"')}</div></div><div class="vc-field"><label class="vc-label" for="vc-mediatorEnabled">中介费</label><select id="vc-mediatorEnabled" name="mediatorEnabled"><option value="">不包含</option><option value="on">包含</option></select></div></div></section>
<section class="vc-section vc-extra-fees" aria-label="其他费用"><div class="vc-fee-heading"><h4>其他费用</h4><span>选填</span><button type="button" class="vc-link-button" id="vc-add-fee">＋ 新增费用</button></div><div id="vc-fee-list"></div></section>
<details class="vc-rates"><summary><span>汇率设置</span><span id="vc-rates-summary"></span></summary><div class="vc-rates-content">
<div class="vc-rate-modes" role="radiogroup" aria-label="汇率方式"><label><input type="radio" name="rateMode" value="live" checked><span>实时汇率</span></label><label><input type="radio" name="rateMode" value="custom"><span>自定义汇率</span></label></div>
<div id="vc-live-rates"><p class="vc-rate-provider">来源：<a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Frankfurter</a></p><div id="vc-rate-list"></div><p id="vc-rate-empty" class="vc-note">当前金额均为人民币，无需换算。</p><p class="vc-note" id="vc-rate-status" role="status"></p></div>
<div id="vc-custom-rates" hidden><div class="vc-fields vc-default-fields">${currencySelect('defaultCurrency','币种','USD')}${field('defaultRate','1 USD = CNY','number','min="0" step="any"')}<p id="vc-custom-origin" class="vc-note"></p><div class="vc-default-save"><p id="vc-default-status" class="vc-note" role="status" aria-live="polite"></p><button id="vc-save-default" class="vc-save" type="button">保存汇率</button></div></div><p id="vc-custom-used" class="vc-note"></p></div>
</div></details></form>
<section class="vc-result" aria-label="计算结果"><div class="vc-result-content"><div class="vc-style-toolbar"><span id="vc-style-label" class="vc-sr">卡片样式</span><div class="vc-style-options" role="group" aria-labelledby="vc-style-label">${styles.map(({id,name})=>`<button type="button" data-card-style="${id}" aria-pressed="${id==='default'}"><i aria-hidden="true"></i>${name}</button>`).join('')}</div></div><div class="vc-image-stage"><canvas id="vc-result-image" role="img" aria-label="剩余价值计算结果图片" hidden></canvas><div id="vc-image-empty">填写 VPS 信息后生成图片</div></div><div class="vc-result-bottom"><div class="vc-result-actions"><div><button class="vc-clear" type="button"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8 8v6m4-6v6"/></svg><span>清空</span></button></div><div class="vc-format"><label class="vc-check"><input type="checkbox" id="vc-animated" checked autocomplete="off">动效 GIF</label></div><div class="vc-export-actions"><button type="button" class="vc-save" id="vc-save-image" disabled><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 2v10m-4-4 4 4 4-4M3 12v5h14v-5"/></svg><span>保存 GIF</span></button><button type="button" class="vc-primary" id="vc-insert-image" disabled><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 3v7a3 3 0 0 0 3 3h9m-4-4 4 4-4 4"/></svg><span id="vc-insert-label">插入回复</span></button></div></div><div class="vc-result-feedback"><div class="vc-upload-row"><p id="vc-upload-status" class="vc-note" role="status"></p><button type="button" class="vc-link-button" id="vc-authorize" hidden>去授权</button></div><p class="vc-status" role="status" aria-live="polite" id="vc-status"></p></div></div><div class="vc-sr"><div class="vc-summary-grid"><div><h3>剩余价值 <span>CNY</span></h3><div class="vc-total"><small>¥</small><span id="vc-value">—</span></div><p class="vc-original" id="vc-original"></p></div><div><h3 id="vc-final-label">最终交易金额 · 不含中介费</h3><strong class="vc-total" id="vc-final-price">—</strong></div></div><div class="vc-metrics"><span>剩余 <strong id="vc-left">—</strong></span></div></div></div></section>
</div>

<div class="vc-currency-picker" hidden><div id="vc-currency-list" role="listbox" aria-label="币种"></div><p class="vc-currency-empty" hidden>未找到币种</p></div>`;
dialog.dataset.flowOwned='';document.body.append(dialog);
const form=dialog.querySelector('form'), $=s=>dialog.querySelector(s);
let disposed=false;
let result,summary='',pricing='sale',remote=null,rateState='idle',overrides={},pickerTarget=null,filtered=[],activeOption=0;
const customDrafts=new Map();let rateMode='live',customFeedback='',savingDefault=false,defaultsRevision=0,feeIds=[],nextFeeId=0;
let imageStyle='default',returnTarget=launcher,editorContext=null,uploadState='unavailable',preflightRevision=0;
const preview=createPreview(dialog,syncUpload);
let helperStatusObserver=null;
let uploadLock=null,insertTarget=null;

const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const money=v=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const decimal=v=>Number.isFinite(v)?Number(v.toFixed(8)).toString():'—';
const input=name=>form.elements.namedItem(name);
const label=code=>`${code} · ${currencies.find(item=>item.code===code)?.name || code}`;
const formatRate=code=>{const r=chosenRate(code);return `${r.kind}${r.date?' · '+r.date:''}`;};
function customRate(code){
 if(code==='CNY')return {value:1,kind:'人民币',date:''};
 if(customDrafts.has(code))return {value:customDrafts.get(code),kind:'未保存',date:''};
 if(overrides[code])return {...overrides[code],kind:'已保存'};
 if(remote?.rates[code])return {value:remote.rates[code],kind:'已填入实时汇率',date:remote.dates[code]};
 return {...localRate(code,{}),kind:'内置参考值'};
}
function chosenRate(code){
 if(code==='CNY')return {value:1,kind:'人民币',date:''};
 if(rateMode==='custom')return customRate(code);
 if(remote?.rates[code])return {value:remote.rates[code],kind:'实时汇率',date:remote.dates?.[code]||''};
 return {...localRate(code,overrides),kind:overrides[code]?'已保存自定义（离线）':'内置参考值（离线）'};
}
function values(){const v=Object.fromEntries(new FormData(form));return {...v,pricing,rate:chosenRate(v.currency).value,fees:feeIds.map(id=>({id,name:v[`fee${id}Name`],amount:v[`fee${id}Amount`],currency:v[`fee${id}Currency`],rate:chosenRate(v[`fee${id}Currency`]).value}))};}
function usedCurrencies(){return [...new Set([input('currency').value,...feeIds.filter(id=>Number(input(`fee${id}Amount`).value)!==0).map(id=>input(`fee${id}Currency`).value)])].filter(code=>code!=='CNY');}
function addFee(refresh=true){
 const id=nextFeeId++;feeIds.push(id);const row=document.createElement('div');row.className='vc-fee-item';row.dataset.feeId=id;
 row.innerHTML=`<div class="vc-fields">${field(`fee${id}Name`,'费用名称','text','maxlength="24" placeholder="请输入"')}${field(`fee${id}Amount`,'金额','number','min="0" step="any" placeholder="0"')}${currencySelect(`fee${id}Currency`,'币种')}</div><button type="button" class="vc-remove-fee" aria-label="删除费用 ${feeIds.length}" title="删除费用"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8 8v6m4-6v6"/></svg></button>`;
 $('#vc-fee-list').append(row);bindCurrency(row.querySelector('[data-currency]'));row.querySelector('.vc-remove-fee').addEventListener('click',()=>{closePicker();feeIds=feeIds.filter(value=>value!==id);row.remove();update();$('#vc-add-fee').focus({preventScroll:true});});
 if(refresh){update();input(`fee${id}Name`).focus();}
}
function renderRates(codes){
 const list=$('#vc-rate-list');list.replaceChildren();
 for(const code of codes){
  const selected=chosenRate(code),row=document.createElement('div');row.className='vc-live-rate';
  const value=document.createElement('span');value.textContent=`1 ${code} = ${decimal(Number(selected.value))} CNY`;
  const date=document.createElement('span');date.className='vc-rate-date';date.textContent=remote?.rates[code]?selected.date:selected.kind;
  row.append(value,date);list.append(row);
 }
 $('#vc-rate-empty').hidden=codes.length>0;
 $('#vc-custom-used').textContent=codes.length?`本次换算：${codes.map(code=>`1 ${code} = ${decimal(Number(customRate(code).value))} CNY`).join('；')}`:'当前金额均为人民币，无需换算。';
}
function update(){
 if(disposed)return;
 dateInputs.sync();const currency=input('currency').value,codes=usedCurrencies();renderRates(codes);
 for(const trigger of form.querySelectorAll('[data-currency]'))if(pickerTarget!==trigger.dataset.currency){trigger.value=label(input(trigger.dataset.currency).value);trigger.title=trigger.value;}
 for(const [key,code] of [['price',currency],['sale','CNY'],['premium','CNY'],...feeIds.map(id=>[`fee${id}Amount`,input(`fee${id}Currency`).value])])$(`#vc-unit-${key}`).textContent=code;
 $('#vc-custom').hidden=input('period').value!=='custom';
 const missing=codes.filter(code=>!remote?.rates[code]);
 $('#vc-rate-status').textContent=rateState==='loading'?'正在获取最新汇率…':rateState==='error'?'获取失败，暂用已保存自定义或内置参考值。':remote&&missing.length?`${missing.join('、')} 暂无在线报价，暂用已保存自定义或内置参考值。`:'';
 $('#vc-rate-status').hidden=!$('#vc-rate-status').textContent;
 $('#vc-rates-summary').textContent=(rateMode==='custom'?'自定义汇率':'实时汇率')+(codes.length?` · ${codes.length} 个币种`:'');
 $('#vc-live-rates').hidden=rateMode!=='live';$('#vc-custom-rates').hidden=rateMode!=='custom';
 syncDefaultEditor();
 result=calculate(values());const derived=pricing==='sale'?'premium':'sale';input(derived).value=result[derived]!==null?result[derived].toFixed(2):'';
 $('#vc-value').textContent=money(result.value);$('#vc-original').textContent=`${money(result.original)} ${currency}`;$('#vc-left').textContent=`${result.left??'—'} / ${result.days??'—'} 天`;
 $('#vc-status').textContent='';$('#vc-status').hidden=true;
 $('#vc-final-label').textContent=`最终交易金额 · ${input('mediatorEnabled').value==='on'?'含中介费':'不含中介费'}`;$('#vc-final-price').textContent=result.finalPrice!==null?`¥ ${money(result.finalPrice)}`:'—';
 const v=values();summary=`VPS 剩余价值\n续费：${v.price||'—'} ${currency} / ${result.days??'—'} 天\n到期日期：${v.expiry||'—'}\n交易日期：${v.trade||'—'}\n交付方式：${input('method').value?input('method').selectedOptions[0].textContent:'—'}\n剩余：${result.left??'—'} 天\n汇率：1 ${currency} = ${decimal(result.rate)} CNY（${formatRate(currency)}）\n剩余价值：${money(result.original)} ${currency} / ${money(result.value)} CNY`;
 summary+=`\n剩余价值 ${money(result.value)} ${result.premium<0?'− 折价':'＋ 溢价'} ${money(result.premium===null?null:Math.abs(result.premium))}${result.fees.length?` ＋ 其他费用 ${money(result.feeTotal)}`:''} = 最终交易金额 ${money(result.finalPrice)} CNY（${result.mediatorEnabled?'含中介费':'不含中介费'}）`;
 for(const fee of result.fees)summary+=`\n${fee.name}：${money(fee.amount)} ${fee.currency} / ${money(fee.value)} CNY`;
 renderImage();
}
function syncDefaultEditor(){
 const code=input('defaultCurrency').value,rate=customRate(code),node=input('defaultRate'),value=typeof rate.value==='number'?decimal(rate.value):rate.value;
 if(node.value!==String(value))node.value=value;
 $('#vc-label-defaultRate').textContent=`1 ${code} = CNY`;node.readOnly=code==='CNY';$('#vc-save-default').disabled=savingDefault||code==='CNY';
 $('#vc-custom-origin').textContent=code==='CNY'?'人民币固定为 1，无需自定义。':rate.kind==='已保存'?`已读取保存值 · ${rate.date}`:rate.kind==='已填入实时汇率'?'':rate.kind==='未保存'?'修改后立即用于本次计算，保存后可在下次使用。':rateState==='loading'?'正在获取实时汇率，可先手动填写。':'实时汇率暂不可用，已填入内置参考值，可修改后保存。';
 $('#vc-custom-origin').hidden=!$('#vc-custom-origin').textContent;
 $('#vc-default-status').textContent=customFeedback||(rate.kind==='未保存'?'未保存':'');
}
function clear(){preview.resetFormat();calendar.close();closePicker();form.reset();feeIds=[];nextFeeId=0;$('#vc-fee-list').replaceChildren();input('currency').value='USD';input('defaultCurrency').value='USD';pricing='sale';input('trade').value=today();input('expiry').value='';dateInputs.reset();customDrafts.clear();rateMode='live';customFeedback='';update();}
async function refreshRates(){if(rateState==='loading')return;rateState='loading';update();try{remote=await api({type:'value-rates:get'});rateState='ready';}catch{remote=null;rateState='error';}update();}
function closePicker(){if(!pickerTarget)return;const trigger=$(`[data-currency="${pickerTarget}"]`);trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');trigger.value=label(input(pickerTarget).value);trigger.title=trigger.value;$('.vc-currency-picker').hidden=true;pickerTarget=null;}
function chooseCurrency(code){
 const name=pickerTarget;if(!name)return;input(name).value=code;
 if(name==='defaultCurrency')customFeedback='';closePicker();update();
}
function renderCurrencies(query=''){
 filtered=searchCurrencies(query);activeOption=0;const list=$('#vc-currency-list');list.replaceChildren();
 for(const item of filtered){const button=document.createElement('button');button.type='button';button.id=`vc-option-${item.code}`;button.role='option';button.tabIndex=-1;button.dataset.code=item.code;button.setAttribute('aria-selected',String(item.code===input(pickerTarget).value));const code=document.createElement('strong');code.textContent=item.code;const name=document.createElement('span');name.textContent=item.name;button.append(code,name);button.addEventListener('pointerdown',e=>e.preventDefault());button.addEventListener('click',()=>chooseCurrency(item.code));list.append(button);}
 $('.vc-currency-empty').hidden=filtered.length!==0;activateOption();placePicker();
}
function activateOption(){const list=$('#vc-currency-list'),trigger=$(`[data-currency="${pickerTarget}"]`);for(const [i,n] of [...list.children].entries())n.classList.toggle('is-active',i===activeOption);const selected=list.children[activeOption];if(selected){trigger.setAttribute('aria-activedescendant',selected.id);const row=selected.getBoundingClientRect(),box=list.getBoundingClientRect();if(row.top<box.top)list.scrollTop-=box.top-row.top;else if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom;}else trigger.removeAttribute('aria-activedescendant');}
function placePicker(){if(!pickerTarget)return;const trigger=$(`[data-currency="${pickerTarget}"]`),r=trigger.getBoundingClientRect(),d=dialog.getBoundingClientRect(),panel=$('.vc-currency-picker');const width=Math.min(Math.max(210,r.width),d.width-24);panel.style.width=`${width}px`;panel.style.left=`${Math.max(d.left+12,Math.min(r.left,d.right-width-12))}px`;const height=Math.min(272,d.height-28,filtered.length?filtered.length*44+12:60);panel.style.maxHeight=`${height}px`;const top=r.bottom+4+height<=d.bottom-12?r.bottom+4:Math.max(d.top+12,r.top-height-4);panel.style.top=`${top}px`;}
function openPicker(trigger,query=''){calendar.close();if(pickerTarget!==trigger.dataset.currency)closePicker();pickerTarget=trigger.dataset.currency;trigger.setAttribute('aria-expanded','true');$('.vc-currency-picker').hidden=false;renderCurrencies(query);}
function bindCurrency(trigger){
 trigger.addEventListener('focus',()=>{openPicker(trigger);trigger.select();});
 trigger.addEventListener('click',()=>{if(!pickerTarget)openPicker(trigger);});
 trigger.addEventListener('input',()=>openPicker(trigger,trigger.value));
 trigger.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&pickerTarget){e.preventDefault();e.stopPropagation();closePicker();}
  else if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){e.preventDefault();if(!pickerTarget){openPicker(trigger);return;}if(e.key==='Enter'){if(filtered[activeOption])chooseCurrency(filtered[activeOption].code);}else{activeOption=Math.max(0,Math.min(filtered.length-1,activeOption+(e.key==='ArrowDown'?1:-1)));activateOption();}}
  else if(e.key==='Tab')closePicker();
 });
}
for(const trigger of dialog.querySelectorAll('[data-currency]'))bindCurrency(trigger);
dialog.addEventListener('pointerdown',e=>{if(e.target.closest('[data-currency-arrow]'))e.preventDefault();});
dialog.addEventListener('click',e=>{const arrow=e.target.closest('[data-currency-arrow]');if(!arrow)return;const trigger=$(`[data-currency=${arrow.dataset.currencyArrow}]`);if(pickerTarget===arrow.dataset.currencyArrow)closePicker();else{trigger.focus({preventScroll:true});openPicker(trigger);trigger.select();}});
dialog.addEventListener('pointerdown',e=>{if(pickerTarget&&!e.target.closest('.vc-currency-picker,.vc-combo'))closePicker();});
dialog.addEventListener('focusin',e=>{if(pickerTarget&&!e.target.closest('.vc-currency-picker,.vc-combo'))closePicker();});
$('.vc-body').addEventListener('scroll',placePicker);form.addEventListener('scroll',placePicker);window.addEventListener('resize',closePicker);
form.addEventListener('submit',e=>e.preventDefault());
form.addEventListener('input',e=>{
 const name=e.target.name;if(!name)return;
 if(name==='rateMode'){rateMode=e.target.value;customFeedback='';if(rateMode==='custom')input('defaultCurrency').value=usedCurrencies()[0]||'USD';}
 if(name==='defaultRate'){customDrafts.set(input('defaultCurrency').value,e.target.value);customFeedback='';}
 if(name==='defaultCurrency')return;
 if(name==='sale'||name==='premium')pricing=name;
 update();
});
form.addEventListener('change',e=>{if(!e.target.name||e.target.name==='defaultRate')return;update();});
form.addEventListener('focusout',e=>{if(!e.target.name||e.target.name==='defaultRate')return;update();});
$('#vc-add-fee').addEventListener('click',()=>addFee());
for(const button of dialog.querySelectorAll('[data-card-style]'))button.addEventListener('click',()=>{
 if(imageStyle===button.dataset.cardStyle)return;imageStyle=button.dataset.cardStyle;
 for(const item of dialog.querySelectorAll('[data-card-style]'))item.setAttribute('aria-pressed',String(item===button));
 renderImage();
});
$('#vc-save-default').addEventListener('click',async e=>{
 if(!trusted(e)||savingDefault)return;
 const code=input('defaultCurrency').value,draft=input('defaultRate').value,value=Number(draft);
 if(code==='CNY')return;
 if(!validRate(value)){customFeedback='请输入大于 0 的有效汇率';update();return;}
 savingDefault=true;defaultsRevision++;customFeedback='';syncDefaultEditor();
 try{
  const saved=await api({type:'value-rates:save-default',code,value});if(disposed)return;
  overrides=saved;defaultsRevision++;
  if(customDrafts.get(code)===draft)customDrafts.delete(code);
  if(input('defaultCurrency').value===code&&!customDrafts.has(code))customFeedback='已保存';
 }catch{if(!disposed&&input('defaultCurrency').value===code)customFeedback='保存失败，请重试';}
 finally{savingDefault=false;if(!disposed)update();}
});
$('#vc-animated').addEventListener('change',renderImage);
function renderImage(){
 if(disposed||uploadLock||!dialog.open)return;
 const v=values();
 const codes=[...new Set([v.currency,...v.fees.filter(fee=>Number(fee.amount)!==0).map(fee=>fee.currency)])];
 const notes=codes.map(code=>{const rate=Number(chosenRate(code).value);return `汇率 1 ${code} = ${validRate(rate)?decimal(rate):'—'} CNY`;});
 preview.render(v,result,notes,imageStyle,summary.replaceAll('\n','；'));
}
function syncUpload(){
 $('#vc-insert-image').disabled=!preview.ready||!['ready','failed'].includes(uploadState);
 $('#vc-insert-label').textContent=uploadState==='uploading'?'正在插入…':uploadState==='failed'?'重试插入':'插入回复';
 $('#vc-authorize').hidden=!['authorization','helper-authorization'].includes(uploadState);
 $('#vc-authorize').textContent=uploadState==='helper-authorization'?'去登录':'去授权';
 $('#vc-upload-status').textContent=({uploading:'正在上传图片…',busy:'当前编辑器正在上传图片',checking:'检查图片上传…',authorization:'图片上传需要授权','helper-authorization':'请先登录图片助手','helper-pending':'图片助手仍在处理，请勿重复上传','helper-uncertain':'未确认插入结果，请先核对图片助手或图床历史',helper:'未能连接当前图片助手，请保存图片后选图上传',unavailable:'未检测到可用的回复框',ready:'',failed:'上传失败，图片已保留',changed:'回复内容已变化，请重新打开计算器'})[uploadState]||'';
}
function lockUpload(owner,locked){
 if(locked)uploadLock=owner;
 else if(uploadLock!==owner)return;
 else uploadLock=null;
 form.inert=locked;$('.vc-clear').disabled=locked;$('.vc-style-toolbar').inert=locked;$('#vc-animated').disabled=locked;
}
async function checkUpload(){
 const revision=++preflightRevision,p=editorContext;
 if(!p)return;uploadState='checking';syncUpload();
 try{const state=await uploads.generatedStatus(p);if(revision===preflightRevision&&editorContext===p)uploadState=state;}
 catch{if(revision===preflightRevision)uploadState='unavailable';}
 if(revision===preflightRevision)syncUpload();
}
function preflight(editor){
 helperStatusObserver?.disconnect();helperStatusObserver=null;
 const prepared=uploads.prepareGenerated(editor);editorContext=prepared.handle||null;uploadState=prepared.state;syncUpload();if(editorContext)void checkUpload();
 if(editorContext?.helper){
  helperStatusObserver=new window.MutationObserver(()=>{if(dialog.open&&editorContext&&uploadState!=='uploading')void checkUpload();});
  for(const node of editor.closest('.md-editor,.message-input')?.querySelectorAll('#nodeimage-status,.nodeimage-login-btn')||[])helperStatusObserver.observe(node,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden']});
 }
}
function open(editor=null,trigger=null){
 if(disposed||dialog.open)return;
 if(editorContext)releaseEditor();
 preview.resetFormat();returnTarget=trigger;preflight(editor);dialog.showModal();renderImage();$('#vc-price').focus({preventScroll:true});
 insertTarget=editor?.matches('textarea')?editor:editor?.querySelector('textarea,[contenteditable="true"]');
 const revision=++defaultsRevision;
 void api({type:'value-rates:defaults'}).then(saved=>{if(disposed||revision!==defaultsRevision)return;overrides=saved;update();}).catch(()=>{});
 void refreshRates();
}
$('#vc-authorize').addEventListener('click',async e=>{
 if(!trusted(e)||!editorContext)return;const p=editorContext;e.currentTarget.disabled=true;
 try{await uploads.connectGenerated(p);if(editorContext===p)$('#vc-upload-status').textContent='完成授权后返回此窗口';}
 catch{if(editorContext===p)$('#vc-upload-status').textContent='授权页面未能打开，请重试';}
 finally{$('#vc-authorize').disabled=false;}
});
$('#vc-save-image').addEventListener('click',async e=>{
 if(!trusted(e)||!preview.ready)return;
 const url=await preview.exportImage();
 if(!url||url!==preview.url||!dialog.open)return;
 const link=document.createElement('a'),style=styles.find(s=>s.id===imageStyle);
 link.href=url;
 link.download=`VPS剩余价值-${input('trade').value||today()}-${style.name}.${preview.blob.type==='image/gif'?'gif':'png'}`;
 document.body.append(link);link.click();link.remove();
});
$('#vc-insert-image').addEventListener('click',async e=>{
 if(!trusted(e)||!preview.ready||!['ready','failed'].includes(uploadState)||!editorContext)return;
 const p=editorContext;
 lockUpload(p,true);uploadState='uploading';syncUpload();
 try{
  const url=await preview.exportImage();
  if(!dialog.open||editorContext!==p)return;
  if(!url||url!==preview.url||!preview.blob){uploadState='ready';syncUpload();return;}
  await uploads.uploadGenerated(p,preview.blob,()=>dialog.open&&editorContext===p&&preview.url===url);
  if(dialog.open&&editorContext===p){
   // A successful insertion returns to the editor. Only cancellation restores the launcher.
   const input=insertTarget;
   returnTarget=null;dialog.close();
   if(input?.isConnected)input.focus({preventScroll:true});
  }
 }
 catch(error){
  if(editorContext!==p)return;
  uploadState=error.message==='auth'?'authorization':error.message==='expired'?'changed':['helper-authorization','helper-pending','helper-uncertain','helper'].includes(error.message)?error.message:'failed';syncUpload();
  if(uploadState==='failed')$('#vc-upload-status').textContent=({limit:'上传限流或额度已满，图片已保留',file:'图片超过上传大小限制，请保存到本地',network:'未收到上传结果，请先核对图床上传历史',timeout:'上传超时，请先核对图床上传历史',duplicate:'此次上传已受理，请先核对图床上传历史'})[error.message]||'上传未完成，图片已保留';
 }finally{lockUpload(p,false);if(dialog.open&&editorContext===p)renderImage();}
});
const wake=()=>{if(dialog.open&&editorContext&&uploadState!=='uploading')void checkUpload();};window.addEventListener('focus',wake);
$('.vc-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('cancel',e=>{if(pickerTarget){e.preventDefault();closePicker();}});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
function releaseEditor(){
 helperStatusObserver?.disconnect();preflightRevision++;
 lockUpload(editorContext,false);uploads.releaseGenerated(editorContext);
 editorContext=null;insertTarget=null;preview.resetFormat();
}
dialog.addEventListener('close',()=>{
 if(dialog.open||disposed)return;
 closePicker(false);calendar.close();releaseEditor();returnTarget?.focus({preventScroll:true});
});
$('.vc-clear').addEventListener('click',clear);
for(const select of form.querySelectorAll('select')){const wrap=document.createElement('div');wrap.className='vc-select';select.before(wrap);wrap.append(select);}
const dateInputs=installDateInputs(dialog);
const calendar=installCalendar(dialog,{beforeOpen:closePicker});
clear();
return {open,close:()=>dialog.close(),get dialog(){return dialog;},get result(){return result;},get imageBlob(){return preview.blob;},get uploadState(){return uploadState;},destroy(){dialog.close();disposed=true;calendar.destroy();releaseEditor();preview.destroy();window.removeEventListener('focus',wake);window.removeEventListener('resize',closePicker);dialog.remove();}};
}
