// 효과음과 읽어주기 (브라우저 전용). MVP에서 그대로 옮김.
const $=i=>document.getElementById(i);
let ac;function beep(ns,type='triangle'){try{ac??=new AudioContext;ns.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.1;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.13,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.32)})}catch(e){}}
const plain=s=>s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu,'').trim(),emo=s=>(s.match(/^(\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*(\u200D\p{Extended_Pictographic}\uFE0F?)*)/u)||[''])[0];
let sayNo=0;function hush(){sayNo++;try{speechSynthesis.cancel()}catch(e){}}
function say(parts,mark){const me=(hush(),sayNo),S=window.speechSynthesis;const no=t=>{const n=$('vmsg');if(n)n.textContent=t};if(!S||!window.SpeechSynthesisUtterance)return no('이 기기는 읽어주기를 지원하지 않아요. 선생님이 읽어 주세요.');
 const vs=S.getVoices(),ko=vs.find(v=>/^ko/i.test(v.lang));no(vs.length&&!ko?'이 기기에 한국어 음성이 없어서 어색하게 들릴 수 있어요.':'');
 parts.forEach((t,i)=>{const u=new SpeechSynthesisUtterance(plain(t));u.lang='ko-KR';if(ko)u.voice=ko;u.rate=.88;u.onstart=()=>{if(me===sayNo)mark?.(i)};u.onend=()=>{if(me===sayNo&&i===parts.length-1)mark?.(-1)};u.onerror=e=>{if(me===sayNo&&!/interrupt|cancel/.test(e.error||''))no('소리를 낼 수 없었어요. 기기 음량과 브라우저를 확인해 주세요.')};S.speak(u)})}
export {beep,plain,emo,hush,say};
