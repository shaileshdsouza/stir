// Match whole, reviewed phrases; never turn a question, negation, or model
// guess into a recipe state change. No language setting is needed for dispatch.
const phrases={
 next:[
  'next','next step','go to the next step',"let's go to the next step","let's go on to the next one","let's go on to the next step",
  'move to the next step','go to the next part','next step please',
  'आगे','अगला कदम','अगले कदम पर चलें','अगले स्टेप पर चलें','अगले स्टेप पर चलो','चलिए अगले स्टेप पर चलते हैं',
  'aage','agla kadam','agle step par chalo','ಮುಂದೆ','ಮುಂದಿನ ಹಂತ','ಮುಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗೋಣ','ಮುಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗಿ','ಮುಂದಿನ ಸ್ಟೆಪ್‌ಗೆ ಹೋಗೋಣ',
  'munde','mundhe','mundina hantakke hogona',
  'తదుపరి దశ','తర్వాతి దశ','తదుపరి దశకు వెళ్దాం','తర్వాతి దశకు వెళ్దాం','తర్వాతి స్టెప్‌కి వెళ్దాం','తర్వాతి స్టెప్ కి వెళ్దాం','ఇప్పుడు తర్వాతి స్టెప్ కి వెళ్దాం',
  '次へ','次のステップ','次のステップへ','次のステップに進んで','次のステップに進みましょう','次のステップに進んでください','次に進んで','次に進みましょう',
 ],
 'previous step':[
  'previous','previous step','back','go back a step','go to the previous step',
  'पिछला कदम','पिछले कदम पर चलें','पिछला स्टेप','ಹಿಂದಿನ ಹಂತ','ಹಿಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗಿ',
  'మునుపటి దశ','మునుపటి దశకు వెళ్ళండి','前へ','前のステップ','前のステップに戻って','前のステップに戻ってください',
 ],
 repeat:[
  'repeat','repeat step','repeat the step','what now',
  'दोहराओ','फिर से बताओ','फिर से बताइए','ಮತ್ತೆ ಹೇಳಿ','ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ',
  'మళ్ళీ చెప్పండి','మళ్లీ చెప్పండి','ఈ దశను మళ్లీ చెప్పండి','もう一度','もう一度言って','もう一度言ってください','このステップを繰り返して',
 ],
};
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase()
 .replace(/[‘’]/gu,"'").replace(/[\u200c\u200d]/gu,'').replace(/\s+/gu,' ').trim();
const byPhrase=new Map(Object.entries(phrases).flatMap(([action,values])=>values.map(value=>[normalize(value),action])));
export function cookNavigation(value){
 const text=normalize(value).replace(/[!.।。]+$/u,'').trim();
 return text.length<=160?byPhrase.get(text)??null:null;
}
export function confirmedCookNavigation(tool,transcript){
 const action=cookNavigation(transcript);
 return action&&action===cookNavigation(tool)?action:null;
}
