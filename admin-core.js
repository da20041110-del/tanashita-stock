export function createAdminGate({authenticate,signOut,staffAllowed,onState}){
 let opened=false,authorized=false,busy=false,generation=0;
 const publish=()=>onState({opened,authorized,busy});
 return {
  open(){if(opened||busy||!staffAllowed())return false;opened=true;authorized=false;generation++;publish();return true},
  async unlock(password){
   if(!opened||busy||authorized||!staffAllowed()||typeof password!=="string"||!password)return false;
   const token=generation;busy=true;publish();
   try{
    await signOut();
    if(token!==generation||!opened||!staffAllowed())return false;
    await authenticate(password);
    if(token!==generation||!opened||!staffAllowed()){await signOut();return false}
    authorized=true;return true;
   }catch(error){authorized=false;await signOut().catch(()=>{});if(token===generation&&opened)throw error;return false}
   finally{busy=false;publish()}
  },
  async close(){
   generation++;opened=false;authorized=false;
   if(busy){publish();return}
   busy=true;publish();
   try{await signOut()}finally{busy=false;publish()}
  },
  isAuthorized(){return opened&&authorized&&!busy&&staffAllowed()}
 };
}
