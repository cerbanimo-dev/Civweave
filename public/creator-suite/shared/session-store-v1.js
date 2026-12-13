(()=>{
'use strict';
const DB='civweave.creator-suite.v1',VERSION=1,SESSION_STORE='sessions',ARTIFACT_STORE='artifacts';
let dbPromise;
function db(){
  if(dbPromise)return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB,VERSION);
    request.onupgradeneeded=()=>{const target=request.result;if(!target.objectStoreNames.contains(SESSION_STORE))target.createObjectStore(SESSION_STORE,{keyPath:'id'});if(!target.objectStoreNames.contains(ARTIFACT_STORE))target.createObjectStore(ARTIFACT_STORE,{keyPath:'id'})};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  return dbPromise;
}
async function run(store,mode,work){const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction(store,mode),os=tx.objectStore(store),result=work(os);tx.oncomplete=()=>resolve(result?.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('IndexedDB transaction aborted.'))})}
async function commitDocumentChange({session,document,content,contentDigest}={}){
  if(!session?.id||document?.sessionId!==session.id||typeof content!=='string')
    throw new Error('Document commit must contain matching session, document, and content.');
  const database=await db();
  const journal={id:'journal:'+session.id,schema:'civweave.creator-crash-journal.v1',
    sessionId:session.id,kind:'text',updatedAt:new Date().toISOString(),
    content,contentDigest:String(contentDigest||''),recoverable:true};
  return new Promise((resolve,reject)=>{
    const tx=database.transaction([SESSION_STORE,ARTIFACT_STORE],'readwrite');
    tx.objectStore(SESSION_STORE).put(structuredClone(session));
    tx.objectStore(ARTIFACT_STORE).put(structuredClone(document));
    tx.objectStore(ARTIFACT_STORE).put(journal);
    tx.oncomplete=()=>resolve({sessionId:session.id,revision:document.revision});
    tx.onerror=()=>reject(tx.error||new Error('Document commit failed.'));
    tx.onabort=()=>reject(tx.error||new Error('Document commit aborted.'));
  });
}
function validateMediaCommit({session,project,expectedHeadHash=null,expectedRevision=null},storedSession,storedProject){
  if(!storedSession&&!storedProject){
    if(expectedHeadHash!==null||expectedRevision!==null)throw Error('Saved media project disappeared. Reopen it before editing.');
    return;
  }
  if(!storedSession||!storedProject||storedSession.finalizedAt||expectedHeadHash===null||expectedRevision===null
    ||storedSession.headHash!==expectedHeadHash||storedProject.revision!==expectedRevision)
    throw Error('Media project changed in another editor or was finalized. Reopen the latest saved project before editing.');
  if(!Number.isInteger(project.revision)||project.revision<storedProject.revision||project.revision>storedProject.revision+1
    ||session.eventCount<storedSession.eventCount||session.eventCount>storedSession.eventCount+1)
    throw Error('Media project revision or provenance sequence is invalid.');
  if(session.eventCount===storedSession.eventCount&&session.headHash!==storedSession.headHash)
    throw Error('Media provenance head cannot be replaced.');
  if(session.eventCount===storedSession.eventCount+1&&session.events.at(-1)?.previousHash!==storedSession.headHash)
    throw Error('Media provenance append must extend the stored head.');
}
async function commitMediaChange({session,project,expectedHeadHash=null,expectedRevision=null}={}){
  if(!session?.id||project?.sessionId!==session.id||project.id!=='media:'+session.id||project.kind!==session.mediaType)throw new Error('Mismatched media project.');
  const database=await db();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction([SESSION_STORE,ARTIFACT_STORE],'readwrite'),sessions=tx.objectStore(SESSION_STORE),artifacts=tx.objectStore(ARTIFACT_STORE);
    const priorSession=sessions.get(session.id),priorProject=artifacts.get(project.id);
    let error=null,readCount=0;
    const compareAndWrite=()=>{
      if(++readCount!==2)return;
      try{validateMediaCommit({session,project,expectedHeadHash,expectedRevision},priorSession.result,priorProject.result);
        sessions.put(structuredClone(session));artifacts.put(structuredClone(project));
      }catch(cause){error=cause;tx.abort()}
    };
    priorSession.onsuccess=compareAndWrite;priorProject.onsuccess=compareAndWrite;
    tx.oncomplete=()=>resolve({sessionId:session.id,revision:project.revision});
    tx.onerror=()=>reject(error||tx.error||new Error('Media commit failed.'));
    tx.onabort=()=>reject(error||tx.error||new Error('Media commit aborted.'));
  });
}

// Compare-and-swap a local story review batch. The current review is not
// replaced by an older tab; no full manuscript needs to fit in localStorage.
async function saveStoryReview(artifact,expectedVersion){
  if(!artifact?.id?.startsWith('story-review:')||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||artifact.version!==expectedVersion+1)throw Error('Invalid story review revision.');
  const database=await db();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction(ARTIFACT_STORE,'readwrite'),os=tx.objectStore(ARTIFACT_STORE),prior=os.get(artifact.id);
    let failure;
    prior.onsuccess=()=>{try{if((prior.result?.version||0)!==expectedVersion)throw Error('Another editor changed this story review. Reopen it before editing.');os.put(structuredClone(artifact));}catch(error){failure=error;tx.abort();}};
    tx.oncomplete=()=>resolve(artifact.version);
    tx.onerror=()=>reject(failure||tx.error||Error('Story review save failed.'));
    tx.onabort=()=>reject(failure||tx.error||Error('Story review save aborted.'));
  });
}
const api=Object.freeze({
  saveStoryReview,
  commitMediaChange,
  validateMediaCommit,
  commitDocumentChange,
  putSession(session){return run(SESSION_STORE,'readwrite',os=>os.put(structuredClone(session)))},
  getSession(id){return run(SESSION_STORE,'readonly',os=>os.get(id))},
  deleteSession(id){return run(SESSION_STORE,'readwrite',os=>os.delete(id))},
  listSessions(){return run(SESSION_STORE,'readonly',os=>os.getAll())},
  putArtifact(artifact){return run(ARTIFACT_STORE,'readwrite',os=>os.put(structuredClone(artifact)))},
  putArtifacts(items){return run(ARTIFACT_STORE,'readwrite',os=>{for(const item of items)os.put(structuredClone(item));})},
  getArtifact(id){return run(ARTIFACT_STORE,'readonly',os=>os.get(id))},
  deleteArtifact(id){return run(ARTIFACT_STORE,'readwrite',os=>os.delete(id))}
});
globalThis.CivweaveCreatorStoreV1=api;
})();
