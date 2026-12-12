'use strict';
const info=document.querySelector('#intro-button'),intro=document.querySelector('#intro');
info.addEventListener('click',()=>{intro.showModal();document.querySelector('#intro-title').focus();});
document.querySelector('#close-intro').addEventListener('click',()=>intro.close());
intro.addEventListener('close',()=>info.focus());

const by=id=>document.getElementById(id);
let registering=false;
by('account-switch').addEventListener('click',()=>{
 registering=!registering;
 const title=registering?'Create an account':'Sign in';
 by('account-title').textContent=title;
 by('account-submit').textContent=title;
 by('account-switch').textContent=registering?'Sign in':'Create an account';
 by('switch-prompt').textContent=registering?'Already registered?':'New to Leela?';
 for(const id of ['email-row','password-note','ai-row'])by(id).hidden=!registering;
 by('account-email').required=registering;by('account-email').disabled=!registering;
 by('account-ai').disabled=!registering;
 const password=by('account-password');
 if(registering){password.minLength=8;password.setAttribute('aria-describedby','password-note');}
 else{password.removeAttribute('minlength');password.removeAttribute('aria-describedby');}
 password.value='';by('account-status').textContent='';
 by('account-id').focus();
});
by('account-form').addEventListener('submit',event=>{
 event.preventDefault();
 by('account-password').value='';
 by('account-status').textContent=registering?'Registration layout tested. No account was created and nothing was sent.':'Sign-in layout tested. Nothing was sent.';
});
