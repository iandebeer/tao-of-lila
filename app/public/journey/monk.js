import {esc} from './text.js?v=92e5e3df0c3d2e78';
import {appPath} from './paths.js?v=92e5e3df0c3d2e78';

const portrait=appPath('/assets/bookshop/06-monk-replies.webp');
export const stalks='These are yarrow stalks. Each time you tap the bundle, we cast one line. Watch the six lines grow from the bottom up.';

export function guide(words){
  return `<aside class="monk-guide" aria-label="The monk"><img src="${portrait}" alt="The monk"><p class="comic-bubble bubble-before">${esc(words)}</p></aside>`;
}

export function composer(scene,enabled){
  return `<form class="monk-form" data-scene="${esc(scene)}">
    <div class="comic-bubble pilgrim bubble-before">
      <textarea rows="2" name="question" maxlength="600" required aria-label="My question to the monk" placeholder="Monk, may I ask you…" dir="auto"></textarea>
      <button type="submit">Ask the monk</button>
    </div>
    <small>${enabled?'OpenAI receives your question and the scene, including the last exchange on follow-ups.':'To ask the monk, enable AI readings in Account settings. <button type="button" data-action="monk-settings">Account</button>'}</small>
    <span role="alert"></span>
  </form>`;
}

export function answerPage(question,answer,next,scene){
  return `<section class="bookshop-comic" data-book-surface aria-label="The monk replies">
    <p class="comic-bubble pilgrim bubble-before" dir="auto">${esc(question)}</p>
    <div class="comic-art"><img src="${portrait}" alt="The monk in the bookshop"></div>
    <p class="comic-bubble monk bubble-after" role="status" dir="auto">${esc(answer)}</p>
    ${answer?composer(scene,true):''}
    <nav class="book-navigation">
      <button type="button" data-book-page="-1" aria-label="Previous page">←</button>
      ${next?'<button type="button" data-book-page="1" aria-label="Next story page">→</button>':''}
    </nav>
  </section>`;
}

// Keep the underlying scroll position and unfinished diary edits intact.
export function bindMonk(root,enabled,request,installTurns){
  const form=root.querySelector('.monk-form');
  if(!form)return;

  const pages=[];
  let dialog,dispose;
  function show(){
    dispose?.();
    if(!pages.length){dialog.close();return;}
    const current=pages.at(-1);
    const next=root.querySelector('[data-book-page="1"]:enabled');
    dialog.innerHTML=answerPage(current.question,current.answer,next,form.dataset.scene);
    dialog.querySelector('[data-book-page="-1"]').onclick=()=>{pages.pop();show();};
    if(next)dialog.querySelector('[data-book-page="1"]').onclick=()=>{dialog.close();next.click();};
    const follow=dialog.querySelector('form');
    if(follow)follow.onsubmit=submit;
    dispose=installTurns(dialog,()=>{});
    dialog.scrollTop=0;
    dialog.focus();
  }
  async function submit(event){
    event.preventDefault();
    const source=event.currentTarget, input=source.elements.question;
    const question=input.value.trim();
    if(!enabled||!question){
      source.querySelector('[role="alert"]').textContent=enabled?'Please enter a question.':'AI readings are off. Enable them in Account settings to ask the monk.';
      return;
    }
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.className='monk-page';
      dialog.setAttribute('aria-label','The monk replies');
      document.body.append(dialog);
      const close=()=>dialog?.close();
      window.addEventListener('hashchange',close);
      dialog.onclose=()=>{
        window.removeEventListener('hashchange',close);
        dispose?.();pages.length=0;dialog.remove();dialog=null;
      };
      dialog.showModal();
    }
    const scene=form.dataset.scene;
    const previous=pages.at(-1);
    const context=previous?`${scene}\nPilgrim: ${previous.question}\nMonk: ${previous.answer}`.slice(0,2400):scene;
    const current={question,answer:''};
    pages.push(current);
    show();
    dialog.querySelector('[role="status"]').textContent='The monk considers my question…';
    try{
      const result=await request('/monk','POST',{scene:context,question});
      if(!dialog?.open||pages.at(-1)!==current)return;
      if(!result.answer?.trim())throw Error('Please ask again.');
      input.value='';
      current.answer=result.answer;
      show();
    }catch(error){
      if(!dialog?.open||pages.at(-1)!==current)return;
      pages.pop();show();
      const retry=pages.length?dialog.querySelector('form'):form;
      retry.elements.question.value=question;
      retry.querySelector('[role="alert"]').textContent=error.message;
    }
  }
  form.onsubmit=submit;
}
