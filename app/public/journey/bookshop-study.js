// A local design study only. No account, cast, network request or movement occurs.
(() => {
  const root=document.querySelector('#study');
  if(location.protocol!=='file:'&&!location.pathname.startsWith('/preview/')){
    root.replaceChildren(document.createTextNode('This study is available in the web preview.'));
    return;
  }
  document.querySelector('#prompt').textContent=globalThis.LeelaBookshopPrompt;
  const book=document.querySelector('.book');
  function showLeaf(leaf){
    book.dataset.leaf=leaf;
    for(const control of document.querySelectorAll('button[data-leaf]')){
      control.setAttribute('aria-pressed',String(control.dataset.leaf===leaf));
    }
  }
  function showState(state){
    document.querySelector('#reading').hidden=state!=='after';
    for(const control of document.querySelectorAll('button[data-state]')){
      control.setAttribute('aria-pressed',String(control.dataset.state===state));
    }
  }
  for(const button of document.querySelectorAll('button[data-state]')){
    button.addEventListener('click',()=>{showState(button.dataset.state);showLeaf('notes');});
  }
  for(const button of document.querySelectorAll('button[data-leaf]')){
    button.addEventListener('click',()=>showLeaf(button.dataset.leaf));
  }
  const params=new URLSearchParams(location.search);
  showState(params.get('state')==='after'?'after':'before');
  showLeaf(params.get('leaf')==='notes'?'notes':'tile');
})();
