const Module = require("module"), assert = require("assert");
const stub = {
  EditorSuggest: class { constructor(a){this.app=a;this.keys={};this.scope={register:(m,k,f)=>this.keys[k]=f};} setInstructions(){} close(){this.context=null;} },
  Plugin: class { constructor(a){this.app=a;} addSettingTab(){} async loadData(){return null;} registerEditorSuggest(s){this.app.workspace.editorSuggest.suggests.push(s);} },
  Notice: class {},
  PluginSettingTab: class {},
  parseFrontMatterAliases: f => f ? f.aliases : null,
  prepareFuzzySearch: q => t => { let i=0; const s=q.toLowerCase(); for (const c of t.toLowerCase()) if (c===s[i]) i++; return i===s.length?{score:-t.length/100,matches:[]}:null; },
};
const orig = Module._load;
Module._load = (r,...a) => r==="obsidian" ? stub : orig(r,...a);
const P = require("../main.js");
const mk=(path,mtime)=>{const name=path.split("/").pop(),i=name.lastIndexOf(".");return{path,name,basename:name.slice(0,i),extension:name.slice(i+1),stat:{mtime},parent:{path:"/"}}};
const A=mk("Linear algebra.md",1),B=mk("Analysis.md",2),C=mk("pic.png",3);
const caches={[A.path]:{headings:[{heading:"Eigenvalues",level:2}],frontmatter:{aliases:["linalg"]}},[B.path]:{headings:[{heading:"Limits",level:1}]}};
const builtin={};
const app={vault:{getFiles:()=>[A,B,C]},metadataCache:{getFileCache:f=>caches[f.path],fileToLinktext:f=>f.basename},
 workspace:{editorSuggest:{suggests:[builtin]}},
 fileManager:{generateMarkdownLink:(f,s,sub,al)=>(f.extension==="md"?"":"!")+`[[${f.extension==="md"?f.basename:f.name}${sub||""}${al?"|"+al:""}]]`}};
(async () => {
const plugin=new P(app); await plugin.onload();
assert.equal(plugin.settings.headingAlias,true);
const s=app.workspace.editorSuggest.suggests[0]; assert(s!==builtin);
function open(text){const ch=text.indexOf("@");const ed={t:text.replace("@",""),getLine(){return this.t},replaceRange(x,a,b){this.t=this.t.slice(0,a.ch)+x+this.t.slice(b.ch)},setCursor(c){this.c=c}};
 const t=s.onTrigger({line:0,ch},ed); if(t) s.context={...t,editor:ed,file:B}; return [t,ed];}
const pick=(text,type)=>{const [,ed]=open(text);const r=s.getSuggestions(s.context);const i=r.find(x=>x.type===type);assert(i,"no "+type);s.selectSuggestion(i);return ed.t;};
open("[[@]]"); const all=s.getSuggestions(s.context);
assert(all.some(x=>x.type==="file")&&all.some(x=>x.type==="heading"));
assert.equal(pick("see [[eig@]] ok","heading"),"see [[Linear algebra#Eigenvalues|Eigenvalues]] ok");
assert.equal(pick("![[eig@]]","heading"),"![[Linear algebra#Eigenvalues]]");
caches[B.path].headings.push({heading:"See [[Foo|bar]] a|b",level:2});
assert(pick("[[see@]]","heading").endsWith("|See bar a b]]"));
caches[B.path].headings.pop();
plugin.settings.headingAlias=false;
assert.equal(pick("see [[eig@]] ok","heading"),"see [[Linear algebra#Eigenvalues]] ok");
assert.equal(pick("[[eig@","heading"),"[[Linear algebra#Eigenvalues]]");
assert.equal(pick("[[linear eigen@]]","heading"),"[[Linear algebra#Eigenvalues]]");
assert.equal(pick("[[linalg@]]","alias"),"[[Linear algebra|linalg]]");
assert.equal(pick("![[pic@]]","file"),"![[pic.png]]");
for (const t of ["[[##x@]]","[[A#b@]]","[[A|b@]]","[[A]] x@","[x@"]) assert.equal(open(t)[0],null);
let [,ed]=open("[[analy@]]"); s.suggestions={values:s.getSuggestions(s.context),selectedItem:0}; s.keys["#"](); assert.equal(ed.t,"[[Analysis]]"); assert.equal(ed.c.ch,10);
// speed
const big=[];for(let i=0;i<5000;i++){const f=mk(`n${i}.md`,i);big.push(f);caches[f.path]={headings:Array.from({length:10},(_,j)=>({heading:`Heading ${j} of ${i}`,level:2}))};}
app.vault.getFiles=()=>big; open("[[head 7@]]"); const t0=Date.now(); assert.equal(s.getSuggestions(s.context).length,100); console.log("all passed; 50k headings:",Date.now()-t0,"ms");
})().catch((e) => { console.error(e); process.exit(1); });
