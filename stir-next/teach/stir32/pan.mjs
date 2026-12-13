// What the cook has reported is independent of the card they're viewing.
// Only the built-in Shakshuka recipe has these particular steps.
import {line, timer, step} from './plan.mjs'

const cue = {
  onion: 'Look for soft, translucent onion with no dark edges.',
  sauce: 'A spoon drawn through the sauce should leave a trail that closes slowly.',
  eggs: 'Check that both whites and yolks are firm before serving.'
}
const herbs = s => !s.omitted?.includes(7)
const eggTotal = s => Number.parseInt(line(s,6), 10) || 2*s.n
const names = ['oilIn','onionIn','garlicIn','paprikaIn','cuminIn','tomatoesIn','eggsIn','herbsIn','saltIn']
const spiceIds = [2,3,4]
function list(s,ids) {
  return new Intl.ListFormat('en',{type:'conjunction'}).format(ids.map(i=>line(s,i)))
}
function nextSpices(s,p) {
  return spiceIds.filter(i=>!p[names[i]])
}
function prepItems(s,p) {
  return [!p.onionDiced && !p.onionIn && 1, !p.garlicMinced && !p.garlicIn && 2,
    herbs(s) && !p.herbsChopped && !p.herbsIn && 7].filter(Boolean)
}
function garnish(s,p) {
  return (p.heatOff ? '' : 'Turn off the heat. ') +
    (herbs(s) && !p.herbsIn ? 'Scatter '+line(s,7)+' over the eggs and serve.' : 'Serve as it is.')
}
function eggs(s,p) {
  if(p.eggsFirm) return garnish(s,p)
  if(p.heatOff) return 'The heat is off. Are both the whites and yolks firm?'
  if(p.eggCount && p.eggCount < eggTotal(s)) {
    const n = eggTotal(s)-p.eggCount
    return 'You have '+p.eggCount+' in the pan. Add '+n+' more '+(n===1?'egg':'eggs')+', one per empty well.'
  }
  if(p.eggsIn) return (p.covered ? 'Keep covered over low heat. ' : 'Cover over low heat. ')+cue.eggs
  return (p.wells ? '' : 'Make '+eggTotal(s)+' shallow wells with the back of a spoon. ') +
    'Crack '+line(s,6)+', one into each well. Cover over low heat.'
}
function sauce(s,p) {
  if(p.eggsIn) return 'The eggs are already in. Leave them in place. '+cue.eggs
  if(p.sauceReady) return 'You reported the sauce was thick enough. '+eggs(s,p)
  if(p.sauceTexture==='watery') return 'If the eggs are still out, simmer uncovered and stir occasionally. '+cue.sauce
  if(p.sauceTexture==='thick') return 'If the eggs are still out, stir in a small splash of water. '+cue.sauce
  const remaining = nextSpices(s,p)
  if(p.outOfOrder && remaining.length) return 'The tomatoes are in. Which of the garlic and spices have you added?'
  const spices=(!p.tomatoesIn || p.missingSpices) && remaining.length ? 'Stir in '+list(s,remaining)+'. ' : ''
  return spices + (p.tomatoesIn?'':'Add '+line(s,5)+'. ') + 'Simmer gently, stirring occasionally.' +
    (p.saltIn ? '' : ' Season to taste with up to '+line(s,8)+'.')
}

