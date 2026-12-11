(() => {
 const button=document.querySelector('#authorize'),status=document.querySelector('#status');
 document.querySelector('#cancel').addEventListener('click',()=>window.close());
 button.addEventListener('click',async()=>{
  button.disabled=true;
  try{
   // Request directly from this extension page's click handler.
   const request=chrome.permissions.request({origins:['https://tcpquality.ibsgss.uk/*']});
   status.textContent='请在浏览器提示中确认网站权限。';
   const granted=await request;
   if(granted)window.close();
   else status.textContent='未授权，可重试或关闭窗口。';
  }catch{status.textContent='授权未完成，请重试。';}finally{button.disabled=false;}
 });
})();
