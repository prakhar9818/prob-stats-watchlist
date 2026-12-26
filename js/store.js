// Sign-in and sync: Firebase Authentication (Google) + Cloud Firestore.
// Each video is one document: users/{uid}/videos/{videoKey} = {d, c, u, pos, dur}.
// Firestore keeps an offline copy in IndexedDB, so ticks made offline sync when the device is back online.
// The security rules (firestore.rules) let only the owner's account read or write anything.
import {initializeApp} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,signOut as fbSignOut,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,doc,setDoc,getDoc,collection,onSnapshot} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";

let app,auth,db,user=null,unsub=null,unsubDocs=null;

export function initStore({onUser,onVideos,onLinks,onDocs,onStatus}){
  app=initializeApp(firebaseConfig);
  auth=getAuth(app);
  getRedirectResult(auth).catch(e=>{console.warn("sign-in",e);onStatus("error")});
  db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
  onAuthStateChanged(auth,async u=>{
    if(unsub){unsub();unsub=null}
    if(unsubDocs){unsubDocs();unsubDocs=null}
    if(onDocs)onDocs(null);
    user=u;
    if(!u){onUser(null,false);return}
    // Only the owner passes the security rules; anyone else is told and keeps using this device only.
    let owner=true;
    try{const s=await getDoc(doc(db,"users",u.uid,"meta","links"));onLinks(s.exists()?s.data():null)}
    catch(e){owner=!(e&&e.code==="permission-denied");if(owner)onStatus("error")}
    onUser(u,owner);
    if(!owner)return;
    onStatus("connecting");
    // The notes docs list. The security rules let only the owner's account read it, and no app can write it:
    // the sync sheet's script fills it in. Anyone else's read is refused by the server.
    if(onDocs)unsubDocs=onSnapshot(doc(db,"users",u.uid,"meta","docs"),s=>onDocs(s.exists()?s.data():null),()=>onDocs(null));
    unsub=onSnapshot(collection(db,"users",u.uid,"videos"),{includeMetadataChanges:true},snap=>{
      const changes=snap.docChanges().map(c=>({k:c.doc.id,v:c.doc.data()}));
      onVideos(changes,snap.metadata.fromCache,snap.metadata.hasPendingWrites);
    },()=>onStatus("error"));
  });
}

// Pop-up sign-in by default. Add ?login=redirect to the address to sign in with a full-page redirect instead
// (useful where pop-ups are blocked, e.g. some in-app browsers).
export async function signIn(){
  const p=new GoogleAuthProvider();p.setCustomParameters({prompt:"select_account"});
  if(new URLSearchParams(location.search).get("login")==="redirect"){await signInWithRedirect(auth,p);return}
  try{await signInWithPopup(auth,p)}
  catch(e){
    // Some phones block pop-ups; fall back to a full-page redirect.
    if(e&&(e.code==="auth/popup-blocked"||e.code==="auth/operation-not-supported-in-this-environment"))await signInWithRedirect(auth,p);
    else if(!(e&&(e.code==="auth/popup-closed-by-user"||e.code==="auth/cancelled-popup-request")))throw e;
  }
}
export const signOut=()=>fbSignOut(auth);
export const currentUser=()=>user;

// Owner-only: save the private links (Claude watch list, Drive notes folders) shown in the video window.
export async function setLinks(l){
  if(!user)throw new Error("not signed in");
  const folders={};for(const [g,id] of Object.entries((l&&l.folders)||{}))if(/^g[1-7]$/.test(g)&&/^[\w-]{10,80}$/.test(id))folders[g]=id;
  const rec={folders};if(l&&typeof l.artifact==="string"&&l.artifact.startsWith("https://claude.ai/"))rec.artifact=l.artifact;
  await setDoc(doc(db,"users",user.uid,"meta","links"),rec);
  return rec;
}

export async function pushVideo(k,rec){
  if(!user)throw new Error("not signed in");
  await setDoc(doc(db,"users",user.uid,"videos",k),rec,{merge:true});
}