// Return a derived card. Never mutate the recipe or start timers from rendering.
export function panStep(s,st) {
  if(!s?.recipe?.sample) return st
  const p = s.pan || {}
  const card = (text,tip=st.tip,items=st.items) => {
    const notes = (items||[]).map(i=>s.changes?.[i]?.note).filter(Boolean)
    return {...st,items,text:[text,...new Set(notes)].join(' '),tip}
  }
  switch(s.index) {
    case 0: {
      const items = prepItems(s,p)
      if(!items.length) return card('Prep is done. Continue to the pan.',st.tip,[])
      const i = items[0]
      const action = i===1 ? 'Dice ' : i===2 ? 'Mince ' : 'Chop '
      return card(action+line(s,i)+(i===7?' for later.':'.'),st.tip,items)
    }
    case 1:
      if(p.onionSoft || p.tomatoesIn || p.eggsIn || p.garlicIn)
        return card('You’ve moved past the onion. Don’t add it again.',cue.onion,[])
      if(p.onionIn) return card('Stir the onion often over medium heat. '+cue.onion,cue.onion,[])
      if(p.oilIn) return card('Once the oil is warm, add '+line(s,1)+', diced. Stir often for about 5 minutes.',cue.onion,[1])
      return st
    case 2: {
      if(p.eggsIn) return card(sauce(s,p),cue.eggs,[])
      if(!p.onionSoft && !spiceIds.some(i=>p[names[i]]) && !p.tomatoesIn && !p.sauceTexture && !p.sauceReady && !p.saltIn) return st
      const items = (p.tomatoesIn && !p.missingSpices && !p.outOfOrder ? [8] : [2,3,4,5,8]).filter(i=>!p[names[i]] && !p.sauceReady)
      return card(sauce(s,p),cue.sauce,items)
    }
    case 3:
      if(p.sauceTexture && !p.eggsIn && !p.sauceReady) return card('Check the sauce before adding eggs. '+sauce(s,p),cue.sauce,[])
      return card(eggs(s,p),cue.eggs,p.eggsIn && !p.eggCount ? [] : [6])
    case 4: {
      const items = herbs(s)&&!p.herbsIn?[7]:[]
      if(p.served) return card('Served. Save a note if you like.',st.tip,[])
      if(p.eggsIn && !p.eggsFirm) return card(cue.eggs,cue.eggs,[])
      const text=p.eggsFirm?garnish(s,p):'Once both whites and yolks are firm, '+garnish(s,p).replace(/^./,v=>v.toLowerCase())
      return {...card(text,p.eggsFirm?st.tip:cue.eggs,items),title:items.length?st.title:'Serve'}
    }
    default:return st
  }
}

function help(s,q) {
  const p = s.pan || {}
  if(/^(?:what(?:s| is) (?:a )?skillet|which pan|what pan|what equipment|what tools)/.test(q))
    return 'Use a wide frying pan with a lid, plus a knife and spatula. Leave room for '+eggTotal(s)+' separate wells.'
  if(/^(?:what does dic(?:e|ing) mean|how (?:small|fine|big)(?: .*onions?)?$|how (?:do|should|can) i (?:dice|chop)(?: (?:the )?onions?)?$)/.test(q))
    return 'Dice the onion into roughly even little cubes, about the size of peas.'
  if(/^(?:what does minc(?:e|ing) mean|how (?:fine|small).*garlic|how (?:do|should|can) i (?:mince|chop the garlic))/.test(q))
    return 'Chop the garlic very finely, then run the knife back over it until the pieces are tiny.'
  if(/^(?:what(?:s| is) (?:a )?(?:gentle )?simmer|how (?:do|should) i simmer|what does (?:a )?simmer look like)/.test(q))
    return 'Look for small bubbles breaking the surface now and then. Lower the heat if it’s boiling hard.'
  if(/^(?:what(?:s| is) (?:a )?well\b|how deep|how (?:should|do) i make (?:the )?wells)/.test(q))
    return 'A well is a shallow dip in the sauce, just big enough to hold one egg. Use the back of a spoon.'
  if(/^(?:what (?:does )?translucent|what(?:s| is) translucent|how (?:soft|translucent)|how do i know.*onion)/.test(q))
    return 'Look for soft pieces with slightly see-through edges. They should give easily when pressed with a spatula.'
  if(/^(?:should i set (?:a |the )?timer|how long should i cook (?:the )?onions?)$/.test(q) && s.index===1) return 'About five minutes is a useful first check. '+cue.onion
  if(/^(?:what(?:s| is) next|what comes next|what(?:s| is| comes) after (?:the )?(?:onions?|sauce|eggs)|what do i do next)$/.test(q)) {
    const current = /after (?:the )?onion/.test(q)?1:/after (?:the )?sauce/.test(q)?2:/after (?:the )?eggs/.test(q)?3:s.index
    return ['After prep, soften the onion in the pan.', 'After the onion softens, stir in garlic and spices, then the tomatoes.',
      'The eggs come next. '+(p.eggsIn ? cue.eggs : cue.sauce), 'Once both whites and yolks are firm, '+garnish(s,p).replace(/^./,v=>v.toLowerCase()),
      'Serve, then save a note if you like.'][current]
  }
  if(/^(?:can i (?:chop|mince).*while|what can i do (?:while|in the meantime))/.test(q)) {
    if(s.index===1 && !p.garlicMinced && !p.garlicIn) return 'Mince '+line(s,2)+' nearby and keep stirring the onion.'
    if(herbs(s) && !p.herbsChopped && !p.herbsIn && s.index<4) return 'Chop '+line(s,7)+' nearby. Keep an eye on the pan.'
    return 'Stay with the pan. '+(s.index===1?cue.onion:s.index===2?cue.sauce:cue.eggs)
  }
  if(/^(?:can you see|can you tell (?:me )?if|is it safe|are (?:my |the )?eggs (?:ready|done))/.test(q))
    return 'I can’t see your pan. '+(s.index===1?cue.onion:s.index===2?cue.sauce:cue.eggs)
  if(/^(?:when (?:can|do|should) i (?:add|put in|crack)(?: the)? eggs|are we ready for (?:the )?eggs)$/.test(q))
    return p.eggsIn ? 'You reported the eggs are already in. '+cue.eggs : 'Wait until the sauce thickens. '+cue.sauce
  if(/^(?:how (?:long|many minutes)|when (?:do i|will))/.test(q) && !/left|remaining|timer|ago|been|until|take.*whole/.test(q)) {
    if(/eggs?|yolks?|whites?/.test(q) || s.index===3 && /^(?:how long|how long should i wait)$/.test(q))
      return 'There’s no fixed egg time in this recipe. '+cue.eggs
    if(/sauce|simmer|tomato/.test(q) || s.index===2 && /^(?:how long|how long should i wait)$/.test(q))
      return p.eggsIn?cue.eggs:'There’s no fixed sauce time in this recipe. '+cue.sauce
  }
  if(/^(?:what (?:goes|can i serve|should i serve) with|what sides)/.test(q)) return 'Bread or toast works well for scooping up the sauce.'
  if(/\b(?:tastes? (?:a bit |too )?bland|its bland|too bland|no flavo[u]?r)\b/.test(q))
    return p.overSalted ? 'You reported extra salt earlier. Don’t add more.' :
      'How much salt went in? If you used less than '+line(s,8)+', try a pinch in one spoonful first and taste again.'
}

