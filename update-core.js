function canReloadForUpdate(s){
 return s.visible===true&&s.home===true&&!s.busy&&!s.pending&&!s.dialog&&!s.editing&&!s.camera;
}
function createUpdateChecker({current,readRelease,verifyPage,readState,readAttempt,writeAttempt,reload,now,notify}){
 let inFlight=false,desired=null;
 return async function check(){
  if(inFlight||!readState().visible||!current||!(/^[a-f0-9]{40}$/).test(current))return;
  inFlight=true;
  try{
   const release=await readRelease();
   if(!release||!(/^[a-f0-9]{40}$/).test(release.id)||release.id===current){desired=null;notify("");return}
   desired=release.id;
   notify("最新版があります。ホーム画面で自動更新します。");
   if(!canReloadForUpdate(readState()))return;
   const last=readAttempt();
   if(last?.id===desired&&now()-last.time<300000)return;
   if(!await verifyPage(desired))return;
   if(!canReloadForUpdate(readState()))return;
   if(!writeAttempt({id:desired,time:now()}))return;
   notify("最新版に更新しています…");
   reload();
  }catch{}finally{inFlight=false}
 };
}
export {canReloadForUpdate,createUpdateChecker};
