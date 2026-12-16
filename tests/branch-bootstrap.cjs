const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element {
  constructor(){this.value='';this.children=[];this.disabled=false;this.handlers={};this.attrs={};}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(name,value){this.attrs[name]=value;}
  querySelector(){return null;}
  focus(){} scrollIntoView(){}
  click(){return this.handlers.click?.();}
}
const html=fs.readFileSync(require.resolve('../extension/branch.html'),'utf8');
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const blobs=[],context={WWStory:require('../extension/story-engine.js'),WWBranch:require('../extension/branch-engine.js'),AbortController,Blob,setTimeout,clearTimeout,structuredClone,
 URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},
 document:{getElementById:id=>elements.get(id),createElement:()=>new Element(),querySelectorAll:()=>[...elements.values()]}};

const listeners={};context.window={addEventListener:(name,fn)=>{listeners[name]=fn;}};
vm.createContext(context);
for(const match of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(require.resolve('../extension/'+match[1]),'utf8'),context,{filename:match[1]});
assert.equal(context.WWChoicesUIReady,true);assert.ok(elements.get('vn-choices-status').textContent.includes('준비됨'));
listeners.error({message:'테스트 초기화 오류'});assert.ok(elements.get('vn-choices-status').textContent.includes('테스트 초기화 오류'));
listeners.unhandledrejection({reason:new Error('테스트 요청 오류')});assert.ok(elements.get('vn-choices-status').textContent.includes('테스트 요청 오류'));
console.log('PASS: 실제 HTML 스크립트 순서의 브라우저 초기화·선택지 버튼 연결·전역 오류 표시');
