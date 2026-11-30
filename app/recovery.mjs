// Pure local policy. No credentials, provider calls, browser permissions or cooking mutation.
const httpCode=value=>Number.isInteger(value)&&value>=100&&value<=599?value:null;
const socketCode=value=>Number.isInteger(value)&&value>=1000&&value<=4999?value:null;
const reasons=new Set(['ended locally','user stopped','visibility pause','page hidden','idle timeout',
 'provider go-away','socket closed','socket error','setup timeout','setup failed','token rejected',
 'microphone permission blocked','microphone start failed','missing audio','developer test disconnect']);
const byKind={
 'unknown':['Stir could not verify why voice stopped. Your place and timers are unchanged.',false,false],
 'normal-end':['Voice ended. Your place and timers are unchanged.',true,false],
 'paused':['Voice paused. Your place and timers are unchanged.',true,false],
 'idle':['Voice paused after inactivity. Your place and timers are unchanged.',true,false],
 'client-cancel':['The request was canceled or its client disconnected. This does not show a quota problem.',true,false],
 'transport':['Voice connection dropped. This does not establish a quota problem or provider outage.',true,false],
 'connection-timeout':['Live did not finish connecting in time. The cause is not verified.',true,false],
 'provider-ending':['The provider signaled that this voice connection was ending. This is not evidence of a quota problem.',true,false],
 'provider-quota':['The Free provider returned a quota or rate-limit error. No paid provider was started.',true,true],
 'local-limit':['Stir’s local request guard stopped this attempt. Wait before opening voice again.',true,false],
 'provider-unavailable':['The Free endpoint returned a service failure. This does not establish a wider outage.',true,true],
 'provider-access':['The provider rejected access. Check the Free project settings; Stir will not bypass this with Paid.',true,false],
 'socket-policy':['The voice socket closed under a policy or protocol code. The exact cause is not verified.',true,false],
 'mic':['Voice could not access or start this microphone. You can keep cooking with text and taps.',true,false],
 'missing-audio':['The reply text is available, but playable voice audio was not scheduled.',true,false]
};
function finding(kind,code,source){
 const [message,verified,eligibleForAlternate]=byKind[kind];
 return Object.freeze({kind,code,source,message,verified,eligibleForAlternate});
}
export function classifyFailure(input={}){
 const o=input??{};
 const reason=reasons.has(o.reason)?o.reason:'';
 const upstream=httpCode(o.providerStatus), local=httpCode(o.httpStatus);
 const code=httpCode(o.code)??socketCode(o.code);
 const ws=socketCode(o.code);
 if(['ended locally','user stopped'].includes(reason))return finding('normal-end',null,'local');
 if(['visibility pause','page hidden'].includes(reason))return finding('paused',null,'local');
 if(reason==='idle timeout')return finding('idle',null,'local');
 if(reason==='provider go-away')return finding('provider-ending',null,'provider-event');
 if(['microphone permission blocked','microphone start failed'].includes(reason))return finding('mic',null,'browser');
 if(reason==='missing audio')return finding('missing-audio',null,'browser');
 if(reason==='setup timeout')return finding('connection-timeout',null,'browser');
 if(upstream===499||(!ws&&code===499))return finding('client-cancel',499,upstream?'provider-http':'reported-http');
 if(upstream===429)return finding('provider-quota',429,'provider-http');
 if(upstream>=500&&upstream<=599)return finding('provider-unavailable',upstream,'provider-http');
 if(upstream===401||upstream===403)return finding('provider-access',upstream,'provider-http');
 if(local===429&&upstream===null)return finding('local-limit',429,'local-http');
 if(['socket closed','socket error','developer test disconnect'].includes(reason)){
   if(ws===1000&&o.clean===true)return finding('normal-end',ws,'websocket');
   if(ws===1011||ws===1012)return finding('provider-unavailable',ws,'websocket');
   if([1002,1003,1007,1008,1009,1010].includes(ws))return finding('socket-policy',ws,'websocket');
   // 1001, 1006, and 1013 alone cannot identify quota, network owner, or a wider outage.
   return finding('transport',ws,'websocket');
 }
 return finding('unknown',upstream??local??code,upstream?'provider-http':local?'local-http':'unverified');
}
export function decideRecovery(observation={}, options={}){
 const opts=options??{};
 const failure=classifyFailure(observation);
 // On any failure or ambiguity the only automatic route is the built-in text/tap guide.
 // Browser speech needs a new explicit mic start and may itself use a remote service.
 const canTryAlternates=failure.eligibleForAlternate;
 const routes={
  local:true,
  'free-retry':!['local-limit','mic'].includes(failure.kind),
  'browser-speech':opts.browserSpeechAvailable===true,
  paid:canTryAlternates&&opts.paidConfigured===true,
  external:canTryAlternates&&opts.externalConfigured===true
 };
 const requested=opts.requestedRoute;
 const requiresConfirmation=requested==='paid'||requested==='external';
 const offered=typeof requested==='string'&&Object.hasOwn(routes,requested)&&routes[requested]===true;
 const selected=offered&&(!requiresConfirmation||opts.userConfirmed===true)?requested:'local';
 return Object.freeze({failure, keepCook:true,autoNetworkRetry:false,activeRoute:'local',selected,
  allowed:Object.freeze(routes),confirmationRequired:offered&&requiresConfirmation&&opts.userConfirmed!==true,
  confirmationRoute:offered&&requiresConfirmation&&opts.userConfirmed!==true?requested:null});
}
