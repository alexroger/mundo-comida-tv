function passwordEyes(root){
 for(const input of root.querySelectorAll('input[type="password"]')){
  const row=document.createElement('div'),button=document.createElement('button')
  row.style.cssText='display:flex;align-items:stretch;gap:6px;min-width:0'
  input.style.cssText='flex:1;min-width:0'
  input.spellcheck=false
  input.autocapitalize='none'
  input.setAttribute('autocorrect','off')
  button.type='button'
  button.style.cssText='display:grid;place-items:center;padding:0;width:46px;color:#0b524e;background:#e6f4f1;border-radius:8px;cursor:pointer'
  button.setAttribute('aria-controls',input.id)
  button.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.2"/><path d="M3 3L21 21" stroke-width="2.4"/></svg>'
  const paint=()=>{
   const visible=input.type==='text'
   button.lastElementChild.lastElementChild.style.display=visible?'':'none'
   button.title=visible?'Ocultar contraseña':'Mostrar contraseña'
   button.setAttribute('aria-label',button.title)
  }
  input.before(row)
  row.append(input,button)
  button.onclick=()=>{input.type=input.type==='password'?'text':'password';paint()}
  paint()
 }
}
