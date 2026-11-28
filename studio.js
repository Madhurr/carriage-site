(() => {
  const profiles = {
    red: {name: "MX Red", color: "#f3ab86", line: "Smooth travel, soft landing."},
    brown: {name: "MX Brown", color: "#ceaa89", line: "A small bump before bottom-out."},
    blue: {name: "MX Blue", color: "#a4c6f1", line: "A bright click at contact."},
    topre: {name: "HHKB Topre", color: "#d7cba8", line: "A rounded, low-pitched stroke."}
  };
  const audio = new Audio();
  const canvas = document.querySelector("#wave");
  const trigger = document.querySelector("#strike");
  const buttons = Array.from(document.querySelectorAll("[data-switch]"));
  const sampleCache = new Map();
  let selection = "red", peaks = [], strikeTimer, lastWidth = 0;
  function paint() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * scale); canvas.height = Math.round(box.height * scale);
    const g = canvas.getContext("2d"); if (!g) return;
    g.scale(scale, scale);
    const w = box.width, h = box.height, mid = h / 2;
    g.strokeStyle = "#5e565f"; g.lineWidth = 1; g.beginPath();
    for (let x=0; x<w; x+=24) {g.moveTo(x+.5, 3); g.lineTo(x+.5,h-3);}
    g.moveTo(0,mid); g.lineTo(w,mid); g.stroke();
    g.strokeStyle = profiles[selection].color; g.lineWidth=1.8; g.beginPath();
    peaks.forEach((v,i) => {const x=i*w/peaks.length; g.moveTo(x,mid-v*mid*.92);g.lineTo(x,mid+v*mid*.92);}); g.stroke();
  }
  async function loadWave(id) {
    try {
      if (!sampleCache.has(id)) {
        const response=await fetch("media/"+id+".wav"); if (!response.ok) throw Error();
        const view=new DataView(await response.arrayBuffer());
        let pos=12;
        while(pos+8<view.byteLength && view.getUint32(pos,false)!==0x64617461) pos+=8+view.getUint32(pos+4,true)+(view.getUint32(pos+4,true)%2);
        const total=Math.floor((view.byteLength-pos-8)/2), count=168;
        const values=Array.from({length:count},(_,i)=>{
          let peak=0; for(let j=Math.floor(i*total/count);j<Math.floor((i+1)*total/count);j++) peak=Math.max(peak,Math.abs(view.getInt16(pos+8+j*2,true))); return peak;
        });
        const max=Math.max(1,...values); sampleCache.set(id,values.map(v=>Math.sqrt(v/max)));
      }
      if(selection===id){peaks=sampleCache.get(id);paint();}
    } catch {if(selection===id){peaks=[];paint();}}
  }
  function press() {
    audio.currentTime=0;
    audio.play().catch(()=>{document.querySelector("#sound-status").textContent="Playback unavailable. Try the sound again.";});
    trigger.classList.add("hit");clearTimeout(strikeTimer);strikeTimer=setTimeout(()=>trigger.classList.remove("hit"),150);
  }
  function select(id, play) {
    selection=id;const p=profiles[id];
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.switch===id)));
    document.querySelector("#selected").textContent=p.name;document.querySelector("#descript").textContent=p.line;
    document.querySelector(".scope").style.setProperty("--key",p.color);
    trigger.setAttribute("aria-label","Play "+p.name+" recording");audio.src="media/"+id+".wav";
    document.querySelector("#sound-status").textContent="";
    loadWave(id);if(play)press();
  }
  buttons.forEach(b=>b.addEventListener("click",()=>select(b.dataset.switch,true)));
  trigger.addEventListener("click",press);
  if(window.ResizeObserver) new ResizeObserver(entries=>{const width=entries[0].contentRect.width;if(width!==lastWidth){lastWidth=width;paint();}}).observe(canvas);
  else window.addEventListener("resize",paint);
  select("red",false);
})();
(() => {
 const hero=document.querySelector("#hero-art");
 const heroChoices={
 devices:["devices.jpg","Carriage running on a complete iPhone 17 Pro and the wide inner display of iPhone Duo."],
 switch:["contact-specimen.png","An exploded Illustrator study of the cap, slider, spring, and housing."]
 };
 const options=[...document.querySelectorAll("[data-hero]")];
 options.forEach(b=>b.addEventListener("click",()=>{
   const [src,alt]=heroChoices[b.dataset.hero];hero.src="media/"+src;hero.alt=alt;options.forEach(el=>el.setAttribute("aria-pressed",String(el===b)));
 }));
 const groups={
  pose:[["open","Wide atlas","Switch travel on the left. The field guide on the right."],["book","Split keyboard","Each thumb gets a bank of letters and its own spacebar."],["tabletop","Tabletop","The note sits above the fold, with the keys on the lower half."],["cover","Cover display","The outer display keeps the numeric pad within thumb reach."],["tent","Tent","A rendered study of the cover display with the device resting on its edges."]],
  finishes:[["original","Original","Chalk keys, satin aluminum, and a mineral teal Return."],["carbon","Carbon","Charcoal letters and graphite modifiers."],["midnight","Midnight","Navy keycaps with a red Return."],["coast","Coast","Cool whites, a yellow spacebar, and mint Return."],["arcade","Arcade","Warm ivory and burgundy with a cherry-red Return."],["matcha","Matcha","Cream letters and sage modifiers."],["kiln","Kiln","Low-profile warm gray keycaps and burnt-orange Return."],["pulse","Pulse","Indigo letters, violet modifiers, and cyan Return."],["foundry","Foundry","Low graphite keycaps with a copper-colored Return."],["overprint","Overprint","Apricot letters, saffron Space, and a cobalt Return."]],
  fields:[["original","Letters","English QWERTY with suggestions above the keys."],["numbers","Numbers","Digits and frequently used punctuation."],["symbols","Symbols","A second layer for brackets, operators, and symbols."],["emoji","Emoji","Common emoji on the same sculpted board."],["keypad","Number pad","A three-column pad for entering numbers."],["email","Email","The @ sign and period sit on either side of Space."],["decimal","Decimal","A dedicated decimal separator beside the digits."]]
 };
 const group=document.querySelector("#family"),item=document.querySelector("#specimen"),pic=document.querySelector("#specimen-image");
 let poseMode="pose";
 const modeBox=document.querySelector("#pose-mode"), modes=[...document.querySelectorAll("[data-mode]")];
 modes.forEach(b=>b.addEventListener("click",()=>{poseMode=b.dataset.mode;display();}));
 function display(){
  const [id,title,detail]=groups[group.value].find(row=>row[0]===item.value);
  modeBox.hidden=group.value!=="pose";
  modes.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===poseMode)));
  const picture=group.value==="pose"?(poseMode==="pose"?"pose-"+id:(id==="tent"?"cover":id)):id;
  pic.src="media/finishes/"+picture+".jpg";pic.alt=title+". "+detail;document.querySelector("#specimen-title").textContent=title;document.querySelector("#specimen-detail").textContent=detail;
 }
 group.addEventListener("change",()=>{item.replaceChildren(...groups[group.value].map(([id,title])=>new Option(title,id)));display();});item.addEventListener("change",display);
})();