const numberWords = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'.split(' ')
const number = word => /^\d+$/.test(word) ? Number(word) : numberWords.indexOf(word)
const units = /^(?:a |the )?(?:timer )?(?:for )?(\d{1,3}|[a-z]+) (minutes?|seconds?)(?: timer| check| reminder)?$/
function withCheck(s,part,text,now) {
  if(!part) return text
  const m = part.match(units)
  if(!m || number(m[1])<=0 || s.index===4) return text+' No new timer. Say one duration with minutes or seconds.'
  return timer(s,'start',now,s.index,number(m[1])*(m[2].startsWith('minute')?60:1))+' '+text
}

// Require an assertion in the past or present tense. A hypothetical, a pantry
// count, a question and a look ahead must never change the progress record.
function normalize(raw) {
  return String(raw).toLowerCase().replace(/[’']/g,'').replace(/[-,;:!—.]+/g,' ')
    .replace(/\s+/g,' ').trim().replace(/^(?:(?:hey stir|hey|please|well|okay|ok|so|now|and|yeah|actually|wait) )+/,'')
    .replace(/ (?:please|thanks)\??$/,'')
}
function assertion(q) {
  return q.replace(/^(?:the )?timer (?:rang|went off|ended) /,'')
    .replace(/ (?:and |so )?(?:what(?:s| is) next|what do i do(?: now)?|what about (?:the )?garlic|now what|did i miss anything|go ahead|do i start over|what(?:s| is) a skillet|can i fix it|were ready)\??$/,'')
    .replace(/^(?:no |sorry )?(?:actually |i meant |i mean )?/,'')
    .replace(/^(?:i |we )?(?:havent|have not|didnt|did not) (?:add|added|put) (?:the )?eggs?(?: in)?(?: yet)?$/, 'eggs not in')
    .replace(/^(?:(?:i|ive|i have) )?(?:already )?put (?:them|(?:the )?eggs) in but (?:i )?forgot (?:the )?lid$/, 'eggs in but forgot lid')
    .replace(/((?:watery|too thin|too thick) (?:but |and )?)(?:(?:i|ive|i have) )?(?:already )?(?:put|added|cracked) (?:the )?eggs(?: in| into the pan| in the pan)?$/, '$1eggs in')
    .replace(/^(?:i have |ive |we have |weve |i |we )?(?:already |just |now )?(?:put in|put|added|poured in|cracked in|dropped in|stirred in|mixed in) (?:the )?(.+?)(?: in| into the pan| in the pan| into the sauce| in the sauce)?$/, '$1 in')
    .replace(/^(?:i have |ive |we have |weve |i |we )?(?:already |just )?(diced|chopped|minced|cut|prepped) (?:the )?(.+)$/,'$2 $1')
    .replace(/\b(?:the|my|are|is|now|already|just|have turned|look|looks|got|gotten|become)\b/g,' ')
    .replace(/\b(onion|garlic|sauce|lid|heat|oil|everything|that)s\b/g,'$1')
    .replace(/\s+/g,' ').trim()
    .replace(/\b(?:in (?:pan|sauce|skillet)|went in|added)\b/g,'in')
    .replace(/\s+/g,' ').trim()
}
const advice = {
  soft:'Keep stirring over medium heat. '+cue.onion,
  wateryEggs:'Leave the eggs in place. Are the whites still clear, or are they starting to set?',
  clear:'Keep cooking over low heat and check again. '+cue.eggs,
  catch:'Lower the heat. Is it sticking a little, or does it smell burnt?',
}

export function panTurn(s,raw,now=Date.now()) {
  if(!s?.recipe?.sample || typeof raw!=='string') return
  const q = normalize(raw)
  // A cook can report finished prep and ask about the remaining items
  // in one breath. Only the explicit assertion before the question counts.
  const prep=q.match(/^(.+?) (?:and )?(?:what (?:do|should|can) (?:i|we) do (?:with|about)|what about|how (?:do|should) (?:i|we) (?:prep|prepare|cut)) (.+?)\??$/);
  if(prep&&s.phase==='cook'&&s.index===0&&!/[?]/.test(prep[1])){
    const done=assertion(prep[1]).replace(/^(?:red |yellow |purple )(?=onion)/,'');
    const flag=/^onions? (?:diced|cut|chopped)$/.test(done)?'onionDiced':/^garlic (?:minced|chopped)$/.test(done)?'garlicMinced':/^(?:herbs|cilantro|coriander|parsley) chopped$/.test(done)?'herbsChopped':null;
    if(flag&&(!s.pan?.[flag])&&(flag!=='herbsChopped'||herbs(s))){
      (s.pan??={})[flag]=true;
      const pending=prepItems(s,s.pan);
      if(pending.length)return pending.map(i=>(i===1?'Dice ':i===2?'Mince ':'Chop ')+line(s,i)+(i===7?' for later.':'.')).join(' ');
      return 'Prep is done. Continue to the pan.'
    }
  }
  const answer = help(s,q.replace(/\?$/,''))
  if(answer) return answer
  if(s.phase==='finish' || /^(?:is|are|did|does|do|was|were|how|will|would|should|what|can|could|if|unless|when|maybe|not|no (?!actually ))\b/.test(q)) return
  const timerPart = q.match(/^(.+?) (?:and )?(?:(?:can|could) you )?(?:please )?(?:set|start) (.+?(?:minutes?|seconds?|timer|reminder|check))\??$/)
  const a = assertion(timerPart?.[1] || q)
  if(!a || a.includes('?') || /^(?:can|how|when|should|could|would|what|why|do|did|will|ill|if|once|lets)\b/.test(a)
    || /\b(?:maybe|possibly|might|either|probably|or|unless|if|would|never)\b/.test(a)) return
  const p = {...s.pan}
  const i = s.index
  const at = (index,text) => {
    s.pan=p
    if(i!==index) delete s.durationHint
    delete s.resumeAt
    s.index=index
    s.phase='cook'
    return withCheck(s,timerPart?.[2],text,now)
  }
  const here = index => step({...s,index,pan:p}).text
  const active = p.eggsFirm?4:p.eggsIn?3:p.tomatoesIn || p.onionSoft || p.garlicIn?2:p.onionIn?1:0

  if(i===4 && /^(?:parsley|cilantro|coriander|herbs|garnish) (?:in|on|done)$/.test(a)) {
    p.herbsIn=true
    return at(4,p.eggsFirm ? garnish(s,p) : cue.eggs)
  }
  if(p.heatOff && /^(?:heat (?:back )?on|(?:i |ive )?turned heat (?:back )?on)$/.test(a)) {
    p.heatOff=false
    return at(i,here(i))
  }

  if(/^(?:i think )?(?:its |it |onions? |sauce )?(?:catching|sticking|burning|starting to burn|smells burnt)(?: on (?:bottom|pan))?$/.test(a))
    return advice.catch
  if(/^(?:its |it |onions? )?(?:browning|getting (?:too )?dark|turning brown)(?: too fast)?$/.test(a) && (i===1 || /onion/.test(a)))
    return 'Lower the heat and stir. Are the onions soft, or still firm in the centre?'

  // Corrections retract an earlier report only when the cook says so explicitly.
  if(/^(?:eggs? (?:not|arent) in|(?:i )?(?:havent|didnt|have not) (?:put|add|added) (?:eggs?)(?: in)?)(?: yet)?$/.test(a)) {
    if(!p.eggsIn && i!==3) return
    for(const key of ['eggsIn','eggCount','covered','eggsFirm','whitesFirm','yolksFirm']) delete p[key]
    return p.sauceTexture || !p.sauceReady ? at(2,'Eggs are still out. '+(p.sauceTexture?sauce(s,p):cue.sauce)) : at(3,eggs(s,p))
  }

  const heatOff = /^(?:heat off|(?:i |ive )?(?:turned|switched) (?:off heat|heat off))(?: |$)/.test(a)
  const served = /^(?:(?:heat off|(?:i |ive )?(?:turned|switched) (?:off heat|heat off)) (?:and )?)?(?:(?:i |ive |we |weve )?served(?: it| dinner)?|were eating|its served)$/.test(a)
  if(heatOff && i<3 && !p.eggsIn) {p.heatOff=true;return at(i,'Heat off. What’s in the pan right now?')}
  if(heatOff) p.heatOff=true
  if(served || heatOff) {
    if(!p.eggsFirm) return at(3,(heatOff?'The heat is off. ':'')+'Are both the whites and yolks firm?')
    if(!served) return at(4,garnish(s,p))
    p.served=true
    const msg=at(4,'Enjoy. You can save a note once you’ve tasted it.')
    s.phase='finish'
    return msg
  }

  // Look for eggs before sauce. A spoon test is obsolete once eggs are in.
  const watery = /\b(?:watery|runny sauce|too thin|too liquid)\b/.test(a)
  const inEggs = /^(?:(?:its |sauce |it )?(?:still )?(?:watery|too thin|too thick) (?:but |and )?)?(?:eggs? in|eggs? have gone in|eggs? in and (?:its |sauce )?(?:still )?watery|eggs? in and covered|eggs? in but forgot lid)$/.test(a)
  const count = i===3 && a.match(/^(\d+|[a-z]+)(?: eggs?)? in(?: one broke)?$/)
  const covered = /^(?:(?:theyre|they|eggs|its|pan) )?covered$|^lid (?:on|in place)$|^(?:i |ive )?covered (?:it|them|pan|eggs)$/.test(a)
  if(inEggs || (i===3 && /^(?:them in(?: but forgot lid)?|theyre in|they in)$/.test(a)) || (count && number(count[1])>0) || covered && (i===3 || p.eggsIn)) {
    p.eggsIn=true
    if(count && number(count[1])>0) p.eggCount=number(count[1])
    else if(!covered) delete p.eggCount
    if(covered || /and covered$/.test(a)) p.covered=true
    if(/forgot lid$/.test(a)) p.covered=false
    if(watery) p.sauceTexture='watery'
    if(/one broke/.test(a)) return at(3,'A broken yolk changes the look. Is that one of the '+p.eggCount+' eggs already in the pan?')
    return at(3,watery ? advice.wateryEggs : eggs(s,p))
  }
  if(i===3 && /^(?:i |ive )?(?:made |formed )?(?:all )?(?:\w+ )?wells(?: done| ready| made)?$/.test(a)) {
    p.wells=true
    return at(3,eggs(s,p))
  }
  const firm = /^(?:(?:both )?(?:egg )?(?:whites? and (?:egg )?yolks?|yolks? and (?:egg )?whites?)|eggs?|both|theyre both|they both) (?:both )?(?:firm|set|fully set)$/.test(a)
  const clear = /^(?:egg )?(?:whites?|yolks?|eggs?|theyre|they|its|both) (?:still )?(?:clear|runny|wobbly|liquid|transparent|jiggly|not (?:yet )?(?:set|firm|done)|starting to set)(?: yet)?$/.test(a)
  const partial = a.match(/^(?:egg )?(whites?|yolks?) (?:firm|set)(?: (?:but |and )?(?:i like runny yolks|(?:yolks?|whites?) (?:still )?(?:runny|clear|not set)))?$/)
  if((firm || partial || clear) && (i>=3 || p.eggsIn || /\b(?:eggs?|whites?|yolks?)\b/.test(a))) {
    p.eggsIn=true
    if(firm) p.whitesFirm=p.yolksFirm=true
    if(clear || /runny|clear|not set/.test(a)) p.whitesFirm=p.yolksFirm=false
    if(partial) p[partial[1].startsWith('white')?'whitesFirm':'yolksFirm']=true
    p.eggsFirm=!!(p.whitesFirm && p.yolksFirm)
    if(p.eggsFirm) return at(4,garnish(s,p))
    if(p.heatOff) return at(3,'The heat is off. If the eggs need more cooking, return to low heat. '+cue.eggs)
    return at(3,partial && !/runny|clear|not set/.test(a)?'How does the '+(p.whitesFirm?'yolk':'white')+' look? '+cue.eggs:advice.clear)
  }

  if(/^(?:(?:its|it|sauce|tomato sauce) )?(?:still )?(?:watery|thin|too thin|too thick|too liquid|too runny|not thick enough|dry)$/.test(a) && (i>=2 || /sauce/.test(a))) {
    p.sauceTexture=/thick$|dry$/.test(a)?'thick':'watery'
    if(p.eggsIn) return at(p.eggsFirm?4:3,p.eggsFirm?garnish(s,p):advice.wateryEggs)
    p.sauceReady=false
    p.tomatoesIn=true
    return at(2,sauce(s,p))
  }
  if(/^(?:(?:sauce|its|it) (?:thick enough|ready|thickened|has thickened)|(?:spoon leaves )?(?:a )?(?:trail|line|spoon trail)(?: that)? closes slowly|(?:spoon leaves )?(?:a )?(?:slow closing )?trail)$/.test(a)
    && (i>=2 || /sauce|spoon/.test(a))) {
    if(p.eggsIn) return at(3,eggs(s,p))
    p.tomatoesIn=p.sauceReady=true
    delete p.sauceTexture
    return at(3,eggs(s,p))
  }
  if(/^(?:i |ive )?(?:tipped in |poured |in )?(?:a|one|1) (?:teaspoon|tsp) (?:of )?salt(?: in)?(?: by mistake)?$/.test(a)) {
    p.saltIn=p.overSalted=true
    return at(Math.max(2,i),'Your plan allows up to '+line(s,8)+'. Don’t add more. '+(p.eggsIn?'Leave the eggs in place.':'Do you have unsalted tomatoes and room in the pan?'))
  }
  const earlyTomato = /^(?:tomatoes|tomato) before (?:garlic and )?spices(?: in)?$/.test(a)
  if(p.outOfOrder && /^(?:(?:just|only) )?(?:garlic|paprika|cumin|spices|none|neither|none of them|nothing else)$/.test(a)) {
    if(a.includes('garlic')) p.garlicIn=true
    if(/paprika|spices/.test(a)) p.paprikaIn=true
    if(/cumin|spices/.test(a)) p.cuminIn=true
    delete p.outOfOrder
    p.missingSpices=true
    return at(2,sauce(s,p))
  }
  const additions = a.match(/^((?:garlic|spices|paprika|smoked paprika|cumin|ground cumin|jeera|tomatoes|chopped tomatoes|salt)(?: (?:and )?(?:garlic|paprika|cumin|spices|tomatoes|salt))*) in$/)
  if(earlyTomato || additions || i===2 && /^(?:that|thats|theyre|those|all of that) in$/.test(a)) {
    if(p.eggsIn) return at(3,eggs(s,p))
    if(!additions && !earlyTomato) {
      if(!nextSpices(s,p).length || p.outOfOrder) return 'Which ingredients went in?'
      p.garlicIn=p.paprikaIn=p.cuminIn=true
    } else {
      if(earlyTomato) p.outOfOrder=true
      if(/tomato/.test(a)) p.tomatoesIn=true
      if(!earlyTomato && /garlic/.test(a)) p.garlicIn=true
      if(!earlyTomato && /spices|paprika/.test(a)) p.paprikaIn=true
      if(!earlyTomato && /spices|cumin|jeera/.test(a)) p.cuminIn=true
      if(/salt/.test(a)) p.saltIn=true
    }
    if(!nextSpices(s,p).length) { delete p.outOfOrder; delete p.missingSpices }
    return at(2,sauce(s,p))
  }

  // A reported elapsed interval is not a timer start. Offer only the
  // remaining check time and leave existing clocks untouched.
  const elapsed=a.match(/^(onions?|they|it) in (?:about )?(\d+|[a-z]+) (minutes?|seconds?) ago$/)
  if(elapsed && (i===1 || elapsed[1].startsWith('onion')) && active<=1 && number(elapsed[2])>0) {
    const seconds=number(elapsed[2])*(elapsed[3].startsWith('minute')?60:1)
    const left=s.recipe.steps[1].seconds-seconds
    p.onionIn=true
    if(left<=0 || s.timers.some(t=>t.index===1)) return at(1,'Check the onion now. '+cue.onion)
    const units=left%60?left+' seconds':left/60+(left===60?' minute':' minutes')
    return at(1,'About '+units+' until the first check. Say “set a timer for '+units+'” for a reminder.')
  }
  if(/^(?:onions?|they|it) in (?:a while|some time) ago$/.test(a) && i===1 && active<=1) {
    p.onionIn=true
    return at(1,'Are the onions soft and translucent, or still firm?')
  }
  const soft = /^(?:(?:onions?|its|it|they|theyre) )?(?:soft(?: and translucent)?|translucent|softened|have softened)$/.test(a)
  const hard = /^(?:(?:onions?|its|it|they|theyre) )?(?:still )?(?:firm|hard|crunchy|not soft|not translucent)(?: yet)?$/.test(a)
  if((soft||hard) && (i===1 || /onion/.test(a))) {
    if(p.eggsIn || p.tomatoesIn || p.garlicIn) return 'Keep what’s already in the pan. '+(p.eggsIn?cue.eggs:cue.sauce)
    p.onionIn=true
    p.onionSoft=soft
    return soft ? at(2,sauce(s,p)) : at(1,advice.soft)
  }
  if(/^(?:(?:diced |chopped |yellow |red |purple )?onions? in|onions? frying|onions? cooking|its done onions? in)$/.test(a)
    || i===1 && /^(?:theyre|they|it|its|them) in$/.test(a)) {
    if(active>1) return 'Keep what’s already in the pan. '+(p.eggsIn?cue.eggs:cue.sauce)
    p.onionIn=true
    return at(1,advice.soft+(p.oilIn?'':' Is there already oil in the pan?'))
  }
  if(/^(?:(?:olive|sunflower|vegetable|canola|avocado|groundnut|coconut) )?oil in$/.test(a) && active<=1 && i<=1) {
    p.oilIn=true
    return at(1,here(1))
  }
  const all = /^(?:everything (?:ready|prepped|chopped)|prep (?:done|finished|complete)|(?:it all|everything|all) (?:chopped|prepped)|all (?:done chopping|ready|prepped)|done (?:with )?prep)$/.test(a)
  const onion = /^(?:onions? )(?:diced|chopped|cut|prepped|ready)$/.test(a)
  const garlic = /^garlic (?:minced|chopped|prepped|ready)$/.test(a)
  const herb = /^(?:parsley|cilantro|coriander|herbs) (?:chopped|prepped|ready)$/.test(a)
  if((all && i===0) || onion || garlic || herb) {
    if(s.phase==='prep' && s.missing?.length) return 'Still missing '+list(s,s.missing)+'. Resolve that before cooking.'
    if(onion||all) p.onionDiced=true
    if(garlic||all) p.garlicMinced=true
    if((herb||all) && herbs(s)) p.herbsChopped=true
    const next=Math.max(i,active,prepItems(s,p).length?0:1)
    const skillet=/skillet/.test(q)?'A skillet is a frying pan. Use a wide one with a lid. ':''
    return at(next,skillet+here(next))
  }
}
