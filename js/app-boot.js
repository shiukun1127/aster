init();

let asterWaitingWorker=null;
let asterHadController=false;
let asterReloadingForUpdate=false;

function showAsterUpdate(registration){
  if(!registration||!registration.waiting||!navigator.serviceWorker.controller)return;
  asterWaitingWorker=registration.waiting;
  const panel=document.getElementById('pwaUpdatePanel');
  if(panel)panel.style.display='block';
}

function applyAsterUpdate(){
  if(!asterWaitingWorker)return;
  const button=document.getElementById('pwaApplyUpdate');
  if(button){button.disabled=true;button.textContent='更新を適用中…'}
  asterWaitingWorker.postMessage({type:'ASTER_SKIP_WAITING'});
}

if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  asterHadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!asterHadController){asterHadController=true;return;}
    if(asterReloadingForUpdate)return;
    asterReloadingForUpdate=true;
    location.reload();
  });
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js').then(registration=>{
      showAsterUpdate(registration);
      registration.addEventListener('updatefound',()=>{
        const installing=registration.installing;
        if(!installing)return;
        installing.addEventListener('statechange',()=>{
          if(installing.state==='installed')showAsterUpdate(registration);
        });
      });
    }).catch(()=>{
      const status=document.getElementById('pwaUpdateStatus');
      if(status)status.textContent='オフライン更新の確認に失敗したよ。通信状態を確認してね。';
    });
  });
}
