import {ingredientPhotos} from './ingredient-photos.mjs';
const known=[
 ['butter',/\bunsalted butter\b/i],
 ['canned-tomatoes',/\b(?:canned|can of) (?:whole )?peeled tomatoes\b/i],
 ['breakfast-sausage',/\bbreakfast sausage\b(?! (?:seasoning|gravy|sandwich))/i],
 ['egg',/\beggs?\b(?! (?:whites?|yolks?|powder|wash|replacers?|substitutes?|noodles?|salad|rolls?|curry))/i],
 ['bread',/\b(?:sliced bread|bread slices?)\b(?! (?:crumbs?|flour|dough))/i],
 ['parmesan',/\bparmesan\b(?! (?:rind|crisps?|powder))/i],
 ['parsley',/\bparsley\b(?! (?:flakes|powder|oil))/i],
 ['olive-oil',/\bolive oil\b/i],
 ['avocado',/\bavocados?\b(?! (?:oil|powder|paste|spread))/i],
 ['roma',/\broma tomato(?:es)?\b/i],
 ['white-onion',/\bwhite onions?\b(?! (?:powder|salt|soup))/i],
 ['lime',/\b(?:lime juice|fresh limes?|limes?)\b(?! (?:zest|leaves|oil|flavou?r|extract))/i],
 ['paprika',/\b(?:(?:sweet|smoked) +)?paprika\b/i],
 ['black',/\b(?:black pepper(?:corns)?|peppercorns)\b/i],
 ['herb',/\b(?:cilantro|fresh coriander leaves)\b/i],
 ['garlic',/\bgarlic\b(?! (?:powder|salt|oil|paste))/i],
 ['onion',/(?<!white )\b(?:yellow onion|onion)(?:s)?\b(?! (?:powder|salt|soup))/i],
 ['pepper',/\b(?:red (?:bell )?pepper|red capsicum)\b(?! (?:flakes|powder))/i]
];
export function knownIngredientPhoto(text){
 if(/^(?:(?:white|granulated) )?sugar$/.test(cleanIngredientName(text)??''))return ingredientPhotos.sugar;
 if(/^(?:(?:fine|coarse|flaky) )?sea salt$/.test(cleanIngredientName(text)??''))return ingredientPhotos['sea-salt'];
 if(/^(?:(?:table|fine|iodized) )?salt$/.test(cleanIngredientName(text)??''))return ingredientPhotos.salt;

 const matches=known.filter(([,re])=>re.test(String(text)));
 if(matches.length!==1||/\b(?:onion powder|garlic powder|onion salt|garlic salt|green bell pepper|red onion|shallot|dried parsley)\b/i.test(text))return null;
 return ingredientPhotos[matches[0][0]]??null;
}
const foodForms=/\b(?:fresh|ripe|raw|peeled|chopped|diced|grated|sliced|minced|crushed|shredded|thinly|finely|roughly|medium|large|small|about|optional|packed|softened|room temperature|level|heaped|whole|unpeeled)\b/gi;
export function cleanIngredientName(value){
 const before=String(value).split(/,|;|\bor\b|\bfor garnish\b|\bfor serving\b/i)[0];
 const s=before.toLowerCase().replace(/\([^)]*\)/g,' ').replace(/^[\d\s.\/⁄¼½¾⅓⅔⅛–—-]+/,'')
  .replace(/^(?:grams?|g|kg|ounces?|oz|pounds?|lbs?|litres?|millilitres?|ml|tbsp|tsp|cups?|tablespoons?|teaspoons?|pinch(?:es)?|cloves?|cans?|bunch(?:es)?|slices?)\s+(?:of\s+)?/,'')
  .replace(foodForms,' ').replace(/[^a-z -]/g,' ').replace(/ +/g,' ').trim();
 return /^[a-z][a-z -]{2,40}$/.test(s)&&s.split(' ').length<=4?s:null;
}
