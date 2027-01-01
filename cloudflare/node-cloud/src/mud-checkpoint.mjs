// Called inside the existing authenticated Guild transaction boundary.
// One opaque encrypted slot per resident per node. No public board projection.
export async function checkpoint(storage,key,action,input){
  if(action==='mud-read')return {ok:true,save:await storage.get(key)??null};
  const {expectedRevision,box}=input;
  if(typeof box==='string'&&box.length>84000)throw Object.assign(Error('Save too large.'),{status:413});
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||typeof box!=='string'||!/^[-_A-Za-z0-9]{64,84000}$/.test(box))
    throw Object.assign(Error('Invalid checkpoint.'),{status:400});
  return storage.transaction(async tx=>{
    const old=await tx.get(key);
    if((old?.revision??0)!==expectedRevision)throw Object.assign(Error('Save changed. Sync again.'),{status:409});
    const revision=expectedRevision+1;
    await tx.put(key,{revision,box});
    return {ok:true,revision};
  });
}
