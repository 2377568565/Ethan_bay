// 首页开头的小脚本（online.py 把它放进 <head>，替换 %CM% %BM% %BV% %J% %Q4%）：
// 首屏只拉主程序 JS（以及直达某课时那一课的小分片），不再阻塞下载全季正文或整包经文词库！
(function(){
var CM=%CM%,BM=%BM%,BV=%BV%,J=%J%,Q4=%Q4%,P;
window.Q4_CUR_MAP=CM;
window.Q4_BMETA=BM;
window.Q4_BVMAP=BV;
window.Q4_LAZY_Q264=Q4;
var KEEP=[J];
for(var k in CM)KEEP.push(CM[k]);
function db(){if(!P)P=new Promise(function(ok){try{var r=indexedDB.open('q4lz',1);r.onupgradeneeded=function(){r.result.createObjectStore('f');};
 r.onsuccess=function(){ok(r.result);};r.onerror=r.onblocked=function(){ok(null);};}catch(e){ok(null);}});return P;}
function tx(m,f){return db().then(function(d){if(!d)return null;return new Promise(function(ok){
 try{var t=d.transaction('f',m),q=f(t.objectStore('f'));t.oncomplete=function(){ok(q?q.result:null);};t.onerror=t.onabort=function(){ok(null);};}catch(e){ok(null);}});});}
function net(u,n){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.text();}).catch(function(e){
 if(n>0)return new Promise(function(ok){setTimeout(ok,800);}).then(function(){return net(u,n-1);});throw e;});}
function get(u){return tx('readonly',function(s){return s.get(u);}).then(function(v){if(typeof v==='string'&&v)return v;
 return net(u,3).then(function(t){tx('readwrite',function(s){return s.put(t,u);});return t;});});}
var st='',dn=0;
function tip(t){st=t;var m=document.querySelector('#boot .m1');if(m)m.textContent=t;}
var m=/^#(q271l\d+)(?:-|$)/.exec(decodeURIComponent(location.hash||''));
var initId=m&&CM[m[1]]?m[1]:'';
var pj=get(J).then(function(t){dn++;tip(initId&&dn<2?'已拿到界面程序，正在加载本课…':'已就绪，正在打开…');return t;});
var pl=initId?get(CM[initId]).then(function(t){dn++;tip(dn>1?'已就绪，正在打开…':'已拿到本课正文，正在启动…');return t;}):Promise.resolve('');
function fail(){var m=document.querySelector('#boot .bt-m');if(m)m.innerHTML='网络不太好，<a href="" onclick="location.reload();return false" style="color:inherit;text-decoration:underline">点这里重新打开</a>';
 var b=document.getElementById('boot');if(b)b.style.animation='none';}
function run(){if(st)tip(st);Promise.all([pl,pj]).then(function(a){
 if(initId&&a[0]){var mn=document.querySelector('#'+initId+' > .layout > main');if(mn)mn.innerHTML=a[0];}
 var s=document.createElement('script');s.text=a[1];document.body.appendChild(s);
 setTimeout(function(){tx('readwrite',function(s){if(!s.getAllKeys)return null;var q=s.getAllKeys();
  q.onsuccess=function(){(q.result||[]).forEach(function(k){if(KEEP.indexOf(k)<0)s.delete(k);});};return q;});},15000);
},fail);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();
