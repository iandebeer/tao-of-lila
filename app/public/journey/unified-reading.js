import {esc,createParagraphRenderer} from './text.js?v=768e3f0aaa6c9d38';

export const readingProgress=()=>`<div class="interpretation-wait" role="status" aria-live="polite"><img class="reading-yinyang" src="./yin-yang.svg" alt=""><p>Preparing your interpretation…</p></div>`;

// One recorded cast, one saved response. Legacy response arrays may combine
// several lines; preserve that prose together rather than assigning it falsely.
export function unifiedReading(catalog,result,response,{pending=false,error='',aiConsent=true,question=''}={}){
  const primary=catalog?.hexagramViews.find(h=>h.binaryValue===result.primaryBinaryValue);
  const resulting=catalog?.hexagramViews.find(h=>h.binaryValue===result.transformedBinaryValue);
  const render=createParagraphRenderer([question]);
  const ai=value=>{const content=(Array.isArray(value)?value:[value]).map(render).join('');return content?`<div class="ai-commentary"><p class="eyebrow">AI interpretation · saved for this encounter</p>${content}</div>`:'';};
  const source=(title,chinese,translation)=>translation?.translationText?`<section class="reference-text"><h3>${title}</h3><p lang="zh">${esc(chinese)}</p>${render(translation.translationText)}<small>James Legge · The Yî King (1882) · public domain</small></section>`:'';
  const text=primary?.sourceText;
  const lines=[...result.changingLines].sort((a,b)=>a-b);
  const comments=Array.isArray(response?.changing_lines)?response.changing_lines:[];
  const assignments=comments.map(item=>{const match=String(item).match(/^\s*Line\s+([1-6])\b/i);return match&&lines.includes(Number(match[1]))?Number(match[1]):null;});
  return `<div class="unified-reading" role="region" aria-label="Complete I Ching reading" tabindex="0" aria-busy="${pending}">
    ${question?`<blockquote class="question-display"><span class="eyebrow">Question for this casting</span><p>${esc(question)}</p></blockquote>`:''}
    <section id="reading-primary"><h2>Primary hexagram</h2><p>${esc(primary?.kingWenNumber??result.primaryKingWenNumber)} · ${esc(primary?.translatedName||'')}</p>
      ${source('Image',text?.textImageChinese,text?.textLeggeImage)}${source('Judgment',text?.textJudgmentChinese,text?.textLeggeJudgment)}
      ${pending?readingProgress():!response?`<p ${error?'role="alert"':''}>${esc(error|| (aiConsent?'Request an interpretation of this casting and your question.':'AI is off. The source texts remain available.'))}</p>${aiConsent?`<button type="button" data-action="generate">${error?'Retry interpretation':'Request interpretation'}</button>`:''}`:ai([response.context,response.primary_hexagram,...(!result.numberChanging?[response.transformation]:[])])}
    </section>
    <section id="reading-changing-lines"><h2>Changing lines</h2>${lines.length?lines.map(n=>`<section><h3>Line ${n}${n===1?' · bottom':n===6?' · top':''}</h3>${source('Source text',text?.textLineChinese?.[n-1],text?.textLeggeLines?.[n-1])}${ai(comments.filter((_,i)=>assignments[i]===n))}</section>`).join(''):'<p>No changing lines — this casting is unchanged.</p>'}${ai(comments.filter((_,i)=>assignments[i]===null))}</section>
    ${result.numberChanging?`<section id="reading-resulting"><h2>Resulting hexagram</h2><p>${esc(resulting?.kingWenNumber??result.transformedKingWenNumber)} · ${esc(resulting?.translatedName||'')}</p>${ai(response?.transformation)}</section>`:''}
    ${response?ai([...(response.possible_readings||[]),...(response.questions_for_contemplation||[])]):''}
    <div class="actions"><button type="button" data-action="reading-done">Done</button></div>
  </div>`;
}
