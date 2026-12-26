// YouTube IFrame Player API wrapper. One player is created on first use and reused for every video.
// Uses YouTube's privacy-enhanced host (youtube-nocookie.com). Fullscreen, speed and captions are in the player itself.
let apiPromise=null,player=null,ready=false,pending=null,handlers={};

export function loadApi(){
  if(apiPromise)return apiPromise;
  apiPromise=new Promise((resolve,reject)=>{
    if(window.YT&&window.YT.Player)return resolve(window.YT);
    const prev=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=()=>{if(prev)try{prev()}catch(e){}resolve(window.YT)};
    const s=document.createElement("script");
    s.src="https://www.youtube.com/iframe_api";s.async=true;
    s.onerror=()=>{apiPromise=null;reject(new Error("The YouTube player could not load. Check your connection."))};
    document.head.append(s);
  });
  return apiPromise;
}

// opts: {el, videoId, start, muted, onState(state), onError(code), onReady()}
export async function show(opts){
  handlers=opts;
  const YT=await loadApi();
  if(!player){
    ready=false;pending=opts;
    player=new YT.Player(opts.el,{
      host:"https://www.youtube-nocookie.com",
      videoId:opts.videoId,width:"100%",height:"100%",
      playerVars:{playsinline:1,rel:0,start:opts.start||0,origin:location.origin,enablejsapi:1},
      events:{
        onReady:()=>{ready=true;const p=pending;pending=null;if(p){if(p.muted)player.mute();else player.unMute()}handlers.onReady&&handlers.onReady()},
        onStateChange:e=>handlers.onState&&handlers.onState(e.data),
        onError:e=>handlers.onError&&handlers.onError(e.data)
      }
    });
    return;
  }
  if(!ready){pending=opts;return}
  player.cueVideoById({videoId:opts.videoId,startSeconds:opts.start||0});
  if(opts.muted)player.mute();
  handlers.onReady&&handlers.onReady();
}

export const isReady=()=>!!(player&&ready);
export const time=()=>isReady()?player.getCurrentTime()||0:0;
export const duration=()=>isReady()?player.getDuration()||0:0;
export const state=()=>isReady()?player.getPlayerState():-1;
export function pause(){if(isReady())try{player.pauseVideo()}catch(e){}}
export function seek(s){if(isReady())player.seekTo(s,true)}
export function mute(on){if(isReady())on?player.mute():player.unMute()}
export const isMuted=()=>isReady()?player.isMuted():false;
export function play(){if(isReady())player.playVideo()}
export const STATES={UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5};
// YouTube error codes: 2 bad id, 5 HTML5 error, 100 removed/private, 101 and 150 embedding not allowed by the owner
export const errorText=c=>c===101||c===150?"The owner of this video doesn't allow it to play on other sites.":c===100?"This video was removed or made private.":c===2?"This video link is not valid.":"The video couldn't play here.";
