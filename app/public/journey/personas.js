import {diaryTitle} from './persona-fields.js?v=dcf526c6f571af61';
import {esc,createParagraphRenderer} from './text.js?v=dcf526c6f571af61';
import {personaAttributesSummary,personaFieldsMarkup} from './persona-fields.js?v=dcf526c6f571af61';

export const availablePersonas=personas=>personas.filter(p=>!p.personaArchived);
export const personaEntryRoute=()=> 'personas';
export function personaAvatar(avatar,name){
  const asset=avatar?.avatarAsset;
  return asset&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(asset)
    ? `<img width="80" height="80" class="persona-avatar" src="${esc(asset)}" alt="Portrait of ${esc(name)}">`
    : `<div class="persona-avatar persona-avatar-placeholder" aria-label="No avatar">${esc((name||'?').trim().slice(0,1))}</div>`;
}
export function personaCards(personas,selected){
  const people=availablePersonas(personas);
  return `<section class="persona-selection"><div class="page-head"><h1>Your diaries</h1></div><div class="diary-shelf">${people.map(p=>`<article class="shelf-diary ${selected===p.personaId?'selected':''}"><button type="button" class="diary-cover" data-persona="${p.personaId}" aria-label="Select ${esc(p.personaName)}’s diary">${personaAvatar(p.personaAvatar,p.personaName)}<span>${esc(diaryTitle(p))}</span></button><button class="secondary" data-edit-persona="${p.personaId}">Edit persona</button><button type="button" class="secondary remove-diary" data-remove-diary="${p.personaId}" aria-label="Remove diary for ${esc(p.personaName)}">Remove diary</button><details><summary>Manage diary</summary><a href="#" data-persona-audit="${p.personaId}">Inspect saved history</a><button class="secondary" data-archive-persona="${p.personaId}">Archive persona</button></details></article>`).join('')}<button type="button" class="diary-cover new-diary" data-action="create-persona"><span class="new-diary-mark">?</span><span>New diary</span></button></div><div class="actions"><button class="secondary" data-action="private-casting">Do a private casting</button></div></section>`;
}
export function personaForm(persona,avatar,kind){
  const label=({Fictional:'Character name',Historical:'Historical person’s name',Private:'Your name or chosen name'})[kind]||'Name';
  const heading=({Private:'Personal',Fictional:'Fictional',Historical:'Historical'})[kind];

  return `<section class="narrow diary-paper"><div class="page-head"><p class="eyebrow">${heading?heading+' perspective':'A perspective for your journey'}</p><h1>${persona?'Edit persona':'New diary · First page'}</h1></div><form id="persona-form"><label for="persona-name">${label}</label><input id="persona-name" required maxlength="200" value="${esc(persona?.personaName||'')}">${personaFieldsMarkup(persona,kind)}<label for="persona-description">Tell us more about this persona</label><p class="help">Optional. Add nuance, history, aspirations, or anything the structured fields cannot express.</p><textarea id="persona-description">${esc(persona?.personaDescription||'')}</textarea><section class="avatar-editor" aria-label="Optional avatar"><h2>Avatar <small>(optional)</small></h2><p>OpenAI receives the entered persona name, profile fields and background only when you choose Generate Avatar. You can also continue without one.</p><div id="avatar-preview">${avatar?personaAvatar(avatar,persona?.personaName||'your persona'):''}</div><p id="avatar-status" role="status"></p><div class="actions"><button type="button" id="generate-avatar" class="secondary">Generate Avatar</button><button type="button" id="accept-avatar" hidden>Accept</button></div></section><p id="form-error" class="error" role="alert"></p><div class="actions"><button type="submit">${persona?'Save changes':heading?'Save and open my book':'Save diary'}</button><button type="button" class="secondary" data-action="personas">Cancel</button></div></form></section>`;
}
