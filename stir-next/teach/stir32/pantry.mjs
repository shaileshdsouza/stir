// One identifier per physical form. Aliases never authorise a substitution.
export const pantry={
 'cumin':['jeera','jira','jeerige','जीरा','ಜೀರಿಗೆ'],
 'ground cumin':['cumin powder','ground jeera','jeera powder','ground jeerige','jeerige powder','pisa jeera','जीरा पाउडर','पिसा जीरा'],
 'cumin seeds':['whole cumin','whole jeera','jeera seeds','sabut jeera','साबुत जीरा'],
 'coriander leaves':['cilantro','hara dhaniya','dhaniya patta','kottambari soppu','हरा धनिया','ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು'],
 'coriander seeds':['whole coriander','sabut dhaniya','dhaniya seeds','साबुत धनिया'],
 'ground coriander':['coriander powder','dhaniya powder','धनिया पाउडर'],
 'yellow onion':['yellow onions'],'red onion':['red onions'],'onion':['onions','pyaz','pyaaz','प्याज','प्याज़','eerulli'],
 'garlic':['lahsun','lehsun','लहसुन','bellulli'],'ginger':['adrak','अदरक','shunti'],
 'olive oil':['extra virgin olive oil','jaitun ka tel','जैतून का तेल'],'coconut oil':['nariyal ka tel','नारियल का तेल','kobbari enne'],
 'butter':['makkhan','मक्खन'],'egg':['eggs','anda','ande','अंडे','motte'],
 'tomato':['tomatoes','tamatar','टमाटर'],'canned tomatoes':['canned tomato','tinned tomatoes','canned peeled tomatoes'],
 'salt':['namak','नमक','uppu'],'milk':['doodh','दूध'],'rice':['chawal','चावल'],
 'turmeric powder':['ground turmeric','haldi powder','पिसी हल्दी'],'smoked paprika':['smoked paprika powder'],
 'black peppercorns':['whole black pepper'],'lime':['limes'],'lemon':['lemons'],'avocado':['avocados'],
 'jalapeno':['jalapeño','jalapeños','jalapenos'],'parsley':[],'sunflower oil':[]
};
const names=new Map();
for(const [key,aliases] of Object.entries(pantry))for(const word of [key,...aliases])names.set(word.normalize('NFKC'),key);
export function ingredientKey(raw){
 if(typeof raw!=='string'||raw.length>200)return '';
 const text=raw.normalize('NFKC').toLowerCase().split(/[,;]|\b(?:to taste|for serving|for garnish)\b/)[0].replace(/\([^)]*\)/g,' ')
 .replace(/^[\d\s.\/⁄–—-]+/,'').replace(/^(?:grams?|g|kg|oz|ounces?|pounds?|lbs?|l|litres?|ml|tbsp|tsp|cups?|tablespoons?|teaspoons?|handfuls?|pinch(?:es)?|cloves?|bunch(?:es)?|sprigs?)\.?\s+(?:of\s+)?/,'')
 .replace(/^cans?\s+(?:of\s+)?/,'canned ').replace(/\b(?:finely|roughly|thinly|medium|small|large|chopped|sliced|peeled|diced|minced|ripe|packed|fresh|optional)\b/g,' ')
 .replace(/[-\s]+/g,' ').trim();
 if(!/^[\p{L}\p{M} ]{2,48}$/u.test(text)||text.split(' ').length>5)return '';
 return names.get(text)||text
}
export function matchIngredient(q,keys){
 const exact=ingredientKey(q.replace(/^(?:how much|how many|what quantity of|missing|i have|i don't have|found|what is|what's|what do you call) /,'').replace(/(?: do (?:we|i) need| in (?:hindi|english|kannada))?[?!.]*$/,''));
 if(!exact)return null;
 const ids=keys.flatMap((k,i)=>k===exact||exact==='cumin'&&['ground cumin','cumin seeds'].includes(k)||exact==='onion'&&['yellow onion','red onion'].includes(k)?[i]:[]);
 if(ids.length||names.has(exact))return ids;
 return null
}
const originals={'yellow onion':'onion',onion:'onion',garlic:'garlic','olive oil':'olive-oil','coriander leaves':'cilantro',egg:'egg',parsley:'parsley','canned tomatoes':'canned-tomatoes'};
const squares=['smoked paprika','ground cumin','coconut oil','butter','tomato','avocado','lime','red onion','jalapeno','lemon','black peppercorns','salt','rice','milk','ginger','sunflower oil'];
export function artwork(key){
 if(Object.hasOwn(originals,key))return {src:'/ingredients/'+originals[key]+'-food.webp'};
 const square=squares.indexOf(key);
 return square<0?null:{square}
}
