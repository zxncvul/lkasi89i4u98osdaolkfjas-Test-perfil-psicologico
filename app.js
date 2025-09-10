// Questionnaire App - Vanilla JS only, no external deps
(function(){
  'use strict';

  const dataEl = document.getElementById('questions-data');
  const questionnaire = JSON.parse(dataEl.textContent);

  // Flatten items
  const items = [];
  questionnaire.blocks.forEach((block, bIdx) => {
    block.items.forEach((it, iIdx) => {
      items.push({
        globalIndex: items.length,
        blockIndex: bIdx,
        inBlockIndex: iIdx,
        id: it.id,
        type: it.type,
        prompt: it.prompt
      });
    });
  });

  // State
  const LS_KEY = 'psi300_state_v1';
  const initialState = () => ({ current: 0, answers: {} });
  let state = initialState();

  try{
    const saved = localStorage.getItem(LS_KEY);
    if(saved){
      const parsed = JSON.parse(saved);
      if(parsed && typeof parsed.current === 'number' && parsed.answers){
        state = parsed;
      }
    }
  }catch{}

  function persist(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(state)); }catch{} }

  // Elements
  const prevBtn = document.getElementById('prev-btn');
  const nextBtn = document.getElementById('next-btn');
  const gotoInput = document.getElementById('goto-input');
  const gotoBtn = document.getElementById('goto-btn');
  const exportPartialBtn = document.getElementById('export-partial');
  const exportFinalBtn = document.getElementById('export-final');
  const resetBtn = document.getElementById('reset-btn');
  const answeredCountEl = document.getElementById('answered-count');
  const remainingCountEl = document.getElementById('remaining-count');
  const blocksDoneEl = document.getElementById('blocks-done');
  const blocksLeftEl = document.getElementById('blocks-left');
  const meterBar = document.getElementById('meter-bar');
  const currentBlockEl = document.getElementById('current-block');
  const currentInBlockEl = document.getElementById('current-in-block');
  const blockTitleEl = document.getElementById('block-title');
  const blockDescEl = document.getElementById('block-desc');
  const questionBodyEl = document.getElementById('question-body');

  // Helpers
  function currentItem(){ return items[state.current]; }
  function isAnswered(idx){ return state.answers.hasOwnProperty(idx); }
  function firstUnansweredIndex(){
    for(let i=0;i<items.length;i++){ if(!isAnswered(i)) return i; }
    return items.length;
  }
  function clampTargetIndex(target){
    const limit = firstUnansweredIndex();
    if(target > limit) return limit;
    if(target < 0) return 0;
    return target;
  }

  // Rendering
  function render(){
    const it = currentItem();
    const block = questionnaire.blocks[it.blockIndex];
    blockTitleEl.textContent = block.title;
    blockDescEl.textContent = block.description || '';
    const globalNumber = it.globalIndex + 1;
    const inBlockNumber = it.inBlockIndex + 1;
    const total = items.length;

    // Stats
    const answeredCount = Object.keys(state.answers).length;
    answeredCountEl.textContent = answeredCount;
    remainingCountEl.textContent = total - answeredCount;
    currentBlockEl.textContent = `${block.id}`;
    currentInBlockEl.textContent = `${inBlockNumber}/${block.items.length}`;
    const doneBlocks = questionnaire.blocks.filter((b, idx)=>{
      const start = items.findIndex(x=>x.blockIndex===idx);
      const end = items.map(x=>x.blockIndex).lastIndexOf(idx);
      for(let i=start;i<=end;i++){ if(!isAnswered(i)) return false; }
      return true;
    });
    blocksDoneEl.textContent = `${doneBlocks.length}/${questionnaire.blocks.length}`;
    blocksLeftEl.textContent = `${questionnaire.blocks.length - doneBlocks.length}`;
    meterBar.style.width = `${Math.round(answeredCount/total*100)}%`;
    meterBar.setAttribute('aria-valuenow', answeredCount);

    // Question UI
    questionBodyEl.innerHTML = '';
    const qn = document.createElement('div');
    qn.className = 'question-number';
    qn.textContent = `Pregunta ${globalNumber} de ${total}`;
    const prompt = document.createElement('div');
    prompt.className = 'prompt';
    prompt.textContent = it.prompt;
    questionBodyEl.appendChild(qn);
    questionBodyEl.appendChild(prompt);

    let answerUI = null;
    const existing = state.answers[it.globalIndex];

    if(it.type === 'likert'){
      const container = document.createElement('div');
      container.className = 'options';
      const labels = {1:'Muy en desacuerdo',2:'En desacuerdo',3:'Neutral',4:'De acuerdo',5:'Muy de acuerdo'};
      const name = `likert-${it.globalIndex}`;
      for(let val=1; val<=5; val++){
        const row = document.createElement('label');
        row.className = 'option-row';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = name;
        input.value = String(val);
        if(String(existing) === String(val)) input.checked = true;
        input.addEventListener('change', ()=>{
          state.answers[it.globalIndex] = val;
          persist();
          go(1); // auto-next
        });
        const span = document.createElement('span');
        span.textContent = `${val} - ${labels[val]}`;
        row.appendChild(input); row.appendChild(span);
        container.appendChild(row);
      }
      const helper = document.createElement('div');
      helper.className = 'helper';
      helper.textContent = 'Usa teclas 1..5 para responder rápido.';
      container.appendChild(helper);
      answerUI = container;
    }else if(it.type === 'ab'){
      const wrap = document.createElement('div');
      wrap.className = 'ab-row';
      const A = document.createElement('button');
      A.className = 'btn'; A.textContent = 'A';
      const B = document.createElement('button');
      B.className = 'btn'; B.textContent = 'B';
      if(existing === 'A') A.classList.add('primary');
      if(existing === 'B') B.classList.add('primary');
      A.addEventListener('click', ()=>{ state.answers[it.globalIndex] = 'A'; persist(); go(1); });
      B.addEventListener('click', ()=>{ state.answers[it.globalIndex] = 'B'; persist(); go(1); });
      wrap.appendChild(A); wrap.appendChild(B);
      answerUI = wrap;
    }else if(it.type === 'open'){
      const ta = document.createElement('textarea');
      ta.id = 'open-textarea';
      ta.placeholder = 'Escribe tu respuesta...';
      ta.value = existing || '';
      ta.addEventListener('input', ()=>{
        state.answers[it.globalIndex] = ta.value.trim();
        persist();
        updateNextButton();
      });
      answerUI = ta;
    }

    if(answerUI) questionBodyEl.appendChild(answerUI);

    prevBtn.disabled = it.globalIndex === 0;
    updateNextButton();
  }

  function updateNextButton(){
    const idx = state.current;
    const answered = isAnswered(idx);
    nextBtn.disabled = !answered && idx !== items.length-1;
    nextBtn.textContent = (idx === items.length - 1) ? 'Finalizar' : 'Siguiente';
  }

  // Navigation
  function go(delta){
    const target = state.current + delta;
    state.current = clampTargetIndex(target);
    persist();
    render();
  }
  function goTo(number1based){
    state.current = clampTargetIndex(number1based - 1);
    persist();
    render();
  }

  prevBtn.addEventListener('click', ()=> go(-1));
  nextBtn.addEventListener('click', ()=> {
    const idx = state.current;
    if(idx === items.length - 1){ render(); return; }
    if(isAnswered(idx)) go(1);
  });
  gotoBtn.addEventListener('click', ()=> {
    const n = parseInt(gotoInput.value, 10);
    if(!isNaN(n) && n>=1 && n<=items.length) goTo(n);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e)=>{
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const inTyping = tag === 'INPUT' || tag === 'TEXTAREA';
    if(!inTyping && (e.key === 'ArrowRight' || e.key === 'PageDown')){
      e.preventDefault();
      if(isAnswered(state.current) || state.current === items.length - 1) go(1);
    }else if(!inTyping && (e.key === 'ArrowLeft' || e.key === 'PageUp')){
      e.preventDefault(); go(-1);
    }
    const it = currentItem();
    if(it.type === 'likert' && !inTyping && ['1','2','3','4','5'].includes(e.key)){
      state.answers[it.globalIndex] = parseInt(e.key,10); persist(); go(1);
    }else if(it.type === 'ab' && !inTyping){
      if(e.key.toUpperCase()==='A'){ state.answers[it.globalIndex]='A'; persist(); go(1); }
      if(e.key.toUpperCase()==='B'){ state.answers[it.globalIndex]='B'; persist(); go(1); }
    }
  });

  // Export
  function formatExport(onlyAnswered){
    const dt = new Date();
    let out = `${questionnaire.title}\nFecha/Hora: ${dt.toLocaleString()}\n\n`;
    let answered = 0;
    questionnaire.blocks.forEach((block,bIdx)=>{
      out += `=== ${block.title} ===\n`;
      if(block.description) out += block.description.trim()+'\n\n';
      block.items.forEach((it,iIdx)=>{
        const globalIndex = items.findIndex(x=> x.blockIndex===bIdx && x.inBlockIndex===iIdx);
        const a = state.answers[globalIndex];
        const has = typeof a !== 'undefined' && String(a).length>0;
        if(!onlyAnswered || has){
          const num = globalIndex+1;
          const val = has ? String(a) : '(sin respuesta)';
          out += `${num}. ${it.prompt}\nRespuesta: ${val}\n\n`;
        }
        if(has) answered++;
      });
      out += '---\n\n';
    });
    out += `Resumen: contestadas ${answered} / ${items.length}, faltantes ${items.length-answered}\n`;
    return out;
  }

  function downloadText(filename, content){
    const blob = new Blob([content], {type:'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  exportPartialBtn.addEventListener('click', ()=>{
    const txt = formatExport(true);
    downloadText('export_parcial.txt', txt);
  });
  exportFinalBtn.addEventListener('click', ()=>{
    const txt = formatExport(false);
    downloadText('export_final.txt', txt);
  });

  resetBtn.addEventListener('click', ()=>{
    if(confirm('Esto borrará tus respuestas guardadas. ¿Continuar?')){
      state = initialState(); persist(); render();
    }
  });

  // Start
  state.current = clampTargetIndex(state.current);
  persist(); render();
})();
