const defaultEndpoint='https://umdoukuwhnzdywytcmun.supabase.co/functions/v1/lumi-connected';
const endpoint=import.meta.env?.VITE_LUMI_CONNECTED_ENDPOINT||defaultEndpoint;

export async function connectedApi(initData,action,payload={},url=endpoint){
  if(!initData)throw new Error('Откройте LUMI через Telegram.');
  const signal=new AbortController();
  const timer=setTimeout(()=>signal.abort(),12000);
  try {
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...payload,initData,action}),signal:signal.signal});
    const result=await response.json().catch(()=>null);
    if(!response.ok||result?.ok!==true)throw new Error(result?.error||'Сервис временно недоступен.');
    return result;
  } finally {clearTimeout(timer);}
}
