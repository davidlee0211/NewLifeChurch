// 효과음과 읽어주기 (브라우저 전용). MVP에서 그대로 옮김.
const $=i=>document.getElementById(i);
let ac;function beep(ns,type='triangle'){try{ac??=new AudioContext;ns.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.1;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.13,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.32)})}catch(e){}}
const plain=s=>s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu,'').trim(),emo=s=>(s.match(/^(\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*(\u200D\p{Extended_Pictographic}\uFE0F?)*)/u)||[''])[0];
let sayNo=0;function hush(){sayNo++;try{speechSynthesis.cancel()}catch(e){}}
/** 기기에 있는 한국어 목소리 가운데 자연스러운 것부터. 첫 번째 것을 쓰면 윈도에서는 로봇 같은 Heami가 나온다. */
const score=v=>/natural/i.test(v.name)?(/선히|sunhi/i.test(v.name)?0:1):/premium|프리미엄/i.test(v.name)?2:/enhanced|고품질|향상/i.test(v.name)?3:/google/i.test(v.name)?4:/heami/i.test(v.name)?7:/eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i.test(v.name)?8:5;
const voices=()=>speechSynthesis.getVoices().filter(v=>/^ko/i.test(v.lang)).sort((a,b)=>score(a)-score(b));
if(typeof window!=='undefined')try{speechSynthesis.getVoices()}catch(e){} // 목소리 목록은 늦게 오므로 미리 부른다
/** 차례로 읽는다. 인터넷 목소리가 안 되면 남은 것부터 기기에 든 목소리로 다시 읽는다. */
function say(parts,mark,from=0,local=false){
  const me=(hush(),sayNo),S=window.speechSynthesis,no=t=>{const n=$('vmsg');if(n)n.textContent=t};
  if(!S||!window.SpeechSynthesisUtterance)return no('이 기기는 읽어주기를 지원하지 않아요. 선생님이 읽어 주세요.');
  const ko=voices().find(v=>!local||v.localService);
  no(S.getVoices().length&&!ko?'이 기기에 한국어 음성이 없어서 어색하게 들릴 수 있어요.':'');
  parts.slice(from).forEach((t,n)=>{
    const i=n+from,u=new SpeechSynthesisUtterance(plain(t));
    u.lang='ko-KR';if(ko)u.voice=ko;u.rate=ko&&score(ko)<4?.95:.9;
    u.onstart=()=>{if(me===sayNo)mark?.(i)};
    u.onend=()=>{if(me===sayNo&&i===parts.length-1)mark?.(-1)};
    u.onerror=e=>{
      if(me!==sayNo||/interrupt|cancel/.test(e.error||''))return;
      if(ko&&!ko.localService)return say(parts,mark,i,true);
      no('소리를 낼 수 없었어요. 기기 음량과 브라우저를 확인해 주세요.');
    };
    S.speak(u);
  });
}
export {beep,plain,emo,hush,say};
