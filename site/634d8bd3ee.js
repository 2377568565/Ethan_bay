
/* ---------- 提问区的共同规则：网页和 GitHub 同步任务用同一份 ----------
   每条消息 = {p: 内容(JSON 字符串), s: 签名}。内容里带发消息那台设备的公钥 pk，
   身份码 uid = sha256(pk) 的前 32 位；签名对得上才算数，所以别人冒充不了、删不了你的内容。
   时间一律用消息中转站（ntfy）记下的服务器时间，不信任手机上的时间。 */
(function(root){
  var C=(typeof globalThis!=='undefined'&&globalThis.crypto)||root.crypto;
  var BAD=/(加微|微信号|vx|v信|威信|QQ群|扣扣|代开|发票|贷款|网贷|博彩|彩票|棋牌|兼职|刷单|返利|https?:\/\/|www\.)/i;
  var ID=/^[qrdvpcauw]_[0-9a-z]{10,24}$/,DAY=/^(?:q\d{3})?l\d{1,2}-(sab|sun|mon|tue|wed|thu|fri|sum)$/,NOTE=/^(?:q\d{3})?l\d{1,2}-(sab|sun|mon|tue|wed|thu|fri)-[qe]\d{1,2}$/,QA=/^qa\d{1,3}$/;
  function b64u(buf){var s='',a=new Uint8Array(buf);for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  function unb64u(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
  function enc(s){return new TextEncoder().encode(s);}
  function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(b){return ('0'+b.toString(16)).slice(-2);}).join('');}
  function uidOf(pk){return C.subtle.digest('SHA-256',enc(pk)).then(function(h){return hex(h).slice(0,32);});}
  function rid(prefix){var a=new Uint8Array(10);C.getRandomValues(a);return prefix+'_'+hex(a);}
  function str(v,max){return typeof v==='string'&&v.length<=max;}

  /* 验签：返回 {P: 内容, uid} 或 null */
  function open(msg){
    try{
      var m=typeof msg==='string'?JSON.parse(msg):msg;
      if(!m||typeof m.p!=='string'||typeof m.s!=='string'||m.p.length>3500)return Promise.resolve(null);
      var P=JSON.parse(m.p);
      if(!P||P.v!==1||!str(P.pk,200)||!ID.test(P.id||''))return Promise.resolve(null);
      var xy=P.pk.split('.');if(xy.length!==2)return Promise.resolve(null);
      return C.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:xy[0],y:xy[1],ext:true},{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
        .then(function(k){return C.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,unb64u(m.s),enc(m.p));})
        .then(function(ok){return ok?uidOf(P.pk).then(function(u){return {P:P,uid:u};}):null;})
        .catch(function(){return null;});
    }catch(e){return Promise.resolve(null);}
  }

  /* 补齐数据里可能缺的部分（老的存档只有问题和回复） */
  function norm(S){
    S.seen=S.seen||{};S.admins=S.admins||[];S.questions=S.questions||[];S.replies=S.replies||[];
    S.answers=S.answers||[];S.votes=S.votes||{};S.checks=S.checks||{};S.accounts=S.accounts||{};S.vault=S.vault||{};S.hits=S.hits||0;return S;
  }
  /* 把一条验过签的消息用到数据上。t = 服务器时间（毫秒）。返回 '' 表示成功，否则是不通过的原因
     q 提问 · r 回复 · a 讨论区回答 · d 删除 · v “我也想知道/有帮助” · c 读完打卡 · p 管理员置顶/标记已整理
     u 账号（把这台设备的身份用密码加密后存起来） · w 账号同步的数据（用密码加密的设置、笔记等，只有本人能写） */
  function apply(S,P,uid,t){
    norm(S);
    var admin=S.admins.indexOf(uid)>=0,day=t-864e5,q,i,list;
    function find(arr,id){for(var j=0;j<arr.length;j++)if(arr[j].id===id)return arr[j];return null;}
    function text(min,max){var x=typeof P.text==='string'?P.text.trim():'';return x.length>=min&&x.length<=max?x:null;}
    function who(){
      var name=typeof P.name==='string'?P.name.trim():'',loc=typeof P.loc==='string'?P.loc.trim():'';
      return name.length>=1&&name.length<=16&&loc.length<=30?{name:name,loc:loc}:null;
    }
    function busy(arr,max){   // 防刷：15 秒内只能发一条；每天有上限（管理员不限）
      if(admin)return '';var mine=arr.filter(function(x){return x.uid===uid;});
      if(mine.some(function(x){return x.ts>t-15e3;}))return 'fast';
      return mine.filter(function(x){return x.ts>day;}).length>=max?'limit':'';
    }
    if(P.op==='q'||P.op==='r'||P.op==='a'){
      if(find(S.questions,P.id)||find(S.replies,P.id)||find(S.answers,P.id))return 'dup';
      var w=who();if(!w)return 'bad';
      var tx=text(P.op==='q'?4:2,P.op==='r'?300:500);if(tx===null)return 'bad';
      if(!admin&&(BAD.test(tx)||BAD.test(w.name)||/1[3-9]\d{9}/.test(tx)))return 'spam';
      list=P.op==='q'?S.questions:P.op==='r'?S.replies:S.answers;
      var why=busy(list,P.op==='q'?10:30);if(why)return why;
      if(P.op==='q'){S.questions.push({id:P.id,uid:uid,name:w.name,loc:w.loc,text:tx,allow:P.allow!==false,ts:t});return '';}
      if(P.op==='a'){
        if(!NOTE.test(P.k||''))return 'bad';
        S.answers.push({id:P.id,k:P.k,uid:uid,name:w.name,loc:w.loc,text:tx,ts:t});return '';
      }
      q=find(S.questions,P.qid);
      if(!q)return 'gone';
      if(!q.allow&&q.uid!==uid&&!admin)return 'closed';
      if(P.admin&&!admin)return 'notadmin';
      S.replies.push({id:P.id,qid:q.id,uid:uid,name:w.name,loc:w.loc,text:tx,admin:!!(P.admin&&admin),ts:t});
      return '';
    }
    if(P.op==='d'){
      if(!ID.test(P.target||''))return 'bad';
      var groups=[S.questions,S.replies,S.answers];
      for(var g=0;g<groups.length;g++)for(i=0;i<groups[g].length;i++)if(groups[g][i].id===P.target){
        if(groups[g][i].uid!==uid&&!admin)return 'notyours';
        groups[g].splice(i,1);delete S.votes[P.target];
        if(g===0)S.replies=S.replies.filter(function(r){return r.qid!==P.target;});
        return '';
      }
      return 'gone';
    }
    if(P.op==='v'){   // 同一个人对同一条只算一次；on=false 表示收回
      if(!find(S.questions,P.target)&&!find(S.answers,P.target))return 'gone';
      var vs=S.votes[P.target]||[],at=vs.indexOf(uid);
      if(P.on===false){if(at>=0)vs.splice(at,1);}else if(at<0)vs.push(uid);
      if(vs.length)S.votes[P.target]=vs;else delete S.votes[P.target];
      return '';
    }
    if(P.op==='c'){   // 读完打卡：每个人每一天的学课只记一次，只存身份码的前 12 位
      if(!DAY.test(P.k||''))return 'bad';
      var cs=S.checks[P.k]||(S.checks[P.k]=[]),u=uid.slice(0,12);
      if(cs.indexOf(u)<0)cs.push(u);
      return '';
    }
    if(P.op==='p'){   // 管理员：置顶 / 标记“已整理成问题彩蛋”
      if(!admin)return 'notadmin';
      q=find(S.questions,P.target);if(!q)return 'gone';
      if(typeof P.pin==='boolean'){if(P.pin)q.pin=t;else delete q.pin;}
      if(typeof P.qa==='string'){if(QA.test(P.qa))q.qa=P.qa;else if(!P.qa)delete q.qa;}
      return '';
    }
    if(P.op==='u'){   // 账号 = 账号名的哈希 aid → 身份码 + 用密码加密的身份钥匙；同一身份可以重新提交（改密码）
      if(!/^[0-9a-f]{32}$/.test(P.aid||'')||!str(P.ek,1600)||!/^[A-Za-z0-9_-]+$/.test(P.ek))return 'bad';
      var ac=S.accounts[P.aid];
      if(ac&&ac.uid!==uid)return 'taken';
      S.accounts[P.aid]={uid:uid,ek:P.ek,ts:t};return '';
    }
    if(P.op==='w'){   // 同步数据：每格 slot 一段密文；空内容表示删除
      var ac2=S.accounts[P.aid];if(!ac2)return 'noacct';if(ac2.uid!==uid)return 'notyours';
      if(!/^[0-9a-f]{16}$/.test(P.slot||'')||typeof P.d!=='string'||P.d.length>2900||!/^[A-Za-z0-9_-]*$/.test(P.d))return 'bad';
      var V=S.vault[P.aid]||(S.vault[P.aid]={});
      if(!P.d){delete V[P.slot];return '';}
      if(!V[P.slot]&&Object.keys(V).length>=3000)return 'limit';
      V[P.slot]={d:P.d,ts:t};return '';
    }
    return 'bad';
  }

  /* 访问计数：打开网页时发一条 {h:1,id:'h_…'}（不带身份、不签名），只把人次加一 */
  function hit(msg){try{var o=JSON.parse(msg);return !!(o&&o.h===1&&!o.p&&/^h_[0-9a-z]{10,24}$/.test(o.id||''));}catch(e){return false;}}
  /* 把中转站里新的消息（按时间顺序）合进数据。msgs: [{id, time(秒), message}] */
  function merge(S,msgs){
    norm(S);
    msgs=msgs.filter(function(m){return m&&m.event==='message'&&typeof m.message==='string'&&!S.seen[m.id];})
             .sort(function(a,b){return a.time-b.time||(a.id<b.id?-1:1);});
    var out=[];
    return msgs.reduce(function(chain,m){
      if(hit(m.message))return chain.then(function(){S.seen[m.id]=m.time;if(m.time>(S.last||0))S.last=m.time;S.hits++;out.push({id:m.id,why:''});});
      return chain.then(function(){return open(m.message);}).then(function(r){
        S.seen[m.id]=m.time;if(m.time>(S.last||0))S.last=m.time;
        var why=r?apply(S,r.P,r.uid,m.time*1000):'sig';
        out.push({id:m.id,pid:r&&r.P.id,uid:r&&r.uid,why:why});
      });
    },Promise.resolve()).then(function(){return out;});
  }

  /* 本机钥匙：第一次用时生成，存在这台设备上 */
  function keys(store){
    var j=null;try{j=JSON.parse(store.get('sk')||'null');}catch(e){}
    var ready=j&&j.d&&j.x&&j.y?C.subtle.importKey('jwk',j,{name:'ECDSA',namedCurve:'P-256'},true,['sign']).then(function(k){return {k:k,pk:j.x+'.'+j.y};})
      :C.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']).then(function(kp){
          return C.subtle.exportKey('jwk',kp.privateKey).then(function(jw){store.set('sk',JSON.stringify({kty:'EC',crv:'P-256',x:jw.x,y:jw.y,d:jw.d}));return {k:kp.privateKey,pk:jw.x+'.'+jw.y};});
        });
    return ready.then(function(K){return uidOf(K.pk).then(function(u){K.uid=u;return K;});});
  }
  function sign(K,P){
    P.v=1;P.pk=K.pk;P.t=Date.now();var p=JSON.stringify(P);
    return C.subtle.sign({name:'ECDSA',hash:'SHA-256'},K.k,enc(p)).then(function(sig){return JSON.stringify({p:p,s:b64u(sig)});});
  }
  function empty(){return norm({v:1,updated:0,last:0});}

  root.Q4Ask={open:open,apply:apply,merge:merge,norm:norm,DAY:DAY,NOTE:NOTE,keys:keys,sign:sign,rid:rid,uidOf:uidOf,empty:empty};
})(typeof module!=='undefined'&&module.exports?module.exports:this);

/* ---------- 分享图片（卡片）：网站和问题彩蛋、健康的专题页共用（2026-10-30 从 app.js 搬出来） ----------
   window.Q4Card(card) 画一张图，放在弹出的面板里：手机上长按图片保存或发送，电脑上点“保存图片”。
   card.kind：
     verse   经文（文字 text、出处 ref）
     article 问题彩蛋文章（title、sub、text）
     answer  提问区管理员回答（q、a）
     quote   选中的一段文字（text、出处 src、栏目 col：lesson / bible / qa / health）——按字数自动选字号、对齐和图片高度
     column  栏目海报（col：health / qa；items：最新几篇 [{no,q,sub}]；total 共几篇）
   card.qr：二维码（网页里 .sh-qrs svg[data-for=…] 的 id；专题页用 .tsh-qr 里的那个）；card.qrText：二维码旁边的话。
   card.copy：附带一段可以复制的文字（栏目分享：介绍 + 最新 3 篇 + 单独一段链接）；card.onCopy：复制成功后调用。 */
(function(){
  if(window.Q4Card)return;
  var cv=document.createElement('canvas');if(!cv.getContext||!cv.toDataURL)return;
  var W=1080,PAD=120,SERIF='',SANS='';
  var mobile=/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i.test(navigator.userAgent);
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function clean(t){return String(t||'').replace(/[ \t\r\f\v]+/g,' ').replace(/\s*\n\s*/g,'\n').replace(/\s*([，。、；：！？”’）》])\s*/g,'$1').trim();}
  function copy(t){
    if(window.q4copy)return q4copy(t);
    if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(t).then(function(){return true;},legacy);
    return Promise.resolve(legacy());
    function legacy(){var ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
      var ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();return ok;}
  }

  /* ---- 面板（自带样式：网站和专题页都能用；首次点“分享”时才创建，打开网页时不拖慢首次排版） ---- */
  var SH=null,cur=null;
  function ensure(){
    if(SH){if(!SH.parentNode&&document.body)document.body.appendChild(SH);return;}
    var root=getComputedStyle(document.documentElement);
    SERIF=('"LessonSerif",'+((root.getPropertyValue('--serif')||'').trim()||'')+',"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif').replace(/,,+/g,',');
    SANS=(document.body&&getComputedStyle(document.body).fontFamily)||'sans-serif';
    var st=el('style');st.textContent=
      '.q4c{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center}.q4c[hidden]{display:none}'+
      '.q4c-bg{position:absolute;inset:0;background:rgba(8,12,20,.5);opacity:0;transition:opacity .25s}.q4c.open .q4c-bg{opacity:1}'+
      '.q4c-card{position:relative;width:100%;max-width:460px;max-height:92vh;max-height:92dvh;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;'+
        'padding:18px 18px 16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));border-radius:22px 22px 0 0;background:var(--surface,#fff);color:var(--ink,#222);'+
        'border:1px solid var(--rule,#ddd);border-bottom:0;transform:translateY(100%);transition:transform .32s cubic-bezier(.2,.8,.2,1);font-family:'+SANS+'}'+
      '.q4c.open .q4c-card{transform:none}'+
      '@media (min-width:640px){.q4c{align-items:center}.q4c-card{border-radius:22px;border-bottom:1px solid var(--rule,#ddd);transform:translateY(24px);opacity:0;transition:transform .3s,opacity .25s}.q4c.open .q4c-card{opacity:1}}'+
      '.q4c-x{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:var(--muted,#888);font:400 26px/1 sans-serif;cursor:pointer}'+
      '.q4c h3{margin:2px 40px 4px 2px;font-family:'+SERIF+';font-weight:900;font-size:1.15rem}'+
      '.q4c-step{margin:10px 2px 6px;font-size:.84rem;font-weight:700;color:var(--ink,#222)}.q4c-step i{display:inline-grid;place-items:center;width:20px;height:20px;margin-right:6px;border-radius:50%;background:var(--gold,#9A742C);color:#fff;font-style:normal;font-size:.72rem}'+
      '.q4c-tip{margin:0 2px 8px;font-size:.8rem;line-height:1.6;color:var(--muted,#888)}'+
      '.q4c-box{display:grid;place-items:center;min-height:200px;border-radius:14px;background:var(--paper,#f6f1e6);overflow:hidden}'+
      '.q4c-box img{display:block;max-width:100%;width:auto;height:auto;max-height:min(560px,52vh);max-height:min(560px,52dvh);-webkit-touch-callout:default;user-select:auto}.q4c-box img[hidden],.q4c [hidden]{display:none!important}'+
      '.q4c-wait{margin:0;font-size:.86rem;color:var(--muted,#888)}'+
      '.q4c-txt{margin:0 0 10px;padding:12px 14px;max-height:220px;overflow:auto;white-space:pre-wrap;word-break:break-word;border-radius:12px;border:1px dashed var(--rule,#ddd);background:var(--paper,#f6f1e6);font:400 .84rem/1.7 '+SANS+';color:var(--ink-2,#444)}'+
      '.q4c-btns{position:sticky;bottom:calc(-16px - env(safe-area-inset-bottom,0px));display:flex;gap:10px;margin:12px -18px 0;padding:10px 18px calc(16px + env(safe-area-inset-bottom,0px));background:var(--surface,#fff)}.q4c-btns>*{flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border-radius:14px;border:1px solid var(--rule,#ddd);'+
        'background:var(--paper,#f6f1e6);color:var(--ink,#222);font:600 .92rem/1 '+SANS+';text-decoration:none;cursor:pointer;box-sizing:border-box}'+
      '.q4c-btns .ok{border-color:transparent;color:#1A2132;background:linear-gradient(180deg,#F0D9A0,#D3B06A)}'+
      '.q4c-done{min-height:1.2em;margin:8px 2px 0;font-size:.82rem;color:var(--ok,#2F7D5B)}';
    document.head.appendChild(st);
    SH=el('div','q4c');SH.setAttribute('role','dialog');SH.setAttribute('aria-modal','true');SH.setAttribute('aria-label','分享图片');SH.hidden=true;
    SH.innerHTML='<div class="q4c-bg" data-close></div><div class="q4c-card"><button type="button" class="q4c-x" data-close aria-label="关闭">×</button>'+
      '<h3>分享图片</h3><p class="q4c-step q4c-s1" hidden><i>1</i>发图片</p><p class="q4c-tip"></p>'+
      '<div class="q4c-box"><p class="q4c-wait">正在生成图片……</p><img alt="分享图片" hidden></div>'+
      '<div class="q4c-cp" hidden><p class="q4c-step"><i>2</i>再发一段文字（点链接就能打开）</p><pre class="q4c-txt"></pre></div>'+
      '<p class="q4c-done" aria-live="polite"></p>'+
      '<div class="q4c-btns"><button type="button" class="ok q4c-cb" hidden>复制文字</button><a class="q4c-dl" download="重大的启示预言.jpg" hidden>保存图片</a><button type="button" data-close>关闭</button></div></div>';
    if(document.body)document.body.appendChild(SH);
    SH.addEventListener('click',function(e){
      if(e.target.closest('[data-close]')){close();return;}
      if(e.target.closest('.q4c-cb')&&cur&&cur.copy){var c=cur;copy(c.copy).then(function(ok){
        SH.querySelector('.q4c-done').textContent=ok===false?'复制没有成功，请长按上面的文字手动复制':'✓ 文字已复制，粘贴到微信群里，和图片一起发';if(ok!==false&&c.onCopy)c.onCopy();});}
    });
    SH.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
  }
  function open(card){
    ensure();cur=card;var hasCp=!!card.copy;
    SH.querySelector('h3').textContent=card.head||'分享图片';
    SH.querySelector('img').hidden=true;SH.querySelector('.q4c-wait').hidden=false;SH.querySelector('.q4c-wait').textContent='正在生成图片……';SH.querySelector('.q4c-dl').hidden=true;
    SH.querySelector('.q4c-s1').hidden=!hasCp;SH.querySelector('.q4c-cp').hidden=!hasCp;SH.querySelector('.q4c-cb').hidden=!hasCp;
    SH.querySelector('.q4c-txt').textContent=card.copy||'';SH.querySelector('.q4c-done').textContent='';
    SH.querySelector('.q4c-tip').textContent=mobile?'图片生成后，长按图片就可以保存，或直接发送给朋友、发到群里。':'图片生成后，点“保存图片”下载到电脑，再发到微信。';
    SH.hidden=false;void SH.offsetWidth;SH.classList.add('open');document.documentElement.classList.add('sheetopen');
  }
  function close(){SH.classList.remove('open');document.documentElement.classList.remove('sheetopen');setTimeout(function(){SH.hidden=true;},260);}

  /* ---- 画布工具 ---- */
  function qrImg(id){
    var svg=(id&&document.querySelector('.sh-qrs svg[data-for="'+id+'"]'))||document.querySelector('.tsh-qr svg')||document.querySelector('.sh-qrs svg[data-for="home"]');
    if(!svg)return Promise.resolve(null);
    var s=new XMLSerializer().serializeToString(svg);if(!/xmlns=/.test(s))s=s.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"');
    return new Promise(function(ok){var im=new Image();im.onload=function(){ok(im);};im.onerror=function(){ok(null);};im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);});
  }
  var NOHEAD=/[，。、；：！？”’）》〉」』…·]/,NOTAIL=/[（“‘《〈「『]$/;
  function wrap(ctx,text,maxW){
    var lines=[],line='';
    for(var i=0;i<text.length;i++){
      var ch=text[i];if(ch==='\n'){lines.push(line);line='';continue;}
      var t=line+ch;
      if(line&&ctx.measureText(t).width>maxW){
        if(NOHEAD.test(ch)){lines.push(t);line='';}
        else{var carry='';while(NOTAIL.test(line)&&line.length>1){carry=line.slice(-1)+carry;line=line.slice(0,-1);}lines.push(line);line=carry+ch;}   // 开括号、前引号不留在行尾
      }
      else line=t;
    }
    if(line)lines.push(line);return lines;
  }
  function balance(ctx,text,ls,maxW){   // 标题：让各行长短均匀，避免最后一行只剩一两个字
    if(ls.length<2||/\n/.test(text))return ls;var w=ctx.measureText(text).width/ls.length;
    for(var k=0;k<12;k++){var t=wrap(ctx,text,Math.min(maxW,w+k*ctx.measureText('字').width*0.5));if(t.length===ls.length)return t;}return ls;
  }
  function cut(lines,n,ctx,maxW){var c=lines.slice(0,n),t=c[n-1].replace(/[，。、；：！？]?$/,'').slice(0,-1);while(ctx&&t.length>1&&ctx.measureText(t+'……').width>maxW)t=t.slice(0,-1);c[n-1]=t+'……';return c;}
  function fit(ctx,text,font,size,min,maxW,maxLines,bal){   // 字太多就缩小字号；再放不下就截断加省略号
    for(var s=size;s>=min;s-=2){ctx.font=font(s);var ls=wrap(ctx,text,maxW);if(ls.length<=maxLines)return {s:s,lines:bal?balance(ctx,text,ls,maxW):ls};}
    ctx.font=font(min);return {s:min,lines:cut(wrap(ctx,text,maxW),maxLines,ctx,maxW)};
  }
  function rrect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function block(ctx,lines,size,lh,x,y,align,color,font){ctx.textAlign=align;ctx.fillStyle=color;ctx.font=font;lines.forEach(function(l,i){ctx.fillText(l,x,y+i*size*lh);});return y+lines.length*size*lh;}
  // 每个栏目一种主色：学课、圣经、问题彩蛋用金和酒红；健康用绿
  var PAL={lesson:{a:'#7A2233',g:'#B98E35',name:'安息日学 · 学课'},bible:{a:'#7A2233',g:'#B98E35',name:'圣经 · 和合本'},
    qa:{a:'#7A2233',g:'#B98E35',name:'问题彩蛋 · 研经问答'},health:{a:'#1E7A5F',g:'#3E9C7C',name:'健康栏目'}};
  function frame(ctx,H,eyebrow,p){
    p=p||PAL.lesson;
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#FCF7EB');g.addColorStop(1,'#F2E3C3');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    var gl=ctx.createRadialGradient(W/2,180,20,W/2,180,620);gl.addColorStop(0,'rgba(255,236,170,.55)');gl.addColorStop(1,'rgba(255,236,170,0)');ctx.fillStyle=gl;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='#C9A55A';ctx.lineWidth=3;rrect(ctx,44,44,W-88,H-88,30);ctx.stroke();
    ctx.strokeStyle='rgba(201,165,90,.45)';ctx.lineWidth=1.5;rrect(ctx,58,58,W-116,H-116,24);ctx.stroke();
    ctx.fillStyle=p.g;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.font='600 30px '+SANS;ctx.fillText('✦  '+eyebrow+'  ✦',W/2,150);
  }
  function footer(ctx,y,qr,line1,line2,p){
    p=p||PAL.lesson;
    ctx.strokeStyle='rgba(122,34,51,.22)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(PAD,y);ctx.lineTo(W-PAD,y);ctx.stroke();
    var q=200,qx=PAD,qy=y+44;ctx.fillStyle='#fff';rrect(ctx,qx-10,qy-10,q+20,q+20,16);ctx.fill();
    if(qr)ctx.drawImage(qr,qx,qy,q,q);
    ctx.textAlign='left';ctx.fillStyle=p.a;ctx.font='700 38px '+SANS;ctx.fillText(line1,qx+q+50,qy+60);
    ctx.fillStyle='#5A4A36';ctx.font='400 28px '+SANS;ctx.fillText(line2,qx+q+50,qy+112);
    ctx.fillStyle='#9A8A70';ctx.font='400 24px '+SANS;ctx.fillText('整理制作 · Ethan（HangZhou_XG）',qx+q+50,qy+170);
  }

  /* ---- 原来的三种图（1080×1440） ---- */
  function drawVerse(ctx,c){
    frame(ctx,1440,'重大的启示预言 · 经文');
    ctx.fillStyle='rgba(185,142,53,.3)';ctx.font='900 200px '+SERIF;ctx.textAlign='left';ctx.fillText('“',PAD-36,350);
    var txt=clean(c.text).replace(/\n/g,'').replace(/^“|”$/g,''),lh=1.7,f=null;
    for(var s=66;s>=34;s-=2){ctx.font='600 '+s+'px '+SERIF;var ls=wrap(ctx,txt,W-2*PAD);if(ls.length*s*lh<=620){f={s:s,lines:ls};break;}}   // 经文区：360–980，下面留给出处
    if(!f)f=fit(ctx,txt,function(s){return '600 '+s+'px '+SERIF;},34,34,W-2*PAD,Math.floor(620/(34*lh)));
    var h=f.lines.length*f.s*lh,top=360+f.s+Math.max(0,(620-h)/2);
    var end=block(ctx,f.lines,f.s,lh,PAD,top,'left','#2B2118','600 '+f.s+'px '+SERIF);
    ctx.textAlign='right';ctx.fillStyle='#7A2233';ctx.font='600 36px '+SANS;ctx.fillText('—— '+c.ref,W-PAD,Math.min(end-f.s*lh+f.s+70,1070));
    return 1120;
  }
  function drawArticle(ctx,c){
    frame(ctx,1440,'问题彩蛋 · 研经问答');
    var t=fit(ctx,c.title.split('\n').map(clean).filter(Boolean).join('\n'),function(s){return '900 '+s+'px '+SERIF;},84,56,W-2*PAD,3,true);
    var y=block(ctx,t.lines,t.s,1.35,W/2,300,'center','#2B2118','900 '+t.s+'px '+SERIF);
    if(c.sub){ctx.font='500 32px '+SANS;var sl=wrap(ctx,clean(c.sub),W-2*PAD).slice(0,2);y=block(ctx,sl,32,1.6,W/2,y+30,'center','#7A2233','500 32px '+SANS);}
    ctx.strokeStyle='#C9A55A';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(W/2-60,y+30);ctx.lineTo(W/2+60,y+30);ctx.stroke();
    var b=fit(ctx,clean(c.text).replace(/\n/g,''),function(s){return '400 '+s+'px '+SERIF;},42,34,W-2*PAD,Math.max(4,Math.floor((1060-(y+90))/(42*1.75))));
    block(ctx,b.lines,b.s,1.75,PAD,y+100,'left','#3A2E22','400 '+b.s+'px '+SERIF);
    return 1120;
  }
  function drawAnswer(ctx,c){
    frame(ctx,1440,'提问区 · 管理员回答');
    ctx.textAlign='left';ctx.fillStyle='#7A2233';ctx.font='900 44px '+SERIF;ctx.fillText('问',PAD,290);
    var q=fit(ctx,clean(c.q),function(s){return '700 '+s+'px '+SERIF;},50,38,W-2*PAD-80,5);
    var y=block(ctx,q.lines,q.s,1.6,PAD+80,290,'left','#2B2118','700 '+q.s+'px '+SERIF);
    y=Math.max(y+40,420);ctx.fillStyle='#B98E35';ctx.font='900 44px '+SERIF;ctx.fillText('答',PAD,y+20);
    var a=fit(ctx,clean(c.a),function(s){return '400 '+s+'px '+SERIF;},42,32,W-2*PAD-80,Math.max(4,Math.floor((1070-y)/(42*1.7))));
    block(ctx,a.lines,a.s,1.7,PAD+80,y+20,'left','#3A2E22','400 '+a.s+'px '+SERIF);
    return 1120;
  }

  /* ---- 选中的一段文字（2026-10-30 用户要的）：按字数自动排版 ----
     很短（一句话）：大字居中，像一句金句；中等：大字靠左；长：字号逐步变小、图片变高；太长截断加省略号。 */
  function quoteLayout(ctx,txt){
    var n=txt.replace(/\s/g,'').length,maxW=W-2*PAD;
    var plan=n<=26?{s:76,min:64,lh:1.55,al:'center',w:'700'}:n<=70?{s:60,min:50,lh:1.62,al:'left',w:'600'}:n<=160?{s:48,min:42,lh:1.7,al:'left',w:'500'}:{s:42,min:34,lh:1.75,al:'left',w:'400'};
    var maxH=1920-220-40-330-40-120-150;   // 图最高 1920：上面题头和引号、下面出处和二维码
    for(var s=plan.s;s>=plan.min-8;s-=2){ctx.font=plan.w+' '+s+'px '+SERIF;var ls=wrap(ctx,txt,maxW);
      if(plan.al==='center')ls=balance(ctx,txt,ls,maxW);
      if(ls.length*s*plan.lh<=maxH)return {s:s,lines:ls,lh:plan.lh,al:plan.al,w:plan.w};}
    var s2=plan.min-8;ctx.font=plan.w+' '+s2+'px '+SERIF;
    return {s:s2,lines:cut(wrap(ctx,txt,maxW),Math.floor(maxH/(s2*plan.lh)),ctx,maxW),lh:plan.lh,al:plan.al,w:plan.w};
  }
  // 内容块从上到下：引号（120）、正文、分隔线和出处；整块在题头和二维码之间上下居中
  function quoteBlock(ctx,c,L){
    var sl=[];if(c.src){ctx.font='600 32px '+SANS;sl=wrap(ctx,'—— '+clean(c.src).replace(/\n/g,' '),W-2*PAD).slice(0,2);}
    var body=L.lines.length*L.s*L.lh;return {sl:sl,body:body,h:120+body+(sl.length?40+50+(sl.length-1)*48+16:20)};
  }
  function drawQuote(ctx,c,H,L,B){
    var p=PAL[c.col]||PAL.lesson,cx=L.al==='center'?W/2:PAD;
    frame(ctx,H,'重大的启示预言 · '+p.name,p);
    var top0=220,avail=H-330-40-top0,y0=top0+Math.max(0,(avail-B.h)/2);
    ctx.fillStyle=p.g;ctx.globalAlpha=.28;ctx.font='900 200px '+SERIF;ctx.textAlign=L.al==='center'?'center':'left';ctx.fillText('“',L.al==='center'?W/2:PAD-24,y0+150);ctx.globalAlpha=1;
    var end=block(ctx,L.lines,L.s,L.lh,cx,y0+120+L.s*0.95,L.al,'#2B2118',L.w+' '+L.s+'px '+SERIF);
    var ty=y0+120+B.body;
    if(B.sl.length){
      ctx.strokeStyle=p.g;ctx.lineWidth=3;ctx.beginPath();
      if(L.al==='center'){ctx.moveTo(W/2-50,ty+40);ctx.lineTo(W/2+50,ty+40);}else{ctx.moveTo(PAD,ty+40);ctx.lineTo(PAD+90,ty+40);}ctx.stroke();
      block(ctx,B.sl,32,1.5,cx,ty+40+60,L.al,p.a,'600 32px '+SANS);
    }
    return H-330;
  }

  /* ---- 栏目海报（2026-10-30 用户要的，健康和问题彩蛋）：1080×1920，适合手机全屏看 ----
     上：黎明的天空和栏目名；中：最新 7 篇（编号 + 题目，放得下就加一行副题）；下：二维码。 */
  var COLS={health:{name:'健康',k:'HEALTH · 健康栏目',tag:['常见健康问题，一篇讲透','原理讲清楚 · 研究都核对过 · 落到每天能做的事'],a:'#1E7A5F',g:'#3E9C7C',soft:'rgba(62,156,124,.12)',
      qr1:'长按识别二维码',qr2:'打开健康栏目，读全部文章'},
    qa:{name:'问题彩蛋',k:'Q & A · 研经问答',tag:['信徒和慕道朋友常问的问题','以经解经 · 资料详实 · 各方说法客观摆出来'],a:'#7A2233',g:'#B98E35',soft:'rgba(185,142,53,.14)',
      qr1:'长按识别二维码',qr2:'打开问题彩蛋，读全部文章'}};
  function stars(ctx,n,h,seed){var s=seed||7;function r(){s=(s*9301+49297)%233280;return s/233280;}
    for(var i=0;i<n;i++){var x=r()*W,y=r()*h*.72,a=.25+r()*.6,z=r()<.12?3:1.6;ctx.fillStyle='rgba(255,246,220,'+a.toFixed(2)+')';ctx.fillRect(x,y,z,z);}}
  // 两行的标题：尽量在“：”“，”“？”后面换行（不在词中间断开）
  function punctSplit(ctx,t,ls,maxW){if(ls.length!==2||/……$/.test(ls[1]))return ls;var best=null;
    for(var i=1;i<t.length-1;i++){if(!/[：，？！；]/.test(t[i]))continue;var a=t.slice(0,i+1),b=t.slice(i+1);if(ctx.measureText(a).width<=maxW&&ctx.measureText(b).width<=maxW)best=[a,b];}
    return best||ls;}
  function drawColumn(ctx,c){
    var C=COLS[c.col]||COLS.qa,H=1920,HB=600;
    // 天空
    var g=ctx.createLinearGradient(0,0,0,HB);g.addColorStop(0,'#111A2E');g.addColorStop(.55,'#2B3354');g.addColorStop(.86,'#8C6A55');g.addColorStop(1,'#E8BE7C');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,HB);stars(ctx,90,HB,c.col==='health'?11:5);
    var gl=ctx.createRadialGradient(W/2,HB+40,10,W/2,HB+40,560);gl.addColorStop(0,'rgba(255,226,160,.85)');gl.addColorStop(.4,'rgba(255,214,140,.25)');gl.addColorStop(1,'rgba(255,214,140,0)');ctx.fillStyle=gl;ctx.fillRect(0,0,W,HB);
    ctx.textAlign='center';ctx.fillStyle='#E6C98B';ctx.font='700 28px '+SANS;ctx.fillText('重大的启示预言 · 安息日学研读',W/2,120);
    ctx.fillStyle='rgba(230,201,139,.75)';ctx.font='600 24px '+SANS;ctx.fillText(C.k,W/2,166);
    ctx.fillStyle='#FFF8E8';ctx.font='900 '+(C.name.length>2?132:168)+'px '+SERIF;ctx.fillText(C.name,W/2,350);
    ctx.fillStyle='#FFF1D6';ctx.font='700 40px '+SERIF;ctx.fillText(C.tag[0],W/2,440);
    ctx.fillStyle='rgba(255,241,214,.85)';ctx.font='400 28px '+SANS;ctx.fillText(C.tag[1],W/2,494);
    // 纸
    var pg=ctx.createLinearGradient(0,HB,0,H);pg.addColorStop(0,'#FCF7EB');pg.addColorStop(1,'#F3E6CA');ctx.fillStyle=pg;ctx.fillRect(0,HB,W,H-HB);
    ctx.fillStyle='rgba(255,236,190,.9)';ctx.fillRect(0,HB,W,3);
    // 最新几篇
    var y0=HB+90,x0=88,xr=W-88;
    ctx.textAlign='left';ctx.fillStyle=C.a;ctx.font='800 40px '+SERIF;ctx.fillText('最新上架',x0,y0);
    ctx.textAlign='right';ctx.fillStyle='#8A7A60';ctx.font='500 28px '+SANS;ctx.fillText('共 '+c.total+' 篇 · 持续更新',xr,y0);
    var items=(c.items||[]).slice(0,7),top=y0+36,bottom=H-330-30,avail=bottom-top,n=items.length||1;
    var rowH=avail/n,tx=x0+104,tw=xr-tx;
    items.forEach(function(it,i){
      var ry=top+i*rowH;
      if(i){ctx.strokeStyle='rgba(122,90,40,.16)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(tx,ry);ctx.lineTo(xr,ry);ctx.stroke();}
      var tf=fit(ctx,clean(it.q),function(s){return '700 '+s+'px '+SERIF;},40,34,tw,2),lh=1.32;tf.lines=punctSplit(ctx,clean(it.q),tf.lines,tw);
      var th=tf.lines.length*tf.s*lh,showSub=it.sub&&tf.lines.length===1&&rowH>=th+52;
      var bodyH=th+(showSub?44:0),by=ry+(rowH-bodyH)/2;
      // 编号
      var cy=ry+rowH/2;ctx.fillStyle=C.soft;rrect(ctx,x0,cy-38,80,76,18);ctx.fill();
      ctx.textAlign='center';ctx.fillStyle=C.a;ctx.font='800 38px '+SERIF;ctx.fillText(String(it.no).length<2?'0'+it.no:String(it.no),x0+40,cy+13);
      if(i===0){ctx.fillStyle=C.g;rrect(ctx,x0+44,cy-50,52,28,14);ctx.fill();ctx.fillStyle='#fff';ctx.font='700 18px '+SANS;ctx.fillText('最新',x0+70,cy-30);}
      block(ctx,tf.lines,tf.s,lh,tx,by+tf.s*.95,'left','#2B2118','700 '+tf.s+'px '+SERIF);
      if(showSub){ctx.font='400 26px '+SANS;var sl=fit(ctx,clean(it.sub),function(s){return '400 '+s+'px '+SANS;},26,24,tw,1);block(ctx,sl.lines,sl.s,1.4,tx,by+th+34,'left','#7A6A52','400 '+sl.s+'px '+SANS);}
    });
    return H-330;
  }

  function make(card){
    open(card);
    var fonts=document.fonts&&document.fonts.load?Promise.all([document.fonts.load('600 48px LessonSerif'),document.fonts.load('900 48px LessonSerif')]).catch(function(){}):Promise.resolve();
    Promise.all([fonts,qrImg(card.qr)]).then(function(r){
      var H=1440,L=null,ctx=cv.getContext('2d');
      if(card.kind==='column')H=1920;
      var B=null;
      if(card.kind==='quote'){cv.width=W;cv.height=10;L=quoteLayout(ctx,clean(card.text));B=quoteBlock(ctx,card,L);
        H=Math.round(Math.min(1920,Math.max(1350,220+B.h+40+330+40)));}
      cv.width=W;cv.height=H;ctx=cv.getContext('2d');
      var fy=({verse:drawVerse,article:drawArticle,answer:drawAnswer,quote:function(x,c){return drawQuote(x,c,H,L,B);},column:drawColumn})[card.kind](ctx,card);
      var p=card.kind==='column'?COLS[card.col]||COLS.qa:PAL[card.col]||PAL.lesson;
      footer(ctx,fy,r[1],card.qr1||(card.kind==='column'?p.qr1:'长按识别二维码'),card.qrText||(card.kind==='column'?p.qr2:'阅读本季安息日学研读'),p);
      var url=cv.toDataURL('image/jpeg',0.92),img=SH.querySelector('img');
      img.src=url;img.hidden=false;SH.querySelector('.q4c-wait').hidden=true;
      var dl=SH.querySelector('.q4c-dl');dl.href=url;dl.hidden=mobile;
    }).catch(function(){SH.querySelector('.q4c-wait').textContent='图片没有生成成功，请再试一次。';});
  }
  window.Q4Card=make;
})();


(function(){
  var K='q4:tdone',SEEN='q4:tdone-seen',IDLE=180000;
  function load(){try{var o=JSON.parse(localStorage.getItem(K)||'{}');return o&&typeof o==='object'?o:{};}catch(e){return {};}}
  function save(o){try{localStorage.setItem(K,JSON.stringify(o));}catch(e){}}
  function count(col){var o=load(),n=0;Object.keys(o).forEach(function(k){if(o[k]&&o[k].d&&(o[k].c||'qa')===col)n++;});return n;}
  function md(t){var d=new Date(t);return (d.getMonth()+1)+'月'+d.getDate()+'日';}
  function keyOfHref(h){if(!h)return '';var m=/^#(qa\d+)$/.exec(h);if(m)return m[1];m=/([\w-]+)\.html(?:[?#].*)?$/.exec(h);return m?m[1]:'';}
  var last=Date.now();
  ['scroll','pointerdown','touchstart','keydown','wheel','mousemove'].forEach(function(e){addEventListener(e,function(){last=Date.now();},{passive:true,capture:true});});
  function listening(){var a=document.querySelectorAll('audio');for(var i=0;i<a.length;i++)if(!a[i].paused)return true;return false;}
  var cards=[];
  function init(el){
    if(el.q4done)return;el.q4done=1;
    var key=el.getAttribute('data-key')||(location.pathname.split('/').pop()||'index').replace(/\.html?$/,'');
    var col=el.getAttribute('data-col')||document.documentElement.getAttribute('data-col')||'qa';if(col!=='health')col='qa';
    var mins=+el.getAttribute('data-mins');
    if(!mins){var mt=document.querySelector('.hero .meta'),mm=mt&&/细读约\s*(\d+)\s*分钟/.exec(mt.textContent);mins=mm?+mm[1]:(+(document.body.getAttribute('data-mins'))||10);}
    var need=Math.max(60,Math.round(mins*60/2)),r=load()[key]||{},secs=r.s||0,dirty=0,lastTxt='';
    var lesson=el.closest('.lesson');
    var h=el.querySelector('[data-rdh]'),m=el.querySelector('[data-rdm]'),bt=el.querySelector('[data-rdbt]'),btn=el.querySelector('[data-rdbtn]');
    function flush(){if(!dirty)return;dirty=0;var o=load(),x=o[key]||{};x.s=Math.max(x.s||0,secs);x.m=mins;o[key]=x;save(o);}
    function ui(force){
      var x=load()[key]||{},st=x.d?'done':(secs>=need?'ready':'lock'),txt;
      if(st==='done'){txt='d';
        if(lastTxt!==txt||force){h.textContent='已读完 · '+md(x.d);m.textContent='这是你读完的第 '+count(x.c||col)+' 篇'+(col==='health'?'健康文章':'问题彩蛋')+'。愿所读的成为你生命里的亮光。';bt.textContent='✓ 已打卡';btn.disabled=true;}}
      else if(st==='ready'){txt='r'+Math.floor(secs/60);
        if(lastTxt!==txt||force){h.textContent='读到这里，辛苦了';m.textContent='已经认真读了 '+Math.max(1,Math.floor(secs/60))+' 分钟，可以打卡了';bt.textContent='我读完了';btn.disabled=false;}}
      else{var left=Math.max(1,Math.ceil((need-secs)/60));txt='l'+left;
        if(lastTxt!==txt||force){h.textContent='读到这里，辛苦了';m.textContent='这一篇预估 '+mins+' 分钟，读满一半就能打卡。已读 '+Math.floor(secs/60)+' 分钟，再读约 '+left+' 分钟';bt.textContent='再读约 '+left+' 分钟';btn.disabled=true;}}
      if(lastTxt!==txt||force){el.classList.toggle('lock',st==='lock');el.classList.toggle('ready',st==='ready');el.classList.toggle('done',st==='done');
        el.style.setProperty('--off',String(100-Math.min(100,Math.round(secs/need*100))));lastTxt=txt;}
      return st;
    }
    function active(){if(document.visibilityState!=='visible')return false;if(lesson&&!lesson.classList.contains('show'))return false;return listening()||Date.now()-last<IDLE;}
    setInterval(function(){if(!active())return;var x=load()[key];if(x&&x.d)return;secs++;dirty++;if(dirty>=10)flush();if(secs===need||secs%60===0)ui();},1000);
    addEventListener('pagehide',flush);document.addEventListener('visibilitychange',function(){if(document.hidden)flush();});
    btn.addEventListener('click',function(){if(ui()!=='ready')return;var o=load(),x=o[key]||{};x.s=Math.max(x.s||0,secs);x.d=Date.now();x.c=col;x.m=mins;o[key]=x;save(o);
      el.classList.add('stamp');ui(true);try{window.q4lamb&&q4lamb.joy&&q4lamb.joy();}catch(e){}
      try{if(window.parent!==window)parent.postMessage({q4:'tdone',k:key},location.origin);}catch(e){}
      setTimeout(function(){el.classList.remove('stamp');},1800);paint();});
    cards.push(ui);ui(true);
  }
  function paint(){
    var o=load(),seen=[];try{seen=JSON.parse(localStorage.getItem(SEEN)||'[]')||[];}catch(e){}var ns=seen.slice();
    [].forEach.call(document.querySelectorAll('#qa .qcard,#health .qcard'),function(a){
      var k=keyOfHref(a.getAttribute('href')),x=o[k],on=!!(x&&x.d);a.classList.toggle('qdone',on);
      var s=a.querySelector('.qdn-seal'),t=a.querySelector('.qdn-tag');
      if(on){if(!s){s=document.createElement('span');s.className='qdn-seal';s.innerHTML=MS;var q=a.querySelector('.qno');if(q)q.appendChild(s);}
        if(!t){t=document.createElement('i');t.className='qdn-tag';var qm=a.querySelector('.qm');if(qm)qm.insertBefore(t,qm.firstChild);}
        t.textContent='✓ 已读完 · '+md(x.d);
        if(ns.indexOf(k)<0){a.classList.add('qfresh');ns.push(k);}}
      else{if(s)s.remove();if(t)t.remove();a.classList.remove('qfresh');}
    });
    if(ns.length!==seen.length)try{localStorage.setItem(SEEN,JSON.stringify(ns));}catch(e){}
    [].forEach.call(document.querySelectorAll('[data-donebar]'),function(b){
      var col=b.getAttribute('data-donebar'),tot=+b.getAttribute('data-total')||1,n=0;
      [].forEach.call(document.querySelectorAll('#'+(col==='health'?'health':'qa')+' .qshelves .qcard'),function(a){var x=o[keyOfHref(a.getAttribute('href'))];if(x&&x.d)n++;});
      b.querySelector('[data-dbn]').textContent=n;b.classList.toggle('zero',!n);
      b.querySelector('.qdb-bar i').style.setProperty('--p',String(Math.min(1,n/tot)));
      var w=col==='health'?'篇健康文章':'篇问题彩蛋';
      b.querySelector('[data-dbm]').textContent=!n?'读完一篇，在文末点“我读完了”打卡':n>=tot?'全部读完了！感谢你一路读下来':n<3?'好的开始，继续读下去':n<10?'已经读完 '+n+' '+w+'，一步一步来':'了不起，已经读完 '+n+' '+w;
    });
    cards.forEach(function(f){f(true);});
  }
  var MS='<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M69.60,40.00L68.80,41.42L66.87,42.65L64.89,43.69L63.93,44.76L64.41,46.11L65.84,47.84L67.15,49.72L67.35,51.33L66.07,52.33L63.81,52.73L61.58,52.94L60.29,53.56L60.21,54.99L60.87,57.13L61.37,59.37L60.93,60.93L59.37,61.37L57.13,60.87L54.99,60.21L53.56,60.29L52.94,61.58L52.73,63.81L52.33,66.07L51.33,67.35L49.72,67.15L47.84,65.84L46.11,64.41L44.76,63.93L43.69,64.89L42.65,66.87L41.42,68.80L40.00,69.60L38.58,68.80L37.35,66.87L36.31,64.89L35.24,63.93L33.89,64.41L32.16,65.84L30.28,67.15L28.67,67.35L27.67,66.07L27.27,63.81L27.06,61.58L26.44,60.29L25.01,60.21L22.87,60.87L20.63,61.37L19.07,60.93L18.63,59.37L19.13,57.13L19.79,54.99L19.71,53.56L18.42,52.94L16.19,52.73L13.93,52.33L12.65,51.33L12.85,49.72L14.16,47.84L15.59,46.11L16.07,44.76L15.11,43.69L13.13,42.65L11.20,41.42L10.40,40.00L11.20,38.58L13.13,37.35L15.11,36.31L16.07,35.24L15.59,33.89L14.16,32.16L12.85,30.28L12.65,28.67L13.93,27.67L16.19,27.27L18.42,27.06L19.71,26.44L19.79,25.01L19.13,22.87L18.63,20.63L19.07,19.07L20.63,18.63L22.87,19.13L25.01,19.79L26.44,19.71L27.06,18.42L27.27,16.19L27.67,13.93L28.67,12.65L30.28,12.85L32.16,14.16L33.89,15.59L35.24,16.07L36.31,15.11L37.35,13.13L38.58,11.20L40.00,10.40L41.42,11.20L42.65,13.13L43.69,15.11L44.76,16.07L46.11,15.59L47.84,14.16L49.72,12.85L51.33,12.65L52.33,13.93L52.73,16.19L52.94,18.42L53.56,19.71L54.99,19.79L57.13,19.13L59.37,18.63L60.93,19.07L61.37,20.63L60.87,22.87L60.21,25.01L60.29,26.44L61.58,27.06L63.81,27.27L66.07,27.67L67.35,28.67L67.15,30.28L65.84,32.16L64.41,33.89L63.93,35.24L64.89,36.31L66.87,37.35L68.80,38.58Z"/><path class="ck" d="M29 41l8 8 15-17"/></svg>';
  function boot(){[].forEach.call(document.querySelectorAll('[data-rdone]'),init);paint();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
  addEventListener('storage',function(e){if(!e.key||e.key===K)paint();});
  addEventListener('hashchange',function(){setTimeout(boot,60);});
  addEventListener('message',function(e){if(e.origin===location.origin&&e.data&&e.data.q4==='tdone')paint();});
  window.Q4Done={load:load,save:save,paint:paint,keyOfHref:keyOfHref};
})();

/* 安卓、浏览器能力：安卓上关掉毛玻璃等很费电的效果；能“跳过屏幕外内容”又能稳住滚动位置的浏览器（安卓、电脑 Chrome）才用 content-visibility */
(function(){
  var de=document.documentElement;if(/Android/i.test(navigator.userAgent||''))de.classList.add('android');
  try{if(CSS.supports('content-visibility','auto')&&CSS.supports('overflow-anchor','auto'))de.classList.add('cvok');}catch(e){}
  // 这几条 :has(:target) 规则只在没有脚本时用；留着会让每次换页都把整页样式重算一遍（安卓上明显卡）
  try{for(var i=0;i<document.styleSheets.length;i++){var sh=document.styleSheets[i],rs=sh.cssRules;for(var j=rs.length-1;j>=0;j--){var st=rs[j].selectorText;if(st&&st.indexOf(':has(')>=0&&st.indexOf('html:not(.js)')>=0)sh.deleteRule(j);}}}catch(e){}
})();
/* 先让浏览器把这一帧画出来（按钮变色、指示条开始动），再做换页这种重活 */
function q4afterPaint(f){if(window.requestAnimationFrame)requestAnimationFrame(function(){setTimeout(f,0);});else setTimeout(f,0);}
/* 金色指示条：从一个按钮“跃动平移”到另一个——先拉长、滑过去、略冲过头再回弹 */
function q4slide(ind,x,anim){
  var x0=ind._x;ind._x=x;ind.style.transform='translateX('+x+'px)';
  if(!anim||x0==null||Math.abs(x-x0)<2||!ind.animate||q4slide.reduced)return;
  var d=x-x0,w=ind.offsetWidth||18,k=Math.min(5,1+Math.abs(d)*0.5/w),s=d>0?1:-1;
  try{ind.animate([{transform:'translateX('+x0+'px) scaleX(1)'},{transform:'translateX('+(x0+d*0.5)+'px) scaleX('+k.toFixed(2)+')',offset:.42},
    {transform:'translateX('+(x+s*4)+'px) scaleX(.82)',offset:.8},{transform:'translateX('+x+'px) scaleX(1)'}],{duration:540,easing:'cubic-bezier(.3,.7,.25,1)'});}catch(e){}
}
q4slide.reduced=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
function q4pop(el){if(!el||!el.animate||q4slide.reduced)return;try{el.animate([{transform:'scale(.84)'},{transform:'scale(1.2)',offset:.5},{transform:'scale(1)'}],{duration:420,easing:'cubic-bezier(.3,.7,.3,1)'});}catch(e){}}
/* 线条图标（和网站其他图标一个风格，代替彩色表情符号） */
var Q4I=(function(){
  function g(d,f){return '<svg class="ic'+(f?' fi':'')+'" viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';}
  return {
    pin:g('<path d="M9 4h6l-1 5 3 3v1.5H7V12l3-3z"/><path d="M12 13.5V20"/>'),
    hand:g('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><path d="M12 16.6v.2"/>'),
    image:g('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>'),
    chat:g('<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/>'),
    up:g('<path d="M7.5 11v9H5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zm0 0 3.5-7c1.4 0 2.3 1 2 2.4L12.5 10H18a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 17 20H7.5"/>'),
    book:g('<path d="M12 6.5C10 5 7.5 4.5 4 4.5v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-14c-3.5 0-6 .5-8 2zm0 0v14"/>'),
    play:g('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'),
    pause:g('<path d="M8 5.5h2.6v13H8zM13.4 5.5H16v13h-2.6z" fill="currentColor" stroke="none"/>'),
    shuffle:g('<path d="M4 7h3.5c4.5 0 4.5 10 9 10H20m0 0-2.5-2.5M20 17l-2.5 2.5M4 17h3.5c1.3 0 2.2-.8 2.9-2M20 7h-3.5c-1.3 0-2.2.8-2.9 2M20 7l-2.5-2.5M20 7l-2.5 2.5"/>'),
    loop:g('<path d="M5 11V9.5A2.5 2.5 0 0 1 7.5 7H19m0 0-3-3m3 3-3 3M19 13v1.5a2.5 2.5 0 0 1-2.5 2.5H5m0 0 3 3m-3-3 3-3"/>')
  };
})();
/* 复制文字：优先用剪贴板接口，不行就退回老办法（微信等内置浏览器） */
function q4copy(t){
  function legacy(){var a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');a.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(a);a.focus();a.select();try{a.setSelectionRange(0,t.length);}catch(e){}var ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(a);return ok;}
  if(navigator.clipboard&&window.isSecureContext){return navigator.clipboard.writeText(t).then(function(){return true;},function(){return legacy();});}
  return Promise.resolve(legacy());
}
/* 存在手机里的大文件：字体和经文数据的文件名带内容哈希，下载一次就存进本机（IndexedDB），以后直接用。
   网站每更新一次，GitHub 会让所有文件的缓存都失效，读者的手机就得重新下载；存在本机的这几份不受影响，只有文件真的变了（换了名字）才重新下载。 */
var q4keep=(function(){
  var P=null;
  function db(){if(!P)P=new Promise(function(ok){try{var r=indexedDB.open('q4keep',1);r.onupgradeneeded=function(){r.result.createObjectStore('f');};
    r.onsuccess=function(){ok(r.result);};r.onerror=r.onblocked=function(){ok(null);};}catch(e){ok(null);}});return P;}
  function tx(mode,fn){return db().then(function(d){if(!d)return null;return new Promise(function(ok){
    try{var t=d.transaction('f',mode),q=fn(t.objectStore('f'));t.oncomplete=function(){ok(q?q.result:null);};t.onerror=t.onabort=function(){ok(null);};}catch(e){ok(null);}});});}
  function has(url){return tx('readonly',function(s){return s.count(url);}).then(function(n){return n>0;});}
  function get(url,kind){   // kind：'buf' 二进制（字体）或 'text' 文字（经文数据）
    return tx('readonly',function(s){return s.get(url);}).then(function(v){
      if(v!=null)return v;
      return fetch(url).then(function(r){if(!r.ok)throw 0;return kind==='text'?r.text():r.arrayBuffer();}).then(function(v){tx('readwrite',function(s){return s.put(v,url);});return v;});
    });
  }
  function prune(keep){   // 网站换了新字体或新经文数据以后，删掉旧的
    tx('readwrite',function(s){if(!s.getAllKeys)return null;var q=s.getAllKeys();q.onsuccess=function(){(q.result||[]).forEach(function(k){if(keep.indexOf(k)<0)s.delete(k);});};return q;});
  }
  function del(url){tx('readwrite',function(s){return s.delete(url);});}
  return {get:get,has:has,prune:prune,del:del};
})();
(function(){
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);return true;}catch(e){return false;}}
  var CUR_PRE='q271l',LID_RE=/^(?:q\d{3})?l\d+$/;
  function bindInputs(root){
    (root||document).querySelectorAll('.acts input[data-k]').forEach(function(el){
      if(el._q4b)return;el._q4b=1;
      if(get(el.dataset.k)==='1')el.checked=true;
      el.addEventListener('change',function(){set(el.dataset.k,el.checked?'1':'0');});
    });
    (root||document).querySelectorAll('.my textarea[data-k]').forEach(function(el){
      if(el._q4b)return;el._q4b=1;
      var v=get(el.dataset.k); if(v){el.value=v;var d=el.closest('details');if(d)d.open=true;}
      var note=el.parentNode.querySelector('.saved'),t;
      el.addEventListener('input',function(){clearTimeout(t);t=setTimeout(function(){if(note)note.textContent=set(el.dataset.k,el.value)?'已保存在本机':'此浏览器无法保存';},400);});
    });
  }
  bindInputs(document);

  /* ---------- 按设备日期：本周学课 / 今日 / 安息日课堂（2027年第1季：2026-12-26 起） ---------- */
  var KEYS=['sab','sun','mon','tue','wed','thu','fri'],DN=['安息日','星期日','星期一','星期二','星期三','星期四','星期五'],NL=13;
  var START=new Date(2026,11,26,12),now=new Date(),fake=/[?&]today=(\d{4})-(\d{1,2})-(\d{1,2})/.exec(location.search);
  if(fake)now=new Date(+fake[1],+fake[2]-1,+fake[3],12);
  var today=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12),diff=Math.round((today-START)/864e5);
  // 第N课的学习周：从学课目录上的起始日（安息日下午）一直到下一个安息日（安息日学课堂那一天）
  var NO=(diff>=0&&diff<=7*NL)?(diff===0?1:Math.floor((diff-1)/7)+1):0,dd=NO?diff-7*(NO-1):-1;
  var D={no:NO,pre:CUR_PRE,before:diff<0,after:diff>7*NL,sabbath:dd===7,next:(dd===7&&NO<NL)?NO+1:0,m:today.getMonth()+1,d:today.getDate()};
  D.key=NO?(dd===7?'sum':KEYS[dd]):null; D.dn=['星期日','星期一','星期二','星期三','星期四','星期五','安息日'][today.getDay()];
  window.Q4Today=D;
  if(D.no&&document.getElementById(CUR_PRE+D.no)){
    var pre=CUR_PRE+D.no+'-';
    document.querySelectorAll('a[href="#'+pre+D.key+'"],a[href="#'+pre+'yw-'+D.key+'"]').forEach(function(a){if(a.closest('.nav'))a.classList.add('today');});
    [pre+D.key,pre+'yw-'+D.key].forEach(function(id){
      var w=document.querySelector('#'+id+' .when');
      if(w){var s=document.createElement('span');s.className='todaytag';s.textContent='✦ 今天';w.appendChild(s);}
    });
  }
  document.querySelectorAll('.tl[data-q="q271"] .card[data-no]').forEach(function(c){
    var n=+c.dataset.no;
    if(D.no&&n===D.no){c.classList.add('now');var w=c.querySelector('.wk');if(w)w.hidden=false;}
    if(D.next&&n===D.next){c.classList.add('class-today');var g=c.querySelector('.ctag');if(g)g.hidden=false;}
  });

  /* ---------- 本周研读时间（每台设备各记各的；登录账号后，欢迎页显示所有设备加起来的时间；每周六晚上 24 点（北京时间）清零） ---------- */
  var GOAL=3600;
  function ymd(x){return x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2);}
  // 每周在星期六晚上 24 点（北京时间，也就是星期日 0 点）重新计算；钥匙是那个星期日的日期
  function wkKey(){var x=new Date(Date.now()+8*3600e3);x.setUTCDate(x.getUTCDate()-x.getUTCDay());return 'time:'+x.toISOString().slice(0,10);}
  var WK=wkKey();
  (function(){   // 以前每周从星期六 0 点算起（钥匙是星期六的日期）：把这一周前后两个星期六的旧记录并进来，每台设备只并一次
    if(get('wkmig')==='2')return;
    var add=0;[-1,6].forEach(function(n){
      var d=new Date(WK.slice(5)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);var k='time:'+d.toISOString().slice(0,10);
      var v=+(get(k)||0);if(v){add+=v;try{localStorage.removeItem('q4:'+k);}catch(e){}}
    });
    if(add)set(WK,Math.round(((+(get(WK)||0))+add)*10)/10);
    set('wkmig','2');
  })();
  (function(){   // 总使用时长（这台设备）：第一次运行时，把以前每周记下的时间加起来作为起点
    if(get('ttmig')==='1')return;var n=0;
    try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^q4:time:\d{4}-\d\d-\d\d$/.test(k))n+=+(localStorage.getItem(k)||0);}}catch(e){}
    set('tall',String(Math.round(n*10)/10));set('ttmig','1');
  })();
  var secs=+(get(WK)||0),last=Date.now(),act=Date.now();
  function goals(){try{return JSON.parse(get('goals')||'[]');}catch(e){return [];}}
  function others(){var f=window.Q4Ext&&Q4Ext.weekSecs;return f?(+f(WK)||0):0;}   // 账号里其他设备本周读的秒数
  function total(){return secs+others();}
  function tall(){return +(get('tall')||0);}
  // 本周以前累计了多少（每周第一次用到时记下来，整周不变；账号同步时一起传，别的设备就能算出总时长，又不会因此多传）
  function base(){var k='tb:'+WK.slice(5),v=get(k);if(v===null||v===''){v=String(Math.max(0,Math.round(tall()-secs)));set(k,v);}return +v;}
  function allOthers(){var f=window.Q4Ext&&Q4Ext.allSecs;return f?(+f()||0):0;}
  window.Q4Week={key:function(){return WK;},secs:function(){return secs;},total:function(){return total();},base:base,
    all:function(){return tall()+allOthers();},paint:function(){if(W&&!W.hidden)paintTime();}};
  function tick(){
    var n=Date.now(),dt=Math.min(n-last,20000);last=n;
    WK=wkKey(); secs=+(get(WK)||0);
    if(document.visibilityState==='hidden'||n-act>10*60e3)return;
    base();var before=total(); secs+=dt/1000; set(WK,Math.round(secs*10)/10);set('tall',String(Math.round((tall()+dt/1000)*10)/10));
    if(before<GOAL&&total()>=GOAL){
      var g=goals(); if(g.indexOf(WK)<0){g.push(WK);set('goals',JSON.stringify(g));}
      var t=document.getElementById('wtoast'); if(t){t.hidden=false;setTimeout(function(){t.hidden=true;},7000);}
    }
  }
  ['scroll','wheel','pointerdown','pointermove','keydown','touchstart','input'].forEach(function(e){window.addEventListener(e,function(){act=Date.now();},{passive:true});});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'){tick();}else{last=Date.now();act=Date.now();}});
  window.addEventListener('pagehide',tick);
  setInterval(tick,15000);

  var linkFor={};
  // 日子按钮这一行滚到最右边时，去掉右边的淡出（不然“五”“总结”总是灰蒙蒙的）
  function atEnd(row){row.classList.toggle('atend',row.scrollLeft+row.clientWidth>=row.scrollWidth-2);}
  document.querySelectorAll('.navrow').forEach(function(r){r.addEventListener('scroll',function(){atEnd(r);},{passive:true});});
  function keepVisible(a){
    var row=a.parentNode; atEnd(row); if(row.scrollWidth<=row.clientWidth)return;
    var rr=row.getBoundingClientRect(),ar=a.getBoundingClientRect(),lab=row.querySelector('.k'),lw=lab?lab.getBoundingClientRect().width+10:0;
    if(ar.left<rr.left+lw){row.scrollBy({left:ar.left-rr.left-lw,behavior:'smooth'});}
    else if(ar.right>rr.right){row.scrollBy({left:ar.right-rr.right+8,behavior:'smooth'});}
  }
  // 手机上日子按钮下面的金色指示条
  function indOf(row){var i=row.querySelector('.nind');if(!i){i=document.createElement('i');i.className='nind';i.setAttribute('aria-hidden','true');row.appendChild(i);}return i;}
  function placeInd(row,anim){var a=row.querySelector('a.on'),i=indOf(row);if(!a||!a.offsetWidth){i.style.opacity='0';i._x=null;return;}i.style.opacity='';q4slide(i,a.offsetLeft+a.offsetWidth/2-(i.offsetWidth||18)/2,anim);}
  function placeAll(nav){[].forEach.call(nav.querySelectorAll('.navrow'),function(r){placeInd(r,false);});}
  function mark(a,anim){
    var nav=a.closest('.nav');if(!nav)return;var was=nav.querySelector('a.on');if(was===a)return;
    nav.querySelectorAll('a.on').forEach(function(x){x.classList.remove('on');});a.classList.add('on');
    var row=a.closest('.navrow'),part=nav.dataset.part;
    if(row&&part&&!nav.dataset.hold&&part!==row.dataset.row){nav.dataset.part=row.dataset.row;var L=nav.closest('.lesson'),lb=L&&L.querySelector('.lbar');if(lb)lb.dataset.part=row.dataset.row;placeAll(nav);}   // 新设计：一行导航只显示正在读的那一部分
    else if(row)placeInd(row,!!was&&was.closest('.navrow')===row);
    if(anim!==false)q4pop(a.querySelector('.d'));
    keepVisible(a);
  }
  var navLock=0;   // 点了日子按钮：滚动途中经过的日子不再改指示条，直接停在点的那一天
  window.Q4Nav={place:placeAll,mark:mark};
  var io=('IntersectionObserver' in window)?new IntersectionObserver(function(es){es.forEach(function(e){
    if(!e.isIntersecting||Date.now()<navLock)return; var a=linkFor[e.target.id]; if(!a)return;
    mark(a);
  });},{rootMargin:'-15% 0px -75% 0px'}):null;
  function bindNav(root){
    (root||document).querySelectorAll('.nav a[href^="#"]').forEach(function(a){
      var id=a.getAttribute('href').slice(1),t=document.getElementById(id);
      if(t&&!linkFor[id]){linkFor[id]=a;if(io)io.observe(t);}
    });
    (root||document).querySelectorAll('main .masthead').forEach(function(m){
      var lay=m.closest('.layout'),a=lay&&lay.querySelector('.navrow[data-row="yw"] a[href$="-yw-sab"]');if(!a)return;
      if(!m.id)m.id=(m.closest('.lesson')||{id:'p'}).id+'-top';
      if(!linkFor[m.id]){linkFor[m.id]=a;if(io)io.observe(m);}
    });
  }
  bindNav(document);
  window.addEventListener('q4:hydrate',function(){bindInputs(document);bindNav(document);});
  /* ---------- 原文 ⇄ 解读：远距离跳转用“翻页”，近距离平滑滚动 ---------- */
  var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,page=document.querySelector('.page');
  function flash(t){
    var f=(t.matches('section,article')&&t.querySelector('header'))||t;
    f.classList.remove('flash');void f.offsetWidth;f.classList.add('flash');
    setTimeout(function(){f.classList.remove('flash');},1900);
  }
  function turnTo(t){   // t 为空：回到本课最上面
    var top=!t,r=top?{top:-window.scrollY}:t.getBoundingClientRect(),de=document.documentElement;
    if(reduced||Math.abs(r.top)<innerHeight*1.2){if(top)window.scrollTo({top:0,behavior:reduced?'auto':'smooth'});else{t.scrollIntoView({behavior:reduced?'auto':'smooth'});flash(t);}return;}
    var box=(t&&t.closest('main'))||document.querySelector('.lesson.show main')||page,jump=function(){de.style.scrollBehavior='auto';if(top)window.scrollTo(0,0);else t.scrollIntoView();de.style.scrollBehavior='';};
    var fl=function(){if(!top)flash(t);};
    // 只让正文区过渡；顶栏、导航、侧栏不动。支持“视图过渡”的浏览器：旧画面淡出，新画面轻轻上浮淡入
    if(document.startViewTransition){try{document.startViewTransition(jump);setTimeout(fl,380);return;}catch(err){}}
    box.classList.remove('turn-in');box.classList.add('turn-out');
    setTimeout(function(){
      box.style.transition='none';box.classList.remove('turn-out');jump();void box.offsetWidth;box.style.transition='';box.classList.add('turn-in');
      setTimeout(function(){box.classList.remove('turn-in');},480);fl();
    },180);
  }
  document.addEventListener('click',function(e){
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target.closest('a[href^="#"]'); if(!a||a.closest('#welcome'))return;
    var id=decodeURIComponent(a.getAttribute('href').slice(1)),t=id&&document.getElementById(id);
    if(!t||!t.getClientRects().length||t.closest('.lesson:not(.show),#home:not(.show)'))return;          // 目标在另一课（隐藏中），交给路由
    e.preventDefault();
    var chip=a.closest('.navrow')&&a,top=chip&&!a._noTop&&a.matches('.navrow[data-row="yw"] a[href$="-yw-sab"]');
    if(chip){navLock=Date.now()+1100;mark(a,true);}   // 指示条马上跳过去
    if(top){var L=a.closest('.lesson');id=L?L.id:id;}   // 原文行的“六”：回到本课最上面（课首）
    if(location.hash!=='#'+id){try{history.pushState(null,'','#'+id);}catch(err){}}
    if(chip&&!document.startViewTransition)q4afterPaint(function(){turnTo(top?null:t);});else turnTo(top?null:t);
  });

  if(!document.body.classList.contains('combined'))return;

  /* ---------- 全季合集：路由 + 往季(2026 Q4)按需懒加载 + 双季度切换 ---------- */
  var home=document.getElementById('home'),cur=null,W=document.getElementById('welcome');
  var T0=document.title;window.Q4HomeTitle=T0;
  var q271P={},q271AllP=null,q264Done=false,q264P=null;
  function ensureCur(lid){
    var mp=window.Q4_CUR_MAP;if(!mp||!mp[lid])return Promise.resolve();
    var mn=document.querySelector('#'+lid+' > .layout > main');
    if(!mn||mn.dataset.ok==='1'||(mn.children.length>0&&!mn.querySelector('.q4load'))){if(mn)mn.dataset.ok='1';return Promise.resolve();}
    if(!q271P[lid]){
      q271P[lid]=q4keep.get(mp[lid],'text').then(function(txt){
        mn.innerHTML=txt;mn.dataset.ok='1';
        try{window.dispatchEvent(new CustomEvent('q4:hydrate',{detail:lid}));}catch(e){}
      }).catch(function(e){delete q271P[lid];throw e;});
    }
    return q271P[lid];
  }
  function ensureAllCur(){
    var mp=window.Q4_CUR_MAP;if(!mp)return Promise.resolve();
    var ids=Object.keys(mp).filter(function(id){var mn=document.querySelector('#'+id+' > .layout > main');return mn&&mn.dataset.ok!=='1'&&!(mn.children.length>0&&!mn.querySelector('.q4load'));});
    if(!ids.length)return Promise.resolve();
    if(q271AllP)return q271AllP;
    q271AllP=Promise.all(ids.map(function(id){return ensureCur(id).catch(function(){});})).then(function(){q271AllP=null;});
    return q271AllP;
  }
  window.Q4EnsureCur=ensureCur;window.Q4EnsureAllCur=ensureAllCur;
  function ensureQ4(){
    if(q264Done||!window.Q4_LAZY_Q264)return Promise.resolve();
    var m0=document.querySelector('#l0 > .layout > main');
    if(m0&&m0.children.length>0){q264Done=true;return Promise.resolve();}
    if(!q264P){
      q264P=q4keep.get(window.Q4_LAZY_Q264,'text').then(function(txt){
        var L=JSON.parse(txt);
        for(var id in L){var mn=document.querySelector('#'+id+' > .layout > main');if(mn)mn.innerHTML=L[id];}
        q264Done=true;
        try{window.dispatchEvent(new CustomEvent('q4:hydrate',{detail:'q264'}));}catch(e){}
      }).catch(function(e){q264P=null;throw e;});
    }
    return q264P;
  }
  window.Q4EnsureQ4=ensureQ4;

  // #home 顶部双季度切换（2027 Q1 ⇄ 2026 Q4）
  function setQuarterTab(q){
    if(!home)return;
    home.querySelectorAll('.qtab[data-qtab]').forEach(function(b){
      var on=b.dataset.qtab===q;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');
    });
    home.querySelectorAll('.qpanel[data-qpanel]').forEach(function(p){p.hidden=p.dataset.qpanel!==q;});
    try{sessionStorage.setItem('q4:qtab',q);}catch(e){}
    if(q==='q264')ensureQ4().catch(function(){});
  }
  if(home){
    home.addEventListener('click',function(e){
      var b=e.target.closest('.qtab[data-qtab]');if(!b)return;
      setQuarterTab(b.dataset.qtab);
    });
    try{var sq=sessionStorage.getItem('q4:qtab');if(sq==='q264')setQuarterTab('q264');}catch(e){}
  }

  function route(){
    var h=decodeURIComponent(location.hash.slice(1)),m=/^((?:q\d{3})?l\d+|qa\d*|ask|music|bible|health|h\d+)(?:-|$)/.exec(h);
    // 独立网页的问题彩蛋（#qa3 等）在浮层里打开，下面垫着问题彩蛋列表；健康栏目的文章（#h1 等）下面垫着健康列表
    var ext=m&&!document.getElementById(m[1])&&document.querySelector('a[data-art="'+m[1]+'"][href$=".html"]');
    var want=(m&&document.getElementById(m[1]))||(ext&&document.getElementById(/^h\d/.test(m[1])?'health':'qa'))||home;
    if(want&&want.dataset&&want.dataset.q==='q271'&&window.Q4_CUR_MAP&&window.Q4_CUR_MAP[want.id]){
      var mn1=want.querySelector(':scope > .layout > main');
      if(mn1&&mn1.dataset.ok!=='1'&&!(mn1.children.length>0&&!mn1.querySelector('.q4load'))){
        mn1.innerHTML='<p class="q4load">正在加载本课内容……</p>';
        ensureCur(want.id).then(function(){
          var t2=(m&&h!==m[1])?document.getElementById(h):null;
          if(t2)t2.scrollIntoView();else window.scrollTo(0,0);
          var nMatch=/^q271l(\d+)$/.exec(want.id);
          if(nMatch){var nx='q271l'+(+nMatch[1]+1);if(window.Q4_CUR_MAP[nx])setTimeout(function(){if(!window.__q4tovBusy)ensureCur(nx).catch(function(){});},1800);}
        },function(){mn1.innerHTML='<p class="q4load">网络有点慢，加载失败。<a href="" onclick="location.reload();return false" style="color:var(--gold)">点此重试</a></p>';});
      }else{
        var nm=/^q271l(\d+)$/.exec(want.id);
        if(nm){var nx2='q271l'+(+nm[1]+1);if(window.Q4_CUR_MAP[nx2])setTimeout(function(){if(!window.__q4tovBusy)ensureCur(nx2).catch(function(){});},2200);}
      }
    }
    if(want&&want.dataset&&want.dataset.q==='q264'&&!q264Done&&window.Q4_LAZY_Q264){
      var mn=want.querySelector(':scope > .layout > main');
      if(mn&&!mn.children.length){
        mn.innerHTML='<p class="q4load">正在加载 2026年第4季《预言的恩赐》学课内容……</p>';
        ensureQ4().then(function(){
          var t2=(m&&h!==m[1])?document.getElementById(h):null;
          if(t2)t2.scrollIntoView();else window.scrollTo(0,0);
        },function(){mn.innerHTML='<p class="q4load">网络有点慢，加载失败。<a href="" onclick="location.reload();return false" style="color:var(--gold)">点此重试</a></p>';});
      }
    }
    if(cur===want){
      var tSame=(m&&h!==m[1])?document.getElementById(h):null;
      if(tSame)tSame.scrollIntoView();
      return;
    }
    var first=!cur,t=(m&&h!==m[1])?document.getElementById(h):null;
    var wShowing=W&&!W.hidden&&!W.classList.contains('leaving');
    if(!wShowing)document.title=(want.dataset&&want.dataset.title)||T0;
    var de=document.documentElement,go=function(){ if(t){t.scrollIntoView();}else{window.scrollTo(0,0);} };
    var swap=function(){
      [home].concat([].slice.call(document.querySelectorAll('.lesson'))).forEach(function(x){x.classList.remove('show');});
      want.classList.add('show'); cur=want; de.style.scrollBehavior='auto'; go();
      de.setAttribute('data-pg',want.id);try{window.dispatchEvent(new Event('q4:route'));}catch(err){}
    };
    var after=function(){
      if(window.requestAnimationFrame)requestAnimationFrame(go);
      if(want.id==='ask'&&window.q4ask)window.q4ask.open();
      maybeReward();
      setTimeout(function(){go();de.style.scrollBehavior='';},120);
    };
    var wl=W&&!W.hidden&&W.classList.contains('leaving');   // 从首页点进来：首页正在淡出
    // 底部标签栏换栏目不用“视图过渡”：它在排新页面时会把整个画面冻住，金色指示条停一下再跳（往右的栏目页面重，跳得更明显；2026-10-30 用户反映）
    var tabNav=Date.now()-(window.q4tabNav||0)<900;
    if(!first&&!reduced&&!tabNav&&document.startViewTransition&&W&&(W.hidden||wl)){
      var src=vtSrc&&Date.now()-vtAt<1500&&vtSrc.getClientRects().length?vtSrc:null,dst=null;
      if(src)src.style.viewTransitionName='q4t';
      try{
        var vt=document.startViewTransition(function(){
          if(wl)W.hidden=true;
          swap();
          if(src){src.style.viewTransitionName='';dst=vtDest(want,t);if(dst)dst.style.viewTransitionName='q4t';}
          after();
        });
        var clr=function(){if(dst)dst.style.viewTransitionName='';if(src)src.style.viewTransitionName='';};vt.finished.then(clr,clr);
        return;
      }catch(err){if(src)src.style.viewTransitionName='';}
    }
    swap();
    // 不支持“视图过渡”的手机：新页面先藏着，等它排好版、画出第一帧，再淡入上浮（否则排版的那一下会把动画吃掉，看起来一卡就跳过去）
    if(!first&&!reduced){var wp=want;wp.classList.remove('pgin');wp.style.opacity='0';
      requestAnimationFrame(function(){requestAnimationFrame(function(){wp.style.opacity='';wp.classList.add('pgin');setTimeout(function(){wp.classList.remove('pgin');},520);});});}
    after();
  }
  // 换页时“飞”过去的标题：点的是课程卡片、本周卡片、今日学课、选择课次、上一课/下一课时，记下那里的标题
  var vtSrc=null,vtAt=0;
  document.addEventListener('click',function(e){
    var a=e.target.closest('a[href^="#"]');if(!a)return;
    var s=a.querySelector('.ct,.f-t,.l2,.sw-t')||(a.closest('.pkr-list,.lnext')&&a.querySelector('b'));
    vtSrc=s||null;vtAt=Date.now();
  },true);
  function vtDest(want,t){   // 新页面上对应的标题（在屏幕里的才用）
    var c=t?(t.querySelector('.ywtitle,.dayhead h2')||t):(want.querySelector('main .masthead h1')||want.querySelector('h1'));
    if(!c)return null;var r=c.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight?c:null;
  }
  window.addEventListener('hashchange',route);
  if(document.documentElement.classList.contains('cvok')){
    var warm=['welcome','home','qa','music'],wi=0,idle=window.requestIdleCallback||function(f){return setTimeout(f,300);};
    var warmStep=function(){var id=warm[wi++];if(!id)return;var el=document.getElementById(id);
      if(el&&(el.id==='welcome'?el.hidden:!el.classList.contains('show'))){var x=el.lastElementChild;if(x)x.getBoundingClientRect();}idle(warmStep,{timeout:2000});};
    setTimeout(function(){idle(warmStep,{timeout:2000});},1500);   // 网页开好 1.5 秒后、手机空闲时再做，不影响打开速度
  }
  document.querySelectorAll('select[data-go]').forEach(function(s){s.addEventListener('change',function(){location.hash=CUR_PRE+s.value;});});
  route();

  /* ---------- 欢迎页 ---------- */
  if(!W)return;
  var pool=[].slice.call(W.querySelectorAll('.vpool li')),vi=-1;
  function titleOf(n){var c=document.querySelector('.card[href="#'+CUR_PRE+n+'"] .ct');return c?c.textContent:'';}
  function dayTitle(n,k){var a=document.querySelector('#'+CUR_PRE+n+' .navrow[data-row="jd"] a[href="#'+CUR_PRE+n+'-'+k+'"] .t');return a?a.textContent:'';}
  function verse(anim){
    if(!pool.length)return;
    var lastV=+(get('wv')||-1),i;
    do{i=Math.floor(Math.random()*pool.length);}while(pool.length>1&&(i===vi||i===lastV));
    vi=i;set('wv',i);var li=pool[i],box=W.querySelector('.wverse');
    function put(){
      W.querySelector('.wvt').textContent='“'+li.textContent+'”';
      W.querySelector('.wvr').innerHTML='';
      var r=W.querySelector('.wvr'),a=document.createElement('a');
      var src=document.createElement('span');src.className='wsrc';   // “出自第N课《…》”不拆开换行
      r.appendChild(document.createTextNode('—— '+li.dataset.r+' · '));src.appendChild(document.createTextNode('出自'));
      a.href='#'+li.dataset.l;a.textContent='第'+(li.dataset.no||li.dataset.l.replace(/\D+/g,''))+'课《'+li.dataset.t+'》';src.appendChild(a);r.appendChild(src);
    }
    if(anim&&box&&!reduced){box.classList.add('out');setTimeout(function(){put();box.classList.remove('out');},320);}else put();   // 换一节：淡出，再淡入
  }
  function fill(){
    tick();
    var go=W.querySelector('#wgo'),dt=W.querySelector('.wdate'),cl=W.querySelector('.wclass');
    function btn(a,b,c){go.querySelector('.l1').textContent=a;go.querySelector('.l2').textContent=b;go.querySelector('.l3').textContent=c||'';}
    var hr=new Date().getHours(),hi=W.querySelector('.whello');if(hi)hi.textContent=hr<5?'夜深了':hr<11?'早安':hr<14?'午安':hr<18?'下午好':'晚安';
    var dstr=D.m+'月'+D.d+'日 '+D.dn;
    if(D.no){
      var T=titleOf(D.no);
      dt.innerHTML=dstr+' · 第 <b>'+D.no+'</b> 课';
      go.href='#'+CUR_PRE+D.no+'-'+(D.key==='sum'?'':'yw-')+D.key;   // 先读当天的学课原文；读完打卡后，需要时再看解读
      if(D.sabbath)btn('今日安息日学课堂','知 · 信 · 行','第'+D.no+'课《'+T+'》· 讨论与背诵');
      else if(D.key==='sab')btn('进入今日学课 · 安息日下午','《'+T+'》','第'+D.no+'课 · 本课导言，先读原文');
      else btn('进入今日学课 · '+D.dn,dayTitle(D.no,D.key)||'《'+T+'》','第'+D.no+'课《'+T+'》');
    }else if(D.before){
      dt.innerHTML=dstr+' · <b>12月26日</b>开学';
      go.href='#'+CUR_PRE+'0'; btn('本季学课将于 12月26日 开始','先读本季导言','《重大的启示预言》导言与全季总览');
    }else{
      dt.innerHTML=dstr+' · 本季已学完';
      go.href='#home'; btn('本季已经学完','回顾全季十三课','2027 Q1 · 含往季归档');
    }
    if(D.next){cl.hidden=false;var ca=cl.querySelector('a');ca.href='#'+CUR_PRE+D.next+'-yw-sab';ca.textContent='今天下午开始新课：第'+D.next+'课《'+titleOf(D.next)+'》';}
    paintTime();
    verse();
    if(window.Q4Comm)Q4Comm.paint();
  }
  function paintTime(){
    var all=total(),mins=Math.floor(all/60),h=Math.floor(mins/60),mm=mins%60;
    W.querySelector('.wmin').textContent=(h?h+' 小时 ':'')+mm+' 分钟';
    var lit=Math.min(12,Math.floor(all/300));
    W.querySelectorAll('.wstars i').forEach(function(s,j){s.classList.toggle('on',j<lit);});
    W.style.setProperty('--p',Math.min(1,all/GOAL).toFixed(3));
    var glory=all>=GOAL; W.classList.toggle('glory',glory);
    W.querySelector('.m0').hidden=glory; W.querySelector('.m1').hidden=!glory;
    if(glory){var g=goals();if(g.indexOf(WK)<0){g.push(WK);set('goals',JSON.stringify(g));}W.querySelector('.wn').textContent=g.length;}
  }
  function said(){try{window.dispatchEvent(new Event('q4:welcome'));}catch(e){}}
  function open(){fill();var fade=document.documentElement.classList.contains('ready')&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);   // 刚打开网站时不淡入，之后每次回首页都淡入
    if(fade)W.classList.add('entering');W.hidden=false;W.classList.remove('leaving');document.documentElement.classList.add('wopen');W.scrollTop=0;
    if(window.Q4HomeTitle)document.title=window.Q4HomeTitle;
    if(fade)requestAnimationFrame(function(){requestAnimationFrame(function(){W.classList.remove('entering');});});   // 排好版、画出第一帧后再淡入
    setTimeout(function(){W.focus({preventScroll:true});},60);said();}
  function close(toHome){
    W.classList.add('leaving');document.documentElement.classList.remove('wopen');said();
    var target=toHome?home:cur;if(target&&target.dataset&&target.dataset.title)document.title=target.dataset.title;
    setTimeout(function(){if(W.classList.contains('leaving'))W.hidden=true;},460);
  }
  window.addEventListener('q4:hydrate',function(){if(W&&!W.hidden&&!W.classList.contains('leaving'))fill();});
  if(window.Q4_CUR_MAP&&D.no){var todayLid=CUR_PRE+D.no;setTimeout(function(){if(!window.__q4tovBusy)ensureCur(todayLid).catch(function(){});},2200);}
  W.addEventListener('click',function(e){
    var a=e.target.closest('a[href^="#"]');
    if(a){var h=a.getAttribute('href');close(h==='#home');if(location.hash===h)e.preventDefault();return;}
    if(e.target.closest('[data-wclose]'))close(true);
    if(e.target.closest('.wshuf:not(.wimg)')||(e.target.closest('.wverse')&&!e.target.closest('a,button')))verse(true);   // 点经文就换一节
  });
  W.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.closest&&e.target.closest('.wverse')){e.preventDefault();verse(true);}});
  window.Q4Welcome={open:open,close:close,isOpen:function(){return !W.hidden&&!W.classList.contains('leaving');}};
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!W.hidden)close(true);});
  window.addEventListener('hashchange',function(){if(!W.hidden&&location.hash&&location.hash!=='#home')close(false);});
  document.querySelectorAll('[data-welcome]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();open();});});

  /* ---------- 随时返回主页（欢迎页）：点一下直接打开；关掉欢迎页（或点“继续上次阅读”）就回到原来的位置 ---------- */
  var fab=document.querySelector('.fab');
  document.addEventListener('click',function(e){
    if(!e.target.closest('[data-gohome]'))return;
    e.preventDefault();e.stopPropagation();
    if(fab)fab.classList.remove('on');
    if(window.Q4Remember)window.Q4Remember();   // 先记下正在读的段落
    open();
  },true);
  if(fab){
    // 一直显示（老人家也找得到）：往下读时变成半透明的“玻璃”，不挡字；往上滑慢慢恢复全色；宽屏在正文右侧空白处，一直全色
    var wide=window.matchMedia?matchMedia('(min-width:1360px)'):{matches:false},lastY=window.scrollY;
    var glass=function(v){if(fab.classList.contains('glass')!==v)fab.classList.toggle('glass',v);};
    var hold=0;
    fab.classList.add('on');
    window.addEventListener('hashchange',function(){hold=Date.now()+1200;glass(false);});   // 刚跳到新的一段：先全色显示，开始往下读再变透明
    addEventListener('scroll',function(){
      var y=window.scrollY,dy=y-lastY;lastY=y;
      if(!W.hidden||Date.now()<hold)return;
      if(wide.matches||y<160||y+innerHeight>document.documentElement.scrollHeight-200){glass(false);return;}
      if(dy>4)glass(true);else if(dy<-4)glass(false);
    },{passive:true});
  }

  /* ---------- 分享：微信分享 / 复制链接 / 系统分享；电脑上显示二维码 ---------- */
  var SH=document.getElementById('shsheet'),WG=document.getElementById('wxguide'),GF=document.getElementById('gift'),GP=[],lastG=-1;
  try{GP=JSON.parse(document.getElementById('giftpool').textContent);}catch(err){}
  var UA=navigator.userAgent,inWx=/MicroMessenger/i.test(UA),mobile=/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i.test(UA);
  var shUrl='',shTitle='',shT=null;
  function markShared(){set('sharePending','1');}
  var shKind='';
  function shText(){return (shKind==='health'?'【健康】':shKind==='music'?'【音乐】':shKind==='lesson'?'【学课】':'【问题彩蛋】')+shTitle+'\n'+shUrl;}
  function shDone(html,sent){SH.querySelector('.sh-done').innerHTML=html;SH.querySelector('.sh-sent').hidden=!sent;}
  /* 栏目分享（2026-10-30 用户要的）：健康、问题彩蛋分享出去的是“一张海报 + 一段文字”。
     海报：栏目名、最新 7 篇、二维码（card.js 画）；文字：吸引人的介绍、最新 3 篇加“……”、最后单独一段链接（微信里点了直接打开这个栏目）。 */
  var FEED={};try{FEED=JSON.parse(document.getElementById('colfeed').textContent)||{};}catch(err){}
  var COLTXT={
    health:{tag:'【健康】',head:'常见健康问题，一篇讲透',intro:'从身体的原理讲起，研究都在 PubMed 上核对过，分清哪些有证据、哪些没有，最后落到每天能做的事。适合自己读，也适合转给爸妈。',go:'点下面的链接，直接打开健康栏目：'},
    qa:{tag:'【问题彩蛋】',head:'信徒和慕道朋友常问的问题，一篇讲透',intro:'以经解经，大量经文和资料，各方说法客观摆出来，判断留给你自己。罪与得救、安息日、死亡与末世、苦难、婚姻、教养孩子……',go:'点下面的链接，直接打开问题彩蛋：'}};
  function colShare(id){
    var F=FEED[id],T=COLTXT[id];if(!F||!T||!window.Q4Card)return false;
    var url=(SH.dataset.base||location.href.split('#')[0])+'#'+id;
    var txt=T.tag+T.head+'\n'+T.intro+'\n\n最新上架：\n'+F.items.slice(0,3).map(function(it,i){return (i+1)+'. '+it.q;}).join('\n')+'\n……共 '+F.total+' 篇，持续更新\n\n'+T.go+'\n'+url;
    Q4Card({kind:'column',col:id,items:F.items,total:F.total,qr:id,head:id==='health'?'分享健康栏目':'分享问题彩蛋',copy:txt,onCopy:markShared});
    return true;
  }
  function shOpen(id){
    if((id==='health'||id==='qa')&&colShare(id))return;
    var pg=document.getElementById(id),isList=id==='qa';shKind=/^music/.test(id)?'music':'';
    shTitle=isList?'学课问题深度解答合集':(pg&&pg.dataset.title||document.title).replace(/ · 问题彩蛋$/,'').replace(/ · 音乐$/,'');
    shUrl=(SH.dataset.base||location.href.split('#')[0])+'#'+id;
    SH.querySelector('#sh-h').textContent=isList?'分享问题彩蛋':(id==='ask'?'分享提问区':'分享这篇问答');
    if(id==='ask')shTitle='提问区：读学课有问题，一起来问';
    if(shKind){SH.querySelector('#sh-h').textContent=id==='music'?'分享音乐栏目':'分享这首音乐';if(id==='music')shTitle='音乐：学课之余，听一首诗歌';}
    if(id==='health'){shKind='health';SH.querySelector('#sh-h').textContent='分享健康栏目';shTitle='健康：常见健康问题的科学分析，研究都核对过';}
    if(/^(?:q\d{3})?l\d+-/.test(id)&&pg){   // 学课里的某一天
      shKind='lesson';var L=pg.closest('.lesson'),dn=pg.querySelector('.when .dn'),h=pg.querySelector('.dayhead h2,.ywtitle');
      shTitle=((L&&L.dataset.title)||'').replace(/ · (?:重大的启示预言|预言的恩赐)$/,'')+(dn?' · '+dn.textContent.trim():'')+(h?' · '+h.textContent.trim():'')+(pg.matches('.ywday')?'（学课原文）':'');
      SH.querySelector('#sh-h').textContent='分享这一天的学课';
    }
    SH.querySelector('.sh-t').textContent='“'+shTitle+'”';SH.querySelector('.sh-url').textContent=shUrl;
    SH.querySelector('[data-shsys]').hidden=!(navigator.share&&!inWx);
    var qr=SH.querySelector('.sh-qr'),src=document.querySelector('.sh-qrs svg[data-for="'+id+'"]');
    qr.hidden=mobile||!src;if(src){var box=SH.querySelector('.sh-qrimg');box.innerHTML='';box.appendChild(src.cloneNode(true));}
    shDone('',false);
    clearTimeout(shT);SH.hidden=false;void SH.offsetWidth;SH.classList.add('open');
  }
  function shClose(then){SH.classList.remove('open');clearTimeout(shT);shT=setTimeout(function(){SH.hidden=true;if(then)then();else maybeReward();},280);}
  function wgClose(){if(WG)WG.hidden=true;}
  // 分享完成：关掉面板/提示，马上打开礼物（在哪一页都行）
  function shared(){markShared();wgClose();if(!SH.hidden)shClose(reward);else reward();}
  if(SH){
    document.addEventListener('click',function(e){
      var b=e.target.closest('[data-share]');
      if(b){e.preventDefault();shOpen(b.dataset.share);return;}
      if(WG&&!WG.hidden){
        if(e.target.closest('[data-wgdone]'))shared();
        else if(e.target.closest('[data-wgcancel]')){set('sharePending','0');wgClose();}
        return;
      }
      if(SH.hidden)return;
      if(e.target.closest('[data-shwx]')){
        if(inWx){markShared();shClose(function(){if(WG)WG.hidden=false;});return;}
        q4copy(shText()).then(function(ok){
          if(mobile){
            markShared();
            shDone(ok?'✓ 链接已复制，正在打开微信……<br>在聊天框里<b>长按 → 粘贴</b>，发送即可':'正在打开微信……请回来长按下面的链接复制',true);
            setTimeout(function(){location.href='weixin://';},450);
          }else{
            if(ok)markShared();
            shDone(ok?'✓ 链接已复制，粘贴到<b>电脑版微信</b>的聊天框发送即可；<br>也可以用手机微信扫上面的二维码':'复制没有成功，请用手机微信扫上面的二维码',ok);
          }
        });
        return;
      }
      if(e.target.closest('[data-shcopy]')){
        q4copy(shText()).then(function(ok){
          if(!ok){shDone('复制没有成功，请长按下面的链接手动复制',false);return;}
          markShared();shDone('✓ 已复制，可以粘贴到微信群里了',true);
        });
        return;
      }
      if(e.target.closest('[data-shsys]')){
        navigator.share({title:shTitle,text:(shKind==='health'?'【健康】':shKind==='lesson'?'【学课】':shKind==='music'?'【音乐】':'【问题彩蛋】')+shTitle,url:shUrl}).then(shared).catch(function(){});return;
      }
      if(e.target.closest('[data-shsent]')){shared();return;}
      if(e.target.closest('[data-shclose]'))shClose();
    });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(!SH.hidden)shClose();wgClose();}});
    // 去微信发完、切回来：自动打开礼物
    document.addEventListener('visibilitychange',function(){
      if(document.hidden||get('sharePending')!=='1')return;
      if(!SH.hidden||(WG&&!WG.hidden))setTimeout(shared,250);else reward();
    });
  }

  /* ---------- 分享之后的经文礼物 ---------- */
  function maybeReward(){          // 有没领的礼物，回到“问题彩蛋”页时补上
    if(!GF||get('sharePending')!=='1'||!cur||cur.id!=='qa'||document.hidden)return;
    reward();
  }
  function reward(){
    if(!GF||get('sharePending')!=='1')return;
    if(!W.hidden||(SH&&!SH.hidden)||(WG&&!WG.hidden)||!GF.hidden)return;   // （原来这里还查一个已经删掉的确认框 HC，会出错，礼物就出不来）
    set('sharePending','0');
    var n=(+get('shares')||0)+1;set('shares',String(n));
    setTimeout(function(){showGift(n);},300);
  }
  function giftMsg(n){
    if(n===1)return '一个小小的转发，也许正好是别人心里在找的答案。愿这份分享成为祝福。';
    if(n<4)return '这是你第 '+n+' 次分享。你把光传给了身边的人，谢谢你！';
    if(n<7)return '已经分享 '+n+' 次了！“报佳音的人，他们的脚踪何等佳美。”';
    return '已经分享 '+n+' 次！谢谢你一次又一次把好消息传出去，愿主记念你的每一次转发。';
  }
  function showGift(n){
    var i=0;if(GP.length){do{i=Math.floor(Math.random()*GP.length);}while(GP.length>1&&i===lastG);}lastG=i;
    var v=GP[i]||['',''],onList=cur&&cur.id==='qa';
    GF.querySelector('.gift-vt').textContent='“'+v[0]+'”';GF.querySelector('.gift-vr').textContent='—— '+v[1];
    GF.querySelector('h3').textContent=n===1?'你的第一次分享！':'你把好消息传出去了';
    GF.querySelector('.gift-msg').textContent=giftMsg(n);
    GF.querySelectorAll('.gift-stars i').forEach(function(s,j){s.classList.toggle('on',j<Math.min(n,7));s.style.animationDelay=(1+j*0.09)+'s';});
    GF.querySelector('.gift-q').hidden=onList;GF.querySelector('[data-giftstay]').hidden=onList;
    GF.querySelector('[data-giftgo]').innerHTML=onList?'收下礼物 ✦':'去问题彩蛋 ✦';
    GF.querySelector('.gift-btns').classList.toggle('one',onList);
    GF.querySelector('.gift-done').textContent='';
    GF.hidden=false;void GF.offsetWidth;GF.classList.add('open');
    if(!reduced){
      var f=GF.querySelector('.gift-fall');f.innerHTML='';
      for(var k=0;k<24;k++){var sp=document.createElement('span');sp.textContent='✦';
        sp.style.left=(Math.random()*100)+'%';sp.style.fontSize=(10+Math.random()*14)+'px';
        sp.style.animationDuration=(2.8+Math.random()*2.4)+'s';sp.style.animationDelay=(.3+Math.random()*1.4)+'s';
        sp.style.setProperty('--dx',(Math.random()*90-45)+'px');sp.style.setProperty('--rot',(Math.random()*360-180)+'deg');f.appendChild(sp);}
    }
    setTimeout(function(){var b=GF.querySelector('[data-giftgo]');if(b)b.focus({preventScroll:true});},80);
  }
  function hideGift(){GF.classList.remove('open');setTimeout(function(){GF.hidden=true;GF.querySelector('.gift-fall').innerHTML='';},340);}
  if(GF){
    document.addEventListener('click',function(e){
      if(GF.hidden)return;
      if(e.target.closest('[data-giftcopy]')){
        var t=GF.querySelector('.gift-vt').textContent+'（'+GF.querySelector('.gift-vr').textContent.replace(/^——\s*/,'')+'）';
        q4copy(t).then(function(ok){GF.querySelector('.gift-done').textContent=ok?'✓ 经文已复制，可以分享给需要的人':'请长按经文手动复制';});return;
      }
      if(e.target.closest('[data-giftgo]')){e.preventDefault();var go=!(cur&&cur.id==='qa');hideGift();if(go)location.hash='qa';return;}
      if(e.target.closest('[data-giftstay],[data-giftclose]'))hideGift();
    });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!GF.hidden)hideGift();});
    maybeReward();
  }
  if(!location.hash||location.hash==='#home')open();
})();

/* ---------- 经文弹窗：和合本 / NKJV / 原文逐字直译 ---------- */
(function(){
  var src=document.getElementById('bdata'),pop=document.getElementById('bpop');
  if(!src||!pop)return;
  var curRef=null;
  document.addEventListener('click',function(e){if(!e.target.closest('[data-bopen]')||!curRef)return;e.preventDefault();var x=pop.querySelector('[data-bclose]');if(x)x.click();   // 在圣经中打开（2026-10-26）：整章看上下文
    location.hash='bible-'+(curRef.b+1)+'.'+curRef.vs[0][0]+'.'+curRef.vs[0][1];});
  var DATA=null,BMETA=null,BBOOKS={},BMETA_P=null,BBOOK_P={},card=pop.querySelector('.bpop-card'),body=pop.querySelector('.bpop-body'),ttl=pop.querySelector('#bpop-t'),
      tabs=[].slice.call(pop.querySelectorAll('.bpop-tabs button')),last=null,closing=null,de=document.documentElement;
  var splitMode=!!(src.dataset.meta&&window.Q4_BVMAP);
  function data(){
    if(DATA)return DATA;
    if(!splitMode&&!src.dataset.src){DATA=JSON.parse(src.textContent);return DATA;}
    if(splitMode&&BMETA)return {b:BMETA.b,x:BMETA.x,v:BBOOKS};
    return null;
  }
  function loadSplitBook(bookIdx,onDone,onErr){
    var bk=String(bookIdx),bvUrl=window.Q4_BVMAP[bk];
    if(!BMETA_P)BMETA_P=q4keep.get(src.dataset.meta,'text').then(function(t){BMETA=JSON.parse(t);}).catch(function(e){BMETA_P=null;throw e;});
    var bp=bvUrl?(BBOOK_P[bk]||(BBOOK_P[bk]=q4keep.get(bvUrl,'text').then(function(t){var j=JSON.parse(t);for(var k in j)BBOOKS[k]=j[k];}).catch(function(e){delete BBOOK_P[bk];throw e;}))):Promise.resolve();
    Promise.all([BMETA_P,bp]).then(onDone,onErr);
  }
  // 兼容旧模式（整包 bdata data-src）；拆分模式只在点开某一节经文时按书卷拉取（~85 KB gzip 替代 1.14 MB gzip）
  var waiting=null,fetching=null;
  function fetchData(){
    if(DATA||fetching||!src.dataset.src)return;
    fetching=q4keep.get(src.dataset.src,'text').then(function(t){return JSON.parse(t);}).then(function(j){
      DATA=j; if(waiting&&!pop.hidden)build(parse(waiting.dataset.v)); waiting=null;
    }).catch(function(){fetching=null; if(waiting&&!pop.hidden)body.innerHTML='<p class="bload">经文加载失败，请检查网络后再点一次。</p>'; waiting=null;});
  }
  function armFetch(ms){setTimeout(function(){if(window.__q4tovBusy){armFetch(2500);return;}fetchData();},ms);}
  if(src.dataset.src)q4keep.has(src.dataset.src).then(function(y){armFetch(y?1500:10000);},function(){armFetch(10000);});
  else if(splitMode)q4keep.has(src.dataset.meta).then(function(y){if(y)loadSplitBook(0,function(){},function(){});},function(){});
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function parse(code){
    var p=code.split('|'),b=+p[0],vs=p[1].split(';').map(function(x){var q=x.split('.');return [+q[0],+q[1]];});
    return {b:b,vs:vs,more:p[2]==='+'};
  }
  function label(vs){           // [[c,v]...] → "1:27–28；2:16"
    var out=[],i=0;
    while(i<vs.length){
      var c=vs[i][0],a=vs[i][1],j=i;
      while(j+1<vs.length&&vs[j+1][0]===c&&vs[j+1][1]===vs[j][1]+1)j++;
      var s=(out.length&&out[out.length-1].c===c)?String(a):c+':'+a; if(j>i)s+='–'+vs[j][1];
      out.push({c:c,s:s});i=j+1;
    }
    return out.map(function(o){return o.s;}).join(', ').replace(/, (\d+:)/g,'；$1');
  }
  function vlab(vs,c,v){var multi=vs.some(function(x){return x[0]!==vs[0][0];});return multi?c+':'+v:String(v);}
  function build(r){
    var D=data(),bk=D.b[r.b],ot=bk[2]===1,rows=r.vs.map(function(x){return {c:x[0],v:x[1],d:D.v[r.b+'.'+x[0]+'.'+x[1]]};}).filter(function(x){return x.d;});
    ttl.textContent=bk[0]+' '+label(r.vs);
    var allN=rows.every(function(x){return x.d[2]==='N';}),allK=rows.every(function(x){return x.d[2]==='K';});
    tabs[1].textContent=allK?'KJV':(allN?'NKJV':'NKJV / KJV');
    var h='<section class="bs" data-sec="cuv"><h4>和合本<small>上帝版</small></h4>';
    rows.forEach(function(x){h+='<p class="bv"><sup>'+vlab(r.vs,x.c,x.v)+'</sup>'+esc(x.d[0])+'</p>';});
    h+='</section><section class="bs" data-sec="en" lang="en"><h4>'+(allK?'KJV':(allN?'NKJV':'NKJV / KJV'))+'<small>'+esc(bk[1])+' '+label(r.vs)+'</small></h4>';
    rows.forEach(function(x){h+='<p class="bv"><sup>'+vlab(r.vs,x.c,x.v)+'</sup>'+esc(x.d[1])+(x.d[2]==='K'&&!allK?' <em class="kjv">KJV</em>':'')+'</p>';});
    h+='</section><section class="bs" data-sec="og"><h4>'+(ot?'希伯来文':'希腊文')+' · 逐字直译<small>点单词看词典原形与字义</small></h4>';
    rows.forEach(function(x){
      var ws=x.d[3]||[];
      h+='<div class="og"><p class="og-n">'+vlab(r.vs,x.c,x.v)+'</p><div class="og-ws'+(ot?' heb':' grk')+'"'+(ot?' dir="rtl"':'')+'>';
      ws.forEach(function(w,i){h+='<button type="button" class="og-w" data-s="'+esc(w[3])+'" data-i="'+i+'"><span class="o"'+(ot?' lang="he"':' lang="grc"')+'>'+esc(w[0])+'</span><span class="t">'+esc(w[1])+'</span><span class="g" lang="en">'+esc(w[2])+'</span></button>';});
      h+='</div><p class="og-lit" lang="en"><b>英文直译</b>'+esc(ws.map(function(w){return w[2];}).join(' '))+'</p>'+(x.d[4]?'<p class="og-lit zh"><b>中文直译</b>'+esc(x.d[4])+'</p>':'')+'<p class="og-note" hidden></p></div>';
    });
    h+='</section>';
    if(r.more)h+='<p class="bmore">经文较长，此处只显示前16节。</p>';
    body.innerHTML=h; body.scrollTop=0; setTab('cuv');
  }
  function setTab(k){tabs.forEach(function(t){t.classList.toggle('on',t.dataset.sec===k);});}
  function open(el){
    if(closing){clearTimeout(closing);closing=null;}
    var parsed=parse(el.dataset.v);
    curRef=parsed;
    if(splitMode){
      var ready=BMETA&&(!window.Q4_BVMAP[String(parsed.b)]||BBOOKS[parsed.b+'.'+parsed.vs[0][0]+'.'+parsed.vs[0][1]]);
      if(ready)build(parsed);
      else{
        ttl.textContent='经文';body.innerHTML='<p class="bload">经文加载中……</p>';waiting=el;
        loadSplitBook(parsed.b,function(){if(waiting===el&&!pop.hidden)build(parsed);if(waiting===el)waiting=null;},
          function(){if(waiting===el&&!pop.hidden)body.innerHTML='<p class="bload">经文加载失败，请检查网络后再点一次。</p>';if(waiting===el)waiting=null;});
      }
    }else if(data())build(parsed);
    else{ttl.textContent='经文';body.innerHTML='<p class="bload">经文加载中……</p>';waiting=el;fetchData();}
    last=el;
    pop.hidden=false; de.classList.add('bopen');
    var r=el.getBoundingClientRect();
    card.style.transformOrigin=Math.round(r.left+r.width/2-card.offsetLeft)+'px '+Math.round(r.top+r.height/2-card.offsetTop)+'px';
    void card.offsetWidth; pop.classList.add('open');
    setTimeout(function(){card.focus({preventScroll:true});},30);
  }
  function close(){
    if(pop.hidden)return;
    pop.classList.remove('open'); card.style.transform='';
    closing=setTimeout(function(){pop.hidden=true;de.classList.remove('bopen');closing=null;if(last)last.focus({preventScroll:true});},320);
  }
  document.addEventListener('click',function(e){
    var r=e.target.closest('.bref'); if(r&&!r.closest('#bpop')){e.preventDefault();e.stopPropagation();open(r);return;}
    if(e.target.closest('[data-bclose]')){close();return;}
    var t=e.target.closest('.bpop-tabs button');
    if(t){var s=body.querySelector('.bs[data-sec="'+t.dataset.sec+'"]');if(s)body.scrollTo({top:s.offsetTop-body.offsetTop-4,behavior:'smooth'});setTab(t.dataset.sec);return;}
    var w=e.target.closest('.og-w');
    if(w){
      var og=w.closest('.og'),n=og.querySelector('.og-note'),x=(data()||{x:{}}).x[w.dataset.s]||['',''],was=w.classList.contains('sel');
      og.querySelectorAll('.og-w.sel').forEach(function(y){y.classList.remove('sel');});
      if(was){n.hidden=true;return;}
      w.classList.add('sel');
      n.innerHTML='<span class="o">'+esc(x[0]||w.querySelector('.o').textContent)+'</span><span class="s">'+esc(w.dataset.s.replace(/_.*$/,'').replace(/^([HG])0*/,'$1'))+'</span><span lang="en">'+esc(x[1]||'')+'</span>';
      n.hidden=false;
    }
  },true);
  document.addEventListener('keydown',function(e){
    if(!pop.hidden&&e.key==='Escape'){close();return;}
    var r=e.target.closest&&e.target.closest('.bref');
    if(r&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(r);}
  });
  var bsT=false;
  body.addEventListener('scroll',function(){if(!bsT){bsT=true;requestAnimationFrame(bsSync);}},{passive:true});
  function bsSync(){bsT=false;
    var best='cuv',top=body.scrollTop+40;
    body.querySelectorAll('.bs').forEach(function(s){if(s.offsetTop-body.offsetTop<=top)best=s.dataset.sec;});
    if(body.scrollTop+body.clientHeight>=body.scrollHeight-4){var ss=body.querySelectorAll('.bs');if(ss.length)best=ss[ss.length-1].dataset.sec;}
    setTab(best);
  }
  // 手机：从顶部下拉关闭
  var y0=null,dy=0;
  card.addEventListener('touchstart',function(e){if(e.target.closest('.bpop-body')&&body.scrollTop>0){y0=null;return;}y0=e.touches[0].clientY;dy=0;card.style.transition='none';},{passive:true});
  card.addEventListener('touchmove',function(e){if(y0===null)return;dy=Math.max(0,e.touches[0].clientY-y0);if(dy>0)card.style.transform='translateY('+dy+'px)';},{passive:true});
  card.addEventListener('touchend',function(){if(y0===null)return;card.style.transition='';if(dy>90){close();}else{card.style.transform='';}y0=null;},{passive:true});
})();

/* ---------- 共享数据：提问、回复、讨论、打卡都存在 GitHub（data/ask.json），新消息先经中转站 ntfy 实时送达 ---------- */
window.Q4Hub=(function(){
  var A=window.Q4Ask,cfg=document.querySelector('.askpage');
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);}catch(e){}}
  var TOPIC=(cfg&&cfg.dataset.topic)||'',RELAYS=((cfg&&cfg.dataset.relay)||'').split(',').map(function(s){return s.trim().replace(/\/+$/,'');}).filter(Boolean),RELAY=RELAYS[0]||'',DATA=(location.protocol!=='file:'?new URL('data/ask.json',location.href).href:(cfg&&cfg.dataset.data)||'');
  var relIdx=0;   // 当前首选的中转节点下标；某个节点超时/报错时自动切到备用节点
  var H={S:null,uid:'',admin:false,relayOk:true,get:get,set:set,online:(cfg&&cfg.dataset.online)||'',
    ok:!!(A&&TOPIC&&RELAYS.length&&DATA&&location.protocol!=='file:'&&window.crypto&&crypto.subtle&&window.TextEncoder&&window.fetch&&window.Promise)};
  var K=null,loading=null,loadedAt=0,subs=[];
  // 上次读到的共享数据（问题、打卡、访问人次等）存在手机里：打开网页先显示它，网上的最新数据到了再更新
  try{var C0=JSON.parse(get('askc')||'null');if(C0&&C0.v===1&&H.ok){H.S=A.norm(C0);H.cached=true;}}catch(e){}
  function saveCache(S){try{var c={};for(var k in S)if(k!=='vault')c[k]=S[k];set('askc',JSON.stringify(c));}catch(e){}}
  function net(p,ms){   // 超时与网络错误统一成 {code}
    return new Promise(function(ok,no){
      var t=setTimeout(function(){no({code:'TIMEOUT'});},ms||20000);
      p.then(function(r){clearTimeout(t);ok(r);},function(e){clearTimeout(t);no(e&&e.code?e:{code:'NETWORK',message:String((e&&e.message)||e)});});
    });
  }
  function lines(t){return String(t||'').split('\n').map(function(l){try{return JSON.parse(l);}catch(e){return null;}}).filter(Boolean);}
  function emit(){subs.forEach(function(f){try{f(H.S);}catch(e){}});}
  function mark(){H.admin=!!(H.uid&&H.S&&H.S.admins.indexOf(H.uid)>=0);}
  H.net=net;
  H.on=function(f){subs.push(f);if(H.S)try{f(H.S);}catch(e){}};
  H.rid=function(p){return A.rid(p);};
  H.why=function(e){return why(e);};
  // 这台设备已经有钥匙时算出身份码（不会新建钥匙）
  H.who=function(){
    if(H.uid||!get('sk')||!H.ok)return Promise.resolve(H.uid);
    return A.keys({get:get,set:set}).then(function(k){K=k;H.uid=k.uid;mark();return H.uid;},function(){return '';});
  };
  // 登录 / 退出账号后换了身份钥匙：清掉缓存，重新算身份码
  H.reset=function(){K=null;H.uid='';H.admin=false;return H.who().then(function(u){mark();emit();return u;});};
  // 要发东西时才生成钥匙（第一次发言、点“我也想知道”、打卡）
  H.ensure=function(){
    if(K)return Promise.resolve(K);
    if(!H.ok)return Promise.reject({code:location.protocol==='file:'?'FILE':(TOPIC&&A?'OLD':'CONFIG')});
    return A.keys({get:get,set:set}).then(function(k){K=k;H.uid=k.uid;mark();return k;});
  };
  function postRelays(body){   // 按“当前可用节点 → 其余节点”顺序自动故障切换
    var order=[],n=RELAYS.length;for(var i=0;i<n;i++)order.push((relIdx+i)%n);
    var lastErr=null;
    return order.reduce(function(chain,idx){
      return chain.catch(function(){
        var base=RELAYS[idx];
        return net(fetch(base+'/'+TOPIC,{method:'POST',body:body}).then(function(r){if(!r.ok)throw {code:'HTTP_'+r.status};return r.json();}),n>1?8000:20000)
          .then(function(m){relIdx=idx;RELAY=base;return m;},function(e){lastErr=e;throw e;});
      });
    },Promise.reject()).catch(function(e){throw lastErr||e;});
  }
  // 最新数据 = GitHub 上的存档 + 各中转节点里还没存档的新消息（双节点并行拉取并按消息 ID 去重）
  H.load=function(force){
    if(!H.ok)return Promise.reject({code:location.protocol==='file:'?'FILE':(TOPIC&&A?'OLD':'CONFIG')});
    if(loading)return loading;
    if(!force&&H.S&&Date.now()-loadedAt<20000)return Promise.resolve(H.S);
    loading=net(fetch(DATA+'?t='+Math.floor(Date.now()/30000),{cache:'no-store'}).then(function(r){
      if(r.status===404)return A.empty();if(!r.ok)throw {code:'HTTP_'+r.status};return r.json();
    })).then(function(d){
      var S=A.norm(d||A.empty()),since=S.last?Math.max(0,S.last-120):'12h';
      var okCount=0,all=[];
      return Promise.all(RELAYS.map(function(base){
        return net(fetch(base+'/'+TOPIC+'/json?poll=1&since='+since,{cache:'no-store'}).then(function(r){if(!r.ok)throw {code:'HTTP_'+r.status};return r.text();}),RELAYS.length>1?9000:20000)
          .then(function(t){okCount++;all=all.concat(lines(t));},function(){});
      })).then(function(){
        H.relayOk=okCount>0;
        return okCount?A.merge(S,all):null;
      }).then(function(){return S;});
    }).then(function(S){H.S=S;H.cached=false;loadedAt=Date.now();loading=null;saveCache(S);return H.who();})
      .then(function(){mark();emit();return H.S;},function(e){loading=null;throw e;});
    return loading;
  };
  // 访问计数：每次打开网页投一条不带身份的 {h:1}；自动测试的浏览器不算
  H.hit=function(){
    if(!H.ok||navigator.webdriver)return;
    postRelays(JSON.stringify({h:1,id:A.rid('h')}))
      .then(function(m){if(H.S)return A.merge(H.S,[m]).then(emit);},function(){});
  };
  // 签名后投进中转站，再马上用到本机数据上
  H.post=function(P){
    return H.ensure().then(function(k){return A.sign(k,P);}).then(function(body){
      return postRelays(body);
    }).then(function(m){
      H.relayOk=true;if(!H.S)H.S=A.empty();
      return A.merge(H.S,[m]).then(function(out){var w=out[0]&&out[0].why;mark();emit();if(w)throw {code:'REJECT',message:w};});
    });
  };
  function why(e){
    var c=String((e&&e.code)||''),m=String((e&&e.message)||'');
    if(c==='FILE')return '这个功能需要联网使用：请用在线版打开 '+H.online;
    if(c==='CONFIG')return '这个功能正在准备中，很快就能使用。';
    if(c==='OLD')return '这个浏览器版本太旧，用不了这个功能。请更新微信或换个浏览器打开。';
    if(c==='REJECT')return ({fast:'发得太快了，请稍等十几秒再发。',limit:'今天发得有点多了，明天再来吧。',spam:'内容里有联系方式、链接或广告词，请修改后再发。',
      closed:'提问者设置了“只要管理员回答”，这个问题不能回复。',gone:'这条内容已经被删除了，请点“刷新”。',notyours:'只能删除自己发的内容。',
      notadmin:'只有管理员能做这件事。',dup:'这条已经发过了。',taken:'这个账号已经有人用了，换一个吧。',noacct:'没有这个账号。',bad:'内容长度不符合要求：问题 4–500 字，回复 2–300 字，讨论回答 2–500 字，称呼 1–16 字。'})[m]||'没有发成功，请刷新后再试。（'+m+'）';
    if(c==='HTTP_429')return '这会儿用的人有点多，请过一分钟再试。';
    if(c==='TIMEOUT'||c==='NETWORK')return '连不上网络，请检查网络后再试。（'+c+'）';
    return '暂时连不上，请稍后再试。（'+(c||m||'未知错误')+'）';
  }
  return H;
})();

/* ---------- 提问区 ---------- */
(function(){
  var P=document.querySelector('.askpage');if(!P)return;
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);}catch(e){}}
  function $(s,r){return (r||P).querySelector(s);}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  var MOCK=/[?&]askmock/.test(location.search),H=window.Q4Hub,net=H.net;
  var ready=false,uid='',QS=[],RS={},filter='all',PAGE=40,more=false,started=false,busy=false;
  var card=$('.askcard'),msg=$('.ask-msg'),list=$('.ask-items');

  /* ---- 连接后台（或测试用的本机模拟） ---- */
  var mock={
    q:function(){try{return JSON.parse(localStorage.getItem('q4:mockdb')||'{"questions":[],"replies":[]}');}catch(e){return {questions:[],replies:[]};}},
    w:function(d){localStorage.setItem('q4:mockdb',JSON.stringify(d));}
  };
  var ME_ADMIN=false;
  function sync(){uid=H.uid;ME_ADMIN=H.admin;}
  function qrow(x){var vs=(H.S&&H.S.votes[x.id])||[];
    return {_id:x.id,name:x.name,loc:x.loc,text:x.text,uid:x.uid,ts:x.ts,allow:x.allow!==false,votes:vs.length,voted:!!uid&&vs.indexOf(uid)>=0,pin:x.pin||0,qa:x.qa||''};}
  function rrow(x){return {_id:x.id,qid:x.qid,name:x.name,loc:x.loc,text:x.text,uid:x.uid,ts:x.ts,admin:!!x.admin};}
  var store={
    init:function(){
      if(MOCK){uid=get('mockuid')||('u'+Math.random().toString(36).slice(2,10));set('mockuid',uid);ME_ADMIN=/[?&]askadmin/.test(location.search);ready=true;return Promise.resolve();}
      return H.ensure().then(function(){return H.load(true);}).then(function(){sync();ready=true;});
    },
    list:function(before){
      if(MOCK){var d=mock.q(),a=d.questions.slice().sort(function(x,y){return y.ts-x.ts;});if(before)a=a.filter(function(x){return x.ts<before;});return Promise.resolve(a.slice(0,PAGE));}
      return (before?Promise.resolve():H.load(true)).then(function(){
        sync();var a=H.S.questions.slice().sort(function(x,y){return y.ts-x.ts;});
        if(before)a=a.filter(function(x){return x.ts<before;});
        return a.slice(0,PAGE).map(qrow);
      });
    },
    replies:function(ids){
      if(!ids.length)return Promise.resolve([]);
      if(MOCK){var d=mock.q();return Promise.resolve(d.replies.filter(function(x){return ids.indexOf(x.qid)>=0;}));}
      return Promise.resolve(H.S.replies.filter(function(x){return ids.indexOf(x.qid)>=0;}).sort(function(x,y){return x.ts-y.ts;}).map(rrow));
    },
    add:function(coll,doc){
      if(MOCK){var d=mock.q();doc.uid=uid;doc.ts=Date.now();doc._id='m'+Date.now()+Math.random().toString(36).slice(2,6);if(coll==='replies')doc.admin=ME_ADMIN;d[coll].push(doc);mock.w(d);return Promise.resolve(doc);}
      var q=coll==='questions',x={op:q?'q':'r',id:H.rid(q?'q':'r'),name:doc.name,loc:doc.loc||'',text:doc.text};
      if(q)x.allow=doc.allow!==false;else{x.qid=doc.qid;x.admin=ME_ADMIN;}
      return H.post(x).then(function(){
        sync();var it=(q?H.S.questions:H.S.replies).filter(function(y){return y.id===x.id;})[0];
        if(!it)throw {code:'REJECT',message:'bad'};return q?qrow(it):rrow(it);
      });
    },
    remove:function(coll,id){
      if(MOCK){var d=mock.q();d[coll]=d[coll].filter(function(x){return x._id!==id;});if(coll==='questions')d.replies=d.replies.filter(function(x){return x.qid!==id;});mock.w(d);return Promise.resolve();}
      return H.post({op:'d',id:H.rid('d'),target:id});
    },
    vote:function(id,on){return H.post({op:'v',id:H.rid('v'),target:id,on:on}).then(sync);},
    pin:function(id,o){o.op='p';o.id=H.rid('p');o.target=id;return H.post(o);}
  };
  function why(e){var c=String((e&&e.code)||'');if(c==='FILE')return '提问区需要联网使用：请用在线版打开 '+P.dataset.online+'#ask';return H.why(e);}


  /* ---- 地区：按网络自动识别到“省 + 市”；开着 VPN 时不乱填；也可以手动选 ---- */
  var MAINLAND=/^(北京|天津|河北|山西|内蒙古|辽宁|吉林|黑龙江|上海|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|广西|海南|重庆|四川|贵州|云南|西藏|陕西|甘肃|青海|宁夏|新疆)/;
  function chinaClock(){try{return /^Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone||'');}catch(e){return false;}}
  function script(src,charset,ms,read){   // 用 <script> 取第三方的查询结果（JSONP），失败或超时都返回空
    return new Promise(function(ok){
      var s=document.createElement('script'),t=setTimeout(function(){fin('');},ms);
      function fin(v){clearTimeout(t);if(s.parentNode)s.parentNode.removeChild(s);ok(v||'');}
      read(fin,s);if(charset)s.charset=charset;s.onerror=function(){fin('');};s.src=src;document.head.appendChild(s);
    });
  }
  function pconline(){   // 太平洋网络：要用 callback=（JSONP），不要加 json=true，否则返回纯 JSON 会被浏览器拦截
    var cb='q4ip'+Date.now();
    return script('https://whois.pconline.com.cn/ipJson.jsp?callback='+cb,'gbk',6000,function(fin){
      window[cb]=function(d){try{delete window[cb];}catch(e){window[cb]=undefined;}
        var p=(d&&d.pro)||'',ci=(d&&d.city)||'';if(ci===p)ci='';var v=(p+ci).replace(/\s+/g,'');
        if(!v&&d&&d.addr)v=String(d.addr).trim().split(/\s+/)[0]||'';fin(v);};
    });
  }
  function sohu(){       // 搜狐：备用，结果放在全局变量 returnCitySN 里
    return script('https://pv.sohu.com/cityjson?ie=utf-8','',6000,function(fin,s){
      s.onload=function(){var d=window.returnCitySN,v=String((d&&d.cname)||'').replace(/\s+/g,'');fin(/^(CHINA|中国|)$/i.test(v)?'':v);};
    });
  }
  function afterLoad(f){if(document.readyState==='complete')setTimeout(f,0);else addEventListener('load',function(){setTimeout(f,0);});}
  /* 手机定位：浏览器先弹窗问“是否允许获取位置”；同意后把大概位置（约 1 公里）换成“省 + 市”，经纬度本身不保存 */
  var T2S={'臺':'台','灣':'湾','縣':'县','園':'园','東':'东','雲':'云','義':'义','蘭':'兰','蓮':'莲','門':'门','連':'连','區':'区','鄉':'乡','鎮':'镇','國':'国','華':'华','龍':'龙','興':'兴','寧':'宁','廣':'广','陽':'阳','島':'岛','頭':'头','關':'关','開':'开','澤':'泽','濱':'滨','亞':'亚','爾':'尔','聖':'圣','維':'维','納':'纳','約':'约','紐':'纽','倫':'伦','蘇':'苏','邊':'边','漢':'汉','韓':'韩','馬':'马','來':'来','禮':'礼','麗':'丽','歐':'欧','羅':'罗','愛':'爱','臘':'腊','奧':'奥','烏':'乌'};
  function simp(t){return String(t||'').replace(/[\u4e00-\u9fff]/g,function(ch){return T2S[ch]||ch;});}
  function place(cc,prov,city,country){
    cc=(cc||'').toUpperCase();prov=simp(prov);city=simp(city);
    if(cc==='CN'){if(/香港/.test(prov+city))return '香港';if(/澳门/.test(prov+city))return '澳门';return prov?prov+(city&&city!==prov?city:''):'';}
    if(cc==='TW')return '台湾'+(prov||city);
    if(cc==='HK')return '香港';if(cc==='MO')return '澳门';
    return simp(country)+(city||prov);
  }
  function bdc(la,lo){   // BigDataCloud：大陆能到“省 + 市”，台湾到县市
    return net(fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+la+'&longitude='+lo+'&localityLanguage=zh').then(function(r){if(!r.ok)throw {code:'HTTP_'+r.status};return r.json();}),10000)
      .then(function(d){var adm=((d&&d.localityInfo)||{}).administrative||[],lv5='';
        adm.forEach(function(x){if(x.adminLevel===5&&!lv5)lv5=x.name||'';});
        return place(d.countryCode,d.principalSubdivision,d.countryCode==='CN'?lv5:d.city,d.countryName);},function(){return '';});
  }
  function osm(la,lo){   // OpenStreetMap：备用
    return net(fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=zh-CN,zh&lat='+la+'&lon='+lo).then(function(r){if(!r.ok)throw {code:'HTTP_'+r.status};return r.json();}),10000)
      .then(function(d){var a=(d&&d.address)||{},f=function(x){return String(x||'').split(';')[0];},cc=String(a.country_code||'').toUpperCase(),ci=f(a.city||a.town||a.county);
        if(cc==='CN'&&!/市$/.test(ci))ci='';return place(cc,f(a.state||a.province)||(cc==='CN'?ci:''),ci,f(a.country));},function(){return '';});
  }
  function gpsLoc(){
    return new Promise(function(ok){
      if(!navigator.geolocation)return ok({err:'none'});
      setTimeout(function(){ok({err:'fail'});},20000);   // 没理会询问弹窗时，浏览器会一直等；最多等 20 秒
      navigator.geolocation.getCurrentPosition(function(p){ok({la:p.coords.latitude.toFixed(2),lo:p.coords.longitude.toFixed(2)});},
        function(e){ok({err:e&&e.code===1?'deny':'fail'});},{enableHighAccuracy:false,timeout:15000,maximumAge:6e5});
    }).then(function(r){
      if(r.err){if(r.err==='deny')set('asklocgps','no');return {err:r.err};}
      return bdc(r.la,r.lo).then(function(v){return v||osm(r.la,r.lo);}).then(function(v){return v?{v:v}:{err:'name'};});
    });
  }
  var LOC='',LOCSRC='',LOCVPN=false;
  function saveLoc(v,src){LOC=v;LOCSRC=src;set('askloc',v);set('asklocsrc',src);set('asklocat',String(Date.now()));set('asklocman',src==='man'?'1':'');}
  function ipLoc(){
    return pconline().then(function(v){return v||sohu();}).then(function(v){
      LOCVPN=false;v=v.replace(/^(台湾|香港|澳门)(省|特别行政区)/,'$1');
      if(v&&!MAINLAND.test(v)&&chinaClock()){LOCVPN=true;v='';}   // 手机是北京时间、网络却在境外：多半开着 VPN
      return v;
    });
  }
  // 先用手动选的；再用手机定位（30 天内有效，第一次会弹窗询问）；不允许定位就按网络识别
  function findLoc(mode){
    var c=get('askloc')||'',src=get('asklocsrc')||(get('asklocman')==='1'?'man':(c?'ip':'')),age=Date.now()-(+get('asklocat')||0);
    if(!get('asklocat')&&get('asklocday')===new Date().toDateString())age=0;
    if(!mode&&c&&(src==='man'||(src==='gps'&&age<30*864e5)||(src==='ip'&&age<864e5))){LOC=c;LOCSRC=src;return Promise.resolve(c);}
    if(MOCK){LOC=c||'浙江省杭州市';LOCSRC=src||'ip';return Promise.resolve(LOC);}
    var useGps=mode==='gps'||(mode!=='ip'&&get('asklocgps')!=='no');
    return (useGps?gpsLoc():Promise.resolve({err:'skip'})).then(function(g){
      if(g.v){saveLoc(g.v,'gps');return g;}
      if(mode==='gps')return g;   // 是用户点了“用手机定位”：失败就说明原因，不悄悄换成按网络识别
      return ipLoc().then(function(v){if(v)saveLoc(v,'ip');else if(mode){LOC='';LOCSRC='';}else{LOC=c;LOCSRC=src;}return {v:v,err:g.err};});
    });
  }
  function showLoc(){
    var tag={gps:'（手机定位）',ip:'（按网络识别）'}[LOCSRC]||'';
    $('.ask-locv').textContent=LOC?LOC+tag:(LOCVPN?'没认出地区（开着 VPN？）':'地区未识别');
  }
  var LS=null;
  function openLoc(){
    if(!LS){LS=document.querySelector('.locsheet');if(!LS)return;document.body.appendChild(LS);LS.addEventListener('click',locClick);
      LS.addEventListener('keydown',function(e){if(e.key==='Escape')closeLoc();});}
    var sel=LS.querySelector('.loc-pro'),city=LS.querySelector('.loc-city'),pro='';
    var L=LOC.replace(/^(台湾|香港|澳门)(省|特别行政区)/,'$1');
    [].slice.call(sel.options).forEach(function(o){if(o.value&&L.indexOf(o.value)===0&&o.value.length>pro.length)pro=o.value;});
    sel.value=pro;city.value=pro?L.slice(pro.length):'';LS.querySelector('.loc-msg').textContent='';
    LS.hidden=false;void LS.offsetWidth;LS.classList.add('open');setTimeout(function(){sel.focus({preventScroll:true});},60);
  }
  function closeLoc(){LS.classList.remove('open');setTimeout(function(){LS.hidden=true;},220);}
  function locClick(e){
    var t=e.target;
    if(t.closest('[data-locok]')){
      var pro=LS.querySelector('.loc-pro').value,ci=LS.querySelector('.loc-city').value.replace(/\s+/g,'').slice(0,12);
      if(!pro){LS.querySelector('.loc-pro').focus();return;}
      saveLoc(pro==='海外'?(ci||'海外'):pro+(ci&&ci!==pro?ci:''),'man');showLoc();closeLoc();return;
    }
    var mode=t.closest('[data-locgps]')?'gps':t.closest('[data-locauto]')?'ip':'';
    if(mode){
      var m=LS.querySelector('.loc-msg');m.textContent=mode==='gps'?'正在定位……（如果弹出询问，请点“允许”）':'正在按网络识别……';
      findLoc(mode).then(function(r){
        if(r&&r.v){showLoc();closeLoc();return;}
        m.textContent=mode==='gps'?({deny:'没有得到定位权限。可以在手机“设置 → 微信（或浏览器）→ 位置”里允许，或直接在上面选择。',none:'这个浏览器不支持定位，请在上面选择。'}[r&&r.err]||'定位没有成功，请在上面选择地区。'):'没识别出来，请在上面选择地区。';
        showLoc();
      });return;
    }
    if(t.closest('[data-locno]'))closeLoc();
  }

  /* ---- 本机这个身份的提问统计：界面随之变化 ---- */
  function weekStart(){var d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+1)%7));return d.getTime();}   // 每周从安息日算起
  function tier(){
    var mine=QS.filter(function(q){return isMine(q);}),ws=weekStart(),wk=mine.filter(function(q){return q.ts>=ws;}).length,n=mine.length;
    var t=n===0?0:(wk>=3?3:(wk>=1?2:1));
    card.className='askcard tier'+t+(card.classList.contains('open')?' open':'');   // 保留“已展开填写”
    var hi=$('.ask-hi'),st=$('.ask-stats'),bd=$('.ask-badge');
    if(t===0){hi.textContent='第一次来提问？没有“傻问题”，只有愿意追问的心。';st.hidden=true;bd.hidden=true;return;}
    st.hidden=false;st.textContent='你一共提了 '+n+' 个问题 · 本周 '+wk+' 个';
    if(t===1){hi.textContent='欢迎回来！这周有什么新的疑问吗？';bd.hidden=true;}
    else if(t===2){hi.textContent='本周已经问了 '+wk+' 个问题 ✦ 好问题带来好学习，还可以接着问。';bd.hidden=false;bd.textContent='✦ 本周提问者';}
    else{hi.textContent='本周已经问了 '+wk+' 个问题！像庇哩亚人一样“天天考查圣经”（徒17:11）。';bd.hidden=false;bd.textContent='✦✦ 本周追问者';}
    if(n>=10){bd.hidden=false;bd.textContent='✦✦✦ 庇哩亚人 · 已提 '+n+' 问';}
  }
  function isMine(x){return !!uid&&x.uid===uid;}
  function isAdmin(x){return !!x.admin;}

  /* ---- 显示 ---- */
  function fmt(t){if(!t)return '';var d=new Date(t),z=function(n){return (n<10?'0':'')+n;};return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+' '+z(d.getHours())+':'+z(d.getMinutes());}
  function ts(x){return x.ts||when(x.createdAt);}
  function articles(){return [].slice.call(document.querySelectorAll('.lesson[id^="qa"][data-title]')).filter(function(x){return /^qa\d+$/.test(x.id);})
    .map(function(x){return {id:x.id,t:x.dataset.title.replace(/ · 问题彩蛋$/,'')};});}
  function featLink(q){if(!q.qa)return '';var a=articles().filter(function(x){return x.id===q.qa;})[0];
    return a?'<a class="aq-feat" href="#'+a.id+'">✦ 已整理成问题彩蛋《'+esc(a.t)+'》→</a>':'';}
  function featSelect(q){return '<select data-featsel aria-label="标记已整理成问题彩蛋"><option value="">'+(q.qa?'取消“已整理”标记':'标记已整理成彩蛋…')+'</option>'+
    articles().map(function(a){return '<option value="'+a.id+'"'+(a.id===q.qa?' selected':'')+'>'+esc(a.t)+'</option>';}).join('')+'</select>';}
  function item(q){
    var rs=RS[q._id]||[],adm=rs.filter(isAdmin),mine=isMine(q);
    var h='<article class="aq'+(mine?' mine':'')+(adm.length?' answered':'')+(q.pin?' pinned':'')+'" data-id="'+esc(q._id)+'">'+(q.pin?'<p class="aq-pin">'+Q4I.pin+'置顶</p>':'')+
      '<header class="aq-h"><span class="aq-av" aria-hidden="true">'+esc((q.name||'友').slice(0,1))+'</span><span class="aq-who"><b>'+esc(q.name||'匿名')+'</b>'+(mine?'<i class="aq-me">我</i>':'')+
      '<span class="aq-meta">'+esc(q.loc||'地区未知')+' · '+esc(fmt(ts(q)))+'</span></span><button type="button" class="aq-copy" data-copyq>复制</button></header>'+
      '<p class="aq-t">'+esc(q.text)+'</p>'+featLink(q)+'<div class="aq-f">';
    if(!MOCK)h+='<button type="button" class="aq-vote'+(q.voted?' on':'')+'" data-vote aria-pressed="'+(q.voted?'true':'false')+'">'+Q4I.hand+'我也想知道'+(q.votes?'<b>'+q.votes+'</b>':'')+'</button>';
    if(adm.length)h+='<span class="aq-tag gold">✦ 管理员已回答</span><button type="button" class="aq-img" data-qimg>'+Q4I.image+'生成图片</button>';
    if(q.allow===false)h+='<span class="aq-tag">只要管理员回答</span>';
    h+='<span class="sp"></span>';
    if(q.allow!==false||ME_ADMIN)h+='<button type="button" class="aq-rb" data-reply>回复'+(rs.length?' · '+rs.length:'')+'</button>';
    else if(rs.length)h+='<span class="aq-rc">'+rs.length+' 条回复</span>';
    if(mine||ME_ADMIN)h+='<button type="button" class="aq-del" data-delq>删除</button>';
    h+='</div>';
    if(ME_ADMIN&&!MOCK)h+='<div class="aq-admin"><span>管理：</span><button type="button" data-pin>'+(q.pin?'取消置顶':Q4I.pin+'置顶')+'</button>'+featSelect(q)+'</div>';
    if(rs.length){h+='<div class="aq-rs">';rs.slice().sort(function(a,b){return isAdmin(b)-isAdmin(a)||ts(a)-ts(b);}).forEach(function(r){
      var ad=isAdmin(r);h+='<div class="aq-r'+(ad?' admin':'')+'" data-rid="'+esc(r._id)+'"><p class="aq-rh"><b>'+esc(ad?(r.name||'整理者'):(r.name||'匿名'))+'</b>'+(ad?'<i class="aq-adm">管理员回答</i>':'')+
        '<span>'+esc(r.loc||'')+' · '+esc(fmt(ts(r)))+'</span>'+((isMine(r)||ME_ADMIN)?'<button type="button" class="aq-rdel" data-delr>删除</button>':'')+'</p><p class="aq-rt">'+esc(r.text)+'</p></div>';});
      h+='</div>';}
    h+='<div class="aq-rf" hidden><textarea maxlength="300" rows="2" placeholder="写下你的回复（300 字以内）"></textarea><button type="button" class="btn solid" data-sendr>发送回复</button><p class="aq-rmsg"></p></div></article>';
    return h;
  }
  function render(){
    var a=QS.filter(function(q){return filter==='mine'?isMine(q):filter==='answered'?(RS[q._id]||[]).some(isAdmin):filter==='hot'?q.votes>0:true;});
    if(filter==='hot')a.sort(function(x,y){return (y.votes-x.votes)||(ts(y)-ts(x));});
    else if(filter==='all')a.sort(function(x,y){return ((y.pin||0)-(x.pin||0))||(ts(y)-ts(x));});   // 置顶的排在最前
    $('.ask-n').textContent=QS.length?'（'+QS.length+(more?'+':'')+'）':'';
    list.innerHTML=a.length?a.map(item).join(''):'<p class="ask-empty">'+(filter==='mine'?'你还没有提过问题。':filter==='answered'?'还没有管理员回答过的问题。':filter==='hot'?'还没有人点过“我也想知道”。看到想知道答案的问题，就点一下吧。':'还没有人提问，来做第一个提问的人吧！')+'</p>';
    $('.ask-more').hidden=!more||filter!=='all';
    var hot=P.querySelector('.chip[data-f="hot"]');if(hot)hot.hidden=MOCK;
    tier();
  }
  function load(append){
    if(busy)return;busy=true;
    var before=append&&QS.length?ts(QS[QS.length-1]):0;
    return store.list(before).then(function(a){
      more=a.length>=PAGE;QS=append?QS.concat(a):a;
      return store.replies(a.map(function(q){return q._id;}));
    }).then(function(rs){if(!append)RS={};rs.forEach(function(r){(RS[r.qid]=RS[r.qid]||[]).push(r);});busy=false;render();})
      .catch(function(e){busy=false;list.innerHTML='<p class="ask-empty err">'+esc(why(e))+'</p>';});
  }

  /* ---- 发问题 / 回复：基本防护 ---- */
  var BAD=/(加微|微信号|vx|v信|威信|QQ群|扣扣|代开|发票|贷款|网贷|博彩|彩票|棋牌|兼职|刷单|返利|https?:\/\/|www\.)/i;
  function check(t,kind){
    if(t.length<(kind==='q'?4:2))return kind==='q'?'问题太短了，再多写几个字吧。':'回复太短了。';
    if(BAD.test(t)||/1[3-9]\d{9}/.test(t))return '内容里有联系方式、链接或广告词，请修改后再发。';
    var day=new Date().toDateString(),k=kind+'day',c=(get(k)||'').split('|');var n=c[0]===day?+c[1]:0;
    if(n>=(kind==='q'?10:30))return '今天发得有点多了，明天再来吧。';
    var last=+(get(kind+'last')||0);if(Date.now()-last<20000)return '发得太快了，请稍等几秒再发。';
    return '';
  }
  function count(kind){var day=new Date().toDateString(),k=kind+'day',c=(get(k)||'').split('|');var n=c[0]===day?+c[1]:0;set(k,day+'|'+(n+1));set(kind+'last',String(Date.now()));}
  function name(){var n=$('.ask-name').value.trim();if(n)set('askname',n);return n;}
  function send(){
    var t=$('.ask-text').value.trim(),n=name(),err;
    if(!ready){msg.textContent='正在连接提问区，请稍等几秒再发。';return;}
    if(!n){msg.textContent='先给自己起个称呼吧（不用真名）。';$('.ask-name').focus();return;}
    if((err=check(t,'q'))){msg.textContent=err;return;}
    var b=$('.ask-send');b.disabled=true;msg.textContent='正在发送……';
    store.add('questions',{text:t,name:n,loc:LOC,allow:$('.ask-allow').checked}).then(function(d){
      count('q');$('.ask-text').value='';$('.ask-count').textContent='0 / 500';b.disabled=false;
      QS.unshift(d);RS[d._id]=[];filter='all';P.querySelectorAll('.ask-filter .chip[data-f]').forEach(function(c){c.classList.toggle('on',c.dataset.f==='all');});render();
      msg.textContent='✓ 已发出！大家都能看到了。';card.classList.add('sent');setTimeout(function(){card.classList.remove('sent');},1200);
      var el=list.querySelector('.aq');if(el)el.classList.add('fresh');
    }).catch(function(e){b.disabled=false;msg.textContent=why(e);});
  }
  function sendReply(art){
    var id=art.dataset.id,ta=art.querySelector('.aq-rf textarea'),m=art.querySelector('.aq-rmsg'),t=ta.value.trim(),n=name()||(ME_ADMIN?'整理者':''),err;
    if(!ready){m.textContent='正在连接提问区，请稍等几秒再发。';return;}
    if(!n){m.textContent='先在上面“你的称呼”里起个名字吧。';return;}
    if((err=check(t,'r'))){m.textContent=err;return;}
    m.textContent='正在发送……';
    store.add('replies',{qid:id,text:t,name:n,loc:LOC}).then(function(d){count('r');(RS[id]=RS[id]||[]).push(d);render();var a=list.querySelector('.aq[data-id="'+id+'"]');if(a){a.querySelector('.aq-rf').hidden=false;a.querySelector('.aq-rmsg').textContent='✓ 回复已发出';}})
      .catch(function(e){m.textContent=why(e);});
  }

  /* ---- 复制 ---- */
  function qText(q,i){
    var s=(i?i+'. ':'')+q.text.replace(/\s*\n\s*/g,' ')+'\n   —— '+(q.name||'匿名')+' · '+(q.loc||'地区未知')+' · '+fmt(ts(q));
    (RS[q._id]||[]).forEach(function(r){s+='\n   └ '+(isAdmin(r)?'【管理员回答】':(r.name||'匿名')+'：')+r.text.replace(/\s*\n\s*/g,' ');});
    return s;
  }
  function flash(el,t){var o=el.textContent;el.textContent=t;el.disabled=true;setTimeout(function(){el.textContent=o;el.disabled=false;},1400);}

  /* ---- 事件 ---- */
  P.addEventListener('click',function(e){
    var t=e.target,art=t.closest('.aq');
    if(t.closest('.ask-send'))return send();
    if(t.closest('.ask-locedit')){openLoc();return;}
    var chip=t.closest('.chip[data-f]');if(chip){filter=chip.dataset.f;P.querySelectorAll('.ask-filter .chip[data-f]').forEach(function(c){c.classList.toggle('on',c===chip);});render();return;}
    if(t.closest('.ask-refresh')){list.innerHTML='<p class="ask-empty">正在刷新……</p>';if(!started||!ready){started=false;open();}else load();return;}
    if(t.closest('.ask-more')){load(true);return;}
    if(t.closest('.ask-copyall')){
      var a=QS.filter(function(q){return filter==='mine'?isMine(q):filter==='answered'?(RS[q._id]||[]).some(isAdmin):filter==='hot'?q.votes>0:true;});
    if(filter==='hot')a.sort(function(x,y){return (y.votes-x.votes)||(ts(y)-ts(x));});
    else if(filter==='all')a.sort(function(x,y){return ((y.pin||0)-(x.pin||0))||(ts(y)-ts(x));});   // 置顶的排在最前
      if(!a.length)return;var b=t.closest('.ask-copyall');
      var s='【重大的启示预言 · 提问区】共 '+a.length+' 个问题（复制于 '+fmt(Date.now())+'）\n\n'+a.map(function(q,i){return qText(q,i+1);}).join('\n\n');
      q4copy(s).then(function(ok){flash(b,ok?'✓ 已复制 '+a.length+' 个问题':'复制失败，请重试');});return;
    }
    if(t.closest('.ask-adminbtn')){
      var s2=ME_ADMIN?('你已经是管理员 ✓\n身份码：'+uid+'\n\n你发的回复会显示为“管理员回答”，也可以删除任何一条问题或回复。'):('你的身份码：\n'+(uid||'（还没连上提问区）')+'\n\n把这串身份码发给网站制作者，绑定之后，你在这里发的回复会显示为“管理员回答”。');
      if(uid)q4copy(uid);window.alert(s2+(uid?'\n\n（身份码已复制）':''));return;
    }
    if(!art)return;
    var q=QS.filter(function(x){return x._id===art.dataset.id;})[0];if(!q)return;
    if(t.closest('[data-copyq]')){var cb=t.closest('[data-copyq]');q4copy(qText(q,0)).then(function(ok){flash(cb,ok?'✓ 已复制':'失败');});return;}
    if(t.closest('[data-vote]')){
      var vb=t.closest('[data-vote]'),on=!q.voted;if(vb.disabled)return;vb.disabled=true;
      store.vote(q._id,on).then(function(){var vs=H.S.votes[q._id]||[];q.votes=vs.length;q.voted=vs.indexOf(uid)>=0;render();},
        function(e){vb.disabled=false;window.alert(why(e));});return;
    }
    if(t.closest('[data-pin]')){
      store.pin(q._id,{pin:!q.pin}).then(function(){var x=H.S.questions.filter(function(y){return y.id===q._id;})[0];q.pin=(x&&x.pin)||0;render();},function(e){window.alert(why(e));});return;
    }
    if(t.closest('[data-reply]')){var f=art.querySelector('.aq-rf');f.hidden=!f.hidden;if(!f.hidden)f.querySelector('textarea').focus();return;}
    if(t.closest('[data-sendr]'))return sendReply(art);
    if(t.closest('[data-delq]')){if(!window.confirm('确定删除这个问题吗？删除后不能恢复。'))return;store.remove('questions',q._id).then(function(){QS=QS.filter(function(x){return x._id!==q._id;});render();}).catch(function(e){window.alert('删除没有成功：'+why(e));});return;}
    var rd=t.closest('[data-delr]');if(rd){var rid=rd.closest('.aq-r').dataset.rid;if(!window.confirm('确定删除这条回复吗？'))return;store.remove('replies',rid).then(function(){RS[q._id]=(RS[q._id]||[]).filter(function(x){return x._id!==rid;});render();}).catch(function(e){window.alert('删除没有成功：'+why(e));});}
  });
  P.addEventListener('change',function(e){
    var sel=e.target.closest('[data-featsel]');if(!sel)return;var art=sel.closest('.aq'),q=QS.filter(function(x){return x._id===art.dataset.id;})[0];if(!q)return;
    store.pin(q._id,{qa:sel.value}).then(function(){q.qa=sel.value;render();},function(e2){window.alert(why(e2));});
  });
  $('.ask-text').addEventListener('input',function(){$('.ask-count').textContent=this.value.length+' / 500';});
  // 先看大家的问题；要提问时再展开填写（按“我要提问”）
  var askWant=0;
  function openForm(focus){var card=$('.askcard'),ob=$('.ask-open');if(!card||!ob)return;card.classList.add('open');ob.setAttribute('aria-expanded','true');
    if(focus)setTimeout(function(){try{$('.ask-text').focus({preventScroll:true});}catch(e){$('.ask-text').focus();}},60);}
  if($('.ask-open'))$('.ask-open').addEventListener('click',function(){openForm(true);});
  document.addEventListener('click',function(e){if(e.target.closest('[data-askform]'))askWant=Date.now();},true);   // “去提问 →”：进来就展开填写

  function open(){
    if(Date.now()-askWant<3000)setTimeout(function(){openForm(false);var c=$('.askcard');if(c&&c.scrollIntoView)c.scrollIntoView({block:'center'});},200);
    if(started)return;started=true;
    $('.ask-name').value=get('askname')||'';
    afterLoad(function(){findLoc().then(showLoc);});   // 页面加载完再查地区，不拖慢页面（微信顶部进度条）
    store.init().then(function(){load();}).catch(function(e){list.innerHTML='<p class="ask-empty err">'+esc(why(e))+'</p>';started=false;});
  }
  window.q4ask={open:open};
  if(/^#ask(?:-|$)/.test(location.hash))open();
})();

/* ---------- 大家一起：新回答提醒 · 问题彩蛋新文章 · 读完打卡 · 讨论区 ---------- */
(function(){
  var H=window.Q4Hub;if(!H||!document.body.classList.contains('combined'))return;
  var get=H.get,set=H.set,D=window.Q4Today||{};
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function fmt(t){var d=new Date(t),z=function(n){return (n<10?'0':'')+n;};return (d.getMonth()+1)+'月'+d.getDate()+'日 '+z(d.getHours())+':'+z(d.getMinutes());}
  var DN={sab:'安息日下午',sun:'星期日',mon:'星期一',tue:'星期二',wed:'星期三',thu:'星期四',fri:'星期五',sum:'安息日课堂'};
  var AB={sab:'安',sun:'日',mon:'一',tue:'二',wed:'三',thu:'四',fri:'五',sum:'课'};

  /* 问题彩蛋分类标签（2026-10-23）：点一个类别只看这一类；再点“全部”恢复。只改 data-f，显示和隐藏都交给 CSS */
  document.addEventListener('click',function(e){var c=e.target.closest('.qchip');if(!c)return;var h=c.closest('.qahome');if(!h)return;
    h.dataset.f=c.dataset.f;h.querySelectorAll('.qchip').forEach(function(x){x.setAttribute('aria-pressed',x===c?'true':'false');});
    var sh=h.querySelector('.qshelves');if(sh&&sh.getBoundingClientRect().top<0)sh.scrollIntoView({block:'start'});});
  /* ===== 1. 提醒 ===== */
  var arts=[].slice.call(document.querySelectorAll('.lesson[id^="qa"]')).map(function(x){return x.id;}).filter(function(id){return /^qa\d+$/.test(id);});
  var EXT={};   // 独立网页的问答（例如 history.html）：卡片上有 data-art
  document.querySelectorAll('.qcard[data-art]').forEach(function(c){var id=c.dataset.art;EXT[id]={href:c.getAttribute('href'),title:c.dataset.title||''};if(arts.indexOf(id)<0)arts.push(id);});
  var seenArts=null;try{seenArts=JSON.parse(get('qaseen')||'null');}catch(e){}
  if(!seenArts){seenArts=arts.slice();set('qaseen',JSON.stringify(seenArts));}   // 第一次来：现有的文章都不算“新”
  var unseen=[];
  function newArts(){return arts.filter(function(id){return seenArts.indexOf(id)<0;});}
  function markArt(id){if(arts.indexOf(id)>=0&&seenArts.indexOf(id)<0){seenArts.push(id);set('qaseen',JSON.stringify(seenArts));paint();}}
  function compute(S){
    unseen=[];if(!H.uid||!S)return;
    var mine={},w=+get('rseen')||0;
    S.questions.forEach(function(q){if(q.uid===H.uid)mine[q.id]=1;});
    unseen=S.replies.filter(function(r){return mine[r.qid]&&r.uid!==H.uid&&r.ts>w;});
  }
  function markReplies(){
    if(!H.S)return;var mx=+get('rseen')||0;
    H.S.replies.forEach(function(r){if(r.ts>mx)mx=r.ts;});set('rseen',String(mx));unseen=[];paint();
  }
  function paint(){
    var na=newArts(),nr=unseen.length,adm=unseen.some(function(r){return r.admin;});
    document.querySelectorAll('a.btn.egg[href="#qa"],a.wbtn.egg,a.wtile.egg,[data-egg]').forEach(function(a){
      var b=a.querySelector('.nbadge');
      if(na.length||nr){if(!b){b=el('span','nbadge');a.appendChild(b);}b.textContent=nr?String(nr):'新';b.setAttribute('aria-label',nr?nr+' 条新回答':'有新文章');}
      else if(b)b.parentNode.removeChild(b);
    });
    document.querySelectorAll('.qcard[href]').forEach(function(c){c.classList.toggle('isnew',na.indexOf(c.dataset.art||c.getAttribute('href').slice(1))>=0);});
    var ae=document.querySelector('.askentry .ae-t');
    if(ae){var x=ae.querySelector('.ae-new');if(nr){if(!x){x=el('em','ae-new');ae.appendChild(x);}x.textContent='你的问题有 '+nr+' 条新回答'+(adm?'，管理员已回答':'');}else if(x)x.parentNode.removeChild(x);}
    var wn=document.querySelector('#welcome .wnews');
    if(wn){
      var h='';
      if(nr)h+='<a class="wnew" href="#ask"><span class="st">✦</span>你的问题有 <b>'+nr+'</b> 条新回答'+(adm?'，管理员已回答':'')+' →</a>';
      // 2026-10-30 用户：新文章不在这里逐条列出（太多、重复），由首页的“新上架”弹窗负责
      wn.innerHTML=h;wn.hidden=!h;
    }
    document.querySelectorAll('.snav a[data-t="ask"]').forEach(function(a){a.classList.toggle('hasnew',nr>0);});
  }
  function onRoute(){
    var h=decodeURIComponent(location.hash.slice(1));
    if(/^qa\d+/.test(h))markArt(h.split('-')[0]);
    if(/^ask(-|$)/.test(h)&&H.S)markReplies();
  }
  window.addEventListener('hashchange',onRoute);onRoute();paint();
  document.addEventListener('click',function(e){var a=e.target.closest('a[data-art]');if(a)markArt(a.dataset.art);});

  /* ===== 2. 读完打卡 ===== */
  var CUR_PRE=(D&&D.pre)||'q271l';
  var CK=/^(?:q\d{3})?l\d+-yw-(sab|sun|mon|tue|wed|thu|fri)$/;   // 打卡放在“学课原文”每天的最后；记录按 q271l1-sun / l1-sun
  var cheers=['愿主的话成为你脚前的灯、路上的光。（诗119:105）','“你的言语一解开，就发出亮光。”（诗119:130）','“我将你的话藏在心里，免得我得罪你。”（诗119:11）',
    '“人活着不是单靠食物，乃是靠上帝口里所出的一切话。”（太4:4）','“你们要查考圣经。”（约5:39）','“这些人……天天考查圣经。”（徒17:11）'];
  var days=[];
  function ckKey(sec){return sec.id.replace('-yw-','-');}
  function mineCk(k){if(get('ck:'+k)==='1')return true;var u=H.uid&&H.uid.slice(0,12);return !!(u&&H.S&&(H.S.checks[k]||[]).indexOf(u)>=0);}
  function nCk(k){return (H.S&&H.S.checks[k]||[]).length;}
  var CK_SHOW=10;   // 一天的打卡人数达到这么多才显示出来
  var CKI='<svg class="ic ck-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19.5 7"/></svg>';   // 打卡按钮上的勾
  function mountCk(){
    days=[].slice.call(document.querySelectorAll('.lesson article.ywday[id],.lesson .day[id]')).filter(function(s){return CK.test(s.id)||/^(?:q\d{3})?l\d+-sab$/.test(s.id);});
    days.forEach(function(sec){
      if(sec.querySelector('.ckin'))return;
      var box=el('div','ckin');box.dataset.ck=ckKey(sec);
      box.innerHTML='<p class="ck-q">这一天的学课读完了吗？</p><button type="button" class="btn solid ck-btn">'+CKI+'<span class="ck-l">读完了，打卡</span></button><p class="ck-n" aria-live="polite"></p><p class="ck-cheer" hidden></p>';
      var nav=[].slice.call(sec.children).filter(function(x){return x.classList.contains('btnrow');}).pop();
      sec.insertBefore(box,nav||null);
    });
  }
  mountCk();
  function paintCk(){
    days.forEach(function(sec){
      var box=sec.querySelector('.ckin');if(!box)return;var k=ckKey(sec),me=mineCk(k),n=Math.max(nCk(k),me?1:0),b=box.querySelector('.ck-btn');
      box.classList.toggle('done',me);var lab=b.querySelector('.ck-l'),lt=me?'你已打卡':'读完了，打卡';if(lab){if(lab.textContent!==lt)lab.textContent=lt;}else b.innerHTML=CKI+'<span class="ck-l">'+lt+'</span>';b.disabled=me;   // 只改文字：整块重写会把正在飞的金点抹掉
      box.querySelector('.ck-q').textContent=me?'这一天你已经读完了，真好！':'这一天的学课读完了吗？';
      box.querySelector('.ck-n').innerHTML=H.S&&n>=CK_SHOW?'已有 <b>'+n+'</b> 人读完这一天':'';   // 人少时不显示人数
    });
    weekCard();
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest('.ckin .ck-btn');if(!b||b.disabled)return;
    var box=b.closest('.ckin'),k=box.dataset.ck;
    set('ck:'+k,'1');b.disabled=true;paintCk();   // 先在本机记下，马上有反馈
    if(window.Q4Burst)Q4Burst(b);   // 打卡：按钮变绿，小金点散开
    if(window.q4lamb&&q4lamb.pop)q4lamb.pop();   // 打卡那一刻：下方弹出小羊，欢喜跳三下（2.2 秒后收起）
    var c=box.querySelector('.ck-cheer');c.textContent=cheers[Math.floor(Math.random()*cheers.length)];c.hidden=false;box.classList.add('pop');
    setTimeout(function(){box.classList.remove('pop');},900);
    H.post({op:'c',id:H.rid('c'),k:k}).then(paintCk,function(){/* 没联网也没关系：本机已记下；下次联网再补 */set('ckpend',JSON.stringify(pend().concat([k])));});
  });
  function pend(){try{return JSON.parse(get('ckpend')||'[]');}catch(e){return [];}}
  function flush(){var p=pend();if(!p.length||!H.ok)return;set('ckpend','[]');p.forEach(function(k,i){setTimeout(function(){H.post({op:'c',id:H.rid('c'),k:k}).catch(function(){set('ckpend',JSON.stringify(pend().concat([k])));});},i*400);});}
  // 欢迎页“本周共读”
  function weekCard(){
    var card=document.querySelector('#welcome .wtogether');if(!card){weekUI();return;}
    var no=D.no;if(!no){card.hidden=true;weekUI();return;}
    var keys=['sab','sun','mon','tue','wed','thu','fri'],mine=0;
    keys.forEach(function(x){if(mineCk(CUR_PRE+no+'-'+x))mine++;});
    card.querySelector('.wt-days').innerHTML=daysHtml(no);
    var msg=card.querySelector('.wt-msg');
    msg.innerHTML=mine===7?'第'+no+'课七天全部读完了，真好！':mine?'':'读完当天的学课原文，在文末点“读完了，打卡”，这一天就会打上金勾。';msg.hidden=!msg.innerHTML;
    card.hidden=false;
    weekUI();
  }
  /* 新设计：首页进度环、学课目录（本周卡片、双季时间线、各自全季进度）、侧栏本周、导航上读完的日子 */
  function dayT(n,k){var a=document.querySelector('#'+CUR_PRE+n+' .navrow[data-row="jd"] a[href="#'+CUR_PRE+n+'-'+k+'"] .t');return a?a.textContent:'';}
  function daysHtml(no){
    var keys=['sab','sun','mon','tue','wed','thu','fri'],h='';
    keys.forEach(function(x){var me=mineCk(CUR_PRE+no+'-'+x);h+='<a class="wt-d'+(me?' me':'')+(D.key===x?' today':'')+'" href="#'+CUR_PRE+no+'-yw-'+x+'" title="'+DN[x]+(me?' · 已读完':'')+'"><span class="wt-a">'+AB[x]+'</span><span class="wt-n">'+(me?'✓':'·')+'</span></a>';});
    return h;
  }
  var navCk=null;
  function weekUI(){
    var no=D.no,keys=['sab','sun','mon','tue','wed','thu','fri'],mine=0,i;
    if(no)keys.forEach(function(x){if(mineCk(CUR_PRE+no+'-'+x))mine++;});
    var ring=document.querySelector('#welcome .wring');
    if(ring){ring.hidden=!no;var fc=ring.querySelector('.fgc');if(fc)fc.style.strokeDashoffset=String(Math.round(169.6*(1-mine/7)*10)/10);var rn=ring.querySelector('.wr-n');if(rn)rn.textContent=mine+'/7';}
    var href=no?'#'+CUR_PRE+no+'-'+(D.key==='sum'?'':'yw-')+D.key:(D.before?'#'+CUR_PRE+'0':'#home');
    // 双季度时间线与各自全季进度条
    document.querySelectorAll('#home .qpanel').forEach(function(panel){
      var isCur=panel.dataset.qpanel==='q271',all=0;
      panel.querySelectorAll('.tl .card[data-l]').forEach(function(c){
        var lid=c.dataset.l,L=+(c.dataset.no||0),li=c.parentNode,cnt=0;
        for(i=0;i<7;i++)if(L&&mineCk(lid+'-'+keys[i]))cnt++;
        all+=cnt;
        c.querySelectorAll('.mdots i').forEach(function(d,j){d.classList.toggle('on',j<cnt);});
        c.classList.toggle('nock',!cnt);if(li&&li.classList)li.classList.toggle('full',cnt===7);
        var st=isCur?(D.after||(no&&L<no)?'done':(L===no||(!no&&D.before&&L===0))?'now':'future'):'done';
        if(li&&li.classList){li.classList.toggle('done',st==='done');li.classList.toggle('now',st==='now');li.classList.toggle('future',st==='future');}
      });
      var se=panel.querySelector('.season');
      if(se){se.querySelector('.bar i').style.transform='scaleX('+Math.min(1,all/91).toFixed(4)+')';se.querySelector('.s-read').textContent='读完打卡 '+all+' 天';}
    });
    // 学课目录：本周卡片（2027 Q1）
    var f=document.getElementById('hfeat'),card=no&&document.querySelector('.tl[data-q="q271"] .card[data-no="'+no+'"]');
    if(f){
      if(card){
        f.href=href;f.hidden=false;
        f.querySelector('.f-k').textContent='本周 · 第'+no+'课';
        f.querySelector('.f-t').textContent=card.querySelector('.ct').textContent;
        f.querySelector('.f-d').textContent=(card.querySelector('.cdd')||{}).textContent+' · 读完一天就打卡';
        f.querySelector('.f-mt').textContent='“'+(card.dataset.mem||'')+'”';f.querySelector('.f-mr').textContent=(card.dataset.memref||'')+' · 存心节';
        f.querySelector('.fdays').innerHTML=daysHtml(no);
        f.querySelector('.f-go').textContent=D.sabbath?'今日安息日学课堂 · 知信行':'继续：'+DN[D.key]+(D.key!=='sab'&&dayT(no,D.key)?' · '+dayT(no,D.key):'');
      }else f.hidden=true;
    }
    // 电脑侧栏：本周
    var sw=document.querySelector('.side .sweek');
    if(sw){sw.hidden=!no;if(no&&card){sw.href=href;sw.querySelector('.sw-k').textContent='本周 · 第'+no+'课';sw.querySelector('.sw-t').textContent=card.querySelector('.ct').textContent;
      sw.querySelector('.bar i').style.transform='scaleX('+(mine/7).toFixed(4)+')';
      var mn=window.Q4Week&&Q4Week.total?Math.floor(Q4Week.total()/60):0;sw.querySelector('.sw-m').textContent='已读 '+mine+'/7 天 · 本周 '+mn+' 分钟';}}
    // 导航：读完打卡的日子打个勾
    if(!navCk){navCk={};document.querySelectorAll('.nav a[href^="#l"],.nav a[href^="#q"]').forEach(function(a){var m=/^#((?:q\d{3})?l\d+)-(?:yw-)?(sab|sun|mon|tue|wed|thu|fri)$/.exec(a.getAttribute('href'));if(m)(navCk[m[1]+'-'+m[2]]=navCk[m[1]+'-'+m[2]]||[]).push(a);});}
    Object.keys(navCk).forEach(function(k){var me=mineCk(k);navCk[k].forEach(function(a){if(a.classList.contains('ckd')!==me)a.classList.toggle('ckd',me);});});
  }

  /* ===== 3. 讨论区：把“写下我的回答”分享给大家 ===== */
  function mountNotes(){
    var notes=[].slice.call(document.querySelectorAll('.lesson .my textarea[data-k]')).filter(function(t){return /^(?:q\d{3})?l\d+-(sab|sun|mon|tue|wed|thu|fri)-[qe]\d+$/.test(t.dataset.k);});
    notes.forEach(function(ta){
      var my=ta.closest('.my');if(my.nextSibling&&my.nextSibling.classList&&my.nextSibling.classList.contains('dsc'))return;
      var box=el('div','dsc');box.dataset.dk=ta.dataset.k;
      box.innerHTML='<div class="dsc-bar"><button type="button" class="dsc-tg" aria-expanded="false">'+Q4I.chat+'大家的回答</button><button type="button" class="dsc-sh">分享我的回答</button></div>'+
        '<div class="dsc-form" hidden><label><span>你的称呼（大家看到的名字，不用真名）</span><input class="dsc-name" maxlength="16"></label>'+
        '<p class="dsc-tip">分享后所有人都能看到这条回答，以及你的称呼和地区（省市）。</p><p class="dsc-btns"><button type="button" class="btn ghost dsc-cancel">取消</button><button type="button" class="btn solid dsc-go">确认分享</button></p></div>'+
        '<p class="dsc-msg" role="status"></p><div class="dsc-list" hidden></div>';
      my.parentNode.insertBefore(box,my.nextSibling);
    });
  }
  mountNotes();
  window.addEventListener('q4:hydrate',function(){navCk=null;mountCk();mountNotes();paintCk();paintAll();});
  function answersOf(k){return H.S?H.S.answers.filter(function(a){return a.k===k;}):[];}
  function votesOf(id){return (H.S&&H.S.votes[id])||[];}
  function paintDsc(box){
    var k=box.dataset.dk,list=answersOf(k),tg=box.querySelector('.dsc-tg'),open=tg.getAttribute('aria-expanded')==='true';
    tg.innerHTML=Q4I.chat+'大家的回答'+(H.S?(list.length?' · <b>'+list.length+'</b>':' · 还没有'):'');
    var L=box.querySelector('.dsc-list');L.hidden=!open;if(!open)return;
    if(!H.S){L.innerHTML='<p class="dsc-empty">正在读取……</p>';return;}
    if(!list.length){L.innerHTML='<p class="dsc-empty">还没有人分享回答。写下你的回答后，点“分享我的回答”，帮助大家一起思考。</p>';return;}
    list=list.slice().sort(function(a,b){return votesOf(b.id).length-votesOf(a.id).length||a.ts-b.ts;});
    L.innerHTML=list.map(function(a){
      var vs=votesOf(a.id),mine=H.uid&&a.uid===H.uid,on=H.uid&&vs.indexOf(H.uid)>=0;
      return '<div class="dsc-a'+(mine?' mine':'')+'" data-aid="'+esc(a.id)+'"><p class="dsc-h"><b>'+esc(a.name)+'</b>'+(mine?'<i>我</i>':'')+'<span>'+esc(a.loc||'')+(a.loc?' · ':'')+esc(fmt(a.ts))+'</span></p>'+
        '<p class="dsc-t">'+esc(a.text)+'</p><p class="dsc-f"><button type="button" class="dsc-v'+(on?' on':'')+'" aria-pressed="'+(on?'true':'false')+'">'+Q4I.up+'有帮助'+(vs.length?' <b>'+vs.length+'</b>':'')+'</button>'+
        ((mine||H.admin)?'<button type="button" class="dsc-del">删除</button>':'')+'</p></div>';
    }).join('');
  }
  function paintAll(){document.querySelectorAll('.dsc').forEach(paintDsc);}
  function say(box,t){box.querySelector('.dsc-msg').textContent=t||'';}
  function share(box){
    var ta=document.querySelector('.my textarea[data-k="'+box.dataset.dk+'"]'),text=(ta&&ta.value||'').trim(),name=(box.querySelector('.dsc-name').value||'').trim();
    if(text.length<2){say(box,'先在上面“写下我的回答”里写几句，再分享。');var d=ta&&ta.closest('details');if(d){d.open=true;ta.focus();}return;}
    if(text.length>500){say(box,'回答太长了，分享的部分请控制在 500 字以内。');return;}
    if(!name){box.querySelector('.dsc-name').focus();say(box,'先填一个称呼。');return;}
    set('askname',name);say(box,'正在分享……');
    var go=box.querySelector('.dsc-go');go.disabled=true;
    H.post({op:'a',id:H.rid('a'),k:box.dataset.dk,name:name,loc:get('askloc')||'',text:text}).then(function(){
      go.disabled=false;box.querySelector('.dsc-form').hidden=true;say(box,'✓ 已分享，大家都能看到了。');
      box.querySelector('.dsc-tg').setAttribute('aria-expanded','true');paintDsc(box);
    },function(e){go.disabled=false;say(box,H.why(e));});
  }
  document.addEventListener('click',function(e){
    var box=e.target.closest('.dsc');if(!box)return;var t=e.target;
    if(t.closest('.dsc-tg')){var tg=box.querySelector('.dsc-tg'),o=tg.getAttribute('aria-expanded')!=='true';tg.setAttribute('aria-expanded',o?'true':'false');paintDsc(box);if(o&&!H.S)start(true);return;}
    if(t.closest('.dsc-sh')){var f=box.querySelector('.dsc-form');f.hidden=!f.hidden;say(box,'');var ni=box.querySelector('.dsc-name');if(!ni.value)ni.value=get('askname')||'';if(!f.hidden)(ni.value?box.querySelector('.dsc-go'):ni).focus();return;}
    if(t.closest('.dsc-cancel')){box.querySelector('.dsc-form').hidden=true;say(box,'');return;}
    if(t.closest('.dsc-go')){share(box);return;}
    var a=t.closest('.dsc-a');if(!a)return;var id=a.dataset.aid;
    if(t.closest('.dsc-v')){var vb=t.closest('.dsc-v'),on=vb.getAttribute('aria-pressed')!=='true';vb.disabled=true;
      H.post({op:'v',id:H.rid('v'),target:id,on:on}).then(function(){paintDsc(box);},function(e2){vb.disabled=false;say(box,H.why(e2));});return;}
    if(t.closest('.dsc-del')){if(!window.confirm('确定删除这条回答吗？'))return;
      H.post({op:'d',id:H.rid('d'),target:id}).then(function(){paintDsc(box);},function(e2){say(box,H.why(e2));});}
  });

  /* ===== 读取数据：页面加载完以后再读，不拖慢页面 ===== */
  var started=false;
  function start(force){
    if(!H.ok)return;if(started&&!force)return;started=true;
    H.load(force).then(function(){flush();},function(){paintCk();});
  }
  H.on(function(S){compute(S);if(/^#ask(-|$)/.test(location.hash))markReplies();else paint();paintCk();paintAll();});
  window.Q4Comm={paint:paintCk};   // 账号同步来的打卡马上显示
  // 欢迎页“本站累计访问 N 人次” = 起点（以前不蒜子上的数字）+ 之后的访问
  var vis=document.querySelector('#welcome .wvisits');
  if(vis)H.on(function(S){var n=(S.hits0||+vis.dataset.base||0)+(S.hits||0),sp=vis.querySelector('span');if(n>0){sp.querySelector('b').textContent=n;sp.hidden=false;}});
  paintCk();
  // 脚本在网页最后，运行时页面已经出来了：不等字体、图片全部下载完（网速慢时要好久），马上去读数据
  setTimeout(function(){start(false);},200);setTimeout(H.hit,1500);
})();

/* ---------- 阅读工具：字号 · 夜间模式 · 全文搜索 · 朗读 · 继续上次阅读 ---------- */
(function(){
  if(!document.body.classList.contains('combined'))return;
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);}catch(e){}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  var de=document.documentElement,reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function sheet(cls,label,inner){   // 统一样式的弹出面板（沿用“返回主页”确认框的外观）
    var s=el('div','hconf rsheet '+cls);s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.setAttribute('aria-label',label);s.hidden=true;
    s.innerHTML='<div class="hconf-bg" data-close></div><div class="hconf-card"><button type="button" class="rs-x" data-close aria-label="关闭">×</button><div class="rs-body">'+inner+'</div></div>';document.body.appendChild(s);
    s.addEventListener('click',function(e){if(e.target.closest('[data-close]'))close(s);});
    s.addEventListener('keydown',function(e){if(e.key==='Escape')close(s);});
    return s;
  }
  function open(s){s.hidden=false;void s.offsetWidth;s.classList.add('open');de.classList.add('sheetopen');}
  function close(s){s.classList.remove('open');de.classList.remove('sheetopen');setTimeout(function(){s.hidden=true;},220);}

  /* ===== 字号与夜间模式 ===== */
  var FS=[[0.9,'小'],[1,'标准'],[1.12,'大'],[1.25,'特大'],[1.4,'超大']],THEMES=[['auto','跟随手机'],['light','白天'],['dark','夜间']],RATES=[['0.8','慢'],['1','正常'],['1.25','快']];
  var RS=sheet('rset','阅读设置','<h3>阅读设置</h3>'+
    '<p class="rs-k">字号</p><div class="rs-seg rs-fs">'+FS.map(function(f,i){return '<button type="button" data-fs="'+f[0]+'" style="font-size:'+(13+i*2)+'px">'+f[1]+'</button>';}).join('')+'</div>'+
    '<p class="rs-prev">“你的话是我脚前的灯，是我路上的光。”（诗119:105）</p>'+
    '<p class="rs-k">夜间模式</p><div class="rs-seg rs-th">'+THEMES.map(function(t){return '<button type="button" data-th="'+t[0]+'">'+t[1]+'</button>';}).join('')+'</div>'+
    '<p class="rs-k">朗读速度</p><div class="rs-seg rs-rate">'+RATES.map(function(r){return '<button type="button" data-rate="'+r[0]+'">'+r[1]+'</button>';}).join('')+'</div>'+
    '<p class="rs-note">设置保存在这台设备上；登录账号后，会同步到你的其他设备。</p><div class="hconf-btns one"><button type="button" class="ok" data-close>完成</button></div>');
  function fs(){return +(get('fs')||1);}
  function theme(){return get('theme')||'auto';}
  function rate(){return get('rate')||'1';}
  function applyFs(v){if(v===1)de.style.removeProperty('--fs');else de.style.setProperty('--fs',String(v));}
  function applyTh(t){if(t==='light'||t==='dark')de.setAttribute('data-theme',t);else de.removeAttribute('data-theme');}
  function paintRS(){
    RS.querySelectorAll('[data-fs]').forEach(function(b){b.classList.toggle('on',+b.dataset.fs===fs());});
    RS.querySelectorAll('[data-th]').forEach(function(b){b.classList.toggle('on',b.dataset.th===theme());});
    RS.querySelectorAll('[data-rate]').forEach(function(b){b.classList.toggle('on',b.dataset.rate===rate());});
  }
  RS.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.dataset.fs){set('fs',b.dataset.fs);applyFs(+b.dataset.fs);}
    if(b.dataset.th){set('theme',b.dataset.th);applyTh(b.dataset.th);}
    if(b.dataset.rate){set('rate',b.dataset.rate);if(T.on&&T.u)T.rate=+b.dataset.rate;}
    paintRS();
  });
  applyFs(fs());applyTh(theme());

  /* ===== 搜索、字号的入口：首页右上角、学课顶栏、电脑侧栏、“我的”面板（新设计里不再有浮动按钮） ===== */
  document.addEventListener('click',function(e){
    if(e.target.closest('[data-rsettings]')){e.preventDefault();paintRS();open(RS);}
    else if(e.target.closest('[data-rsearch]')){e.preventDefault();openSearch();}
    else if(e.target.closest('[data-rresume]')){e.preventDefault();resume();}
  });

  /* ===== 在哪里：给搜索结果、继续阅读用的“第几课 · 星期几” ===== */
  var SEC='section.day,article.ywday,article.qna,section.ov';
  function lessonName(L){
    var m=/^(?:q\d{3})?l(\d+)$/.exec(L.id);if(m){if(m[1]==='0')return '本季导言';var c=document.querySelector('.card[href="#'+L.id+'"] .ct');return '第'+m[1]+'课'+(c?'《'+c.textContent.trim()+'》':'');}
    if(/^qa\d+$/.test(L.id)){var h=L.querySelector('.qna h1');return '问题彩蛋《'+(h?h.textContent.trim():'')+'》';}
    return L.dataset.title||'';
  }
  function where(x){
    var L=x.closest('.lesson');if(!L)return null;var sec=x.closest(SEC),label=lessonName(L);
    if(sec&&sec.matches('section.day,article.ywday')){var dn=sec.querySelector('.when .dn');label+=' · '+(dn?dn.textContent.trim():'')+(sec.matches('.ywday')?' · 学课原文':'');}
    return {a:(sec&&sec.id)||L.id,label:label,sec:sec||L};
  }
  var BLK='h1,h2,h3,p,li,blockquote,td';
  var SKIP='.lessonbar,.nav,.ckin,.dsc,.my,.btnrow,.qshare,nav,footer,.askpage,.vpool,.cover .from,.when,.yqlink,script,style';   // 和 tts/speech.py 的分段规则一致
  function blocks(root){
    return [].slice.call(root.querySelectorAll(BLK)).filter(function(b){
      if(b.closest(SKIP))return false;if(b.tagName!=='P'&&b.querySelector('p,li'))return false;return true;
    });
  }

  /* ===== 继续上次阅读 ===== */
  var lastSave=0,saveT=null;
  function cur(){var h=decodeURIComponent(location.hash.slice(1));return /^((?:q\d{3})?l\d+|qa\d+)(-|$)/.test(h);}
  function remember(){
    if(!cur()||de.classList.contains('wopen'))return;
    var y=Math.round(innerHeight*0.35),x=document.elementFromPoint(innerWidth/2,y);if(!x)return;
    var w=where(x);if(!w)return;
    var list=blocks(w.sec),i=-1;   // 取屏幕这一高度上的第一段（引文框、列表等都算）
    for(var k=0;k<list.length;k++){var rc=list[k].getBoundingClientRect();if(rc.height&&rc.bottom>y){i=k;break;}}
    if(i<0)return;
    set('resume',JSON.stringify({a:w.a,i:i,label:w.label,ts:Date.now()}));paintResume();
  }
  addEventListener('scroll',function(){clearTimeout(saveT);saveT=setTimeout(remember,700);},{passive:true});
  window.Q4Remember=function(){clearTimeout(saveT);remember();};
  function saved(){try{var r=JSON.parse(get('resume')||'null');return r&&document.getElementById(r.a)?r:null;}catch(e){return null;}}
  function jump(a,target){
    var go=function(){if(target){target.scrollIntoView({block:'center'});target.classList.add('hit');setTimeout(function(){target.classList.remove('hit');},2400);}};
    if(decodeURIComponent(location.hash.slice(1))!==a){location.hash=a;setTimeout(go,420);}else go();
  }
  function resume(){
    var r=saved();if(!r)return;var sec=document.getElementById(r.a);
    var W=document.getElementById('welcome');if(W&&!W.hidden){var x=W.querySelector('[data-wclose]');if(x)x.click();}
    jump(r.a,blocks(sec)[r.i]||null);
  }
  function paintResume(){
    var r=saved(),w=document.querySelector('#welcome .wresume'),hb=document.querySelector('[data-rresume]');
    if(w){if(r){w.innerHTML='<a href="#'+esc(r.a)+'" data-rresume>'+Q4I.book+'继续上次阅读：'+esc(r.label)+' →</a>';w.hidden=false;}else w.hidden=true;}
    if(hb)hb.hidden=!r;
  }
  paintResume();
  window.Q4Reader={fs:function(v){applyFs(+v||1);},th:applyTh,resume:paintResume,saved:saved};   // 账号同步来的设置、阅读位置马上生效

  /* ===== 全文搜索 ===== */
  var SS=sheet('rsearch','搜索全季内容','<h3>搜索全季内容</h3><p class="sr-tip">13 课解读、学课原文、问题彩蛋都能搜。多个词用空格分开。</p>'+
    '<form class="sr-f" role="search"><input type="search" class="sr-q" placeholder="例如：但以理 异象" enterkeyhint="search" autocomplete="off"><button type="submit" class="btn solid">搜索</button></form>'+
    '<p class="sr-n" role="status"></p><div class="sr-list"></div><div class="hconf-btns one"><button type="button" data-close>关闭</button></div>');
  var IDX=null;
  function index(){
    if(IDX)return IDX;IDX=[];
    document.querySelectorAll('.lesson').forEach(function(L){
      if(L.id==='ask')return;
      blocks(L).forEach(function(b){var t=b.textContent.replace(/\s+/g,' ').trim();if(t.length<2)return;IDX.push({el:b,t:t,low:t.toLowerCase()});});
    });
    return IDX;
  }
  window.addEventListener('q4:hydrate',function(){IDX=null;});
  function snip(t,terms){
    var low=t.toLowerCase(),i=low.indexOf(terms[0]),a=Math.max(0,i-24),s=(a?'…':'')+t.slice(a,a+90)+(a+90<t.length?'…':'');
    var h=esc(s);terms.forEach(function(w){if(!w)return;h=h.replace(new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),function(m){return '<mark>'+m+'</mark>';});});return h;
  }
  var hits=[];
  function search(q){
    var terms=q.toLowerCase().split(/\s+/).filter(Boolean),n=SS.querySelector('.sr-n'),list=SS.querySelector('.sr-list');
    if(!terms.length){n.textContent='';list.innerHTML='';return;}
    hits=index().filter(function(x){return terms.every(function(w){return x.low.indexOf(w)>=0;});});
    n.textContent=hits.length?'找到 '+hits.length+' 处'+(hits.length>80?'，先显示前 80 处':''):'没有找到。换个说法，或少写几个字试试。';
    var groups=[],last=null;
    hits.slice(0,80).forEach(function(x,i){var w=where(x.el);if(!w)return;if(!last||last.label!==w.label){last={label:w.label,items:[]};groups.push(last);}last.items.push('<button type="button" class="sr-hit" data-i="'+i+'">'+snip(x.t,terms)+'</button>');});
    list.innerHTML=groups.map(function(g){return '<p class="sr-g">'+esc(g.label)+'</p>'+g.items.join('');}).join('');
  }
  SS.querySelector('.sr-f').addEventListener('submit',function(e){e.preventDefault();var q=SS.querySelector('.sr-q');search(q.value);q.blur();set('lastq',q.value);});
  var typing=null;SS.querySelector('.sr-q').addEventListener('input',function(){var v=this.value;clearTimeout(typing);typing=setTimeout(function(){if(v.trim().length>=2)search(v);},350);});
  SS.querySelector('.sr-list').addEventListener('click',function(e){
    var b=e.target.closest('.sr-hit');if(!b)return;var x=hits[+b.dataset.i];if(!x)return;var w=where(x.el);
    close(SS);var W=document.getElementById('welcome');if(W&&!W.hidden){var c=W.querySelector('[data-wclose]');if(c)c.click();}
    var d=x.el.closest('details');if(d)d.open=true;
    jump(w.a,x.el);
  });
  function openSearch(){
    open(SS);var q=SS.querySelector('.sr-q');if(!q.value&&get('lastq'))q.value=get('lastq');setTimeout(function(){q.focus();if(q.value)q.select();},80);
    if(window.Q4EnsureAllCur){
      var n=SS.querySelector('.sr-n'),had=!q.value;
      if(had)n.textContent='正在载入全季 13 课搜索索引……';
      window.Q4EnsureAllCur().then(function(){if(q.value.trim().length>=1)search(q.value);else if(had)n.textContent='';});
    }
  }
  window.Q4Tools={search:openSearch,sheet:sheet,open:open,close:close};

  /* ===== 朗读：优先播放预先录好的自然人声（微信里也能听）；没有录音的部分用手机自带的语音 ===== */
  var SY=window.speechSynthesis,canSY=!!(SY&&window.SpeechSynthesisUtterance);
  var AC=document.querySelector('[data-audio]'),AUD=AC?AC.dataset.audio:'',AIDS={},AIDX=null;
  if(AC)(AC.dataset.audioIds||'').split(' ').forEach(function(x){if(x)AIDS[x]=1;});
  function unitId(root){return root.id||((root.closest('.lesson')||{}).id)||'';}
  function fpOf(b){return b.textContent.replace(/\s+/g,'').slice(0,12);}
  function fph(list){var s=list.join('|'),h=0x811c9dc5;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);h=Math.imul((h^(c&255))>>>0,0x01000193)>>>0;h=Math.imul((h^(c>>>8))>>>0,0x01000193)>>>0;}return ('0000000'+h.toString(16)).slice(-8);}
  if(canSY||AUD){
    var bar=el('div','ttsbar');bar.hidden=true;bar.setAttribute('role','region');bar.setAttribute('aria-label','朗读');
    bar.innerHTML='<i class="tt-pg" aria-hidden="true"><b></b></i><span class="tt-t">正在朗读</span><span class="tt-tm"></span><button type="button" class="tt-pp" aria-label="暂停">❚❚</button><button type="button" class="tt-rate" aria-label="朗读速度"></button><button type="button" class="tt-x" aria-label="停止朗读">✕</button>';
    document.body.appendChild(bar);
    var ppB=bar.querySelector('.tt-pp'),tmS=bar.querySelector('.tt-tm'),pgB=bar.querySelector('.tt-pg b'),ttS=bar.querySelector('.tt-t');
    var T={on:false,mode:'',root:null,title:'',rate:+rate()};
    function setPP(playing){ppB.textContent=playing?'❚❚':'▶';ppB.setAttribute('aria-label',playing?'暂停':'继续');}
    function setRateLabel(){var r=String(T.rate);bar.querySelector('.tt-rate').textContent=(RATES.filter(function(x){return x[0]===r;})[0]||['','正常'])[1]+'速';}
    function inView(b){var r=b.getBoundingClientRect();return r.top>60&&r.bottom<innerHeight-90;}
    function mark(b,scroll){document.querySelectorAll('.speaking').forEach(function(x){x.classList.remove('speaking');});if(b){b.classList.add('speaking');if(scroll!==false&&!inView(b))b.scrollIntoView({block:'center',behavior:reduced?'auto':'smooth'});}}
    function mmss(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
    function short(t){return t.replace(/《[^》]*》/,'').replace(/学课原文$/,'原文');}   // 底部条上放得下：第1课 · 星期四 · 原文
    function show(title){ttS.textContent=short(title);tmS.textContent='';pgB.style.transform='scaleX(0)';setPP(true);setRateLabel();bar.hidden=false;de.classList.add('ttson');}

    /* --- 录好的声音 --- */
    var A=null,AT=null;   // AT：每段开始的秒数（和网页段落对得上时才有）
    function media(title){
      if(!('mediaSession' in navigator))return;
      try{navigator.mediaSession.metadata=new MediaMetadata({title:title,artist:'重大的启示预言 · 学课朗读',album:'安息日学研经指引'});
        navigator.mediaSession.setActionHandler('play',function(){if(A)A.play();});
        navigator.mediaSession.setActionHandler('pause',function(){if(A)A.pause();});
        navigator.mediaSession.setActionHandler('seekbackward',function(){if(A)A.currentTime=Math.max(0,A.currentTime-10);});
        navigator.mediaSession.setActionHandler('seekforward',function(){if(A)A.currentTime=Math.min(A.duration||1e9,A.currentTime+10);});
      }catch(e){}
    }
    function playAudio(root,title,id){
      var list=blocks(root),cur=-1;
      if(!A){A=new Audio();A.preload='auto';
        A.addEventListener('timeupdate',function(){
          if(T.mode!=='a')return;var t=A.currentTime,d=A.duration||0;
          tmS.textContent=mmss(t)+(d?' / '+mmss(d):'');pgB.style.transform='scaleX('+(d?Math.min(1,t/d):0).toFixed(4)+')';
          if(!AT)return;var i=-1;for(var k=0;k<AT.length;k++){if(AT[k]>=0&&AT[k]<=t+0.15)i=k;}
          if(i!==T.cur){T.cur=i;mark(T.list[i]||null);}
        });
        A.addEventListener('playing',function(){if(T.mode==='a'){ttS.textContent=short(T.title);setPP(true);}});
        A.addEventListener('waiting',function(){if(T.mode==='a')ttS.textContent='正在加载声音……';});
        A.addEventListener('pause',function(){if(T.mode==='a')setPP(false);});
        A.addEventListener('ended',function(){if(T.mode!=='a')return;var r=T.root;stop();var ck=r&&r.querySelector('.ckin');
          if(ck&&!ck.classList.contains('done')){ck.scrollIntoView({block:'center',behavior:reduced?'auto':'smooth'});ck.classList.add('pop');setTimeout(function(){ck.classList.remove('pop');},1600);}});
        A.addEventListener('error',function(){if(T.mode!=='a')return;var r=T.root,ti=T.title;stop();
          if(canSY)speak(r,ti);else window.alert('朗读声音没有加载成功，请检查网络后再试一次。');});
      }
      AT=null;T={on:true,mode:'a',root:root,title:title,rate:+rate(),list:list,cur:-1};
      A.src=AUD+id+'.mp3';A.playbackRate=T.rate;try{A.defaultPlaybackRate=T.rate;}catch(e){}
      show(title);media(title);
      var pr=A.play();if(pr&&pr.catch)pr.catch(function(){if(T.mode==='a')setPP(false);});   // 被浏览器拦下时，点 ▶ 就能开始
      var useMeta=function(m){if(m&&T.mode==='a'&&T.root===root&&m.h===fph(list.map(fpOf))&&m.t&&m.t.length===list.length)AT=m.t;};
      if(AIDX&&AIDX[id])useMeta(AIDX[id]);
      else if(window.fetch)fetch(AUD+id+'.json').then(function(r){return r.ok?r.json():null;}).then(useMeta).catch(function(){});
    }

    /* --- 手机自带的语音（没有录音时） --- */
    var voice=null;
    function pickVoice(){if(!canSY)return;var vs=SY.getVoices()||[];voice=vs.filter(function(v){return /^zh[-_]CN/i.test(v.lang);})[0]||vs.filter(function(v){return /^zh/i.test(v.lang)&&!/HK|TW/i.test(v.lang);})[0]||vs.filter(function(v){return /^zh/i.test(v.lang);})[0]||null;}
    if(canSY){pickVoice();if(SY.addEventListener)SY.addEventListener('voiceschanged',pickVoice);}
    function speakable(t){return t.replace(/(\d+)\s*[:：]\s*(\d+)(?:\s*[-–]\s*(\d+))?/g,function(m,c,v,v2){return c+'章'+v+'节'+(v2?'到'+v2+'节':'');}).replace(/看参考解答|↩\s*回到原文问题|https?[:：]\/\/\S+/g,'').replace(/[→↔✦❚─]/g,'，').replace(/\s+/g,' ').trim();}
    function pieces(t){var out=[];t.replace(/([。！？；])/g,'$1\u0001').split('\u0001').forEach(function(s){if(out.length&&(out[out.length-1]+s).length<120)out[out.length-1]+=s;else out.push(s);});return out.filter(function(s){return s.trim();});}
    function next(){
      if(!T.on||T.mode!=='s')return;if(T.i>=T.q.length){stop();return;}
      var item=T.q[T.i++];mark(item.b);
      var u=new SpeechSynthesisUtterance(item.t);u.lang='zh-CN';try{if(voice)u.voice=voice;}catch(e){}u.rate=T.rate;T.u=u;
      u.onstart=function(){T.started=true;};
      u.onend=function(){if(T.u===u)next();};
      u.onerror=function(e){if(T.u===u&&e.error!=='interrupted'&&e.error!=='canceled')next();};
      SY.speak(u);
    }
    function speak(root,title){
      var q=[];
      blocks(root).forEach(function(b){if(!b.offsetParent)return;pieces(speakable(b.textContent)).forEach(function(t){q.push({b:b,t:t});});});
      if(!q.length)return;T={on:true,mode:'s',root:root,title:title,q:q,i:0,u:null,started:false,rate:+rate()};
      show(title);next();
      setTimeout(function(){if(T.on&&T.mode==='s'&&!T.started&&!SY.speaking){stop();window.alert('这个浏览器暂时不支持朗读。可以换手机自带的浏览器（如 Safari）打开试试。');}},4000);
    }

    function start(root,title){
      stop();var id=unitId(root);try{window.dispatchEvent(new Event('q4:tts'));}catch(e){}
      if(AUD&&AIDS[id])playAudio(root,title,id);else if(canSY)speak(root,title);
    }
    function stop(){
      if(T.mode==='a'&&A){try{A.pause();}catch(e){}}
      if(T.mode==='s'){try{SY.cancel();}catch(e){}}
      T={on:false,mode:'',root:null,title:'',rate:+rate()};AT=null;mark(null);bar.hidden=true;de.classList.remove('ttson');
    }
    bar.addEventListener('click',function(e){
      if(e.target.closest('.tt-x'))stop();
      else if(e.target.closest('.tt-pp')){
        if(T.mode==='a'){if(A.paused){A.play();}else A.pause();}
        else if(T.mode==='s'){if(SY.paused){SY.resume();setPP(true);}else{SY.pause();setPP(false);}}
      }
      else if(e.target.closest('.tt-rate')){var i=RATES.map(function(r){return r[0];}).indexOf(String(T.rate));T.rate=+RATES[(i+1)%RATES.length][0];set('rate',String(T.rate));setRateLabel();
        if(T.mode==='a'){A.playbackRate=T.rate;}
        else if(T.mode==='s'&&T.on){T.i=Math.max(0,T.i-1);T.u=null;SY.cancel();setTimeout(next,60);}}
    });
    // 进度条：点一下跳到那里
    bar.querySelector('.tt-pg').addEventListener('click',function(e){if(T.mode!=='a'||!A.duration)return;var r=this.getBoundingClientRect();A.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*A.duration;});
    window.addEventListener('hashchange',function(){if(T.on)stop();});
    window.addEventListener('q4:music',function(){if(T.on)stop();});   // 开始放音乐就停止朗读
    // 每一天的解读、每一天的学课原文、每篇问题彩蛋都加一个“朗读”按钮（只有录好声音、或手机支持朗读时才显示）
    var SLOTS=[];
    function addBtn(where,root,title){
      var rec=AUD&&AIDS[unitId(root)],b=root._tts;
      if(!rec&&!canSY)return;
      if(typeof where==='function')where=where();   // 标题下原本没有按钮行（全季总览、本课总结）时，需要时再加一行
      if(!b){b=el('button','btn ttsbtn');b.type='button';b.addEventListener('click',function(){start(root,title);});where.insertBefore(b,where.firstChild);root._tts=b;}
      b.classList.toggle('rec',!!rec);b.innerHTML=(rec?'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.5"/></svg>听朗读':'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>朗读');
    }
    function collectTtsSlots(){
      document.querySelectorAll('section.day').forEach(function(s){
        if(s._ttsReg)return;s._ttsReg=1;
        var h=s.querySelector('.dayhead'),r=h&&h.querySelector('.btnrow'),w=where(s);if(!h||!w)return;
        if(!r)r=function(){var x=h.querySelector('.btnrow');if(!x){x=el('p','btnrow');h.appendChild(x);}return x;};
        SLOTS.push([r,s,w.label+(/^(?:q\d{3})?l0-|-sum$/.test(s.id)?'':' · 解读')]);
      });
      document.querySelectorAll('article.ywday').forEach(function(s){if(s._ttsReg)return;s._ttsReg=1;var r=s.querySelector('.ywhead .btnrow');var w=where(s);if(r&&w)SLOTS.push([r,s,w.label]);});
      document.querySelectorAll('article.qna').forEach(function(s){if(s._ttsReg)return;s._ttsReg=1;var r=s.parentNode.querySelector('.qshare');var w=where(s);var L=s.closest('.lesson');
        if(r&&w)SLOTS.push([r,s,(L&&L.dataset.title?L.dataset.title.replace(/ · 问题彩蛋$/,''):w.label)]);});
    }
    function paintBtns(){SLOTS.forEach(function(x){addBtn(x[0],x[1],x[2]);});}
    collectTtsSlots();paintBtns();
    window.addEventListener('q4:hydrate',function(){collectTtsSlots();paintBtns();});
    // 录音是陆续合成上传的：页面打开后再查一次目录，新录好的部分马上出现“听朗读”（不用重新生成网页）
    if(AUD&&window.fetch){
      var loadIdx=function(){fetch(AUD+'index.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null;}).then(function(ix){
        if(!ix)return;AIDX=ix;Object.keys(ix).forEach(function(k){AIDS[k]=1;});paintBtns();
      }).catch(function(){});};
      if(document.readyState==='complete')setTimeout(loadIdx,800);else addEventListener('load',function(){setTimeout(loadIdx,800);});
    }
  }
})();

/* ---------- 分享图片的入口：经文 · 问题彩蛋文章 · 管理员回答（图由 card.js 画） ---------- */
(function(){
  if(!document.body.classList.contains('combined'))return;
  // 画图和面板在 card.js（2026-10-30 搬出去，专题页也要用）；这里只留各处的入口
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function make(card){if(window.Q4Card)window.Q4Card(card);}

  /* ---- 入口 ---- */
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-imgverse]');
    if(b){
      e.preventDefault();e.stopPropagation();var w=b.dataset.imgverse,text='',ref='';
      if(w==='welcome'){text=(document.querySelector('#welcome .wvt')||{}).textContent;ref=((document.querySelector('#welcome .wvr')||{}).textContent||'').replace(/^——\s*/,'').replace(/\s*·\s*出自.*$/,'');}
      else if(w==='gift'){text=(document.querySelector('#gift .gift-vt')||{}).textContent;ref=((document.querySelector('#gift .gift-vr')||{}).textContent||'').replace(/^——\s*/,'');}
      else if(w==='bpop'){var ps=document.querySelectorAll('#bpop .bs[data-sec="cuv"] .bv');text=[].map.call(ps,function(p){var c=p.cloneNode(true),s=c.querySelector('sup');if(s)s.remove();return c.textContent;}).join('');ref=(document.getElementById('bpop-t')||{}).textContent;}
      if(text)make({kind:'verse',text:text,ref:ref||'',qr:'home'});
      return;
    }
    b=e.target.closest('[data-imgqa]');
    if(b){var L=b.closest('.lesson'),art=L&&L.querySelector('article.qna');if(!art)return;
      var h1=art.querySelector('.cover h1'),sub=art.querySelector('.cover .sub'),paras=[].slice.call(art.querySelectorAll('p')).filter(function(p){
        var t=p.textContent.trim();return !p.closest('.cover,.qshare,.btnrow,blockquote,.hl,figure,aside,table')&&t.length>40&&!/[\u0590-\u05FF\u0370-\u03FF]/.test(t)&&!/（和合本）$/.test(t);});
      make({kind:'article',title:h1?(h1.innerText||h1.textContent):'',sub:sub?sub.textContent:'',text:paras.slice(0,2).map(function(p){return p.textContent;}).join(''),qr:L.id,qrText:'阅读这篇问答的全文'});return;}
    b=e.target.closest('[data-qimg]');
    if(b){var a=b.closest('.aq'),qt=a&&a.querySelector('.aq-t'),ad=a&&a.querySelector('.aq-r.admin .aq-rt');if(!qt||!ad)return;
      make({kind:'answer',q:qt.textContent,a:ad.textContent,qr:'ask',qrText:'来提问区一起讨论'});}
  },true);
  document.querySelectorAll('article.qna').forEach(function(art){var r=art.parentNode.querySelector('.qshare');if(!r)return;
    var b=el('button','btn','');b.innerHTML=Q4I.image+'生成图片';b.type='button';b.setAttribute('data-imgqa','');r.appendChild(b);});
})();

/* ---------- 账号（可选）：登录后，设置、笔记、行动勾选、读到哪里、提问身份在不同设备之间同步 ----------
   不登录一切照旧。账号名的哈希 = 账号编号；密码在本机算出两把钥匙（PBKDF2）：一把加密数据（AES-GCM），一把给每项数据编格子号（HMAC）。
   网上（GitHub 公开仓库）只存密文，谁也看不到内容；忘记密码无法找回。
   注册 = 把这台设备的身份钥匙（发问题、打卡用的那把）加密后存到账号里；在别的设备登录就取回同一个身份。 */
(function(){
  var H=window.Q4Hub;if(!H||!document.body.classList.contains('combined'))return;
  var SUB=window.crypto&&crypto.subtle,get=H.get,set=H.set;
  function del(k){try{localStorage.removeItem('q4:'+k);}catch(e){}}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function enc(s){return new TextEncoder().encode(s);}
  function b64u(buf){var s='',a=new Uint8Array(buf);for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  function unb64u(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
  function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(b){return ('0'+b.toString(16)).slice(-2);}).join('');}
  function fnv(s){var h=0x811c9dc5;for(var i=0;i<s.length;i++){h=Math.imul(h^s.charCodeAt(i),0x01000193)>>>0;}return h.toString(36)+'.'+s.length;}
  var VURL=(location.protocol!=='file:'?new URL('data/vault.json',location.href).href:H.online+'data/vault.json');
  var NOTE=/^(?:q\d{3})?l\d+-(sab|sun|mon|tue|wed|thu|fri)-[qe]\d+$/,CHUNK=600;
  var DID=get('did');if(!DID){DID=Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);set('did',DID);}   // 这台设备的编号（研读时间按设备分开记，再加起来）
  var OTHERS={};   // 账号里其他设备的研读时间（本周 s，本周以前累计 b）
  window.Q4Ext={weekSecs:function(wk){var n=0;Object.keys(OTHERS).forEach(function(k){var o=OTHERS[k];if(o&&o.w===wk)n+=+o.s||0;});return n;},
    allSecs:function(){var n=0;Object.keys(OTHERS).forEach(function(k){var o=OTHERS[k];if(o)n+=(+o.b||0)+(+o.s||0);});return n;}};
  function lsKeys(prefix){var out=[];try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf('q4:'+prefix)===0)out.push(k.slice(3+prefix.length));}}catch(e){}return out.sort();}
  function list(v){try{var a=JSON.parse(v||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}}
  function union(a,b){var o={};a.concat(b).forEach(function(x){if(typeof x==='string')o[x]=1;});return Object.keys(o).sort();}

  /* ===== 钥匙 ===== */
  function uname(s){s=String(s||'');if(s.normalize)s=s.normalize('NFKC');return s.trim().toLowerCase();}
  function okName(u){return /^[一-鿿A-Za-z0-9_.\-]{2,20}$/.test(u);}
  function aidOf(u){return SUB.digest('SHA-256',enc('q4acct|'+u)).then(function(h){return hex(h).slice(0,32);});}
  function derive(u,pw){
    return SUB.importKey('raw',enc(pw),'PBKDF2',false,['deriveBits'])
      .then(function(k){return SUB.deriveBits({name:'PBKDF2',salt:enc('q4acct|'+u),iterations:120000,hash:'SHA-256'},k,512);});
  }
  var KE=null,KM=null;   // 加密钥匙、格子号钥匙
  function useRaw(raw){
    var a=new Uint8Array(raw);
    return Promise.all([SUB.importKey('raw',a.slice(0,32),{name:'AES-GCM'},false,['encrypt','decrypt']),
                        SUB.importKey('raw',a.slice(32,64),{name:'HMAC',hash:'SHA-256'},false,['sign'])])
      .then(function(ks){KE=ks[0];KM=ks[1];});
  }
  function seal(obj){var iv=crypto.getRandomValues(new Uint8Array(12));
    return SUB.encrypt({name:'AES-GCM',iv:iv},KE,enc(JSON.stringify(obj))).then(function(ct){var o=new Uint8Array(12+ct.byteLength);o.set(iv);o.set(new Uint8Array(ct),12);return b64u(o);});}
  function unseal(s){
    try{var a=unb64u(s);}catch(e){return Promise.resolve(null);}
    return SUB.decrypt({name:'AES-GCM',iv:a.slice(0,12)},KE,a.slice(12)).then(function(pt){return JSON.parse(new TextDecoder().decode(pt));},function(){return null;});
  }
  function slotOf(k,i){return SUB.sign('HMAC',KM,enc(k+'#'+i)).then(function(h){return hex(h).slice(0,16);});}

  /* ===== 本机状态 ===== */
  var ACC=null;try{ACC=JSON.parse(get('acct')||'null');}catch(e){}
  var VS={};try{VS=JSON.parse(get('vstate')||'{}')||{};}catch(e){}
  function saveVS(){set('vstate',JSON.stringify(VS));}
  var status={t:0,msg:'',err:''};

  /* ===== 本机数据 ⇄ 同步项 ===== */
  function noteKeys(){return [].slice.call(document.querySelectorAll('.my textarea[data-k]')).map(function(t){return t.dataset.k;}).filter(function(k){return NOTE.test(k);});}
  var ACTS={};
  function scanActs(){ACTS={};[].slice.call(document.querySelectorAll('.acts input[data-k]')).forEach(function(c){var m=/^((?:q\d{3})?l\d+)-/.exec(c.dataset.k);if(m)(ACTS[m[1]]=ACTS[m[1]]||[]).push(c.dataset.k);});}
  scanActs();window.addEventListener('q4:hydrate',scanActs);
  function settingsVal(){
    var o={},keys={fs:'fs',th:'theme',rate:'rate',name:'askname'};
    Object.keys(keys).forEach(function(x){var v=get(keys[x]);if(v)o[x]=v;});
    if(get('asklocman')==='1'&&get('askloc'))o.loc=get('askloc');
    return Object.keys(o).length?JSON.stringify(o):'';
  }
  function snapshot(withResume){
    var m={set:settingsVal()};
    noteKeys().forEach(function(k){m['n:'+k]=get(k)||'';});
    Object.keys(ACTS).forEach(function(l){var on=ACTS[l].filter(function(k){return get(k)==='1';});m['a:'+l]=on.length?JSON.stringify(on):'';});
    if(withResume)m.r=get('resume')||'';
    var bmk={};try{bmk=JSON.parse(get('bmarks')||'{}')||{};}catch(e){}var bk2=Object.keys(bmk).sort();m.bm=bk2.length?JSON.stringify(bk2.reduce(function(o,k){o[k]=bmk[k];return o;},{})):'';   // 圣经的划线、笔记、书签（2026-10-26）
    if(withResume)m.bp=get('bpos')||'';   // 圣经读到哪里
    m.pl=get('bplan')||'';   // 圣经读经计划（2026-10-26）
    if(withResume){var tp={};try{tp=JSON.parse(get('tpos')||'{}')||{};}catch(e){}var tk=Object.keys(tp).sort();m.tp=tk.length?JSON.stringify(tk.reduce(function(o,k){o[k]=tp[k];return o;},{})):'';}   // 问题彩蛋读到哪里（2026-10-26）
    if(window.Q4Marks){Q4Marks.lessons().forEach(function(L){m['h:'+L]=Q4Marks.raw(L);});Object.keys(VS).forEach(function(k){if(k.indexOf('h:')===0&&m[k]==null)m[k]='';});}   // 划线与笔记（每课一项）
    lsKeys('thl:').forEach(function(pg){m['th:'+pg]=get('thl:'+pg)||'';});Object.keys(VS).forEach(function(k){if(k.indexOf('th:')===0&&m[k]==null)m[k]='';});   // 专题页（问题彩蛋、健康）的划线（2026-11-03，每篇一项）
    var tdo={};try{tdo=JSON.parse(get('tdone')||'{}')||{};}catch(e){}var tdk=Object.keys(tdo).filter(function(k){return tdo[k]&&tdo[k].d;}).sort();m.td=tdk.length?JSON.stringify(tdk.reduce(function(o,k){o[k]=[tdo[k].d,tdo[k].c||'qa'];return o;},{})):'';   // 问题彩蛋、健康文章读完打卡（2026-11-03；只同步打卡，不同步阅读秒数）
    var ck=lsKeys('ck:').filter(function(k){return get('ck:'+k)==='1';});m.c=ck.length?JSON.stringify(ck):'';   // 读完打卡
    var g=list(get('goals')).sort();m.g=g.length?JSON.stringify(g):'';   // 达到研读目标的周
    if(window.Q4Week){var s=Math.floor(Q4Week.secs()/300)*300,b=Q4Week.base?Q4Week.base():0;m['tm:'+DID]=(s||b)?JSON.stringify({w:Q4Week.key(),s:s,b:b}):'';}   // 本设备本周研读时间（按 5 分钟取整，免得传得太勤）；b 是本周以前累计的秒数（整周不变）
    return m;
  }
  function applyItem(k,v){
    if(k==='set'){
      var o={};try{o=JSON.parse(v||'{}')||{};}catch(e){}
      var keys={fs:'fs',th:'theme',rate:'rate',name:'askname'};
      Object.keys(keys).forEach(function(x){if(o[x])set(keys[x],String(o[x]));});
      if(o.loc){set('askloc',o.loc);set('asklocsrc','man');set('asklocman','1');set('asklocat',String(Date.now()));}
      if(window.Q4Reader){Q4Reader.fs(get('fs'));Q4Reader.th(get('theme')||'auto');}
      var an=document.querySelector('#ask .ask-name');if(an&&o.name&&!an.value)an.value=o.name;
    }else if(k.indexOf('n:')===0){
      var nk=k.slice(2);if(v)set(nk,v);else del(nk);
      var ta=document.querySelector('.my textarea[data-k="'+nk+'"]');
      if(ta&&document.activeElement!==ta){ta.value=v||'';if(v){var d=ta.closest('details');if(d)d.open=true;}var sv=ta.parentNode.querySelector('.saved');if(sv)sv.textContent=v?'已从账号同步':'';}
    }else if(k.indexOf('a:')===0){
      var on=[];try{on=JSON.parse(v||'[]')||[];}catch(e){}
      (ACTS[k.slice(2)]||[]).forEach(function(ck){var y=on.indexOf(ck)>=0;set(ck,y?'1':'0');var c=document.querySelector('.acts input[data-k="'+ck+'"]');if(c)c.checked=y;});
    }else if(k==='r'){
      if(v)set('resume',v);if(window.Q4Reader)Q4Reader.resume();
    }else if(k==='c'){   // 打卡：两边合起来
      list(v).forEach(function(x){if(/^(?:q\d{3})?l\d+-(sab|sun|mon|tue|wed|thu|fri|sum)$/.test(x))set('ck:'+x,'1');});
      if(window.Q4Comm)Q4Comm.paint();
    }else if(k.indexOf('h:')===0){   // 划线与笔记：按每条标记合并
      if(window.Q4Marks)Q4Marks.merge(k.slice(2),v);
    }else if(k==='bm'){   // 圣经的划线、笔记、书签：每一节取较新的那一份
      var lb={},rb={};try{lb=JSON.parse(get('bmarks')||'{}')||{};}catch(e){}try{rb=JSON.parse(v||'{}')||{};}catch(e){}
      Object.keys(rb).forEach(function(x){if(!lb[x]||rb[x][3]>lb[x][3])lb[x]=rb[x];});
      set('bmarks',JSON.stringify(lb));try{window.dispatchEvent(new Event('q4:bmarks-sync'));}catch(e){}
    }else if(k==='pl'){   // 读经计划：取较新的那一份；同一个计划、同一天开始的，两边读完的段落合在一起
      var lq=null,rq=null;try{lq=JSON.parse(get('bplan')||'null');}catch(e){}try{rq=JSON.parse(v||'null');}catch(e){}
      if(rq){var nw=(!lq||(rq.t||0)>(lq.t||0))?rq:lq,od=nw===rq?lq:rq;
        if(od&&nw.id&&od.id===nw.id&&od.s===nw.s){nw.d=nw.d||{};Object.keys(od.d||{}).forEach(function(d){var a=nw.d[d]||[];(od.d[d]||[]).forEach(function(i){if(a.indexOf(i)<0)a.push(i);});nw.d[d]=a;});}
        set('bplan',JSON.stringify(nw));try{window.dispatchEvent(new Event('q4:bplan'));}catch(e){}}
    }else if(k==='bp'){   // 圣经读到哪里：取较新的
      var lp=null,rp=null;try{lp=JSON.parse(get('bpos')||'null');}catch(e){}try{rp=JSON.parse(v||'null');}catch(e){}
      if(rp&&(!lp||rp[3]>lp[3]))set('bpos',JSON.stringify(rp));
    }else if(k.indexOf('th:')===0){   // 专题页划线：按每条记录合并，新的为准（删除留了记号，也会同步）
      var tk='thl:'+k.slice(3),la=[],ra=[];try{la=JSON.parse(get(tk)||'[]')||[];}catch(e){}try{ra=JSON.parse(v||'[]')||[];}catch(e){}
      var mm={};la.forEach(function(r){if(r&&r.i)mm[r.i]=r;});ra.forEach(function(r){if(r&&r.i&&(!mm[r.i]||(r.u||0)>(mm[r.i].u||0)))mm[r.i]=r;});
      var out=Object.keys(mm).map(function(x){return mm[x];});set(tk,out.length?JSON.stringify(out):'');
    }else if(k==='td'){   // 读完打卡：两边合起来，同一篇取较早的打卡时间
      var lt={},rt={};try{lt=JSON.parse(get('tdone')||'{}')||{};}catch(e){}try{rt=JSON.parse(v||'{}')||{};}catch(e){}
      Object.keys(rt).forEach(function(pg){var r=rt[pg];if(!r||!r[0])return;var x=lt[pg]||{};if(!x.d||r[0]<x.d){x.d=r[0];x.c=r[1]||'qa';}lt[pg]=x;});
      set('tdone',JSON.stringify(lt));if(window.Q4Done)Q4Done.paint();
    }else if(k==='tp'){   // 问题彩蛋读到哪里：每篇取较新的那一份
      var lo={},ro={};try{lo=JSON.parse(get('tpos')||'{}')||{};}catch(e){}try{ro=JSON.parse(v||'{}')||{};}catch(e){}
      Object.keys(ro).forEach(function(pg){if(!lo[pg]||ro[pg][2]>lo[pg][2])lo[pg]=ro[pg];});
      set('tpos',JSON.stringify(lo));
    }else if(k==='g'){
      set('goals',JSON.stringify(union(list(get('goals')),list(v))));
      if(window.Q4Week)Q4Week.paint();
    }
  }

  /* ===== 网上的数据（存档 vault.json + 中转站里的新消息） ===== */
  var VJ=null,vjFor=-1,DEC={};   // DEC：格子 → 解开后的内容（按格子+时间缓存）
  function loadVJ(){
    var up=(H.S&&H.S.updated)||0;if(VJ&&vjFor===up)return Promise.resolve(VJ);
    return fetch(VURL+'?t='+Math.floor(Date.now()/30000),{cache:'no-store'}).then(function(r){return r.ok?r.json():{};},function(){return {};})
      .then(function(j){VJ=((j&&j.vault)||{})[ACC.aid]||{};vjFor=up;return VJ;});
  }
  function remoteSlots(){
    var o={},live=(H.S&&H.S.vault&&H.S.vault[ACC.aid])||{},base=VJ||{};
    Object.keys(base).forEach(function(s){o[s]=base[s];});
    Object.keys(live).forEach(function(s){if(!o[s]||live[s].ts>=o[s].ts)o[s]=live[s];});
    return o;
  }
  function remoteItems(){
    var sl=remoteSlots();
    return Promise.all(Object.keys(sl).map(function(s){
      var x=sl[s],c=DEC[s];if(c&&c.ts===x.ts)return c.v;
      return unseal(x.d).then(function(v){DEC[s]={ts:x.ts,v:v};return v;});
    })).then(function(list){
      var g={};
      list.forEach(function(p){if(!p||typeof p.k!=='string')return;var it=g[p.k];if(!it||p.t>it.t)g[p.k]=it={t:p.t,n:p.n,parts:{}};if(p.t===it.t)it.parts[p.i]=p.v;});
      var out={};
      Object.keys(g).forEach(function(k){var it=g[k],v='';for(var i=0;i<it.n;i++){if(typeof it.parts[i]!=='string')return;v+=it.parts[i];}out[k]={v:v,t:it.t,n:it.n};});
      return out;
    });
  }

  /* ===== 同步 ===== */
  var running=null,queue=[],lastR=0;
  function pull(R,first){
    var cur=snapshot(true),changed=0;
    Object.keys(R).forEach(function(k){
      var r=R[k],st=VS[k],lv=cur[k]!=null?cur[k]:'';
      if(k.indexOf('tm:')===0){   // 别的设备的研读时间：只记下来加到总数里，不改本机
        if(k!=='tm:'+DID){try{OTHERS[k]=JSON.parse(r.v||'null');}catch(e){}}
        if(!st||r.t>st.t)VS[k]={h:fnv(r.v),t:r.t,n:r.n};return;
      }
      if(k==='c'||k==='g'||k==='td'||k.indexOf('th:')===0||k==='tp'||k==='bm'||k==='bp'||k==='pl'||k.indexOf('h:')===0){if(!st||r.t>st.t){applyItem(k,r.v);VS[k]={h:fnv(r.v),t:r.t,n:r.n};}return;}   // 打卡、达标周：两边合并（合并后的结果稍后再传上去）
      if(st&&r.t<=st.t)return;   // 已经是最新
      var localEdited=st?fnv(lv)!==st.h:(!first&&lv!=='');
      if(localEdited&&st&&st.lt&&st.lt>r.t)return;   // 两边都改了：本机的更新，稍后上传
      if(lv!==r.v){applyItem(k,r.v);changed++;}
      VS[k]={h:fnv(r.v),t:r.t,n:r.n};
    });
    saveVS();if(window.Q4Week)Q4Week.paint();return changed;
  }
  function pushChanged(withResume){
    var cur=snapshot(withResume),now=Date.now(),jobs=[];
    Object.keys(cur).forEach(function(k){
      var v=cur[k],h=fnv(v),st=VS[k];
      if(!st&&!v)return;if(st&&st.h===h)return;
      if((k==='r'||k==='tp'||k==='bp')&&!withResume)return;
      jobs.push({k:k,v:v,t:now,old:(st&&st.n)||0});
      VS[k]={h:h,t:now,n:Math.max(1,Math.ceil(v.length/CHUNK)),lt:now,pending:1};
    });
    saveVS();
    jobs.forEach(function(j){queue.push(j);});
    return drain();
  }
  var draining=null;
  function drain(){
    if(draining)return draining;
    draining=(function step(){
      var j=queue.shift();if(!j){draining=null;return Promise.resolve();}
      var n=Math.max(1,Math.ceil(j.v.length/CHUNK)),parts=[];
      for(var i=0;i<n;i++)parts.push(j.v.slice(i*CHUNK,(i+1)*CHUNK));
      var seq=Promise.resolve();
      parts.forEach(function(pv,i){seq=seq.then(function(){return Promise.all([slotOf(j.k,i),seal({k:j.k,v:pv,i:i,n:n,t:j.t})]);})
        .then(function(a){return send({op:'w',id:H.rid('w'),aid:ACC.aid,slot:a[0],d:a[1]});});});
      for(var x=n;x<j.old;x++)(function(x){seq=seq.then(function(){return slotOf(j.k,x);}).then(function(s){return send({op:'w',id:H.rid('w'),aid:ACC.aid,slot:s,d:''});});})(x);
      return seq.then(function(){if(VS[j.k]&&VS[j.k].t===j.t){delete VS[j.k].pending;saveVS();}status.t=Date.now();status.err='';paint();return step();},
        function(e){queue.unshift(j);draining=null;status.err=H.why(e);paint();throw e;});
    })();
    return draining;
  }
  function send(P){   // 每条之间稍隔一会儿，免得中转站嫌太快
    var go=function(n){return H.post(P).catch(function(e){if(e&&e.code==='HTTP_429'&&n<3)return new Promise(function(ok){setTimeout(ok,8000*(n+1));}).then(function(){return go(n+1);});throw e;});};
    return new Promise(function(ok){setTimeout(ok,700);}).then(function(){return go(0);});
  }
  function sync(opts){
    opts=opts||{};if(!ACC||!KE)return Promise.resolve();
    if(running)return running;
    status.msg='正在同步……';paint();
    running=(opts.fresh||H.cached?H.load(true):(H.S?Promise.resolve(H.S):H.load()))   /* 手机里存的旧数据不拿来同步账号 */
      .then(loadVJ).then(remoteItems).then(function(R){
        var ch=pull(R,opts.first);
        if(opts.first&&ACC){delete ACC.first;set('acct',JSON.stringify(ACC));}
        return pushChanged(opts.resume||Date.now()-lastR>120000).then(function(){if(opts.resume||Date.now()-lastR>120000)lastR=Date.now();return ch;});
      })
      .then(function(ch){status.msg='';status.t=Date.now();status.err='';running=null;paint();return ch;},
            function(e){status.msg='';status.err=H.why(e);running=null;paint();});
    return running;
  }

  /* ===== 登录 / 注册 / 退出 ===== */
  function register(u,pw){
    var aid;
    return aidOf(u).then(function(a){aid=a;return H.load(true);}).then(function(S){
      if(S.accounts&&S.accounts[aid])throw {msg:'这个账号已经有人用了，换一个吧。如果是你自己的账号，请点上面的“登录”。'};
      return Promise.all([H.ensure(),derive(u,pw)]);
    }).then(function(a){
      var raw=a[1],sk=null;try{sk=JSON.parse(get('sk'));}catch(e){}
      if(!sk)throw {msg:'没能准备好这台设备的身份，请刷新后再试。'};
      return useRaw(raw).then(function(){return seal({sk:sk,u:u});}).then(function(ek){
        return H.post({op:'u',id:H.rid('u'),aid:aid,ek:ek});
      }).then(function(){return login2(u,aid,raw,true);});
    });
  }
  function login(u,pw){
    var aid,raw;
    return aidOf(u).then(function(a){aid=a;return Promise.all([H.load(true),derive(u,pw)]);}).then(function(r){
      var S=r[0];raw=r[1];var ac=S.accounts&&S.accounts[aid];
      if(!ac)throw {msg:'没有这个账号。新用户请点上面的“注册”。'};
      return useRaw(raw).then(function(){return unseal(ac.ek);}).then(function(box){
        if(!box||!box.sk||!box.sk.d)throw {msg:'密码不对，请再试一次。'};
        var cur=get('sk');
        if(cur&&cur!==JSON.stringify(box.sk)&&!get('sk_prev'))set('sk_prev',cur);   // 这台设备原来的身份留着，退出时换回来
        set('sk',JSON.stringify(box.sk));
        return H.reset();
      }).then(function(){return login2(u,aid,raw,false);});
    });
  }
  function login2(u,aid,raw,fresh){
    ACC={u:u,aid:aid,r:b64u(raw),first:fresh?0:1};set('acct',JSON.stringify(ACC));
    VS={};saveVS();VJ=null;DEC={};
    return sync({fresh:false,first:!fresh,resume:true});
  }
  function logout(){
    ACC=null;KE=KM=null;del('acct');del('vstate');VS={};VJ=null;DEC={};queue=[];
    var prev=get('sk_prev');if(prev){set('sk',prev);del('sk_prev');}else del('sk');
    return H.reset();
  }

  /* ===== 界面：欢迎页左上角“账号” ===== */
  var SH=el('div','hconf rsheet acctsheet');SH.setAttribute('role','dialog');SH.setAttribute('aria-modal','true');SH.setAttribute('aria-label','账号');SH.hidden=true;
  SH.innerHTML='<div class="hconf-bg" data-close></div><div class="hconf-card"><button type="button" class="rs-x" data-close aria-label="关闭">×</button><div class="rs-body"></div></div>';
  document.body.appendChild(SH);
  var BODY=SH.querySelector('.rs-body'),tab='in';
  function openSheet(){paint(true);SH.hidden=false;void SH.offsetWidth;SH.classList.add('open');document.documentElement.classList.add('sheetopen');
  }
  function closeSheet(){SH.classList.remove('open');document.documentElement.classList.remove('sheetopen');setTimeout(function(){SH.hidden=true;},220);}
  function when(t){if(!t)return '';var s=Math.round((Date.now()-t)/1000);return s<60?'刚刚':s<3600?Math.floor(s/60)+' 分钟前':new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});}
  function paint(force){
    document.querySelectorAll('[data-acct]').forEach(function(b){var n=b.querySelector('.ac-n');if(n)n.textContent=ACC?ACC.u:'账号';b.classList.toggle('in',!!ACC);});
    if(!force&&(SH.hidden||!ACC))return;   // 面板关着不用画；没登录时不打断正在填的表单
    if(ACC){
      var st=status.err?'<span class="ac-bad">同步没有成功：'+esc(status.err)+'</span>':status.msg?esc(status.msg):status.t?'✓ 已同步 · '+when(status.t):'';
      BODY.innerHTML='<h3>账号</h3><p class="ac-me">已登录：<b>'+esc(ACC.u)+'</b></p><p class="ac-st" role="status">'+st+'</p>'+
        '<p class="ac-k">在别的手机、电脑或微信里登录这个账号，下面这些都会同步过去：</p>'+
        '<ul class="ac-list"><li>字号、夜间模式、朗读速度、称呼</li><li>你发过的问题和回复（同一个身份）</li><li>读完打卡、研读时间（本周和总使用时长，各设备加起来）</li><li>“写下我的回答”里写的内容</li><li>“我们的行动”的勾选</li><li>读到哪里（继续上次阅读）</li></ul>'+
        '<div class="hconf-btns"><button type="button" data-acsync>立即同步</button><button type="button" data-acout>退出登录</button></div>';
      return;
    }
    if(!H.ok||!SUB){BODY.innerHTML='<h3>账号</h3><p class="ac-lead">'+esc(H.why({code:location.protocol==='file:'?'FILE':'OLD'}))+'</p>';return;}
    var up=tab==='up';
    BODY.innerHTML='<h3>账号</h3><p class="ac-lead">不登录也能正常使用。登录后，换手机、用电脑或在微信里打开，你的设置、发过的问题和写下的回答都会同步过来。</p>'+
      '<div class="rs-seg ac-tabs" role="tablist"><button type="button" role="tab" data-actab="in" class="'+(up?'':'on')+'">登录</button><button type="button" role="tab" data-actab="up" class="'+(up?'on':'')+'">注册新账号</button></div>'+
      '<form class="ac-f" autocomplete="on">'+
      '<label><span>账号</span><input class="ac-u" name="username" autocomplete="username" maxlength="20" placeholder="例如：杭州小羊" autocapitalize="off" spellcheck="false"></label>'+
      '<label><span>密码</span><input class="ac-p" name="password" type="password" autocomplete="'+(up?'new':'current')+'-password" maxlength="64" placeholder="'+(up?'至少 6 位，不要太简单':'输入密码')+'"></label>'+
      (up?'<label><span>确认密码</span><input class="ac-p2" type="password" autocomplete="new-password" maxlength="64" placeholder="再输入一次密码"></label>':'')+
      '<label class="ac-show"><input type="checkbox" class="ac-sh"> 显示密码</label>'+
      '<p class="ac-msg" role="status"></p>'+
      '<button type="submit" class="btn solid ac-go">'+(up?'注册并登录':'登录')+'</button>'+
      (up?'<p class="ac-tip">请记住密码。你的笔记先用密码加密，再保存到网上，谁也看不到；也因此<b>忘记密码就无法找回</b>。</p>':'<p class="ac-tip">还没有账号？点上面的“注册新账号”。</p>')+
      '</form>';
  }
  var WEAK=/^(123456|1234567|12345678|123456789|111111|000000|666666|888888|abc123|password|qwerty|654321|123123)$/i;
  SH.addEventListener('click',function(e){
    var t=e.target;
    if(t.closest('[data-close]')){closeSheet();return;}
    var tb=t.closest('[data-actab]');if(tb){var u=SH.querySelector('.ac-u');var keep=u&&u.value;tab=tb.dataset.actab;paint(true);if(keep)SH.querySelector('.ac-u').value=keep;return;}
    if(t.closest('.ac-sh')){SH.querySelectorAll('.ac-p,.ac-p2').forEach(function(i){i.type=t.checked?'text':'password';});return;}
    if(t.closest('[data-acsync]')){sync({fresh:true,resume:true});return;}
    if(t.closest('[data-acout]')){
      if(!window.confirm('退出登录后，这台设备不再同步。已经在这台设备上的笔记会保留。确定退出吗？'))return;
      logout().then(function(){tab='in';paint(true);});return;
    }
  });
  SH.addEventListener('keydown',function(e){if(e.key==='Escape')closeSheet();});
  SH.addEventListener('submit',function(e){
    e.preventDefault();
    var msg=SH.querySelector('.ac-msg'),go=SH.querySelector('.ac-go');
    var u=uname(SH.querySelector('.ac-u').value),pw=SH.querySelector('.ac-p').value,p2=SH.querySelector('.ac-p2');
    function say(s,bad){msg.textContent=s;msg.classList.toggle('ac-bad',!!bad);}
    if(!okName(u))return say('账号要 2–20 个字，只能用中文、字母、数字（以及 _ . -）。',true);
    if(tab==='up'){
      if(pw.length<6)return say('密码至少 6 位。',true);
      if(WEAK.test(pw))return say('这个密码太常见了，容易被猜到，换一个吧。',true);
      if(p2&&p2.value!==pw)return say('两次输入的密码不一样。',true);
    }else if(!pw)return say('请输入密码。',true);
    go.disabled=true;say(tab==='up'?'正在注册……':'正在登录……');
    (tab==='up'?register(u,pw):login(u,pw)).then(function(){
      go.disabled=false;paint(true);
      var st=SH.querySelector('.ac-st');if(st)st.textContent=tab==='up'?'✓ 注册成功，已登录。以后在别的设备登录这个账号即可同步。':'✓ 登录成功，已同步。';
    },function(err){go.disabled=false;say(err&&err.msg?err.msg:H.why(err),true);});
  });
  document.addEventListener('click',function(e){if(e.target.closest('[data-acct]')){e.preventDefault();openSheet();}});

  /* ===== 自动同步 ===== */
  function changedSinceSync(){if(!ACC||!KE)return false;var cur=snapshot(false);return Object.keys(cur).some(function(k){var st=VS[k];return st?st.h!==fnv(cur[k]):!!cur[k];});}
  setInterval(function(){if(!document.hidden&&(queue.length||changedSinceSync()))sync();},8000);   // 写完笔记、改了设置，几秒后自动上传；上次没传成功的也会再传
  document.addEventListener('visibilitychange',function(){if(!ACC||!KE)return;if(document.hidden)sync({resume:true});else sync({fresh:true});});
  H.on(function(){if(ACC&&KE&&!running&&!draining)loadVJ().then(remoteItems).then(function(R){pull(R,false);}).catch(function(){});});   // 别处刷新了数据，顺便看看账号里有没有新内容
  function boot(){
    paint(true);
    if(!ACC)return;
    if(!SUB){return;}
    useRaw(unb64u(ACC.r)).then(function(){return sync({fresh:true,first:!!ACC.first,resume:false});});
  }
  if(document.readyState==='complete')setTimeout(boot,1500);else addEventListener('load',function(){setTimeout(boot,1500);});
  paint();
})();

/* ---------- 音乐：一首接一首播放；离开音乐页去读学课或问答时，缩成左下角的小窗继续播放 ----------
   曲目清单在 music/list.json：网页先用生成时放进来的一份，打开后再读最新的（收了新歌不用重新生成网页）。
   歌分放在文件夹里：#music 是文件夹列表，#music-f-<文件夹> 是一个文件夹里的歌，#music-<歌> 打开那首歌所在的文件夹并滚到它。 */
(function(){
  var page=document.getElementById('music');if(!page||!document.body.classList.contains('combined'))return;
  var box=page.querySelector('.mhome'),LIST=box.dataset.list,BASE=box.dataset.base,wrap=page.querySelector('.msongs');
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);}catch(e){}}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function mmss(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
  var SHARE='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="18.5" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.3 10.8 15.7 6.7M8.3 13.2l7.4 4.1" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  var DL='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var inWx=/MicroMessenger/i.test(navigator.userAgent),de=document.documentElement;
  var SONGS=[],FOLDERS=[],folder='';   // folder：现在打开的文件夹（'' 表示文件夹列表）
  function take(j){if(Array.isArray(j)){SONGS=j;FOLDERS=[];}else if(j){SONGS=j.songs||[];FOLDERS=(j.folders||[]).filter(function(f){return f&&f.id&&f.name;});}}
  try{take(JSON.parse(page.querySelector('.mdata').textContent));}catch(e){}
  var byId={},FMAP={};function index(){byId={};FMAP={};SONGS.forEach(function(x){byId[x.id]=x;});FOLDERS.forEach(function(f){FMAP[f.id]=f;});}index();
  function folderOf(x){return x&&x.folder&&FMAP[x.folder]?x.folder:'other';}   // 没写文件夹的歌放进“其他诗歌”
  function flist(){var l=FOLDERS.slice();if(SONGS.some(function(x){return folderOf(x)==='other';}))l.push({id:'other',name:'其他诗歌',sub:''});return l;}
  function inFolder(fid){return SONGS.filter(function(x){return folderOf(x)===fid;});}
  function ordered(){if(!FOLDERS.length)return SONGS;var o=[];flist().forEach(function(f){o=o.concat(inFolder(f.id));});return o;}
  var A=new Audio();A.preload='auto';
  var cur='',queue=[],loop=get('mloop')==='1',shuf=get('mshuf')==='1',q='';
  var want=false,buf=null,bufPct=-1,bufH=0,bufNeed=0,waitT=null,pre={},preErr={},rate=[],rateT=null,tapAt=0,stalls=0,lastStallAt=0,retryN=0,retryT=null,lastGrowAt=0,lastH=-1,fastFill=false;
  var INIT_CUSHION=3,INIT_MAXWAIT=6000,REBUF_BASE=12,REBUF_DEEP=20,REBUF_MAXWAIT=20000,HARD_MAXWAIT=35000,STALL_DEAD=12000;   // 刚点播等 3 秒快开；播到一半卡住则先攒够 12/20 秒再续播，避免“等 7 秒只播 1 秒”死循环
  var mini=el('div','mplayer');mini.hidden=true;mini.setAttribute('role','region');mini.setAttribute('aria-label','正在播放的音乐');
  mini.innerHTML='<a class="mp-go" href="#music" aria-label="回到音乐"><span class="mp-ic" aria-hidden="true">♪</span><span class="mp-tt"><span class="mp-t"></span><span class="mp-s"></span></span></a>'+
    '<button type="button" class="mp-prev" aria-label="上一首"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M5 5h2.4v14H5zM20 5v14L8.6 12z"/></svg></button>'+
    '<button type="button" class="mp-pp" aria-label="暂停">❚❚</button>'+
    '<button type="button" class="mp-next" aria-label="下一首"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M16.6 5H19v14h-2.4zM4 5v14l11.4-7z"/></svg></button>'+
    '<button type="button" class="mp-x" aria-label="停止播放">✕</button><i class="mp-pg" aria-hidden="true"><b></b></i>';
  document.body.appendChild(mini);
  var toastEl=el('p','mtoast');toastEl.hidden=true;toastEl.setAttribute('role','status');document.body.appendChild(toastEl);var toastT=null;
  function toast(s){toastEl.textContent=s;toastEl.hidden=false;clearTimeout(toastT);toastT=setTimeout(function(){toastEl.hidden=true;},6000);}
  function onMusic(){return /^#music(-|$)/.test(location.hash);}
  function shown(){   // 现在列出来的歌（搜索结果 / 这个文件夹的 / 文件夹列表时是全部）；“全部播放”就按这个顺序
    var k=q.trim().toLowerCase();
    if(k)return ordered().filter(function(x){return (x.title+' '+(x.sub||'')).toLowerCase().indexOf(k)>=0;});
    return folder&&FOLDERS.length?inFolder(folder):ordered();
  }
  function mins(list){var t=0;list.forEach(function(x){t+=x.dur||0;});t=Math.round(t/60);return t>=60?'约 '+Math.floor(t/60)+' 小时'+(t%60?' '+t%60+' 分钟':''):'约 '+Math.max(1,t)+' 分钟';}
  function isNew(f){   // 只给最新的那个文件夹标“新”（30 天内建的）
    var d=Date.parse(f.date||''),top=0;FOLDERS.forEach(function(x){top=Math.max(top,Date.parse(x.date||'')||0);});
    return d&&d===top&&Date.now()-d<30*864e5;
  }
  function fcard(f){var l=inFolder(f.id);return '<a class="mfold" href="#music-f-'+esc(f.id)+'" data-f="'+esc(f.id)+'">'+
    '<span class="mf-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2.2h7A2.5 2.5 0 0 1 21 8.7v8.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/></svg></span>'+
    '<span class="mf-main"><b class="mf-n">'+esc(f.name)+(isNew(f)?'<i class="mf-new">新</i>':'')+'</b>'+(f.sub?'<span class="mf-s">'+esc(f.sub)+'</span>':'')+
    '<span class="mf-c">'+l.length+' 首 · '+mins(l)+'<span class="mf-on"> · 正在播放</span></span></span><span class="mf-go" aria-hidden="true">›</span></a>';}
  function card(x,withF){var fn=withF&&FOLDERS.length?(FMAP[x.folder]||{name:'其他诗歌'}).name:'';
    return '<article class="msong" id="music-'+esc(x.id)+'" data-id="'+esc(x.id)+'" data-title="'+esc(x.title+(x.sub?'（'+x.sub+'）':''))+' · 音乐">'+
    '<button class="ms-play" type="button" data-mplay aria-label="播放《'+esc(x.title)+'》"><span class="ms-ic" aria-hidden="true"></span></button>'+
    '<div class="ms-main"><h3 class="ms-t">'+esc(x.title)+'</h3>'+(x.sub||fn?'<p class="ms-s">'+esc(x.sub||'')+(fn?'<span class="ms-f">'+(x.sub?' · ':'')+esc(fn)+'</span>':'')+'</p>':'')+(x.intro&&!withF?'<p class="ms-n">'+esc(x.intro)+'</p>':'')+'</div>'+
    '<span class="ms-tm">'+(x.dur?mmss(x.dur):'')+'</span>'+
    '<span class="ms-acts"><a class="ms-ib ms-dl" href="'+esc(BASE+encodeURIComponent(fileOf(x)))+'" download="'+esc(x.title+(/\.\w+$/.exec(fileOf(x))||['.mp3'])[0])+'" aria-label="下载《'+esc(x.title)+'》">'+DL+'</a>'+
    '<button class="ms-ib share" type="button" data-share="music-'+esc(x.id)+'" aria-label="分享《'+esc(x.title)+'》">'+SHARE+'</button></span>'+
    '<div class="ms-bar"><i class="ms-pg" aria-hidden="true"><b></b></i></div></article>';}
  function render(){
    if(folder&&!FMAP[folder]&&folder!=='other')folder='';   // 文件夹已经没有了
    var list=shown(),k=q.trim(),n=page.querySelector('.ms-n'),h;
    if(!SONGS.length)h='<p class="mnone">音乐正在整理中，敬请期待。</p>';
    else if(k){h=list.length?list.map(function(x){return card(x,true);}).join(''):'<p class="mnone">没有找到这首歌，换个字试试。</p>';n.textContent='找到 '+list.length+' 首';}
    else if(!FOLDERS.length){h=list.map(function(x){return card(x);}).join('');n.textContent='共 '+SONGS.length+' 首';}
    else if(folder){
      var f=FMAP[folder]||{name:'其他诗歌',sub:''};
      h='<div class="mf-head"><a class="mf-back" href="#music">‹ 全部文件夹</a><h2 class="mf-title">'+esc(f.name)+'</h2>'+(f.sub?'<p class="mf-sub">'+esc(f.sub)+'</p>':'')+'</div>'+
        list.map(function(x){return card(x);}).join('')+
        (f.credit?'<p class="mf-credit">歌曲版权属于 '+(f.curl?'<a href="'+esc(f.curl)+'" target="_blank" rel="noopener">'+esc(f.credit)+'</a>':esc(f.credit))+'，本站仅供学习与敬拜使用。</p>':'');
      n.textContent='共 '+list.length+' 首';
    }
    else{h=flist().map(fcard).join('');n.textContent=flist().length+' 个文件夹 · 共 '+SONGS.length+' 首';}
    if(SONGS.length&&!SONGS.some(playable))h='<p class="mwarn">'+NOPLAY+'</p>'+h;
    wrap.innerHTML=h;wrap.classList.toggle('folders',!k&&!folder&&!!FOLDERS.length);
    paint();prog();marks();
  }
  function cardOf(id){return document.getElementById('music-'+id);}
  function makeQueue(startId){
    var ids=shown().map(function(x){return x.id;});if(!ids.length)ids=SONGS.map(function(x){return x.id;});
    if(shuf){for(var i=ids.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=ids[i];ids[i]=ids[j];ids[j]=t;}
      if(startId){ids.splice(ids.indexOf(startId),1);ids.unshift(startId);}}
    queue=ids;
  }
  var BASEA=(function(){var l=document.createElement('a');l.href=BASE;return l.href;})();   // 写成完整网址，和存在手机里的一致
  // OGG（Opus / Vorbis）较旧的苹果手机放不出来：放不了时改用备用的 AAC（list.json 里的 alt）
  var PROBE=document.createElement('audio');
  function total(){var d=A.duration;return isFinite(d)&&d>0?d:((cur&&byId[cur]||{}).dur||0);}   // 有的手机读不出 OGG 的总长（Infinity），用清单里记的
  function canType(t){return !t||!!(PROBE.canPlayType&&PROBE.canPlayType(t));}
  function fileOf(x){return x.alt&&!canType(x.type)?x.alt:x.file;}
  function playable(x){return canType(x.type)||!!x.alt;}
  var NOPLAY='这台手机暂时放不了这里的音乐（音乐是 OGG 格式，较旧的苹果手机放不了）。请把手机系统更新到最新，或换用安卓手机、电脑打开。';
  function urlOf(x){return BASEA+encodeURIComponent(fileOf(x));}
  /* 听过的歌存在这台设备上（浏览器的 Cache Storage），下次直接从手机里播，不用再等网络。
     最多存 40 首，再多就先删已经不在清单里的、再删最久没听的 */
  var BOX='q4-music',MAXSAVE=40,saved={},tried={},saving='',unlocked=false;
  var boxOk=!!(window.caches&&window.fetch&&window.Response&&window.URL&&URL.createObjectURL);
  function lru(){try{return JSON.parse(get('mlru')||'{}')||{};}catch(e){return {};}}
  function touch(u){var m=lru();m[u]=Date.now();set('mlru',JSON.stringify(m));}
  function store(){return caches.open(BOX);}
  function keep(u,b){   // 存进手机
    if(!boxOk||saved[u]||!b||b.size<1000)return;
    store().then(function(c){return c.put(u,new Response(b,{headers:{'Content-Type':b.type||'audio/mp4'}}));})
      .then(function(){saved[u]=1;touch(u);trim();marks();},function(){});
  }
  function trim(){
    var ks=Object.keys(saved),live={};if(ks.length<=MAXSAVE)return;var m=lru();
    SONGS.forEach(function(x){live[urlOf(x)]=1;});
    ks.sort(function(a,b){return (live[a]?1:0)-(live[b]?1:0)||(m[a]||0)-(m[b]||0);});
    ks.slice(0,ks.length-MAXSAVE).forEach(function(u){delete saved[u];delete m[u];store().then(function(c){return c.delete(u);}).catch(function(){});});
    set('mlru',JSON.stringify(m));
  }
  function fromBox(id,u){   // 从手机里取出来，换成本机地址
    return store().then(function(c){return c.match(u);}).then(function(r){return r?r.blob():null;}).then(function(b){
      if(!b){delete saved[u];marks();return '';}
      var o=pre[id]||(pre[id]={});if(!o.url)o.url=URL.createObjectURL(b);return o.url;
    });
  }
  function marks(){[].forEach.call(wrap.querySelectorAll('.msong'),function(it){var x=byId[it.dataset.id];it.classList.toggle('saved',!!(x&&saved[urlOf(x)]));});}
  if(boxOk)try{store().then(function(c){return c.keys();}).then(function(ks){ks.forEach(function(r){saved[r.url]=1;});marks();}).catch(function(){boxOk=false;});}catch(e){boxOk=false;}
  function tidy(){   // 读到最新清单后：清单里已经没有的（比如换了格式的旧文件）从手机里删掉
    if(!boxOk)return;var live={};SONGS.forEach(function(x){live[urlOf(x)]=1;});
    Object.keys(saved).forEach(function(u){if(!live[u]){delete saved[u];store().then(function(c){return c.delete(u);}).catch(function(){});}});
  }
  function play(id){
    var x=byId[id];if(!x)return;
    if(!playable(x)){toast(NOPLAY);return;}
    if(id!==cur){
      cur=id;stopBuf();clearTimeout(retryT);retryT=null;rate=[];stalls=0;lastStallAt=0;retryN=0;fastFill=false;tapAt=Date.now();
      Object.keys(pre).forEach(function(k){var o=pre[k];if(!o.url){if(o.ctl)o.ctl.abort();delete pre[k];}});   // 后台还没下载完的先停掉，网速全给选中的这首
      var u=urlOf(x);if(saved[u])touch(u);
      if(pre[id]&&pre[id].url)A.src=pre[id].url;   // 提前下载好的：直接从手机里播
      else if(saved[u]){   // 以前听过、存在手机里的
        if(unlocked)A.removeAttribute('src');else A.src=u;   // 这次打开网页还没播过：手机要求点下去马上开始播，先用网址，取出来后马上换过去
        fromBox(id,u).then(function(bu){
          if(cur!==id)return;
          if(!bu){if(!A.getAttribute('src')){A.src=u;if(want)go();}return;}
          if(A.getAttribute('src')===bu||(A.currentTime>0.3&&!A.paused))return;
          stopBuf();rate=[];A.src=bu;if(want)go();
        }).catch(function(){if(cur===id&&!A.getAttribute('src')){A.src=u;if(want)go();}});
      }
      else A.src=u;
    }
    if(queue.indexOf(id)<0)makeQueue(id);
    set('mlast',id);
    want=true;if(!rateT)rateT=setInterval(sample,500);
    try{window.dispatchEvent(new Event('q4:music'));}catch(e){}
    if(!buf&&A.getAttribute('src'))go();
    media();paint();
  }
  function go(){var p=A.play();if(p&&p.catch)p.catch(function(e){if(e&&e.name==='NotAllowedError'){want=false;stopBuf();}paint();});}
  function hold(){want=false;stopBuf();clearTimeout(retryT);retryT=null;A.pause();paint();}   // 使用者按了暂停
  /* 网速跟不上时：宁可一次多攒一段缓冲，也不要“卡一下停 7 秒、只播 1 秒又卡”。
     刚点播时攒 3 秒尽快开声；播到一半卡住时按卡顿次数攒 12 秒或 20 秒再续播。 */
  function ahead(){var b=A.buffered,t=A.currentTime;for(var i=0;i<b.length;i++)if(b.start(i)<=t+0.5&&b.end(i)>t)return b.end(i)-t;return 0;}
  function sample(){   // 一直记着最近 8 秒下载到了第几秒，用来估网速
    if(!cur)return;var e=A.currentTime+ahead(),now=Date.now(),l=rate[rate.length-1];
    if(l&&e<l[1]-0.5)rate=[];rate.push([now,e]);while(rate.length>2&&now-rate[0][0]>8000)rate.shift();
    if(!buf&&now-tapAt<8000&&ahead()>=20)fastFill=true;
  }
  function slope(a,z){var dt=(z[0]-a[0])/1000;return dt>0?(z[1]-a[1])/dt:0;}
  function speed(){   // 每秒能下载几秒的歌；取整段和后半段里慢的那个，免得被开头一下子来的一批数据骗了
    var n=rate.length;if(n<2||rate[n-1][0]-rate[0][0]<2500)return -1;
    return Math.min(slope(rate[0],rate[n-1]),slope(rate[Math.floor(n/2)],rate[n-1]));
  }
  function bufText(miniMode){
    if(bufH>=0.5&&bufNeed>0)return (miniMode?'网络慢，缓冲 ':'缓冲 ')+Math.min(Math.round(bufH),Math.round(bufNeed))+'/'+Math.round(bufNeed)+' 秒'+(miniMode?'…':'');
    return (miniMode?'网络慢，正在缓冲':'缓冲')+(bufPct>0?' '+bufPct+'%':'')+'…';
  }
  function startBuf(){
    if(buf||!want||!cur||A.seeking)return;
    var init=A.currentTime<=0.5,now0=Date.now(),d0=total(),h0=ahead();
    var rest0=isFinite(d0)&&d0>0?Math.max(0,d0-(A.currentTime+h0)):1e9;
    if(rest0<=1||h0>=(init?INIT_CUSHION:4))return;
    Object.keys(pre).forEach(function(k){var o=pre[k];if(!o.url){if(o.ctl)o.ctl.abort();delete pre[k];}});   // 当前歌一卡顿，立刻停掉后台预缓存把网速全还给它
    if(!init){stalls=now0-lastStallAt>45000?1:stalls+1;lastStallAt=now0;}
    var t0=init&&now0-tapAt<3000?tapAt:now0;
    lastGrowAt=now0;lastH=h0;bufH=h0;
    var goal=init?INIT_CUSHION:(stalls>=2?REBUF_DEEP:REBUF_BASE);
    bufNeed=isFinite(d0)&&d0>0?Math.min(goal,Math.max(1,rest0+h0)):goal;bufPct=0;
    buf=setInterval(function(){
      if(!want||!cur){stopBuf();return;}
      var d=total(),h=ahead(),e=A.currentTime+h,now=Date.now(),g=speed(),waited=now-t0;
      var rest=isFinite(d)&&d>0?Math.max(0,d-e):1e9;
      if(h>lastH+0.15){lastH=h;lastGrowAt=now;}
      var target=isFinite(d)&&d>0?Math.min(goal,Math.max(1,rest+h)):goal;
      bufH=h;bufNeed=target;
      var fast=g>=0&&0.9*g>=1;
      var ready=rest<=1||h>=target||(fast&&h>=(init?INIT_CUSHION:6));
      var timedOut=init?(waited>=INIT_MAXWAIT&&h>=1.5):
        ((waited>=REBUF_MAXWAIT&&h>=6)||(waited>=HARD_MAXWAIT&&h>=2)||(now-lastGrowAt>=STALL_DEAD&&h>=1.5));
      if(ready||timedOut){stopBuf();go();paint();return;}
      bufPct=Math.max(bufPct,Math.min(99,Math.round((target>0?h/target:0)*100)));prog();
    },400);
    A.pause();paint();
  }
  function stopBuf(){if(buf){clearInterval(buf);buf=null;}clearTimeout(waitT);bufPct=-1;bufH=0;bufNeed=0;}
  function prefetch(){   // 趁网速富裕或当前这首已播自缓存/缓冲完毕时，不重复下载当前歌，直接把下一首存进离线缓存；若当前歌余量变少立刻中止
    if(!cur||!want||!window.fetch||!window.URL||!URL.createObjectURL)return;
    var u=byId[cur]?urlOf(byId[cur]):'',src=A.getAttribute('src')||'';
    var isLocal=!!(u&&src&&src!==u),d=total(),h=ahead(),allBuf=!!(d&&A.currentTime+h>=d-1);
    if(buf||(!isLocal&&!allBuf&&h<8)){
      if(!isLocal&&!allBuf&&h<8)fastFill=false;
      Object.keys(pre).forEach(function(k){var o=pre[k];if(!o.url){if(o.ctl)o.ctl.abort();delete pre[k];}});
      return;
    }
    if(navigator.connection&&navigator.connection.saveData)return;
    var g=speed(),ready=isLocal||allBuf||(stalls===0&&(g>=2||(fastFill&&h>=15)));
    if(!ready)return;
    if(allBuf&&u&&boxOk&&!saved[u]&&!tried[u]&&src===u){
      if(saving)return;saving=u;tried[u]=1;
      var done=function(){saving='';prefetch();};
      try{
        fetch(u,{cache:'only-if-cached',mode:'same-origin'}).then(function(r){if(!r.ok)throw 0;return r.blob();}).then(function(b){keep(u,b);},function(){}).then(done);
      }catch(e){done();}
      return;
    }
    if(saving)return;
    var i=queue.indexOf(cur),nid=queue[i+1]||(loop?queue[0]:'');if(!nid||nid===cur||pre[nid]||!byId[nid])return;
    var nu=urlOf(byId[nid]);if(preErr[nu]&&!saved[nu])return;
    var o=pre[nid]={ctl:window.AbortController?new AbortController():null};
    if(saved[nu])fromBox(nid,nu).catch(function(){if(pre[nid]===o)delete pre[nid];});
    else fetch(nu,o.ctl?{signal:o.ctl.signal}:{}).then(function(r){if(!r.ok)throw 0;return r.blob();})
      .then(function(b){if(pre[nid]===o)o.url=URL.createObjectURL(b);keep(nu,b);})
      .catch(function(err){if(pre[nid]===o)delete pre[nid];if(!err||err.name!=='AbortError')preErr[nu]=1;});
    var ks=Object.keys(pre);   // 内存里最多留 3 首
    for(var k=0;k<ks.length&&Object.keys(pre).length>3;k++){var id=ks[k];if(id===cur||id===nid)continue;if(pre[id].url&&A.getAttribute('src')!==pre[id].url)URL.revokeObjectURL(pre[id].url);delete pre[id];}
  }
  function next(step,manual){
    if(!queue.length)makeQueue(cur);var i=queue.indexOf(cur)+step;
    if(i>=queue.length){if(!loop&&!manual){paint();return false;}if(shuf)makeQueue();i=0;}
    if(i<0)i=queue.length-1;
    play(queue[i]);return true;
  }
  function stop(){want=false;stopBuf();clearTimeout(retryT);retryT=null;A.pause();cur='';A.removeAttribute('src');try{A.load();}catch(e){}paint();prog();}
  function paint(){
    [].forEach.call(wrap.querySelectorAll('.msong'),function(it){
      var on=it.dataset.id===cur,pl=on&&want,x=byId[it.dataset.id]||{};it.classList.toggle('cur',on);it.classList.toggle('playing',pl);it.classList.toggle('buffering',on&&!!buf);
      it.querySelector('[data-mplay]').setAttribute('aria-label',(pl?'暂停':'播放')+'《'+(x.title||'')+'》');
    });
    var show=!!cur,cf=cur&&byId[cur]?folderOf(byId[cur]):'';
    [].forEach.call(wrap.querySelectorAll('.mfold'),function(f){f.classList.toggle('on',!!cf&&f.dataset.f===cf&&want);});
    if(cur)mini.querySelector('.mp-go').setAttribute('href','#music-'+cur);
    mini.hidden=!show;de.classList.toggle('mplay',show);
    if(cur){
      var cx=byId[cur]||{};mini.querySelector('.mp-t').textContent=cx.title||'';var ms=mini.querySelector('.mp-s');ms.textContent=buf?bufText(true):(cx.sub||'');ms.hidden=!buf&&!cx.sub;
      var pp=mini.querySelector('.mp-pp');pp.textContent=want?'❚❚':'▶';pp.setAttribute('aria-label',want?'暂停':'继续播放');
      mini.classList.toggle('paused',!want);mini.classList.toggle('buffering',!!buf);
    }
    var all=page.querySelector('[data-mall]');all.innerHTML=(cur&&want)?Q4I.pause+'暂停':Q4I.play+(cur?'继续播放':'全部播放');
    var lp=page.querySelector('[data-mloop]');lp.setAttribute('aria-pressed',loop?'true':'false');lp.classList.toggle('on',loop);
    var sh=page.querySelector('[data-mshuf]');sh.setAttribute('aria-pressed',shuf?'true':'false');sh.classList.toggle('on',shuf);
  }
  function prog(){
    var t=A.currentTime,d=total(),w='scaleX('+(cur&&d?Math.min(1,t/d):0).toFixed(4)+')';
    var it=cur&&cardOf(cur);
    if(it){it.querySelector('.ms-pg b').style.transform=w;it.querySelector('.ms-tm').textContent=buf?bufText(false):mmss(t)+(d?' / '+mmss(d):'');}
    mini.querySelector('.mp-pg b').style.transform=w;
    if(buf){var ms=mini.querySelector('.mp-s');ms.textContent=bufText(true);ms.hidden=false;}
  }
  function media(){
    if(!('mediaSession' in navigator)||!cur)return;
    try{navigator.mediaSession.metadata=new MediaMetadata({title:(byId[cur]||{}).title||'',artist:(byId[cur]||{}).sub||'重大的启示预言 · 音乐',album:'重大的启示预言 · 音乐'});
      navigator.mediaSession.setActionHandler('play',function(){play(cur);});
      navigator.mediaSession.setActionHandler('pause',hold);
      navigator.mediaSession.setActionHandler('previoustrack',function(){next(-1,true);});
      navigator.mediaSession.setActionHandler('nexttrack',function(){next(1,true);});
    }catch(e){}
  }
  A.addEventListener('play',paint);A.addEventListener('timeupdate',function(){prog();prefetch();});
  A.addEventListener('pause',function(){if(A.paused&&!buf&&want&&!A.ended&&A.getAttribute('src')){want=false;}paint();});   // 被系统暂停（来电、别的声音）也算暂停
  A.addEventListener('waiting',function(){   // 短暂抖动先等 0.8 秒看浏览器能否自己续上，真断粮再停下来多攒缓冲
    clearTimeout(waitT);if(!want||buf||A.seeking)return;
    var delay=A.currentTime>0.5?800:1000;
    waitT=setTimeout(function(){if(want&&!buf&&A.readyState<3&&!A.seeking)startBuf();},delay);
  });
  A.addEventListener('playing',function(){clearTimeout(waitT);unlocked=true;retryN=0;prog();});
  A.addEventListener('progress',prefetch);A.addEventListener('canplaythrough',prefetch);
  A.addEventListener('ended',function(){if(!next(1)){var it=cur&&cardOf(cur);if(it)it.querySelector('.ms-pg b').style.transform='scaleX(0)';}});
  A.addEventListener('error',function(){
    var x=cur&&byId[cur],u=x?urlOf(x):'';
    if(!cur||!u||A.getAttribute('src')!==u)return;
    if(want&&A.currentTime>0.5&&retryN<2){   // 弱网偶发断流：自动从断点重试最多 2 次
      var id=cur,at=A.currentTime;retryN++;clearTimeout(retryT);toast('网络波动，正在尝试续播（'+retryN+'/2）…');
      retryT=setTimeout(function(){
        if(!want||cur!==id)return;
        stopBuf();A.src=u;
        var restore=function(){A.removeEventListener('loadedmetadata',restore);if(cur===id&&at>0.5)try{A.currentTime=at;}catch(e){}};
        A.addEventListener('loadedmetadata',restore);go();
      },1500*retryN);
      return;
    }
    toast('《'+((x||{}).title||'')+'》没有加载成功，请检查网络后再试。');
  });
  page.addEventListener('click',function(e){
    var t=e.target,it=t.closest('.msong'),id=it&&it.dataset.id;
    var fl=t.closest('.mfold,.mf-back');   // 文件夹和“全部文件夹”：自己换网址（不让翻页动画接手，它不触发 hashchange）
    if(fl){e.preventDefault();var hh=fl.getAttribute('href');if(location.hash!==hh)location.hash=hh;else sync();return;}
    if(t.closest('[data-mplay]')&&id){if(id===cur&&want)hold();else{makeQueue(id);play(id);}return;}
    var bar=t.closest('.ms-pg');
    if(bar&&id){if(id!==cur){makeQueue(id);play(id);return;}var tt=total();if(tt){stopBuf();rate=[];stalls=0;var r=bar.getBoundingClientRect();A.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*tt;if(want)go();}return;}
    if(t.closest('.ms-dl')&&inWx){e.preventDefault();toast('微信里不能直接下载：请点右上角「···」，选「在浏览器打开」，再点“⬇”。');return;}
    if(t.closest('[data-mall]')){if(cur&&want)hold();else if(cur)play(cur);else{makeQueue();if(queue.length)play(queue[0]);}
      var ci=cur&&cardOf(cur);if(ci){var r=ci.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight-80)ci.scrollIntoView({block:'center',behavior:'smooth'});}return;}
    if(t.closest('[data-mloop]')){loop=!loop;set('mloop',loop?'1':'');paint();return;}
    if(t.closest('[data-mshuf]')){shuf=!shuf;set('mshuf',shuf?'1':'');makeQueue(cur);paint();toast(shuf?'已开启随机播放':'已改回按顺序播放');return;}
  });
  var qT=null;page.querySelector('.ms-q').addEventListener('input',function(){var v=this.value;clearTimeout(qT);qT=setTimeout(function(){q=v;render();},150);});
  mini.addEventListener('click',function(e){
    if(e.target.closest('.mp-pp')){e.preventDefault();if(want)hold();else play(cur);}
    else if(e.target.closest('.mp-prev')){e.preventDefault();if(A.currentTime>4){A.currentTime=0;if(!want)play(cur);}else next(-1,true);}   // 播了几秒后按“上一首”先回到这首开头
    else if(e.target.closest('.mp-next')){e.preventDefault();next(1,true);}
    else if(e.target.closest('.mp-go')&&cur){e.preventDefault();var h='#music-'+cur;if(location.hash!==h)location.hash=h;else{sync();hit();}}   // 回到音乐页这首歌所在的文件夹
    else if(e.target.closest('.mp-x')){e.preventDefault();stop();}
  });
  window.addEventListener('hashchange',paint);
  window.addEventListener('q4:tts',function(){if(want)hold();});   // 开始听朗读时音乐先停下
  var fab=document.querySelector('.fab');   // 小窗跟着主页按钮：往下读时一起变成半透明
  if(fab&&window.MutationObserver)new MutationObserver(function(){mini.classList.toggle('glass',fab.classList.contains('glass'));}).observe(fab,{attributes:true,attributeFilter:['class']});
  function top(){var s=page.querySelector('.msearch');if(s)window.scrollTo(0,Math.max(0,s.getBoundingClientRect().top+window.pageYOffset-12));}
  function sync(){   // 按网址打开文件夹：#music → 文件夹列表；#music-f-x → 文件夹 x；#music-<歌> → 那首歌所在的文件夹
    if(!onMusic())return;
    var h=decodeURIComponent(location.hash),m,nf=folder,song=null;
    if(h==='#music')nf='';
    else if((m=/^#music-f-(.+)$/.exec(h)))nf=m[1];
    else if((m=/^#music-(.+)$/.exec(h))&&byId[m[1]]){song=m[1];nf=FOLDERS.length?folderOf(byId[song]):'';}
    var changed=nf!==folder;folder=nf;
    if(q&&(changed||(song&&!shown().some(function(x){return x.id===song;})))){q='';page.querySelector('.ms-q').value='';changed=true;}   // 换文件夹时清掉搜索
    if(changed){render();if(!song)setTimeout(top,0);}
  }
  function hit(){   // 分享出去的单曲链接：打开后滚到那一首，亮一下（等页面切换的滚动做完再滚）
    var m=/^#music-(.+)$/.exec(decodeURIComponent(location.hash));if(!m||/^f-/.test(m[1]))return;
    setTimeout(function(){var it=cardOf(m[1]);if(it){it.scrollIntoView({block:'center'});it.classList.add('hit');setTimeout(function(){it.classList.remove('hit');},2600);}},200);
  }
  window.addEventListener('hashchange',function(){sync();hit();});
  sync();render();hit();
  // 读最新的曲目清单（收了新歌马上出现）
  var fetched=false;
  function refresh(){
    if(fetched||!window.fetch)return;fetched=true;
    fetch(LIST+'?t='+Math.floor(Date.now()/60000),{cache:'no-cache'}).then(function(r){return r.ok?r.json():null;}).then(function(j){
      var s=j&&Array.isArray(j.songs)?j.songs.filter(function(x){return x&&x.id&&x.file&&x.title;}):null;if(!s)return;
      var sig=function(ss,ff){return JSON.stringify([ss.map(function(x){return [x.id,x.title,x.sub,x.folder,x.file];}),(ff||[]).map(function(f){return [f.id,f.name,f.sub];})]);};
      if(sig(s,j.folders)===sig(SONGS,FOLDERS))return;
      take({songs:s,folders:j.folders||[]});index();
      if(/^#music-[^f]|^#music-f[^-]/.test(location.hash)){folder='\u0000';sync();}   // 分享的单曲链接：新清单里才有的歌也能打开
      render();hit();
    }).then(tidy,function(){});
  }
  if(onMusic())refresh();
  window.addEventListener('hashchange',function(){if(onMusic())refresh();});
  // 电脑侧栏的小播放器：还没放音乐时，点一下就接着放上次那首（没有就从第一首开始）
  window.Q4Music={pause:function(){try{A.pause();}catch(e){}},start:function(){var id=get('mlast');if(id&&byId[id])makeQueue(id);else{makeQueue();id=queue[0];}if(id)play(id);},
    last:function(){var x=byId[get('mlast')||''];return x?x.title:'';},count:function(){return SONGS.length;}};
})();

/* ---------- 问题彩蛋的独立专题网页（history.html 等）：在网站里用浮层打开 ----------
   以前点进去是另开一个网页，回来时整个网站（约 450 KB）要重新加载；现在网站一直留着，返回是瞬间的。
   专题网页自己发现在浮层里（html.emb），“← 问题彩蛋”等链接就告诉网站关掉浮层。直接打开 history.html 也照常能用。 */
(function(){
  if(!document.body.classList.contains('combined'))return;
  var EXT={};
  document.querySelectorAll('a[data-art]').forEach(function(a){var h=a.getAttribute('href')||'',x=EXT[a.dataset.art];if(!/\.html$/.test(h))return;if(!x)x=EXT[a.dataset.art]={href:h,title:''};if(!x.title&&a.dataset.title)x.title=a.dataset.title;});
  var ids=Object.keys(EXT);if(!ids.length)return;
  var de=document.documentElement,OV=null,FR={},on='',pushed=false,prev='',T0=null,busy=0,curTab='',pfDone={},pfTimer=null,pfRun=false;
  function setBusy(n){busy=Math.max(0,n);window.__q4tovBusy=busy>0;}
  function open(id){
    if(on===id&&OV&&!OV.hidden)return;
    var x=EXT[id];
    if(!OV){OV=document.createElement('div');OV.className='tov';OV.innerHTML='<div class="tov-load"><span class="tov-spin"></span><p>正在打开……</p></div>';document.body.appendChild(OV);}
    for(var k in FR){if(k!==id&&!FR[k].hidden)hush(FR[k]);FR[k].hidden=(k!==id);}
    if(!FR[id]){
      var f=document.createElement('iframe'),settled=false;f.className='tov-f';f.title=x.title||'问题彩蛋';f.setAttribute('allow','clipboard-write; web-share');
      setBusy(busy+1);
      function fin(){if(settled)return;settled=true;setBusy(busy-1);f.dataset.ok='1';try{if(!x.title)x.title=f.contentDocument.title.replace(/ · (问题彩蛋|健康)$/,'');}catch(e){}if(on===id){OV.classList.add('ok');if(x.title)document.title=x.title+suf(id);}schedulePf(1500);}
      f.addEventListener('load',fin);f.addEventListener('error',fin);setTimeout(fin,15000);
      f.src=x.href;FR[id]=f;OV.appendChild(f);
    }
    OV.classList.toggle('ok',FR[id].dataset.ok==='1');
    if(FR[id].dataset.ok==='1')try{FR[id].contentWindow.postMessage({q4:'shown'},location.origin);}catch(e){}   // 告诉专题页“又打开了”：它会回到上次读到的地方（2026-10-26）
    on=id;OV.hidden=false;de.classList.add('tovon');
    if(T0===null)T0=document.title;
    if(x.title)document.title=x.title+suf(id);
  }
  function suf(id){return /^h\d/.test(id)?' · 健康':' · 问题彩蛋';}
  function hush(f){try{f.contentWindow.postMessage({q4:'hidden'},location.origin);}catch(e){}}   // 收起的专题页：停下朗读（健康栏目，2026-10-27）
  function close(){if(!OV||OV.hidden)return;if(on&&FR[on])hush(FR[on]);OV.hidden=true;on='';de.classList.remove('tovon');if(T0!==null){document.title=T0;T0=null;}schedulePf(2000);}
  // 只在停留在问题彩蛋/健康列表且当前没有文章正在加载时，按当前栏目逐篇悄悄缓存前几篇，避免一进列表就并发几十个请求把手机网速堵死
  function canPf(){var c=navigator.connection;if(c&&(c.saveData||/2g/.test(c.effectiveType||'')))return false;return (curTab==='qa'||curTab==='health')&&!busy&&(!OV||OV.hidden)&&!document.hidden;}
  function nextPfId(){
    var wantH=curTab==='health',n=0;
    for(var i=0;i<ids.length;i++){var id=ids[i];if((/^h\d/.test(id))!==wantH)continue;if(FR[id]||pfDone[id]){n++;continue;}if(n>=6)return '';return id;}
    return '';
  }
  function stepPf(){
    pfTimer=null;if(pfRun||!canPf())return;
    var id=nextPfId();if(!id)return;
    pfDone[id]=1;pfRun=true;
    fetch(EXT[id].href,{credentials:'same-origin'}).catch(function(){}).then(function(){pfRun=false;schedulePf(1200);});
  }
  function schedulePf(ms){clearTimeout(pfTimer);if(!canPf())return;pfTimer=setTimeout(stepPf,ms);}
  document.addEventListener('visibilitychange',function(){if(!document.hidden)schedulePf(2500);});
  function sync(){
    var h=decodeURIComponent(location.hash.slice(1)).split('-')[0];
    curTab=h;
    if(EXT[h])open(h);else close();
    if(h==='qa'||h==='health')schedulePf(3500);else clearTimeout(pfTimer);
  }
  document.addEventListener('click',function(e){
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target.closest('a[data-art]');if(!a||!EXT[a.dataset.art]||!/\.html$/.test(a.getAttribute('href')||''))return;
    e.preventDefault();var id=a.dataset.art;
    if(location.hash==='#'+id){open(id);return;}
    pushed=true;prev=location.hash;location.hash=id;open(id);
  });
  window.addEventListener('message',function(e){
    if(e.origin===location.origin&&e.data&&e.data.q4==='tts'){if(window.Q4Music&&Q4Music.pause)Q4Music.pause();return;}   // 开始听朗读：先停下音乐
    if(e.origin!==location.origin||!e.data||e.data.q4!=='nav')return;
    var h='#'+String(e.data.hash||'home');
    if(pushed&&h===prev){pushed=false;history.back();return;}   // 从列表点进来的：退回去（不多留一条记录）
    pushed=false;location.hash=h;
  });
  window.addEventListener('hashchange',sync);
  sync();
})();

/* ---------- 新设计（2026-10）：底部标签栏 · 电脑侧栏 · “我的” · 选择课次 · 原文/解读开关 · 本日内容 · 投屏 · 快捷键 · 动效 ---------- */
(function(){
  if(!document.body.classList.contains('combined'))return;
  var de=document.documentElement,reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide=window.matchMedia?matchMedia('(min-width:1024px)'):{matches:false};
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function wOpen(){return !!(window.Q4Welcome&&Q4Welcome.isOpen());}
  function pg(){return de.getAttribute('data-pg')||'home';}
  function reading(){return /^((?:q\d{3})?l\d+|qa\d+)$/.test(pg());}
  var IC={book:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7.5 4.5 4 4.5v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-14c-3.5 0-6 .5-8 2zm0 0v14"/></svg>',
    search:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
    chat:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H9.5L5 19.5v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>',
    user:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/></svg>',
    right:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'};

  /* ===== 标签栏、侧栏：亮起现在所在的栏目 ===== */
  function tabOf(){if(wOpen())return 'welcome';var p=pg();if(/^(?:q\d{3})?l\d+$|^home$/.test(p))return 'home';if(/^qa/.test(p))return 'qa';if(/^h\d+$/.test(p))return 'health';return p;}
  var TB=document.querySelector('.tabbar'),tind=null;
  if(TB){tind=document.createElement('i');tind.className='tind';tind.setAttribute('aria-hidden','true');TB.appendChild(tind);}
  // 各个标签的中心位置量一次就记住（换页时再量会逼浏览器提前排版新页面，反而更卡）；屏幕转向、窗口变宽时重量
  var tabX={};function measureTabs(){tabX={};if(TB&&TB.offsetWidth)[].forEach.call(TB.querySelectorAll('.tab'),function(a){tabX[a.getAttribute('href')||'']=a.offsetLeft+a.offsetWidth/2;});}
  addEventListener('resize',function(){measureTabs();if(TB)tabInd(TB.querySelector('.tab.on'),false);});
  function tabInd(a,anim){if(!tind)return;var k=a&&(a.getAttribute('href')||'');if(a&&tabX[k]==null)measureTabs();
    if(!a||!tabX[k]){tind.style.opacity='0';tind._x=null;return;}tind.style.opacity='';q4slide(tind,tabX[k]-13,anim);}
  function tabOn(a){   // 点下去的一刻就亮：图标轻轻一跳，指示条滑过去
    if(!a||a.classList.contains('on'))return;var was=TB&&TB.querySelector('.tab.on');
    if(TB)[].forEach.call(TB.querySelectorAll('.tab.on'),function(x){x.classList.remove('on');});
    a.classList.add('on');tabInd(a,!!was);q4pop(a.querySelector('.ic'));
  }
  function paintTabs(){
    var t=tabOf();
    document.querySelectorAll('.tabbar [data-t]').forEach(function(a){var on=a.dataset.t===t||(t==='ask'&&a.dataset.t==='qa');if(on&&!a.classList.contains('on'))tabOn(a);else if(!on)a.classList.remove('on');});
    if(TB&&tind._x==null)tabInd(TB.querySelector('.tab.on'),false);
    document.querySelectorAll('.snav [data-t]').forEach(function(a){a.classList.toggle('on',a.dataset.t===t);});
    de.classList.toggle('rpon',reading()&&!wOpen());
    de.classList.remove('tbhide');
  }
  window.addEventListener('q4:route',paintTabs);window.addEventListener('q4:welcome',paintTabs);window.addEventListener('hashchange',paintTabs);paintTabs();
  // 点标签栏、侧栏：在首页上就先把首页收起来；已经在这一栏了就回到顶上
  document.addEventListener('click',function(e){
    var a=e.target.closest('.tabbar a[href^="#"],.snav a[href^="#"],.sweek');
    if(!a||a.hasAttribute('data-gohome')||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();e.stopPropagation();
    var h=a.getAttribute('href'),wo=wOpen();
    if(a.classList.contains('tab')){tabOn(a);window.q4tabNav=Date.now();}
    if((location.hash||'#home')===h){if(wo)Q4Welcome.close(h==='#home');else window.scrollTo({top:0,behavior:reduced?'auto':'smooth'});}
    else{var go=function(){if(wo)Q4Welcome.close(h==='#home');location.hash=h;};if(document.startViewTransition&&!wo&&!a.classList.contains('tab'))go();else q4afterPaint(go);}   // 先让按钮亮起来，再换页
  },true);

  /* ===== 往下读时标签栏收起，往上滑时出来；阅读进度 ===== */
  var ly=window.scrollY,tk=false,rp=document.querySelector('.rprog i');
  try{if(CSS.supports('animation-timeline','scroll()'))rp=null;}catch(e){}   // 进度条由样式跟着滚动画（显卡完成），脚本不用管
  function onScroll(){
    tk=false;var y=window.scrollY,d=y-ly;ly=y;
    if(reading()&&!wOpen()){if(d>6&&y>140)de.classList.add('tbhide');else if(d<-6||y+innerHeight>de.scrollHeight-80)de.classList.remove('tbhide');}
    if(rp){var hgt=de.scrollHeight-innerHeight;rp.style.transform='scaleX('+(reading()&&hgt>0?Math.min(1,y/hgt):0).toFixed(4)+')';}
    toc();
  }
  addEventListener('scroll',function(){if(!tk){tk=true;requestAnimationFrame(onScroll);}},{passive:true});

  /* ===== 面板（沿用阅读设置的样式） ===== */
  var T=window.Q4Tools;
  function mk(cls,label,inner){return T?T.sheet(cls,label,inner):null;}

  /* ===== “我的” ===== */
  var ME=mk('mesheet','我的','<h3>我的</h3><div class="me-in"></div>');
  function meFill(){
    var acc=null;try{acc=JSON.parse(get('acct')||'null');}catch(e){}
    var D=window.Q4Today||{},mine=0,all=0,cpre=D.pre||'q271l';
    try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^q4:ck:(?:q\d{3})?l\d+-(sab|sun|mon|tue|wed|thu|fri)$/.test(k)&&localStorage.getItem(k)==='1'){all++;if(D.no&&k.indexOf('q4:ck:'+cpre+D.no+'-')===0)mine++;}}}catch(e){}
    var mins=window.Q4Week&&Q4Week.total?Math.floor(Q4Week.total()/60):0,r=window.Q4Reader&&Q4Reader.saved?Q4Reader.saved():null;
    var tm=window.Q4Week&&Q4Week.all?Math.floor(Q4Week.all()/60):0,th=tm>=60?(tm>=6000?String(Math.round(tm/60)):(Math.floor(tm/6)/10).toFixed(1)):'';
    ME.querySelector('.me-in').innerHTML=
      '<button type="button" class="me-acct" data-acct><span class="me-av">'+IC.user+'</span><span><b>'+(acc?esc(acc.u):'未登录')+'</b><small>'+(acc?'已登录 · 换手机、用电脑也能同步':'登录后换手机、用电脑也能同步进度')+'</small></span><span class="go">'+IC.right+'</span></button>'+
      '<div class="me-total"><span><b>总使用时长</b><small>'+(acc?'各设备加起来，':'这台设备上，')+'认真研读的时间</small></span><span class="mt-n">'+(th?th+'<em>小时</em>':tm+'<em>分钟</em>')+'</span></div>'+
      '<div class="me-stats"><div><b>'+(mins>=60?Math.floor(mins/60)+'<em>时</em>'+(mins%60):mins)+'<em>分</em></b><small>本周研读</small></div><div><b>'+(D.no?mine+'<em>/7</em>':'—')+'</b><small>本周读完</small></div><div><b>'+all+'<em>天</em></b><small>累计打卡</small></div></div>'+
      '<div class="me-list">'+(r?'<button type="button" data-rresume>'+IC.book+'继续上次阅读<em>'+esc(r.label)+'</em></button>':'')+
      '<button type="button" data-hl><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19.5h4L19.5 9a2 2 0 0 0 0-2.8l-1.7-1.7a2 2 0 0 0-2.8 0L4.5 15v4.5"/><path d="M13.5 6.5l4 4"/></svg>我的划线与笔记<em>'+(window.Q4Marks?Q4Marks.count()+' 条':'')+'</em></button>'+
      '<button type="button" data-rsearch>'+IC.search+'搜索全季内容</button>'+
      '<button type="button" data-rsettings><span class="aa">A<small>A</small></span>字号与夜间模式</button>'+
      '<a href="#ask" data-meask>'+IC.chat+'提问区 · 我的提问</a></div>'+
      '<p class="me-foot">整理制作 · Ethan（HangZhou_XG）</p>';
  }
  if(ME){
    ME.addEventListener('click',function(e){
      var t=e.target.closest('[data-acct],[data-rresume],[data-rsearch],[data-rsettings],[data-meask],[data-hl]');if(!t)return;
      T.close(ME);
      if(t.hasAttribute('data-meask')){e.preventDefault();if(wOpen())Q4Welcome.close(false);if(location.hash!=='#ask')location.hash='ask';}
    });
    document.addEventListener('click',function(e){if(e.target.closest('[data-me]')){e.preventDefault();meFill();T.open(ME);}});
  }

  /* ===== 选择课次（学课顶栏的标题，支持切换季度） ===== */
  var PK=mk('pksheet','选择课次','<h3>选择课次</h3><div class="pkr-list"></div>');
  if(PK){
    function fillPicker(q){
      var curId=pg(),isCurQ=q==='q271',otherQ=isCurQ?'q264':'q271';
      var hd='<div class="pkr-qhd"><span><b>'+(isCurQ?'重大的启示预言':'预言的恩赐')+'</b> · '+(isCurQ?'2027年第1季':'2026年第4季')+'</span>'
        +'<button type="button" data-pkq="'+otherQ+'">切到'+(isCurQ?'往季（2026 Q4）':'本季（2027 Q1）')+'</button></div>';
      var list=[].map.call(document.querySelectorAll('.tl[data-q="'+q+'"] .card[data-l]'),function(c){
        var lid=c.dataset.l,no=+(c.dataset.no||0),dt=c.querySelector('.mdots');
        var dd=c.querySelector('.cdd'),now=isCurQ&&(window.Q4Today||{}).no===no;
        return '<a href="#'+lid+'" class="'+(lid===curId?'cur':'')+'"><span class="pn">'+esc(c.querySelector('.no').textContent)+'</span><span class="pt"><b>'+esc(c.querySelector('.ct').textContent)+(now?'<i class="pk-now">本周</i>':'')+'</b>'+(dd?'<small>'+esc(dd.textContent)+'</small>':'')+'</span>'+(dt&&!c.classList.contains('nock')?dt.outerHTML:'')+'</a>';
      }).join('');
      PK.querySelector('.pkr-list').innerHTML=hd+list;
    }
    document.addEventListener('click',function(e){
      if(!e.target.closest('[data-picker]'))return;e.preventDefault();
      var p=pg(),q=/^l\d+$/.test(p)?'q264':'q271';
      fillPicker(q);
      T.open(PK);
      setTimeout(function(){var c=PK.querySelector('a.cur');if(c&&c.scrollIntoView)c.scrollIntoView({block:'center'});},60);
    });
    PK.addEventListener('click',function(e){
      var sw=e.target.closest('[data-pkq]');if(sw){fillPicker(sw.dataset.pkq);return;}
      var a=e.target.closest('.pkr-list a');if(!a)return;e.preventDefault();T.close(PK);var h=a.getAttribute('href');if(location.hash!==h)location.hash=h;
    });
  }

  /* ===== 原文 | 解读 开关：切到同一天的另一部分 ===== */
  document.addEventListener('click',function(e){
    var b=e.target.closest('.seg [data-seg]');if(!b)return;e.preventDefault();
    var Lz=b.closest('.lesson'),nav=Lz&&Lz.querySelector('.nav');if(!nav)return;   // 开关在顶栏（电脑）或导航（手机）
    var want=b.dataset.seg,on=nav.querySelector('.navrow a.on'),row=on&&on.closest('.navrow'),lb=Lz.querySelector('.lbar');
    nav.dataset.part=want;if(lb)lb.dataset.part=want;nav.dataset.hold='1';setTimeout(function(){delete nav.dataset.hold;},1100);
    var go=null;
    if(on&&row.dataset.row!==want){
      var m=/^#((?:q\d{3})?l\d+)-(?:yw-)?(\w+)$/.exec(on.getAttribute('href'));
      if(m)go=nav.querySelector('.navrow[data-row="'+want+'"] a[href="#'+m[1]+'-'+(want==='yw'?'yw-':'')+(m[2]==='sum'&&want==='yw'?'sab':m[2])+'"]');
    }
    if(!go&&(!on||row.dataset.row!==want))go=nav.querySelector('.navrow[data-row="'+want+'"] a');
    if(go){go._noTop=true;go.click();go._noTop=false;var r=go.closest('.navrow');setTimeout(function(){r.scrollLeft=Math.max(0,go.offsetLeft-r.clientWidth/2+go.offsetWidth/2);},30);}
  });

  /* ===== 电脑：左边“本日内容”（解读的六个部分），读到哪里亮哪里 ===== */
  var tocFor=null;
  function toc(){
    if(!wide.matches||!/^(?:q\d{3})?l\d+$/.test(pg())||wOpen())return;
    var L=document.getElementById(pg());if(!L)return;
    var nav=L.querySelector('.nav'),box=nav&&nav.querySelector('.otoc');if(!box)return;
    var line=140,sec=null;
    L.querySelectorAll('section.day,article.ywday').forEach(function(s){var r=s.getBoundingClientRect();if(r.top<=line&&r.bottom>line)sec=s;});
    var lens=sec?[].slice.call(sec.querySelectorAll(':scope>.lens')):[];
    if(!lens.length){box.hidden=true;tocFor=null;return;}
    if(tocFor!==sec){tocFor=sec;box.hidden=false;
      box.querySelector('.ol').innerHTML=lens.map(function(x,i){return '<button type="button" data-lens="'+i+'"><em>'+('0'+(i+1)).slice(-2)+'</em>'+esc(x.querySelector('h3').textContent)+'</button>';}).join('');}
    var k=-1;lens.forEach(function(x,i){if(x.getBoundingClientRect().top<=line)k=i;});
    box.querySelectorAll('[data-lens]').forEach(function(b,i){b.classList.toggle('on',i===k);});
    var r=sec.getBoundingClientRect(),p=Math.max(0,Math.min(1,(line-r.top)/Math.max(1,r.height-innerHeight*0.5)));
    box.querySelector('.opct').textContent=Math.round(p*100)+'%';
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest('.otoc [data-lens]');if(!b||!tocFor)return;
    var x=tocFor.querySelectorAll(':scope>.lens')[+b.dataset.lens];if(x)x.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  });
  window.addEventListener('q4:route',function(){tocFor=null;setTimeout(toc,200);});

  /* ===== 投屏模式（电脑）：栏目都收起来，字放大，全屏；← → 翻页，Esc 退出 ===== */
  var present=false,hud=el('div','phud','<b></b><span>← → 翻页 · Esc 退出投屏</span>'),hudT=null;hud.setAttribute('aria-live','polite');document.body.appendChild(hud);
  function stops(){var L=document.getElementById(pg());if(!L)return [];
    return [].slice.call(L.querySelectorAll('main .masthead,main .essence,main .parthead,article.ywday,section.day,section.day>.lens,.kxx')).filter(function(x){return x.getClientRects().length;});}
  function hudPaint(){
    if(!present)return;var y=innerHeight*0.4,cur=null;
    stops().forEach(function(x){if(x.getBoundingClientRect().top<=y)cur=x;});
    var t='';if(cur){var day=cur.closest('section.day,article.ywday'),dn=day&&day.querySelector('.when .dn');t=(dn?dn.textContent.trim():'')+(day&&day.matches('.ywday')?' · 原文':'');
      if(cur.matches('.lens'))t+=' · '+cur.querySelector('h3').textContent;}
    hud.querySelector('b').textContent=t||((document.getElementById(pg())||{}).dataset||{}).title||'';
  }
  function wake(){hud.classList.remove('dim');clearTimeout(hudT);hudT=setTimeout(function(){hud.classList.add('dim');},2600);}
  function setPresent(on){
    if(on===present)return;if(on&&(!wide.matches||!/^(?:q\d{3})?l\d+$/.test(pg())))return;
    var keep=null,y=innerHeight*0.3;stops().forEach(function(x){if(x.getBoundingClientRect().top<=y)keep=x;});
    present=on;de.classList.toggle('present',on);
    if(on){try{var r=de.requestFullscreen&&de.requestFullscreen();if(r&&r.catch)r.catch(function(){});}catch(e){}wake();}
    else if(document.fullscreenElement&&document.exitFullscreen){document.exitFullscreen().catch(function(){});}
    requestAnimationFrame(function(){if(keep)keep.scrollIntoView({block:'start'});hudPaint();});
  }
  document.addEventListener('fullscreenchange',function(){if(!document.fullscreenElement&&present)setPresent(false);});
  document.addEventListener('click',function(e){if(e.target.closest('[data-present]')){e.preventDefault();setPresent(!present);}});
  window.addEventListener('q4:route',function(){if(present&&!/^(?:q\d{3})?l\d+$/.test(pg()))setPresent(false);});
  addEventListener('scroll',function(){if(present)hudPaint();},{passive:true});
  addEventListener('mousemove',function(){if(present)wake();},{passive:true});
  function page(dir){   // 这一段还没看完就往下翻一屏，看完了就跳到下一段的开头
    var y=window.scrollY,vh=innerHeight,st=stops().map(function(x){return x.getBoundingClientRect().top+y-24;}),t,i,nx=null,pv=null;
    if(dir>0){for(i=0;i<st.length;i++)if(st[i]>y+4){nx=st[i];break;}t=(nx===null||nx-y>vh*0.92)?y+vh*0.8:nx;}
    else{for(i=st.length-1;i>=0;i--)if(st[i]<y-4){pv=st[i];break;}t=pv===null?0:(y-pv>vh*0.92?y-vh*0.8:pv);}
    window.scrollTo({top:Math.max(0,t),behavior:reduced?'auto':'smooth'});wake();
  }

  /* ===== 快捷键（电脑）：Ctrl K 或 / 搜索，P 投屏；Esc 关掉弹出的面板 ===== */
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){var o=document.querySelector('.hconf.rsheet.open .hconf-bg[data-close]');if(o){o.click();return;}}
    var tg=e.target,typing=tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.tagName==='SELECT'||tg.isContentEditable);
    if((e.ctrlKey||e.metaKey)&&(e.key==='k'||e.key==='K')){e.preventDefault();if(T)T.search();return;}
    if(typing||e.altKey||e.ctrlKey||e.metaKey||de.classList.contains('sheetopen')||de.classList.contains('bopen'))return;
    if(e.key==='/'){e.preventDefault();if(T)T.search();return;}
    if(e.key==='Escape'&&present){setPresent(false);return;}
    if((e.key==='p'||e.key==='P')&&!wOpen()&&/^(?:q\d{3})?l\d+$/.test(pg())&&wide.matches){setPresent(!present);return;}
    if(present){
      if(['ArrowRight','ArrowDown','PageDown',' '].indexOf(e.key)>=0){e.preventDefault();page(1);}
      else if(['ArrowLeft','ArrowUp','PageUp'].indexOf(e.key)>=0){e.preventDefault();page(-1);}
    }
  });

  /* ===== 读完打卡：按钮变绿，小金点散开 ===== */
  window.Q4Burst=function(b){
    if(reduced||!b||!Element.prototype.animate)return;if(navigator.vibrate)try{navigator.vibrate(12);}catch(e){}
    var ds=[];for(var i=0;i<14;i++){var d=el('i','ck-burst');b.appendChild(d);ds.push(d);}
    requestAnimationFrame(function(){ds.forEach(function(d,i){var a=Math.PI*2*i/14,r=60+Math.random()*30;   // 金点先放好、下一帧再飞：这样一开始就由显卡完成
      d.animate([{opacity:1,transform:'translate(0,0) scale(1)'},{opacity:0,transform:'translate('+Math.cos(a)*r+'px,'+Math.sin(a)*r+'px) scale(.4)'}],{duration:700+Math.random()*300,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=function(){if(d.parentNode)d.parentNode.removeChild(d);};});});
  };

  /* ===== 首页标题的金光：每 9 秒扫过一次（只在首页开着、页面在前台时） ===== */
  var wt=document.querySelector('.wtitle');
  if(wt&&!reduced){
    var glint=function(){if(!wOpen()||document.visibilityState==='hidden')return;wt.classList.remove('glint');void wt.offsetWidth;wt.classList.add('glint');};
    wt.addEventListener('animationend',function(){wt.classList.remove('glint');});
    setTimeout(glint,1200);setInterval(glint,9000);
  }

  /* ===== 首页的光：鼠标移动时轻轻跟着动（电脑） ===== */
  var hero=document.querySelector('.whero');
  if(hero&&!reduced&&window.matchMedia&&matchMedia('(hover:hover) and (pointer:fine)').matches){
    var hx=null;hero.addEventListener('mousemove',function(e){var first=!hx;hx=e;if(first)requestAnimationFrame(function(){var e=hx;hx=null;var r=hero.getBoundingClientRect();hero.style.setProperty('--mx',((e.clientX-r.left)/r.width-.5).toFixed(3));hero.style.setProperty('--my',((e.clientY-r.top)/r.height-.5).toFixed(3));});});
    hero.addEventListener('mouseleave',function(){hero.style.setProperty('--mx',0);hero.style.setProperty('--my',0);});
  }

  /* ===== 电脑：课首（大标题、存心节）在眼前时，左栏先不重复课名和存心节，往下读时再出现 ===== */
  if('IntersectionObserver' in window){
    var mio=new IntersectionObserver(function(es){es.forEach(function(e){(e.target.closest('.lesson')||document.body).classList.toggle('mhv',e.isIntersecting);});},{rootMargin:'-60px 0px 0px 0px'});
    document.querySelectorAll('main .masthead').forEach(function(m){mio.observe(m);});
  }
  if(wide.matches)document.querySelectorAll('details.hlead').forEach(function(d){d.open=true;});   // 电脑地方够：“关于本季”直接展开

  /* ===== 电脑：音乐小窗放在左侧栏里（账号上面），不挡正文 ===== */
  var slot=document.querySelector('.side .splay'),mini=document.querySelector('.mplayer'),idle=slot&&slot.querySelector('.sidle');
  function placeMini(){if(!slot||!mini)return;var tgt=wide.matches?slot:document.body;if(mini.parentNode!==tgt)tgt.appendChild(mini);paintIdle();}
  function paintIdle(){if(!idle||!mini)return;idle.hidden=!mini.hidden;
    var t=window.Q4Music&&Q4Music.last();idle.querySelector('.si b').textContent=t||'诗歌';idle.querySelector('.si small').textContent=t?'上次听的 · 点一下继续':'点一下开始播放';}
  if(slot&&mini){placeMini();if(wide.addEventListener)wide.addEventListener('change',placeMini);else if(wide.addListener)wide.addListener(placeMini);
    if(window.MutationObserver)new MutationObserver(paintIdle).observe(mini,{attributes:true,attributeFilter:['hidden']});
    idle.addEventListener('click',function(e){if(e.target.closest('.pp')&&window.Q4Music){e.preventDefault();Q4Music.start();}});}

  /* ===== 滚动到眼前时轻轻浮现 ===== */
  if(!reduced&&'IntersectionObserver' in window){
    de.classList.add('rv');
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{rootMargin:'0px 0px -6% 0px'});
    document.querySelectorAll('section.day>.lens,.tli,.qcard,.mfold,.wcard,.kxx section,.ckin,.pncard').forEach(function(x){x.classList.add('rvl');io.observe(x);});
  }
})();

/* ---------- 划线与笔记：在学课（原文、解读）和问题彩蛋里选中文字 → 划线（四种颜色）、写笔记、复制；
   点已经划的线可以改颜色、写笔记、删除；“我的 → 我的划线与笔记”里看全部，点一条就跳回原处。
   存在这台设备上（q4:hl:<课>）；登录账号后加密同步到其他设备（按每条标记合并，删除也会同步）。
   定位：那一天的 id + 第几段 + 段内第几个字到第几个字，另存原句；网站改版、段落挪动了，也会按原句找回。 ---------- */
(function(){
  var T=window.Q4Tools;if(!T||!document.querySelector('.lesson'))return;
  var de=document.documentElement;
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{if(v)localStorage.setItem('q4:'+k,v);else localStorage.removeItem('q4:'+k);}catch(e){}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function rid(){return Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);}
  var SEC='section.day,article.ywday,article.qna,section.ov',BLK='h1,h2,h3,p,li,blockquote,td';
  var SKIP='.lessonbar,.nav,.ckin,.dsc,.my,.btnrow,.qshare,nav,footer,.askpage,.vpool,.cover .from,.when,.yqlink,.acts,.qchip,.hlbar,script,style,textarea,input,button,select';
  var COL=[['y','黄色'],['g','绿色'],['b','蓝色'],['p','粉色']],KEEP=120*864e5;   // 删掉的标记留个记号 120 天，好让别的设备也删掉
  var I={note:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19.5h4L19.5 9a2 2 0 0 0 0-2.8l-1.7-1.7a2 2 0 0 0-2.8 0L4.5 15v4.5"/><path d="M13.5 6.5l4 4"/></svg>',
    copy:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/></svg>',
    del:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/></svg>',
    share:'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8 15.7 6.7M8.3 13.2l7.4 4.1"/></svg>',
    pen:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19.5h4L19.5 9a2 2 0 0 0 0-2.8l-1.7-1.7a2 2 0 0 0-2.8 0L4.5 15v4.5"/></svg>'};

  /* ===== 数据 ===== */
  function load(L){try{var a=JSON.parse(get('hl:'+L)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}}
  function save(L,a){var now=Date.now();a=a.filter(function(r){return !r.x||now-r.u<KEEP;});set('hl:'+L,a.length?JSON.stringify(a):'');}
  function lessons(){var o=[];try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf('q4:hl:')===0)o.push(k.slice(6));}}catch(e){}return o;}
  function live(L){return load(L).filter(function(r){return !r.x;});}
  function merge(L,v){   // 账号同步：两边的标记按编号合起来，新的为准
    var m={};load(L).forEach(function(r){m[r.i]=r;});
    var R=[];try{R=JSON.parse(v||'[]')||[];}catch(e){}
    R.forEach(function(r){if(r&&r.i&&(!m[r.i]||(r.u||0)>(m[r.i].u||0)))m[r.i]=r;});
    save(L,Object.keys(m).map(function(k){return m[k];}));paint(L);
  }

  /* ===== 段落与位置 ===== */
  function blocks(sec){return [].slice.call(sec.querySelectorAll(BLK)).filter(function(b){if(b.closest(SKIP))return false;if(b.tagName!=='P'&&b.querySelector('p,li'))return false;return true;});}
  function fp(b){return b.textContent.replace(/\s+/g,'').slice(0,16);}
  function off(b,node,o){var r=document.createRange();r.setStart(b,0);try{r.setEnd(node,o);}catch(e){return 0;}return r.toString().length;}
  function lessonOf(sec){var L=sec&&sec.closest('.lesson');return L&&/^((?:q\d{3})?l\d+|qa\d+)$/.test(L.id)?L:null;}
  function label(s){
    var sec=document.getElementById(s),L=lessonOf(sec);if(!L)return '';
    var m=/^(?:q\d{3})?l(\d+)$/.exec(L.id),t;
    if(m){if(m[1]==='0')t='本季导言';else{var c=document.querySelector('.card[href="#'+L.id+'"] .ct');t='第'+m[1]+'课'+(c?'《'+c.textContent.trim()+'》':'');}}
    else{var h=L.querySelector('.qna h1');t='问题彩蛋《'+(h?h.textContent.trim():'')+'》';}
    if(sec.matches('section.day,article.ywday')){var dn=sec.querySelector('.when .dn');t+=' · '+(dn?dn.textContent.trim():'')+(sec.matches('.ywday')?' · 原文':' · 解读');}
    return t;
  }
  function locate(r){   // 找到这条标记现在在哪一段、第几个字
    var sec=document.getElementById(r.s);if(!sec)return null;
    var bl=blocks(sec),b=bl[r.k];
    if(b&&b.textContent.slice(r.a,r.b)===r.t)return {b:b,a:r.a,e:r.b};
    for(var i=0;i<bl.length;i++){var j=bl[i].textContent.indexOf(r.t);if(j>=0)return {b:bl[i],a:j,e:j+r.t.length};}
    return null;
  }

  /* ===== 画在网页上 ===== */
  function wrap(b,a,e,r){
    var w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT,null,false),n,pos=0,list=[];
    while((n=w.nextNode())){var len=n.data.length;if(pos+len>a&&pos<e&&!(n.parentNode.closest&&n.parentNode.closest(SKIP)))list.push([n,Math.max(0,a-pos),Math.min(len,e-pos)]);pos+=len;if(pos>=e)break;}
    var last=null;
    list.forEach(function(x){var t=x[0];if(!/\S/.test(t.data.slice(x[1],x[2]))&&list.length>1)return;
      if(x[2]<t.data.length)t.splitText(x[2]);if(x[1]>0)t=t.splitText(x[1]);
      var m=document.createElement('mark');m.className='hl c-'+r.c;m.dataset.g=r.g;t.parentNode.insertBefore(m,t);m.appendChild(t);last=m;});
    return last;
  }
  function unpaint(root){
    [].forEach.call(root.querySelectorAll('.hl-ni'),function(x){x.remove();});
    var ps=[];[].forEach.call(root.querySelectorAll('mark.hl'),function(m){var p=m.parentNode;while(m.firstChild)p.insertBefore(m.firstChild,m);m.remove();if(ps.indexOf(p)<0)ps.push(p);});
    ps.forEach(function(p){p.normalize();});
  }
  function paint(L){
    var root=document.getElementById(L);if(!root)return;
    unpaint(root);
    var lastOf={},noteOf={};
    live(L).forEach(function(r){var p=locate(r);if(!p)return;var m=wrap(p.b,p.a,p.e,r);if(m){lastOf[r.g]=m;if(r.n)noteOf[r.g]=1;}});
    Object.keys(noteOf).forEach(function(g){var m=lastOf[g];if(!m)return;var b=el('span','hl-ni',I.pen);b.dataset.g=g;b.setAttribute('role','button');b.setAttribute('tabindex','0');b.setAttribute('aria-label','查看笔记');m.parentNode.insertBefore(b,m.nextSibling);});
  }
  function paintAll(){lessons().forEach(paint);}

  /* ===== 选中文字 → 要划的几段 ===== */
  function segsOf(range){
    var ca=range.commonAncestorContainer;if(ca.nodeType!==1)ca=ca.parentNode;
    var sec=ca.closest&&ca.closest(SEC);if(!sec||!lessonOf(sec)||ca.closest(SKIP))return null;
    var out=[];
    blocks(sec).forEach(function(b,k){
      if(!range.intersectsNode(b))return;
      var tx=b.textContent,a=0,e=tx.length;
      if(b.contains(range.startContainer))a=off(b,range.startContainer,range.startOffset);
      if(b.contains(range.endContainer))e=off(b,range.endContainer,range.endOffset);
      while(a<e&&/\s/.test(tx[a]))a++;while(e>a&&/\s/.test(tx[e-1]))e--;
      if(e>a)out.push({k:k,a:a,b:e,t:tx.slice(a,e),f:fp(b)});
    });
    return out.length?{sec:sec,L:lessonOf(sec).id,segs:out}:null;
  }
  function create(S,c,note){   // 新的标记；和已有的标记重叠时合并成一条
    var all=load(S.L),now=Date.now(),g=rid(),notes=note?[note]:[],secId=S.sec.id;
    S.segs.forEach(function(s){
      all.forEach(function(r){
        if(r.x||r.s!==secId||r.k!==s.k||r.b<=s.a||r.a>=s.b)return;
        var tx=blocks(S.sec)[s.k].textContent;s.a=Math.min(s.a,r.a);s.b=Math.max(s.b,r.b);s.t=tx.slice(s.a,s.b);
        if(r.n&&notes.indexOf(r.n)<0)notes.push(r.n);
        all.filter(function(o){return o.g===r.g;}).forEach(function(o){o.x=1;o.u=now;});
      });
    });
    S.segs.forEach(function(s){all.push({i:rid(),g:g,s:secId,k:s.k,a:s.a,b:s.b,t:s.t,f:s.f,c:c,n:notes.join('\n'),d:now,u:now});});
    save(S.L,all);paint(S.L);tipDone();return g;
  }
  function group(g){var L=null,rs=[];lessons().some(function(l){var a=live(l).filter(function(r){return r.g===g;});if(a.length){L=l;rs=a;return true;}});return rs.length?{L:L,rs:rs}:null;}
  function update(g,f){var G=group(g);if(!G)return;var all=load(G.L),now=Date.now();all.forEach(function(r){if(r.g===g&&!r.x){f(r);r.u=now;}});save(G.L,all);paint(G.L);}
  function remove(g){update(g,function(r){r.x=1;r.n='';});}
  function textOf(rs){return rs.slice().sort(function(a,b){return a.k-b.k||a.a-b.a;}).map(function(r){return r.t;}).join('……');}

  /* ===== 工具条 ===== */
  var bar=el('div','hlbar');bar.hidden=true;bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','划线与笔记');
  bar.innerHTML=COL.map(function(c){return '<button type="button" class="hl-c c-'+c[0]+'" data-c="'+c[0]+'" aria-label="用'+c[1]+'划线"><i></i></button>';}).join('')+
    '<span class="hl-sep"></span><button type="button" class="hl-b" data-act="note">'+I.note+'<span>笔记</span></button><button type="button" class="hl-b" data-act="copy">'+I.copy+'<span>复制</span></button>'+'<button type="button" class="hl-b" data-act="share">'+I.share+'<span>分享</span></button>'+
    '<button type="button" class="hl-b hl-rm" data-act="del">'+I.del+'<span>删除</span></button>';
  document.body.appendChild(bar);
  var cur=null,press=0;   // cur：{mode:'new',S} 或 {mode:'edit',g}
  function hide(){if(bar.hidden)return;bar.classList.remove('on');bar.hidden=true;cur=null;[].forEach.call(document.querySelectorAll('mark.hl.sel'),function(m){m.classList.remove('sel');});}
  function place(rect){
    var bw=bar.offsetWidth||300,bh=bar.offsetHeight||48,vw=innerWidth,top=rect.bottom+14;
    var tb=de.classList.contains('tbhide')?0:(parseFloat(getComputedStyle(de).getPropertyValue('--tbh'))||58);
    if(top+bh>innerHeight-tb-8)top=Math.max(8,rect.top-bh-14);
    var left=Math.min(vw-bw-8,Math.max(8,rect.left+rect.width/2-bw/2));
    bar.style.transform='translate3d('+Math.round(left)+'px,'+Math.round(top)+'px,0)';
  }
  function show(mode,rect,c){
    bar.dataset.mode=mode;bar.hidden=false;
    [].forEach.call(bar.querySelectorAll('.hl-c'),function(b){b.classList.toggle('on',b.dataset.c===c);});
    place(rect);requestAnimationFrame(function(){bar.classList.add('on');});
  }
  function selRect(range){var rs=range.getClientRects();if(!rs.length)return range.getBoundingClientRect();
    var f=rs[0],l=rs[rs.length-1];return {top:f.top,bottom:l.bottom,left:Math.min(f.left,l.left),width:Math.abs(l.right-Math.min(f.left,l.left)),right:l.right};}
  function check(){
    if(Date.now()-press<700)return;   // 正在按工具条
    var s=window.getSelection&&getSelection();
    if(!s||s.isCollapsed||!s.rangeCount){if(cur&&cur.mode==='new')hide();return;}
    var r=s.getRangeAt(0),S=segsOf(r);
    if(!S){if(cur&&cur.mode==='new')hide();return;}
    cur={mode:'new',S:S,rect:selRect(r)};show('new',cur.rect,'');
  }
  var ckT=null;
  document.addEventListener('selectionchange',function(){clearTimeout(ckT);ckT=setTimeout(check,260);});
  document.addEventListener('mouseup',function(e){if(!e.target.closest('.hlbar'))setTimeout(check,20);});
  bar.addEventListener('pointerdown',function(e){press=Date.now();if(e.pointerType==='mouse')e.preventDefault();});
  bar.addEventListener('touchstart',function(){press=Date.now();},{passive:true});
  function clearSel(){try{getSelection().removeAllRanges();}catch(e){}}
  bar.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b||!cur)return;press=Date.now();
    var c=b.dataset.c,act=b.dataset.act,C=cur;
    if(C.mode==='new'){
      if(c){create(C.S,c);clearSel();hide();toast(firstTip()?'已划线。点“我的 → 我的划线与笔记”可以看到全部':'已划线');return;}
      if(act==='note'){var g=create(C.S,'y');clearSel();hide();openNote(g);return;}
      if(act==='copy'){copyText(C.S.segs.map(function(s){return s.t;}).join('……'),C.S.sec.id);clearSel();hide();return;}
      if(act==='share'){shareCard(C.S.segs.map(function(s){return s.t;}).join('……'),C.S.sec.id);clearSel();hide();return;}
    }else{
      var G=group(C.g);if(!G){hide();return;}
      if(c){update(C.g,function(r){r.c=c;});hide();return;}
      if(act==='note'){hide();openNote(C.g);return;}
      if(act==='copy'){copyText(textOf(G.rs),G.rs[0].s);hide();return;}
      if(act==='share'){shareCard(textOf(G.rs),G.rs[0].s);hide();return;}
      if(act==='del'){var keep=G.rs.map(function(r){return r.i;});remove(C.g);hide();toast('已删除这条标记','撤销',function(){undel(G.L,keep);});return;}
    }
  });
  function undel(L,ids){var all=load(L),now=Date.now();all.forEach(function(r){if(ids.indexOf(r.i)>=0){r.x=0;delete r.x;r.u=now;}});save(L,all);paint(L);}
  // 点已经划的线：改颜色、写笔记、复制、删除
  document.addEventListener('click',function(e){
    if(e.target.closest('.hlbar'))return;
    var ni=e.target.closest('.hl-ni');if(ni){e.preventDefault();openNote(ni.dataset.g);return;}
    var m=e.target.closest('mark.hl');
    var s=window.getSelection&&getSelection();
    if(!m||e.target.closest('.bref,a')||(s&&!s.isCollapsed)){if(cur&&cur.mode==='edit')hide();return;}
    var G=group(m.dataset.g);if(!G)return;
    hide();[].forEach.call(document.querySelectorAll('mark.hl[data-g="'+m.dataset.g+'"]'),function(x){x.classList.add('sel');});
    var ms=document.querySelectorAll('mark.hl[data-g="'+m.dataset.g+'"]'),a=ms[0].getBoundingClientRect(),z=ms[ms.length-1].getBoundingClientRect();
    cur={mode:'edit',g:m.dataset.g};show('edit',{top:a.top,bottom:z.bottom,left:Math.min(a.left,z.left),width:Math.max(a.right,z.right)-Math.min(a.left,z.left)},G.rs[0].c);
  });
  document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.closest&&e.target.closest('.hl-ni')){e.preventDefault();openNote(e.target.closest('.hl-ni').dataset.g);}});
  var scT=null;addEventListener('scroll',function(){if(bar.hidden)return;if(cur&&cur.mode==='edit'){hide();return;}
    clearTimeout(scT);scT=setTimeout(function(){var s=getSelection();if(cur&&s&&s.rangeCount&&!s.isCollapsed){cur.rect=selRect(s.getRangeAt(0));place(cur.rect);}},80);},{passive:true});
  addEventListener('hashchange',hide);

  /* ===== 小提示 ===== */
  var ts=el('div','hl-toast');ts.hidden=true;ts.setAttribute('role','status');document.body.appendChild(ts);var tsT=null;
  function toast(msg,btn,fn){ts.innerHTML='<span>'+esc(msg)+'</span>'+(btn?'<button type="button">'+esc(btn)+'</button>':'');ts.hidden=false;
    var b=ts.querySelector('button');if(b)b.onclick=function(){ts.hidden=true;fn();};
    requestAnimationFrame(function(){ts.classList.add('on');});clearTimeout(tsT);tsT=setTimeout(function(){ts.classList.remove('on');setTimeout(function(){ts.hidden=true;},250);},btn?5200:2600);}
  function firstTip(){if(get('hlfirst'))return false;set('hlfirst','1');return true;}
  function tipDone(){set('hltip','1');}
  // 选中的文字做成卡片图（2026-10-30 用户要的）：出处写课次和日子（或问答题目），二维码通到网站
  function shareCard(t,s){if(!window.Q4Card)return;var L=(document.getElementById(s)||{closest:function(){return null;}}).closest('.lesson'),qa=!!(L&&/^qa/.test(L.id));
    Q4Card({kind:'quote',text:t,src:label(s),col:qa?'qa':'lesson',qr:qa?L.id:'home',qrText:qa?'阅读这篇问答的全文':'阅读本季安息日学研读',head:'分享这段文字'});}
  function copyText(t,s){var lb=label(s);var go=window.q4copy?q4copy('“'+t+'”'+(lb?'\n——'+lb:'')):Promise.resolve();
    (go&&go.then?go:Promise.resolve(true)).then(function(ok){toast(ok===false?'复制没有成功，请长按文字用手机自带的复制':'已复制，可以粘贴到微信');});}
  // 第一次打开学课：轻轻提示一次
  function maybeTip(){if(get('hltip'))return;var p=de.getAttribute('data-pg')||'';if(!/^(?:q\d{3})?l\d+$/.test(p))return;
    tipDone();setTimeout(function(){toast('小提示：长按选中文字，就可以划线、写笔记');},1800);}
  addEventListener('hashchange',function(){setTimeout(maybeTip,400);});

  /* ===== 笔记 ===== */
  var NS=T.sheet('hlnote','笔记','<h3>笔记</h3><blockquote class="hl-q"></blockquote><p class="hl-where"></p>'+
    '<textarea class="hl-ta" rows="5" maxlength="2000" placeholder="写下你的感动、疑问，或者要去做的事……"></textarea>'+
    '<p class="hl-sv">只保存在这台设备上；登录账号后会加密同步到你的其他设备。</p>'+
    '<div class="hconf-btns"><button type="button" data-close>取消</button><button type="button" class="ok hl-save">保存</button></div>');
  var noteG=null;
  function openNote(g){var G=group(g);if(!G)return;noteG=g;
    NS.querySelector('.hl-q').textContent='“'+textOf(G.rs)+'”';NS.querySelector('.hl-where').textContent=label(G.rs[0].s);
    var ta=NS.querySelector('.hl-ta');ta.value=G.rs[0].n||'';T.open(NS);setTimeout(function(){try{ta.focus();}catch(e){}},260);}
  NS.querySelector('.hl-save').addEventListener('click',function(){var v=NS.querySelector('.hl-ta').value.trim();if(noteG)update(noteG,function(r){r.n=v;});T.close(NS);toast(v?'笔记已保存':'已清空笔记');if(LS&&!LS.hidden)fill();});

  /* ===== 我的划线与笔记 ===== */
  var LS=T.sheet('hlsheet','我的划线与笔记','<h3>我的划线与笔记</h3><div class="hl-f" role="group" aria-label="筛选"></div><div class="hl-list"></div>'+
    '<div class="hconf-btns"><button type="button" class="hl-all">复制全部</button><button type="button" class="ok" data-close>关闭</button></div>');
  var FIL='all',ORDER=null;
  function order(){if(!ORDER){ORDER={};[].forEach.call(document.querySelectorAll(SEC),function(s,i){if(s.id)ORDER[s.id]=i;});}return ORDER;}
  function groups(){
    var out={},o=order();
    lessons().forEach(function(L){live(L).forEach(function(r){var x=out[r.g];if(!x)x=out[r.g]={g:r.g,s:r.s,c:r.c,n:r.n,d:r.d,rs:[],L:L};x.rs.push(r);});});
    return Object.keys(out).map(function(k){var x=out[k];x.t=textOf(x.rs);x.k=Math.min.apply(null,x.rs.map(function(r){return r.k*1e5+r.a;}));x.o=o[x.s]==null?1e9:o[x.s];x.ok=x.rs.some(function(r){return !!locate(r);});return x;})
      .sort(function(a,b){return a.o-b.o||a.k-b.k;});
  }
  function count(){return groups().length;}
  function when(t){var d=new Date(t);return (d.getMonth()+1)+'月'+d.getDate()+'日';}
  function fill(){
    var all=groups(),n={all:all.length,note:0};COL.forEach(function(c){n[c[0]]=0;});all.forEach(function(x){n[x.c]=(n[x.c]||0)+1;if(x.n)n.note++;});
    LS.querySelector('.hl-f').innerHTML=[['all','全部'],['note','有笔记']].concat(COL.map(function(c){return [c[0],c[1].slice(0,1)];})).map(function(f){
      return '<button type="button" data-f="'+f[0]+'" class="'+(FIL===f[0]?'on ':'')+(f[0].length===1?'dot c-'+f[0]:'')+'">'+(f[0].length===1?'<i></i>':'')+f[1]+'<em>'+(n[f[0]]||0)+'</em></button>';}).join('');
    var list=all.filter(function(x){return FIL==='all'||(FIL==='note'?!!x.n:x.c===FIL);}),last='';
    LS.querySelector('.hl-list').innerHTML=list.length?list.map(function(x){
      var lb=label(x.s),head=lb.split(' · ')[0],h=head!==last?'<p class="hl-h">'+esc(head)+'</p>':'';last=head;
      return h+'<div class="hl-it c-'+x.c+'"><button type="button" class="hl-go" data-g="'+x.g+'"><span class="hl-tx">'+esc(x.t)+'</span>'+(x.n?'<span class="hl-nt">'+I.pen+esc(x.n)+'</span>':'')+
        '<span class="hl-m">'+esc(lb.split(' · ').slice(1).join(' · ')||lb)+' · '+when(x.d)+(x.ok?'':' · 原文已改动')+'</span></button><button type="button" class="hl-ed" data-g="'+x.g+'" aria-label="写笔记">'+I.note+'</button></div>';}).join('')
      :'<div class="hl-empty"><p><b>'+(all.length?'这一类还没有标记':'还没有划线和笔记')+'</b></p><p>在学课的原文或解读里，<b>长按选中</b>一句话，就会出现划线工具：选颜色划线，或者写一段笔记。</p></div>';
  }
  LS.addEventListener('click',function(e){
    var f=e.target.closest('[data-f]');if(f){FIL=f.dataset.f;fill();return;}
    var ed=e.target.closest('.hl-ed');if(ed){openNote(ed.dataset.g);return;}
    var go=e.target.closest('.hl-go');if(go){T.close(LS);jump(go.dataset.g);return;}
    if(e.target.closest('.hl-all')){var all=groups();if(!all.length)return;
      var txt='【我的划线与笔记】'+all.map(function(x){return '\n\n'+label(x.s)+'\n“'+x.t+'”'+(x.n?'\n笔记：'+x.n:'');}).join('');
      var p=window.q4copy?q4copy(txt):null;(p&&p.then?p:Promise.resolve(true)).then(function(ok){toast(ok===false?'复制没有成功':'已复制全部（'+all.length+' 条），可以粘贴到备忘录或微信');});}
  });
  function openList(){ORDER=null;fill();T.open(LS);}
  function jump(g){
    var G=group(g);if(!G)return;var s=G.rs[0].s;
    var W=document.getElementById('welcome');if(W&&!W.hidden){var x=W.querySelector('[data-wclose]');if(x)x.click();}
    var go=function(){var m=document.querySelector('mark.hl[data-g="'+g+'"]');if(!m)return;m.scrollIntoView({block:'center'});
      [].forEach.call(document.querySelectorAll('mark.hl[data-g="'+g+'"]'),function(x){x.classList.remove('flash2');void x.offsetWidth;x.classList.add('flash2');setTimeout(function(){x.classList.remove('flash2');},1800);});};
    if(decodeURIComponent(location.hash.slice(1))!==s){location.hash=s;setTimeout(go,520);}else go();
  }
  document.addEventListener('click',function(e){if(e.target.closest('[data-hl]')){e.preventDefault();openList();}});

  window.Q4Marks={lessons:lessons,raw:function(L){return get('hl:'+L)||'';},merge:merge,count:count,open:openList,paint:paintAll};
  function boot(){paintAll();maybeTip();}
  if(document.readyState==='complete')setTimeout(boot,300);else addEventListener('load',function(){setTimeout(boot,300);});
})();

/* ---------- “圣经”栏目（2026-10-26）：第一次打开 #bible 时才装上（bible.js），以后再进来只是显示 ---------- */
(function(){
  var R=document.getElementById('bbroot');if(!R)return;var api=null;
  function chk(){if(!window.Q4Bible||document.documentElement.getAttribute('data-pg')!=='bible')return;
    if(!api)api=Q4Bible.mount(R,{index:R.dataset.index,prefix:'bible-',site:true});else api.show();}
  window.addEventListener('q4:route',chk);setTimeout(chk,0);   // bible.js 排在本文件后面，等它定义好 Q4Bible
  // 网站开好 4 秒后、手机空闲时，先把圣经目录和上次读的那一卷存进手机（2026-10-30：点“圣经”时不用再等下载）
  setTimeout(function(){(window.requestIdleCallback||function(f){setTimeout(f,300);})(function(){if(!api&&window.Q4Bible&&Q4Bible.warm)Q4Bible.warm(R.dataset.index);},{timeout:4000});},4000);
})();

/* ---------- 新上架弹窗（2026-10-25 用户要的）：打开网站时，弹出最近 72 小时内上架或更新的问题彩蛋，点一篇直接打开 ----------
   72 小时从读者打开网页的那一刻往前算（用手机上的时间）。候选文章和上架、更新时间由 render.qa_new_html 写在网页里。
   2026-10-25 用户改规则：点过以后弹窗照样出现（上次没读完，下次还能从这里接着读）；同一篇打开满 3 次，才从弹窗里拿掉。
   “打开一次”＝进入这一篇一次（从弹窗、问题彩蛋列表、学课入口或分享链接进来都算），按“知道了”或关掉不算；这一篇再更新时重新计数。
   只在打开网站时停在首页才弹：从分享链接直接进某一课、某一篇时不打扰；别的面板开着时也不弹。 */
(function(){
  var Q=document.getElementById('qnew');if(!Q||!document.body.classList.contains('combined'))return;
  var H=72*36e5,MAX=3,now=Date.now(),de=document.documentElement,RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);}catch(e){}}
  var clk={};try{clk=JSON.parse(get('qnclk')||'{}')||{};}catch(e){clk={};}   // {文章id: {t: 上架或更新时间, n: 打开次数}}
  function save(){var c=now-30*864e5;for(var k in clk)if(!(clk[k]&&clk[k].t>c))delete clk[k];set('qnclk',JSON.stringify(clk));}
  function bj(t){var x=t+8*36e5,d=new Date(x);return {m:d.getUTCMonth()+1,d:d.getUTCDate(),h:d.getUTCHours(),mi:d.getUTCMinutes(),day:Math.floor(x/864e5)};}   // 北京时间
  function when(t){var a=bj(t),dd=bj(now).day-a.day;return (dd===0?'今天':dd===1?'昨天':dd===2?'前天':a.m+'月'+a.d+'日')+' '+a.h+':'+(a.mi<10?'0':'')+a.mi;}
  function within(t){return t&&now-t<H&&now-t>-864e5;}   // 手机时间比网页上的时间早一天以上（时间设错了），就不算
  function count(a){var c=clk[a.dataset.art];return c&&c.t===+a.dataset.t?c.n:0;}
  var live=[];
  [].forEach.call(Q.querySelectorAll('.qn-it'),function(a){
    var add=+a.dataset.add,up=+a.dataset.upd||0,k=within(add)?'new':within(up)?'upd':'';
    if(!k){a.parentNode.removeChild(a);return;}
    var t=k==='new'?Math.max(add,up):up;a.dataset.k=k;a.dataset.t=t;
    a.querySelector('.qn-tag').textContent=k==='new'?'新上架':'有更新';
    var m=a.querySelector('.qn-m');m.textContent=when(k==='new'?add:up)+(k==='new'?' 上架':' 更新')+' · '+m.textContent;
    var n=a.querySelector('.qn-note');if(n)n.hidden=k!=='upd';
    live.push(a);
  });
  if(!live.length){Q.parentNode.removeChild(Q);return;}
  function opened(id){   // 进入这一篇一次：记一次
    var a=Q.querySelector('.qn-it[data-art="'+id+'"]');if(!a)return;
    var t=+a.dataset.t,c=clk[id];if(!c||c.t!==t)c=clk[id]={t:t,n:0};c.n++;save();
  }
  function fill(){   // 只列出打开不到 3 次的；标题按剩下的算
    var nn=0,nu=0,i=0;
    [].forEach.call(Q.querySelectorAll('.qn-grp'),function(g){   // 问题彩蛋、健康两组分开（2026-10-30）：组里没有要显示的，整组藏起来
      var gn=0;g.style.setProperty('--i',i++);
      [].forEach.call(g.querySelectorAll('.qn-it'),function(a){if(live.indexOf(a)<0)return;var on=count(a)<MAX;a.hidden=!on;if(on){gn++;a.style.setProperty('--i',i++);if(a.dataset.k==='new')nn++;else nu++;}});
      g.hidden=!gn;g.querySelector('.qn-gc').textContent=gn+' 篇';
    });
    Q.querySelector('#qn-t').textContent=nn?'新上架 '+nn+' 篇'+(nu?'，更新 '+nu+' 篇':''):'更新了 '+nu+' 篇';
    return nn+nu;
  }
  var back=null;
  function hide(){Q.classList.remove('on');de.classList.remove('qnon');}
  function close(){if(Q.hidden)return;hide();setTimeout(function(){Q.hidden=true;},RM?0:450);
    if(back&&back.focus&&document.contains(back))try{back.focus({preventScroll:true});}catch(e){}}
  function show(){
    back=document.activeElement;Q.hidden=false;de.classList.add('qnon');
    requestAnimationFrame(function(){requestAnimationFrame(function(){Q.classList.add('on');});});   // 先排好版、画出一帧，再升起
    setTimeout(function(){try{Q.querySelector('.qn-card').focus({preventScroll:true});}catch(e){}},80);
  }
  Q.addEventListener('click',function(e){
    if(e.target.closest('[data-qnx]')){e.preventDefault();close();return;}
    if(e.target.closest('a')){hide();Q.hidden=true;}   // 点了一篇：弹窗马上让开，链接照常打开（专题网页在网站里的浮层打开）；次数在进入这一篇时记
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!Q.hidden){e.stopPropagation();close();}},true);   // Esc 只关弹窗，不连首页一起关
  function onHash(){var h=decodeURIComponent(location.hash.slice(1)).split('-')[0];if(/^(qa|h)\d+$/.test(h))opened(h);}
  window.addEventListener('hashchange',onHash);onHash();
  var h0=location.hash.slice(1);if(h0&&h0!=='home'&&h0!=='welcome')return;
  function busy(){return /(^| )(tovon|bopen|present)( |$)/.test(de.className)||!!document.querySelector('.hconf:not([hidden]),.shsheet:not([hidden]),#bpop:not([hidden])');}
  function go(){if(!Q.hidden||!(window.Q4Welcome&&Q4Welcome.isOpen())||busy())return;if(fill())show();}
  function later(){setTimeout(go,1200);}   // 开场画面淡出、首页排好以后再弹
  if(document.readyState==='complete')later();else addEventListener('load',later);
})();

/* ---------- 网页就绪：开场画面淡出；稍后再换上正文字体（在线版首屏先用手机自带的字体，省下约 800 KB） ---------- */
(function(){
  var d=document.documentElement;d.classList.add('ready');
  setTimeout(function(){var b=document.getElementById('boot');if(b&&b.parentNode)b.parentNode.removeChild(b);},900);
  // 正文字体：从手机里取（第一次在就绪 2.5 秒后下载，存进手机）；浏览器太旧不支持时，退回样式表的写法
  var cfg=document.getElementById('wfonts'),list=[];
  try{list=cfg?JSON.parse(cfg.textContent):[];}catch(e){}
  function css(){var st=document.createElement('style');st.textContent=list.map(function(f){return '@font-face{font-family:"'+f[0]+'";font-weight:'+f[1]+';font-style:normal;font-display:swap;src:url('+f[2]+') format("woff2")}';}).join('');document.head.appendChild(st);d.classList.add('wf');}
  function load(){
    if(!window.FontFace||!document.fonts){css();return;}
    Promise.all(list.map(function(f){return q4keep.get(f[2],'buf').then(function(b){var ff=new FontFace(f[0],b,{weight:f[1],style:'normal',display:'swap'});return ff.load();});}))
      .then(function(fs){fs.forEach(function(f){document.fonts.add(f);});d.classList.add('wf');},function(){list.forEach(function(f){q4keep.del(f[2]);});css();});   // 存坏了：删掉，下次重新下载
  }
  document.addEventListener('click',function(e){if(e.target.closest('[data-print]'))window.print();});
  if(!list.length)setTimeout(function(){d.classList.add('wf');},2500);
  else{
    Promise.all(list.map(function(f){return q4keep.has(f[2]);})).then(function(h){setTimeout(load,h.every(Boolean)?0:2500);},function(){setTimeout(load,2500);});
    var bd=document.getElementById('bdata');
    setTimeout(function(){
      var keep=list.map(function(f){return f[2];});
      if(bd&&bd.dataset.src)keep.push(bd.dataset.src);
      if(bd&&bd.dataset.meta)keep.push(bd.dataset.meta);
      if(window.Q4_BVMAP)for(var bk in window.Q4_BVMAP)keep.push(window.Q4_BVMAP[bk]);
      if(window.Q4_CUR_MAP)for(var lid in window.Q4_CUR_MAP)keep.push(window.Q4_CUR_MAP[lid]);
      if(window.Q4_LAZY_Q264)keep.push(window.Q4_LAZY_Q264);
      q4keep.prune(keep);
    },20000);
  }
  if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='127.0.0.1'||location.hostname==='localhost')){
    setTimeout(function(){
      navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(function(){
        return navigator.serviceWorker.ready;
      }).then(function(){
        if(!sessionStorage.getItem('q4sw')){sessionStorage.setItem('q4sw','1');fetch('./',{cache:'force-cache',credentials:'same-origin'}).catch(function(){});}
      }).catch(function(){});
    },1500);
  }
})();

(function(){var F={"idle":"eo ld rd","blink":"ec ld rd","left":"el ld rd","right":"er ld rd","wave1":"eh ld ru","wave2":"eh ld rv","joy1":"eh lu ru s1","joy2":"eh lu ru s2","sleep1":"ec ld rd z1","sleep2":"ec ld rd z2"},S={"idle":[["idle",0]],"blink":[["blink",140],["idle",0]],"look":[["left",420],["idle",160],["right",420],["idle",0]],"wave":[["wave1",200],["wave2",200],["wave1",200],["wave2",200],["idle",0]],"joy":[["joy1",220],["joy2",220],["joy1",220],["joy2",220],["joy1",220],["joy2",220],["idle",0]],"sleep":[["sleep1",700],["sleep2",700],["sleep1",700],["sleep2",700],["sleep1",700],["sleep2",700],["sleep1",0]]};var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
function night(){var h=(new Date().getUTCHours()+8)%24;return h>=23||h<5;}
function Lamb(el){var t=null,busy=false,seen=false,vis=false,cur='';
 function set(f){if(f===cur)return;cur=f;el.setAttribute('data-on',F[f]);el.classList.toggle('hop',f==='joy1'&&!RM);}
 function rest(){set(night()?'sleep1':'idle');}
 function stop(){clearTimeout(t);t=null;busy=false;}
 function play(name){if(!vis)return;stop();var s=S[name];
  if(RM){set(s[s.length-1][0]);return;}
  busy=true;var i=0;(function step(){var p=s[i++];set(p[0]);if(p[1]&&i<s.length)t=setTimeout(step,p[1]);else{busy=false;if(name!=='sleep')rest();}})();}
 el.q4play=play;
 if('IntersectionObserver' in window)new IntersectionObserver(function(es){es.forEach(function(e){vis=e.isIntersecting;
   if(!vis){stop();rest();return;}
   if(night()){play('sleep');return;}
   if(!seen){seen=true;var en=el.getAttribute('data-enter')||'look';play(en);if(en==='look')setTimeout(function(){if(!busy)play('blink');},1500);}});}).observe(el);
 else{vis=true;rest();}
 el.addEventListener('mouseenter',function(){if(!busy)play('wave');});
 el.addEventListener('mouseleave',function(){if(!busy)play('blink');});
 el.addEventListener('click',function(e){e.preventDefault();play('wave');});
 /* 电脑上：眼睛跟着鼠标往左、往右看（读者自己移动鼠标时才动） */
 if(matchMedia('(hover: hover)').matches&&!RM)addEventListener('pointermove',function(e){if(busy||!vis||night())return;
   var r=el.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2);set(dx<-60?'left':dx>60?'right':'idle');},{passive:true});
 rest();}
document.querySelectorAll('.lamb').forEach(Lamb);
window.q4lamb={bind:Lamb,joy:function(){document.querySelectorAll('.lamb').forEach(function(el){el.q4play&&el.q4play('joy');});}};
})();(function(){var box=null,t=null;window.q4lamb.pop=function(){if(!box){box=document.createElement("div");box.className="lambpop";box.innerHTML="<svg class=\"lamb\" data-on=\"eo ld rd\" data-enter=\"joy\" viewBox=\"0 0 24 24\" width=\"48\" height=\"48\" shape-rendering=\"crispEdges\" aria-hidden=\"true\"><path class=\"lw\" d=\"M7 3h3v1h-3zM11 3h2v1h-2zM14 3h3v1h-3zM6 4h12v1h-12zM5 5h14v1h-14zM4 6h16v1h-16zM4 7h16v1h-16zM4 8h16v1h-16zM4 9h16v1h-16zM4 10h16v1h-16zM4 11h7v1h-7zM13 11h7v1h-7zM5 12h14v1h-14zM6 13h12v1h-12zM8 14h3v1h-3zM13 14h3v1h-3zM6 15h5v1h-5zM13 15h5v1h-5zM6 16h12v1h-12zM6 17h12v1h-12zM7 18h11v1h-11z\"/><path class=\"ls\" d=\"M1 8h2v1h-2zM21 8h2v1h-2zM1 9h1v1h-1zM22 9h1v1h-1zM7 19h11v1h-11zM8 20h9v1h-9z\"/><path class=\"lk\" d=\"M7 2h3v1h-3zM11 2h2v1h-2zM14 2h3v1h-3zM6 3h1v1h-1zM10 3h1v1h-1zM13 3h1v1h-1zM17 3h1v1h-1zM5 4h1v1h-1zM18 4h1v1h-1zM4 5h1v1h-1zM19 5h1v1h-1zM3 6h1v1h-1zM20 6h1v1h-1zM1 7h3v1h-3zM20 7h3v1h-3zM0 8h1v1h-1zM3 8h1v1h-1zM20 8h1v1h-1zM23 8h1v1h-1zM0 9h1v1h-1zM2 9h2v1h-2zM20 9h2v1h-2zM23 9h1v1h-1zM0 10h2v1h-2zM3 10h1v1h-1zM20 10h1v1h-1zM22 10h2v1h-2zM3 11h1v1h-1zM11 11h2v1h-2zM20 11h1v1h-1zM4 12h1v1h-1zM19 12h1v1h-1zM5 13h1v1h-1zM18 13h1v1h-1zM6 14h2v1h-2zM16 14h2v1h-2zM5 15h1v1h-1zM18 15h1v1h-1zM5 16h1v1h-1zM18 16h1v1h-1zM5 17h1v1h-1zM18 17h1v1h-1zM6 18h1v1h-1zM18 18h1v1h-1zM6 19h1v1h-1zM18 19h1v1h-1zM7 20h1v1h-1zM17 20h1v1h-1zM8 21h9v1h-9zM8 22h2v1h-2zM15 22h2v1h-2zM7 23h3v1h-3zM15 23h3v1h-3z\"/><path class=\"lg\" d=\"M11 14h2v1h-2zM11 15h2v1h-2z\"/><g data-l=\"eo\" class=\"lk\"><path d=\"M8 9h2v1h-2zM14 9h2v1h-2zM8 10h2v1h-2zM14 10h2v1h-2z\"/></g><g data-l=\"ec\" class=\"lk\"><path d=\"M8 10h2v1h-2zM14 10h2v1h-2z\"/></g><g data-l=\"eh\" class=\"lk\"><path d=\"M8 9h1v1h-1zM15 9h1v1h-1zM7 10h1v1h-1zM9 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1z\"/></g><g data-l=\"el\" class=\"lk\"><path d=\"M7 9h2v1h-2zM13 9h2v1h-2zM7 10h2v1h-2zM13 10h2v1h-2z\"/></g><g data-l=\"er\" class=\"lk\"><path d=\"M9 9h2v1h-2zM15 9h2v1h-2zM9 10h2v1h-2zM15 10h2v1h-2z\"/></g><g data-l=\"ld\" class=\"lk\"><path d=\"M4 16h1v1h-1zM3 17h2v1h-2z\"/></g><g data-l=\"rd\" class=\"lk\"><path d=\"M19 16h1v1h-1zM19 17h2v1h-2z\"/></g><g data-l=\"lu\" class=\"lk\"><path d=\"M1 13h1v1h-1zM1 14h2v1h-2zM2 15h2v1h-2zM3 16h2v1h-2z\"/></g><g data-l=\"ru\" class=\"lk\"><path d=\"M22 13h1v1h-1zM21 14h2v1h-2zM20 15h2v1h-2zM19 16h2v1h-2z\"/></g><g data-l=\"rv\" class=\"lk\"><path d=\"M20 13h1v1h-1zM19 14h2v1h-2zM19 15h2v1h-2zM19 16h1v1h-1z\"/></g><g data-l=\"z1\" class=\"lk\"><path d=\"M20 1h4v1h-4zM22 2h1v1h-1zM21 3h1v1h-1zM20 4h4v1h-4z\"/></g><g data-l=\"z2\" class=\"lk\"><path d=\"M21 0h3v1h-3zM22 1h1v1h-1zM21 2h3v1h-3z\"/></g><g data-l=\"s1\" class=\"lg\"><path d=\"M1 1h1v1h-1zM22 1h1v1h-1zM0 2h3v1h-3zM21 2h3v1h-3zM1 3h1v1h-1zM22 3h1v1h-1z\"/></g><g data-l=\"s2\" class=\"lg\"><path d=\"M1 2h1v1h-1zM22 2h1v1h-1z\"/></g></svg>";document.body.appendChild(box);window.q4lamb.bind(box.firstChild);}clearTimeout(t);box.offsetWidth;box.classList.add("on");var l=box.firstChild;setTimeout(function(){l.q4play&&l.q4play("joy");},60);t=setTimeout(function(){box.classList.remove("on");},2200);};})();
/* “圣经”栏目（2026-10-26 第一期）：和合本、KJV、原文（旧约希伯来文、新约希腊文），切换和对照；书本式排版（按段落，诗歌一行一节）；
   选中经文后的动作条（划线、笔记、书签、复制、分享图、原文、对照、讲过的地方）；阅读设置；记住读到哪一节；最近读过；搜索。
   既能单独打开（bible.html，网址 #58.11.1），也能装进网站（index.html 的 #bible 页，网址 #bible-58.11.1）。
   数据在 site/bible/（文件名带内容哈希），下载一次就存进手机（IndexedDB “q4bible”，和网站其他缓存分开）。
   本机记录：q4:bset 阅读设置，q4:bpos 读到哪里，q4:brecent 最近读过，q4:bmarks 划线、笔记、书签，q4:bplan 读经计划（登录账号后由 app.js 同步 bp、bm、pl）。
   第二期（2026-10-26）：小标题（位置参照 BSB，中文编者拟）和平行经文、诗歌分行（BSB 的诗行）、串珠（OpenBible.info）、
   原文每个词下面的中文（和合本常见译法，依 FHL 标注的和合本 Strong 编号统计）、读经计划、下载到手机（离线阅读）、跳转后“回到刚才的地方”。 */
(function(){
  'use strict';
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{if(v==null||v==='')localStorage.removeItem('q4:'+k);else localStorage.setItem('q4:'+k,v);}catch(e){}}
  function jget(k,d){try{var v=JSON.parse(get(k)||'null');return v==null?d:v;}catch(e){return d;}}
  var RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var idle=window.requestIdleCallback||function(f){return setTimeout(f,200);};

  /* ---------- 存在手机里的数据 ---------- */
  var DB=null,MEM={};
  function db(){if(!DB)DB=new Promise(function(ok){try{var r=indexedDB.open('q4bible',1);r.onupgradeneeded=function(){r.result.createObjectStore('f');};
    r.onsuccess=function(){ok(r.result);};r.onerror=r.onblocked=function(){ok(null);};}catch(e){ok(null);}});return DB;}
  function idb(mode,fn){return db().then(function(d){if(!d)return null;return new Promise(function(ok){
    try{var t=d.transaction('f',mode),q=fn(t.objectStore('f'));t.oncomplete=function(){ok(q?q.result:null);};t.onerror=t.onabort=function(){ok(null);};}catch(e){ok(null);}});});}
  function load(fn){
    if(!fn)return Promise.reject(new Error('no file'));
    if(MEM[fn])return MEM[fn];
    return MEM[fn]=idb('readonly',function(s){return s.get(fn);}).then(function(v){
      if(v!=null)return JSON.parse(v);
      return fetch('site/bible/'+fn).then(function(r){if(!r.ok)throw new Error(r.status);return r.text();}).then(function(t){idb('readwrite',function(s){return s.put(t,fn);});return JSON.parse(t);});
    }).catch(function(e){delete MEM[fn];throw e;});
  }
  function baseName(u){return String(u).split('/').pop();}
  function loadIndex(u){return /^site\/bible\/[^/]+$/.test(u)?load(baseName(u)):fetch(u).then(function(r){return r.json();});}
  function prune(keep){idb('readwrite',function(s){if(!s.getAllKeys)return null;var q=s.getAllKeys();q.onsuccess=function(){(q.result||[]).forEach(function(k){if(keep.indexOf(k)<0)s.delete(k);});};return q;});}

  /* ---------- 图标 ---------- */
  var IC={down:'<path d="m6 9 6 6 6-6"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',aa:'<path d="M4 18 9 6l5 12M5.8 14h6.4M15 18l3-7 3 7M15.9 16h4.2"/>',
    x:'<path d="M6 6l12 12M18 6 6 18"/>',back:'<path d="m15 18-6-6 6-6"/>',l:'<path d="m15 18-6-6 6-6"/>',r:'<path d="m9 18 6-6-6-6"/>',
    note:'<path d="M5 4.5h10l4 4V19.5H5z"/><path d="M15 4.5v4h4M8.5 12h7M8.5 15.5h5"/>',bm:'<path d="M7 4h10v16l-5-3.5L7 20z"/>',copy:'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    share:'<circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8 15.7 6.7M8.3 13.2l7.4 4.1"/>',
    img:'<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4.5 3 3L15 13l4 4"/>',org:'<path d="M5 6h14M5 12h9M5 18h12"/><path d="M18.5 10.5 21 13l-2.5 2.5"/>',
    cmp:'<rect x="3.5" y="5" width="7.5" height="14" rx="1.5"/><rect x="13" y="5" width="7.5" height="14" rx="1.5"/>',place:'<path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 0 1 13 0c0 5.6-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    clear:'<path d="M5 19h14M7 15l7.5-7.5a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L12 16H7z"/>',
    xr:'<path d="M9.5 14.5l5-5"/><path d="M11 6.6l1.3-1.3a4 4 0 0 1 5.7 5.7L16.7 12.3"/><path d="M13 17.4l-1.3 1.3a4 4 0 0 1-5.7-5.7L7.3 11.7"/>',
    plan:'<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 10.5h16M8.8 15l2.2 2.2 4.2-4.4"/>',
    dl:'<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',ok:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',undo:'<path d="M9 14 4.5 9.5 9 5"/><path d="M5 9.5h9.5a5 5 0 0 1 0 10H11"/>'};
  function ic(k){return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+IC[k]+'</svg>';}

  /* ---------- 书卷 ---------- */
  var BK=[],IX=null;
  var CAT=[[0,4,'律法书','--c4'],[5,16,'历史书','--c1'],[17,21,'诗歌智慧书','--c5'],[22,26,'大先知书','--c3'],[27,38,'小先知书','--c3'],
           [39,42,'福音书','--c6'],[43,43,'历史书','--c1'],[44,56,'保罗书信','--c2'],[57,64,'其他书信','--c2'],[65,65,'预言书','--c5']];
  function cat(i){for(var k=0;k<CAT.length;k++)if(i>=CAT[k][0]&&i<=CAT[k][1])return CAT[k];return CAT[0];}
  function ab(i){return BK[i].ab[0];}
  function poetic(b,c){return b===18||b===19||b===21||b===24||(b===17&&c>=3&&c<=42);}   // 诗篇、箴言、雅歌、哀歌、约伯记 3—42 章：一行一节
  function files(b){var f=IX.files,p=('0'+b).slice(-2);return {cuv:f['cuv-'+p],kjv:f['kjv-'+p],org:f['org-'+p],xr:f['xr-'+p]};}

  function mount(root,cfg){
    if(!root||root._bb)return;root._bb=1;
    var PRE=cfg.prefix||'',SITE=!!cfg.site;
    var $=function(s){return root.querySelector(s);};
    var S=jget('bset',{});   // 阅读设置
    S.mode=S.mode||'cuv';S.cmp=S.cmp||{cuv:1,kjv:1,org:0};if(S.fs==null)S.fs=1;if(S.lh==null)S.lh=1;if(S.vn==null)S.vn=1;S.lay=S.lay||'para';if(S.og==null)S.og=1;if(S.hd==null)S.hd=1;
    function saveSet(){set('bset',JSON.stringify(S));}
    var FS=[.94,1.08,1.2,1.34,1.5],LH=[1.75,1.95,2.2];

    root.className='bb';
    root.innerHTML=
      '<header class="bb-top"><div class="bb-bar">'+(SITE?'':'<a class="bb-ib" href="./#home" aria-label="回网站首页">'+ic('back')+'</a>')+
      '<button class="bb-where" type="button" data-a="pick" aria-label="选择书卷和章"><span class="bb-wt">圣经</span>'+ic('down')+'</button>'+
      '<button class="bb-ib" type="button" data-a="find" aria-label="搜索">'+ic('search')+'</button>'+
      '<button class="bb-ver" type="button" data-a="ver" aria-label="版本"><span class="bb-vt">和合本</span>'+ic('down')+'</button>'+
      '<button class="bb-ib" type="button" data-a="plan" aria-label="读经计划">'+ic('plan')+'</button>'+
      '<button class="bb-ib" type="button" data-a="set" aria-label="阅读设置">'+ic('aa')+'</button></div><div class="bb-prog" aria-hidden="true"><i></i></div></header>'+
      '<main class="bb-main"><p class="bb-load">正在打开……</p></main>'+
      '<div class="bb-act" hidden role="toolbar" aria-label="选中的经文"><div class="bb-ah"><b class="bb-at"></b><button class="bb-ib" type="button" data-a="unsel" aria-label="取消选择">'+ic('x')+'</button></div>'+
      '<div class="bb-ab"><span class="bb-sw">'+[1,2,3,4].map(function(i){return '<button type="button" class="bb-c'+i+'" data-h="'+i+'" aria-label="划线（颜色'+i+'）"></button>';}).join('')+'</span>'+
      '<button type="button" data-a="note">'+ic('note')+'笔记</button><button type="button" data-a="bm">'+ic('bm')+'书签</button><button type="button" data-a="copy">'+ic('copy')+'复制</button>'+
      (SITE?'<button type="button" data-a="img">'+ic('share')+'分享</button>':'')+
      '<button type="button" data-a="orgv">'+ic('org')+'原文</button><button type="button" data-a="cmpv">'+ic('cmp')+'对照</button><button type="button" data-a="places">'+ic('place')+'讲过</button><button type="button" data-a="xref">'+ic('xr')+'串珠</button>'+
      '<button type="button" data-a="clear">'+ic('clear')+'清除</button></div></div>'+
      sheet('pick','选择书卷','<div class="bb-seg"><button type="button" data-t="ot" aria-pressed="true">旧约</button><button type="button" data-t="nt" aria-pressed="false">新约</button></div>')+
      sheet('find','','<label class="bb-q">'+ic('search')+'<input type="search" enterkeyhint="search" autocomplete="off" placeholder="书卷、出处、人名或字句，如 xbl、来11:1、信心"></label>')+
      sheet('ver','版本','')+sheet('set','阅读设置','')+sheet('det','','')+sheet('nt','笔记','')+sheet('plan','读经计划','')+
      '<button class="bb-backp" type="button" data-a="back" hidden>'+ic('undo')+'<span></span></button>'+
      '<div class="bb-toast" role="status"></div>';
    function sheet(k,t,extra){return '<div class="bb-sh" data-sh="'+k+'" hidden><div class="bg" data-close></div><div class="cd" role="dialog" aria-modal="true" aria-label="'+(t||k)+'">'+
      '<div class="hd">'+(t?'<h2>'+t+'</h2>':'<h2 class="bb-dt"></h2>')+extra+'<button class="bb-ib" type="button" data-close aria-label="关闭">'+ic('x')+'</button></div><div class="bd"></div></div></div>';}
    function sh(k){return root.querySelector('[data-sh="'+k+'"]');}
    sh('find').querySelector('.hd h2').remove();   // 搜索面板顶上放搜索框，不要标题
    var main=$('.bb-main'),top=$('.bb-top'),prog=$('.bb-prog i'),act=$('.bb-act');
    var toastT;function toast(m){var t=$('.bb-toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(function(){t.classList.remove('on');},1700);}
    function visible(){if(SITE){var d=document.documentElement;if(d.getAttribute('data-pg')!=='bible'||d.classList.contains('wopen'))return false;}return !!root.getClientRects().length;}   // 网站里：只有正在看圣经页时才算

    /* ---------- 阅读设置生效 ---------- */
    function applySet(){
      root.style.setProperty('--bfs',FS[S.fs]+'rem');root.style.setProperty('--blh',LH[S.lh]);
      root.classList.toggle('nonum',!S.vn);root.classList.toggle('plain',!S.og);root.classList.toggle('sepia',!!S.sepia);
      root.dataset.mode=S.mode;
      $('.bb-vt').textContent={cuv:'和合本',kjv:'KJV',org:'原文',cmp:'对照'}[S.mode];
    }

    /* ---------- 划线、笔记、书签 ---------- */
    function marks(){return jget('bmarks',{});}   // {"卷.章.节": [颜色0-4, 笔记, 书签0/1, 时间]}
    function putMark(key,h,n,bm){var a=marks(),o=a[key]||[0,'',0,0];
      if(h!=null)o[0]=h;if(n!=null)o[1]=n;if(bm!=null)o[2]=bm;o[3]=Date.now();a[key]=o;   // 删掉的也留一条（带时间），别的设备同步过来的旧记录不会“复活”
      set('bmarks',JSON.stringify(a));try{window.dispatchEvent(new Event('q4:bmarks'));}catch(e){}}

    /* ---------- 地址 ---------- */
    var RE=new RegExp('^#'+PRE.replace('-','\\-')+'(\\d+)\\.(\\d+)(?:\\.(\\d+))?');
    function readHash(){var m=RE.exec(location.hash);if(!m)return null;return {b:+m[1]-1,c:+m[2],v:m[3]?+m[3]:0};}
    function hashOf(b,c,v){return '#'+PRE+(b+1)+'.'+c+(v?'.'+v:'');}
    var dir=0;
    function go(b,c,v,how){
      b=Math.max(0,Math.min(65,b));c=Math.max(1,Math.min(BK[b].nc,c));
      var h=hashOf(b,c,v);
      if(location.hash===h){render(b,c,v);return;}
      if(how==='replace'){try{history.replaceState(null,'',h);}catch(e){}render(b,c,v);}else location.hash=h;
    }
    window.addEventListener('hashchange',function(){if(!IX)return;var r=readHash();if(r)render(r.b,r.c,r.v);});

    /* ---------- 显示一章 ---------- */
    var C={},tok=0;
    function need(){var m=S.mode;return {kjv:m==='kjv'||(m==='cmp'&&S.cmp.kjv),org:m==='org'||(m==='cmp'&&S.cmp.org)};}
    function render(b,c,v){
      unselect();closeAll();
      var N=need(),F=files(b),my=++tok,same=C.b===b&&C.c===c;
      $('.bb-wt').textContent=BK[b].n+' '+c;
      if(SITE){if(visible())document.title=BK[b].n+' '+c+' · 圣经';}else document.title=BK[b].n+' '+c+' · 圣经';
      var slow=setTimeout(function(){if(tok===my)main.innerHTML='<p class="bb-load">正在下载这一卷（下载一次以后就存在手机里）……</p>';},300);
      Promise.all([load(F.cuv),N.kjv?load(F.kjv):null,N.org?load(F.org):null]).then(function(r){
        clearTimeout(slow);if(tok!==my)return;
        draw(b,c,r[0],r[1],r[2]);
        var cls=RM||same?'':(dir<0?' fromL':dir>0?' fromR':'');dir=0;
        if(cls){var ch=main.firstChild;if(ch)ch.className+=cls;}
        if(v){var el=root.querySelector('[data-v="'+v+'"]');if(el){scrollToEl(el);if(!fromRestore){el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');}}}
        else if(!same)window.scrollTo(0,0);
        fromRestore=false;
        remember(b,c,v);
        idle(function(){prefetch(b,c);});
      },function(){clearTimeout(slow);if(tok===my)main.innerHTML='<p class="bb-load">下载失败，请检查网络后再点一次。</p>';});
    }
    var fromRestore=false;
    function scrollToEl(el){var y=el.getBoundingClientRect().top+scrollY-(top.offsetHeight+18);window.scrollTo(0,Math.max(0,y));}
    function numLabel(arr,v){var e=v;while(e<arr.length&&!arr[e])e++;return e>v?v+'-'+e:String(v);}
    function words(ws,ot){
      return '<div class="bb-ws'+(ot?'':' grk')+'"'+(ot?' dir="rtl" lang="he"':' lang="grc"')+'>'+ws.map(function(w,i){
        return '<span class="bb-w" data-w="'+i+'"><span class="o">'+esc(w[0])+'</span><span class="t">'+esc(w[1])+'</span><span class="g">'+esc(w[2])+'</span><span class="z">'+esc(w[4]||'')+'</span></span>';}).join('')+'</div>';
    }
    function draw(b,c,cuv,kjv,org){
      var ch=cuv.v[c-1]||[],kc=kjv?kjv[c-1]||[]:[],oc=org?org.v[c-1]||[]:[],ot=b<39,m=S.mode,h=[],mk=marks();
      var pe={};(cuv.p||[]).forEach(function(x){pe[x]=1;});
      var HD=S.hd&&cuv.h?cuv.h:{},PQ=cuv.q&&cuv.q[c],pset={},allPoe=!cuv.q&&poetic(b,c);   // 诗行：BSB 排成诗行的节（旧数据没有时，诗篇等整章按诗排）
      if(PQ)PQ.forEach(function(x){pset[x]=1;});
      C={b:b,c:c,cuv:ch,kjv:kc,org:oc,lx:org?org.x:null,cuvF:cuv};
      function heads(v,en){var L=HD[c+'.'+v];if(!L)return '';
        return L.map(function(x){var t=en?x[2]:x[1],rf=x[3]||[];
          return '<h3 class="bb-h l'+x[0]+'"'+(en?' lang="en"':'')+'><span>'+esc(t)+'</span>'+(rf.length?'<span class="bb-hr">'+rf.map(function(r){
            return '<button type="button" data-go="'+r[1]+'.'+r[2]+'.'+r[3]+'" data-xj>'+esc(r[0])+'</button>';}).join('')+'</span>':'')+'</h3>';}).join('');}
      h.push('<div class="bb-ch"><div class="bb-head"><b>'+c+'</b><span><h1>'+esc(BK[b].n)+'</h1><small>'+esc(BK[b].en)+' · 第 '+c+' 章 / 共 '+BK[b].nc+' 章</small></span></div>');
      function mkcls(v){var o=mk[b+'.'+c+'.'+v];return o&&o[0]?' h'+o[0]:'';}
      function mkicons(v){var o=mk[b+'.'+c+'.'+v];if(!o)return '';return (o[2]?'<span class="bb-mk bm" data-mk="'+v+'" aria-label="书签"><svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg></span>':'')+(o[1]?'<span class="bb-mk" data-mk="'+v+'" aria-label="笔记"><svg viewBox="0 0 24 24"><path d="M5 19.5h4L19.5 9 15 4.5 4.5 15z"/></svg></span>':'');}
      function vspan(v,txt,lab){return '<span class="bb-v'+mkcls(v)+'" data-v="'+v+'"><sup class="bb-n">'+lab+'</sup>'+esc(txt)+'</span>'+mkicons(v);}
      if(m==='cuv'||m==='kjv'){
        var arr=m==='cuv'?ch:kc,para=[];
        var flush=function(){if(para.length){h.push('<p class="bb-p">'+para.join('')+'</p>');para=[];}};
        h.push('<div class="bb-txt'+(m==='kjv'?' en" lang="en':'')+'">');
        for(var v=1;v<=arr.length;v++){
          var hv=heads(v,m==='kjv');if(hv){flush();h.push(hv);}
          var t=arr[v-1];if(!t)continue;
          var lab=m==='cuv'?numLabel(arr,v):String(v),last=lab.indexOf('-')>0?+lab.split('-')[1]:v,end=pe[c+'.'+v]||pe[c+'.'+last];
          var poe=allPoe||pset[v]||pset[last];
          if(poe||S.lay==='verse'){flush();h.push('<p class="bb-l'+(poe?' po':'')+(end&&poe?' gap':'')+'">'+vspan(v,t,lab)+'</p>');continue;}
          para.push(vspan(v,t,lab));
          if(end)flush();
        }
        flush();
        h.push('</div>');
      }else if(m==='org'){
        h.push('<div class="bb-txt">');
        for(var v2=1;v2<=oc.length;v2++){var o=oc[v2-1];h.push(heads(v2));if(!o||!o.length)continue;
          h.push('<div class="bb-ov bb-v'+mkcls(v2)+'" data-v="'+v2+'"><sup class="bb-n">'+v2+'</sup>'+words(o,ot)+'</div>');}
        h.push('</div>');
      }else{
        var cols=[];if(S.cmp.cuv)cols.push('和合本');if(S.cmp.kjv)cols.push('KJV');if(S.cmp.org)cols.push(ot?'希伯来文':'希腊文');
        if(!cols.length){S.cmp.cuv=1;cols=['和合本'];}
        var st=' style="--cols:repeat('+cols.length+',minmax(0,1fr))"',nv=Math.max(ch.length,S.cmp.kjv?kc.length:0,S.cmp.org?oc.length:0);
        h.push('<div class="bb-cols"'+st+'>'+cols.map(function(x){return '<span>'+x+'</span>';}).join('')+'</div><div class="bb-txt">');
        for(var v3=1;v3<=nv;v3++){
          h.push(heads(v3));
          var rows='';
          if(S.cmp.cuv)rows+='<div class="bb-row"><span class="bb-lb">和合</span><div>'+(ch[v3-1]?'<sup class="bb-n">'+numLabel(ch,v3)+'</sup>'+esc(ch[v3-1]):'<span class="bb-tip">（和上一节印在一起）</span>')+'</div></div>';
          if(S.cmp.kjv)rows+='<div class="bb-row k" lang="en"><span class="bb-lb">KJV</span><div><sup class="bb-n">'+v3+'</sup>'+esc(kc[v3-1]||'')+'</div></div>';
          if(S.cmp.org)rows+='<div class="bb-row"><span class="bb-lb">原文</span><div>'+(oc[v3-1]&&oc[v3-1].length?words(oc[v3-1],ot):'')+'</div></div>';
          h.push('<div class="bb-cv bb-v'+mkcls(v3)+'" data-v="'+v3+'"'+st+'>'+rows+'</div>');
        }
        h.push('</div>');
      }
      if(m==='org'||(m==='cmp'&&S.cmp.org))h.push('<p class="bb-hint">原文据 STEPBible 的 TAHOT（希伯来文旧约）和 TAGNT（希腊文新约），CC BY 4.0。每个词下面依次是读音、英文直译和中文；中文是这个词在和合本里常见的译法（依信望爱 FHL 标注的和合本 Strong 编号统计，公有领域），不是逐字翻译。点一节，再点“原文”，可以看词典里的原形、字义和这一节和合本的译法。</p>');
      if(m==='kjv'||(m==='cmp'&&S.cmp.kjv))h.push('<p class="bb-hint">英文是英王钦定本（KJV，公有领域）。分节偶尔和和合本不同。</p>');
      if(m==='cuv')h.push('<p class="bb-hint">和合本（上帝版，公有领域）。分段依照原文抄本的分段记号（STEPBible）；诗行和小标题的位置参照 BSB（公有领域），小标题是编者拟的，不是经文。</p>');
      if(m==='kjv'&&S.hd)h.push('<p class="bb-hint">小标题和平行经文出自 BSB（Berean Standard Bible，公有领域）。</p>');
      h.push('<div class="bb-plb"></div>');
      var pv=prev(b,c),nx=next(b,c);
      h.push('<div class="bb-pn"><button type="button" data-go="'+(pv?pv.join('.'):'')+'" data-d="-1"'+(pv?'':' disabled')+'>'+ic('l')+'<span>'+(pv?esc(BK[pv[0]].n)+' '+pv[1]:'')+'</span></button>'+
             '<button type="button" data-go="'+(nx?nx.join('.'):'')+'" data-d="1"'+(nx?'':' disabled')+'><span>'+(nx?esc(BK[nx[0]].n)+' '+nx[1]:'')+'</span>'+ic('r')+'</button></div></div>');
      main.innerHTML=h.join('');
      if(PLD)planBar();else if(pst())plansP().then(planBar,function(){});
      onScroll();
    }
    function prev(b,c){return c>1?[b,c-1]:b>0?[b-1,BK[b-1].nc]:null;}
    function next(b,c){return c<BK[b].nc?[b,c+1]:b<65?[b+1,1]:null;}
    function prefetch(b,c){var N=need();[prev(b,c),next(b,c)].forEach(function(p){if(!p||p[0]===b)return;var F=files(p[0]);load(F.cuv).catch(function(){});if(N.kjv)load(F.kjv).catch(function(){});if(N.org)load(F.org).catch(function(){});});}

    /* ---------- 读到哪里、最近读过 ---------- */
    function remember(b,c,v){
      var r=jget('brecent',[]).filter(function(x){return !(x[0]===b&&x[1]===c);});r.unshift([b,c]);set('brecent',JSON.stringify(r.slice(0,10)));
      savePos(v);
    }
    function topVerse(){var lim=top.getBoundingClientRect().bottom+8,els=main.querySelectorAll('[data-v]');
      for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.bottom>lim)return +els[i].dataset.v;}return 0;}
    function savePos(v){if(C.b==null)return;if(v==null)v=topVerse();set('bpos',JSON.stringify([C.b,C.c,v||1,Date.now()]));}

    /* ---------- 滚动：顶栏收起、进度条、记位置 ---------- */
    var lastY=scrollY,ticking=false,posT=null;
    function onScroll(){
      ticking=false;if(!visible())return;
      var y=scrollY,h=document.documentElement.scrollHeight-innerHeight;
      prog.style.transform='scaleX('+(h>0?Math.min(1,Math.max(0,y/h)):0).toFixed(3)+')';
      if(Math.abs(y-lastY)>6){top.classList.toggle('away',y>lastY&&y>120&&!anyOpen());lastY=y;}
      clearTimeout(posT);posT=setTimeout(function(){if(visible())savePos();},700);
    }
    addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(onScroll);}},{passive:true});

    /* ---------- 选中经文 ---------- */
    var SEL=[];
    function refLabel(vs){vs=vs.slice().sort(function(a,b){return a-b;});var out=[],i=0;
      while(i<vs.length){var j=i;while(j+1<vs.length&&vs[j+1]===vs[j]+1)j++;out.push(vs[i]+(j>i?'-'+vs[j]:''));i=j+1;}
      return ab(C.b)+C.c+':'+out.join(',');}
    function paintSel(){
      root.querySelectorAll('.bb-v.sel').forEach(function(x){x.classList.remove('sel');});
      SEL.forEach(function(v){root.querySelectorAll('[data-v="'+v+'"]').forEach(function(x){x.classList.add('sel');});});
      if(!SEL.length){act.hidden=true;return;}
      act.hidden=false;$('.bb-at').textContent=BK[C.b].n+' '+refLabel(SEL).replace(ab(C.b),'')+(SEL.length>1?' · '+SEL.length+' 节':'');
      var mk=marks(),o=mk[C.b+'.'+C.c+'.'+SEL[0]]||[0];
      act.querySelectorAll('[data-h]').forEach(function(x){x.classList.toggle('on',+x.dataset.h===o[0]&&SEL.every(function(v){var q=mk[C.b+'.'+C.c+'.'+v];return q&&q[0]===o[0];}));});
    }
    function unselect(){if(SEL.length){SEL=[];paintSel();}}
    function selText(kind){
      var arr=kind==='kjv'?C.kjv:C.cuv,vs=SEL.slice().sort(function(a,b){return a-b;});
      return vs.map(function(v){return arr[v-1]||'';}).filter(Boolean).join(kind==='kjv'?' ':'');
    }

    /* ---------- 点击 ---------- */
    root.addEventListener('click',function(e){
      var t=e.target;
      if(t.closest('[data-close]')){closeAll();return;}
      var g=t.closest('[data-go]');if(g&&g.dataset.go){var p=g.dataset.go.split('.');
        if(g.hasAttribute('data-xj')){jump(+p[0],+p[1],+p[2]||0);return;}   // 小标题下的平行经文：跳过去，可以再回来
        dir=+g.dataset.d||0;go(+p[0],+p[1]);return;}
      var pd=t.closest('[data-pdone]');if(pd){planMark(+pd.dataset.pdone,pd.dataset.pi);return;}
      var mkb=t.closest('[data-mk]');if(mkb){SEL=[+mkb.dataset.mk];paintSel();openNote();return;}
      var hb=t.closest('[data-h]');if(hb&&SEL.length){highlight(+hb.dataset.h);return;}
      var a=t.closest('[data-a]');
      if(a){var k=a.dataset.a;
        if(k==='pick')openPick();else if(k==='find')openFind();else if(k==='ver')openVer();else if(k==='set')openSet();
        else if(k==='plan')openPlan();else if(k==='back')goBack();else if(k==='xref')openXref();
        else if(k==='unsel')unselect();else if(k==='note')openNote();else if(k==='bm')bookmark();else if(k==='copy')copy();
        else if(k==='img')shareImg();else if(k==='orgv')openOrg();else if(k==='cmpv')openCmp();else if(k==='places')openPlaces();else if(k==='clear')clearMarks();
        return;}
      var v=t.closest('.bb-main [data-v]');
      if(v&&!window.getSelection().toString()){var n=+v.dataset.v,i=SEL.indexOf(n);if(i>=0)SEL.splice(i,1);else SEL.push(n);paintSel();}
    });
    document.addEventListener('keydown',function(e){
      if(!visible())return;
      if(e.key==='Escape'){if(anyOpen())closeAll();else unselect();return;}
      if(anyOpen()||/INPUT|TEXTAREA|SELECT/.test((e.target||{}).tagName||''))return;
      if(e.key==='ArrowLeft'){var p=prev(C.b,C.c);if(p){dir=-1;go(p[0],p[1]);}}
      else if(e.key==='ArrowRight'){var n=next(C.b,C.c);if(n){dir=1;go(n[0],n[1]);}}
      else if(e.key==='/'){e.preventDefault();openFind();}
    });

    /* ---------- 动作 ---------- */
    function highlight(h){
      var mk=marks(),all=SEL.every(function(v){var o=mk[C.b+'.'+C.c+'.'+v];return o&&o[0]===h;});
      SEL.forEach(function(v){putMark(C.b+'.'+C.c+'.'+v,all?0:h);});
      repaintMarks();toast(all?'已取消划线':'已划线');unselect();
    }
    function clearMarks(){SEL.forEach(function(v){var o=marks()[C.b+'.'+C.c+'.'+v];if(o&&(o[0]||o[1]||o[2]))putMark(C.b+'.'+C.c+'.'+v,0,'',0);});repaintMarks();toast('已清除划线、笔记和书签');unselect();}
    function bookmark(){var k=C.b+'.'+C.c+'.'+Math.min.apply(null,SEL),o=marks()[k];putMark(k,null,null,o&&o[2]?0:1);repaintMarks();toast(o&&o[2]?'已取消书签':'已加书签');unselect();}
    function repaintMarks(){render(C.b,C.c,0);}   // 同一章重画：高度不变，停在原处
    function copy(){
      var en=S.mode==='kjv',txt=selText(en?'kjv':'cuv'),ref=refLabel(SEL),s=en?txt+' ('+BK[C.b].en+' '+ref.replace(ab(C.b),'')+' KJV)':'“'+txt+'”（'+ref+' 和合本）';
      var ok=function(){toast('已复制');unselect();};
      if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(s).then(ok,legacy);else legacy();
      function legacy(){var ta=document.createElement('textarea');ta.value=s;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');ok();}catch(e){toast('复制没有成功，请长按文字复制');}ta.remove();}
    }
    function shareImg(){if(!window.Q4Card)return;window.Q4Card({kind:'quote',col:'bible',text:selText('cuv'),src:BK[C.b].n+' '+refLabel(SEL).replace(ab(C.b),'')+'（和合本）',qr:'bible',qrText:'打开圣经，接着读',head:'分享经文'});unselect();}   // 2026-10-30：改叫“分享”，按经文长短自动排版

    /* ---------- 面板 ---------- */
    function anyOpen(){return !!root.querySelector('.bb-sh:not([hidden])');}
    function openSh(k,title){closeAll(true);var s=sh(k);if(title!=null){var t=s.querySelector('.bb-dt');if(t)t.textContent=title;}s.hidden=false;top.classList.remove('away');return s.querySelector('.bd');}
    function closeAll(keep){root.querySelectorAll('.bb-sh').forEach(function(s){s.hidden=true;});}

    function openPick(){pickT=C.b<39?'ot':'nt';pickB=-1;drawPick();openSh('pick');var on=sh('pick').querySelector('.bb-bk.on');if(on)on.scrollIntoView({block:'center'});}
    var pickT='ot',pickB=-1;
    function drawPick(){
      var s=sh('pick'),bd=s.querySelector('.bd'),h='';
      s.querySelectorAll('[data-t]').forEach(function(x){x.setAttribute('aria-pressed',x.dataset.t===pickT?'true':'false');});
      if(pickB<0){var lo=pickT==='ot'?0:39,hi=pickT==='ot'?38:65,last='';
        for(var i=lo;i<=hi;i++){var ct=cat(i);if(ct[2]!==last){if(last)h+='</div>';h+='<p class="bb-grp">'+ct[2]+'</p><div class="bb-bks">';last=ct[2];}
          h+='<button type="button" class="bb-bk'+(i===C.b?' on':'')+'" data-bk="'+i+'" style="--c:var('+ct[3]+')"><b>'+esc(ab(i))+'</b><small>'+esc(BK[i].n)+'</small></button>';}
        h+='</div>';
      }else{h+='<button type="button" class="bb-back" data-bk="-1">‹ 全部书卷</button><p class="bb-grp">'+esc(BK[pickB].n)+' · 共 '+BK[pickB].nc+' 章</p><div class="bb-chs">';
        for(var c=1;c<=BK[pickB].nc;c++)h+='<button type="button" data-ch="'+c+'"'+(pickB===C.b&&c===C.c?' class="on"':'')+'>'+c+'</button>';h+='</div>';}
      bd.innerHTML=h;bd.scrollTop=0;
    }
    sh('pick').addEventListener('click',function(e){
      var t=e.target.closest('[data-t]');if(t){pickT=t.dataset.t;pickB=-1;drawPick();return;}
      var b=e.target.closest('[data-bk]');if(b){pickB=+b.dataset.bk;if(pickB>=0&&BK[pickB].nc===1){closeAll();go(pickB,1);return;}drawPick();return;}
      var c=e.target.closest('[data-ch]');if(c){closeAll();dropBack();go(pickB,+c.dataset.ch);}
    });

    function openVer(){
      var bd=openSh('ver'),o=function(k,t,d){return '<button type="button" class="bb-opt" data-m="'+k+'" aria-pressed="'+(S.mode===k)+'"><span class="rd"></span><span><b>'+t+'</b><small>'+d+'</small></span></button>';};
      bd.innerHTML=o('cuv','和合本','中文和合本（上帝版，1919 年）')+o('kjv','KJV','英王钦定本（1611 年译，公有领域）')+
        o('org','原文','旧约希伯来文、新约希腊文，每个词附读音和英文意思')+
        '<div class="bb-chk" style="margin:-2px 0 10px 40px"><label><input type="checkbox" data-og'+(S.og?' checked':'')+'>每个词下面显示读音和英文意思</label></div>'+
        o('cmp','对照','同时看几个版本，一节对一节')+
        '<div class="bb-chk" style="margin:-2px 0 4px 40px"><label><input type="checkbox" data-c="cuv"'+(S.cmp.cuv?' checked':'')+'>和合本</label><label><input type="checkbox" data-c="kjv"'+(S.cmp.kjv?' checked':'')+'>KJV</label><label><input type="checkbox" data-c="org"'+(S.cmp.org?' checked':'')+'>原文</label></div>';
    }
    sh('ver').addEventListener('click',function(e){var b=e.target.closest('[data-m]');if(!b)return;S.mode=b.dataset.m;saveSet();applySet();closeAll();render(C.b,C.c,topVerse());});
    sh('ver').addEventListener('change',function(e){var x=e.target;
      if(x.hasAttribute('data-og')){S.og=x.checked?1:0;}else if(x.dataset.c){S.cmp[x.dataset.c]=x.checked?1:0;if(S.mode!=='cmp')S.mode='cmp';}
      saveSet();applySet();openVer();render(C.b,C.c,topVerse());});

    function openSet(){
      var bd=openSh('set'),th=get('theme')||'auto';
      function seg(k,arr,cur){return '<span class="bb-seg">'+arr.map(function(x){return '<button type="button" data-s="'+k+'" data-val="'+x[0]+'" aria-pressed="'+(String(cur)===String(x[0]))+'">'+x[1]+'</button>';}).join('')+'</span>';}
      bd.innerHTML='<div class="bb-srow"><span>字号</span><span class="bb-fs"><button type="button" data-fs="-1">A-</button><i>'+(S.fs+1)+' / '+FS.length+'</i><button type="button" data-fs="1">A+</button></span></div>'+
        '<div class="bb-srow"><span>行距</span>'+seg('lh',[[0,'紧凑'],[1,'标准'],[2,'宽松']],S.lh)+'</div>'+
        '<div class="bb-srow"><span>排版</span>'+seg('lay',[['para','按段落'],['verse','每节一行']],S.lay)+'</div>'+
        '<div class="bb-srow"><span>节号</span>'+seg('vn',[[1,'显示'],[0,'隐藏']],S.vn)+'</div>'+
        '<div class="bb-srow"><span>小标题</span>'+seg('hd',[[1,'显示'],[0,'隐藏']],S.hd)+'</div>'+
        '<div class="bb-srow"><span>纸色</span>'+seg('th',[['auto','跟随系统'],['light','白天'],['sepia','护眼'],['dark','夜间']],S.sepia?'sepia':th)+'</div>'+
        '<div class="bb-prev bb-txt"><p class="bb-p" style="margin:0"><span class="bb-v"><sup class="bb-n">1</sup>信就是所望之事的实底，是未见之事的确据。</span><span class="bb-v"><sup class="bb-n">2</sup>古人在这信上得了美好的证据。</span></p></div>'+
        '<h3 class="bb-grp" style="margin:22px 0 4px">下载到手机</h3><p class="bb-tip" style="margin:0 0 8px">下载以后，读经、换章、搜索都直接用手机里的，不再下载；网络不好时也能读（打开网站本身仍要联网）。</p><div class="bb-dls"></div>';
      drawDl();
    }
    /* ---------- 下载到手机（离线阅读） ---------- */
    var PKG=[['cuv','和合本','含小标题、分段、搜索词语、读经计划',['cuv-','words','places','plans']],['xr','串珠','相关经文',['xr-']],
             ['kjv','KJV','英文',['kjv-']],['org','原文','希伯来文、希腊文，附读音、英文和中文',['org-']]],DLING={};
    function pkgFiles(pre){return Object.keys(IX.files).filter(function(k){return pre.some(function(p){return p.slice(-1)==='-'?k.indexOf(p)===0:k===p;});});}
    function mb(n){return (n/1048576).toFixed(n<1048576*10?1:0)+' MB';}
    function drawDl(){
      var box=sh('set').querySelector('.bb-dls');if(!box)return;
      idb('readonly',function(st){return st.getAllKeys?st.getAllKeys():null;}).then(function(keys){
        keys=keys||[];var have={};keys.forEach(function(k){have[k]=1;});
        box.innerHTML=PKG.map(function(p){var ks=pkgFiles(p[3]),n=ks.filter(function(k){return have[IX.files[k]];}).length,sz=ks.reduce(function(a,k){return a+((IX.sz||{})[k]||0);},0),dl=DLING[p[0]];
          return '<div class="bb-dl"><span><b>'+p[1]+'</b><small>'+p[2]+' · 约 '+mb(sz)+'</small></span>'+
            (dl?'<span class="bb-dlp">'+dl+'</span>':n===ks.length?'<span class="bb-dlok">'+ic('ok')+'已存好</span><button type="button" class="bb-lnk" data-dldel="'+p[0]+'">删除</button>'
              :'<button type="button" class="bb-btn" data-dl="'+p[0]+'">'+ic('dl')+(n?'继续下载':'下载')+'</button>')+'</div>';}).join('');
      });
    }
    function dlPkg(id){
      var p=PKG.filter(function(x){return x[0]===id;})[0],ks=pkgFiles(p[3]),done=0,i=0;
      try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){}
      idb('readonly',function(st){return st.getAllKeys?st.getAllKeys():null;}).then(function(keys){
        var have={};(keys||[]).forEach(function(k){have[k]=1;});var todo=ks.map(function(k){return IX.files[k];}).filter(function(f){return !have[f];}),N=todo.length,fail=0;
        if(!N){drawDl();return;}
        DLING[id]='0 / '+N;drawDl();
        function one(){if(i>=N)return Promise.resolve();var f=todo[i++];
          return fetch('site/bible/'+f).then(function(r){if(!r.ok)throw 0;return r.text();}).then(function(t){return idb('readwrite',function(st){return st.put(t,f);});},function(){fail++;})
            .then(function(){done++;DLING[id]=done+' / '+N;var el=sh('set').querySelector('.bb-dlp');if(el&&!sh('set').hidden)drawDl();return one();});}
        Promise.all([one(),one(),one()]).then(function(){delete DLING[id];drawDl();toast(fail?'有 '+fail+' 个文件没下载成功，请再点一次':p[1]+'已经存到手机里');});
      });
    }
    function delPkg(id){var p=PKG.filter(function(x){return x[0]===id;})[0];
      pkgFiles(p[3]).forEach(function(k){var f=IX.files[k];delete MEM[f];idb('readwrite',function(st){return st.delete(f);});});
      setTimeout(drawDl,300);toast('已从手机里删除'+p[1]);}
    sh('set').addEventListener('click',function(e){var a=e.target.closest('[data-dl]');if(a){dlPkg(a.dataset.dl);return;}var d=e.target.closest('[data-dldel]');if(d)delPkg(d.dataset.dldel);});
    sh('set').addEventListener('click',function(e){
      var f=e.target.closest('[data-fs]');if(f){S.fs=Math.max(0,Math.min(FS.length-1,S.fs+ +f.dataset.fs));}
      var s=e.target.closest('[data-s]');
      if(s){var k=s.dataset.s,v=s.dataset.val;
        if(k==='th'){S.sepia=v==='sepia'?1:0;var th=v==='sepia'?'light':v;set('theme',th==='auto'?'':th);
          if(window.Q4Reader&&Q4Reader.th)Q4Reader.th(th);else{if(th==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',th);}}
        else S[k]=k==='lay'?v:+v;}
      if(!f&&!s)return;
      saveSet();applySet();openSet();if(s&&(s.dataset.s==='lay'||s.dataset.s==='hd'))render(C.b,C.c,topVerse());
    });

    function openNote(){
      var v=Math.min.apply(null,SEL),k=C.b+'.'+C.c+'.'+v,o=marks()[k]||[0,'',0,0],bd=openSh('nt');
      sh('nt').querySelector('.hd h2').textContent='笔记 · '+BK[C.b].n+' '+C.c+':'+v;
      bd.innerHTML='<p class="bb-dq">'+esc(C.cuv[v-1]||'')+'</p><textarea class="bb-note" placeholder="写下你的感想、问题或祷告……">'+esc(o[1])+'</textarea>'+
        '<div class="bb-btns">'+(o[1]?'<button type="button" data-n="del">删除笔记</button>':'')+'<button type="button" class="ok" data-n="ok">保存</button></div>'+
        '<p class="bb-tip">笔记存在这台设备上；登录账号后会同步到你的其他设备。</p>';
      bd.dataset.k=k;setTimeout(function(){var ta=bd.querySelector('textarea');if(ta&&!o[1])ta.focus();},80);
    }
    sh('nt').addEventListener('click',function(e){var b=e.target.closest('[data-n]');if(!b)return;var bd=sh('nt').querySelector('.bd'),k=bd.dataset.k;
      putMark(k,null,b.dataset.n==='del'?'':bd.querySelector('textarea').value.trim());closeAll();unselect();repaintMarks();toast(b.dataset.n==='del'?'已删除笔记':'已保存笔记');});

    function lex(w,lx){var x=lx&&lx[w[3]];return '<div class="bb-lex"><b>'+esc(w[0])+'</b> '+esc(w[1])+' · '+esc(w[2])+(w[4]?' · '+esc(w[4]):'')+
      (x&&x[0]?'<br>词典原形：<b>'+esc(x[0])+'</b>（'+esc(w[3])+'）'+(x[1]?' · '+esc(x[1]):''):'')+
      ((w.length>5?w[5]:w[4])?'<br>和合本这一节译作：'+esc(w.length>5?w[5]:w[4]):'')+(x&&x[2]?'<br>和合本常译作：'+esc(x[2]):'')+'</div>';}
    function openOrg(){
      var vs=SEL.slice().sort(function(a,b){return a-b;}),b=C.b,c=C.c,bd=openSh('det','原文逐字 · '+BK[b].n+' '+refLabel(SEL).replace(ab(b),''));
      bd.innerHTML='<p class="bb-load">正在打开原文……</p>';
      load(files(b).org).then(function(org){
        var oc=org.v[c-1]||[],h='';
        vs.forEach(function(v){h+='<p class="bb-dq"><sup>'+v+'</sup>'+esc(C.cuv[v-1]||'')+'</p>'+'<div class="bb-ov" data-ov="'+v+'">'+words(oc[v-1]||[],b<39)+'</div>';});
        h+='<p class="bb-tip">点一个词，可以看词典里的原形和字义。原文据 STEPBible（CC BY 4.0）。</p>';
        bd.innerHTML=h;bd._oc=oc;bd._lx=org.x;
      });
    }
    sh('det').addEventListener('click',function(e){var w=e.target.closest('.bb-w');if(!w)return;var bd=sh('det').querySelector('.bd'),ov=w.closest('[data-ov]');if(!ov||!bd._oc)return;
      var x=(bd._oc[+ov.dataset.ov-1]||[])[+w.dataset.w];if(!x)return;var old=ov.querySelector('.bb-lex');if(old)old.remove();
      bd.querySelectorAll('.bb-w.on').forEach(function(y){y.classList.remove('on');});w.classList.add('on');ov.insertAdjacentHTML('beforeend',lex(x,bd._lx));});
    function openCmp(){
      var vs=SEL.slice().sort(function(a,b){return a-b;}),b=C.b,c=C.c,bd=openSh('det','三版对照 · '+BK[b].n+' '+refLabel(SEL).replace(ab(b),''));
      bd.innerHTML='<p class="bb-load">正在打开……</p>';
      Promise.all([load(files(b).kjv),load(files(b).org)]).then(function(r){
        var kc=r[0][c-1]||[],oc=r[1].v[c-1]||[],h='';
        vs.forEach(function(v){h+='<p class="bb-dq"><sup>'+v+'</sup>'+esc(C.cuv[v-1]||'')+'</p><p class="bb-dq en" lang="en"><sup>'+v+'</sup>'+esc(kc[v-1]||'')+'</p><div class="bb-ov" data-ov="'+v+'">'+words(oc[v-1]||[],b<39)+'</div>';});
        bd.innerHTML=h;bd._oc=oc;bd._lx=r[1].x;
      });
    }
    var PL=null;
    function openPlaces(){
      var vs=SEL.slice().sort(function(a,b){return a-b;}),b=C.b,c=C.c,bd=openSh('det','讲过的地方 · '+BK[b].n+' '+refLabel(SEL).replace(ab(b),''));
      bd.innerHTML='<p class="bb-load">正在查找……</p>';
      (PL||(PL=load(IX.files.places))).then(function(P){
        var seen={},h='';
        vs.forEach(function(v){(P.v[b+'.'+c+'.'+v]||[]).forEach(function(i){if(seen[i])return;seen[i]=1;var s=P.s[i];
          h+='<a class="bb-pl" href="'+esc(placeHref(s))+'" data-pl="'+i+'">'+esc(s[0])+'<small>'+(/^#/.test(s[1])?'学课':'问题彩蛋')+'</small></a>';});});
        bd.innerHTML=h||'<p class="bb-tip">本季学课和问题彩蛋里还没有讲过这'+(vs.length>1?'几':'一')+'节。</p>';
        bd._P=P;
      });
    }
    function placeHref(s){return SITE?s[1]:(/^#/.test(s[1])?'./'+s[1]:s[1]);}
    sh('det').addEventListener('click',function(e){
      var a=e.target.closest('[data-pl]');if(!a||!SITE)return;
      var s=sh('det').querySelector('.bd')._P.s[+a.dataset.pl],href=s[1];
      if(/^#/.test(href)){e.preventDefault();closeAll();unselect();location.hash=href.slice(1);return;}
      // 问题彩蛋：在网站的浮层里打开那一篇，再跳到那一章
      var page=href.split('#')[0],sec=href.split('#')[1],art=document.querySelector('a[data-art][href="'+page+'"]');
      if(!art)return;e.preventDefault();closeAll();unselect();
      location.hash=art.dataset.art;
      var tries=0;(function jump(){var f=document.querySelector('.tov iframe[src="'+page+'"]');
        if(f&&f.dataset.ok==='1'){try{f.contentWindow.location.hash=sec;}catch(err){}return;}
        if(++tries<40)setTimeout(jump,250);})();
    });

    /* ---------- 读经计划 ---------- */
    var PLD=null,planView=0,planAsk=false;
    function plansP(){return load(IX.files.plans).then(function(d){PLD=d;return d;});}
    function pst(){var o=jget('bplan',null);return o&&o.id?o:null;}   // {id, s:开始日期, d:{"第几天":[读完的段落序号…]}, t:时间}
    function savePlan(o){if(o){o.t=Date.now();set('bplan',JSON.stringify(o));}else set('bplan',JSON.stringify({id:'',t:Date.now()}));try{window.dispatchEvent(new Event('q4:bplan'));}catch(e){}}
    function ymd(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
    function dayDate(o,k){var a=o.s.split('-');return new Date(+a[0],a[1]-1,+a[2]+k-1);}
    function dayNo(o){var a=o.s.split('-'),st=new Date(+a[0],a[1]-1,+a[2]),n=new Date();n=new Date(n.getFullYear(),n.getMonth(),n.getDate());return Math.round((n-st)/864e5)+1;}
    function planOf(o){if(!PLD||!o)return null;for(var i=0;i<PLD.length;i++)if(PLD[i].id===o.id)return PLD[i];return null;}
    function ilabel(it){var n=BK[it[0]].n;if(it.length>3)return n+' '+it[1]+':'+it[3]+'-'+it[4];if(BK[it[0]].nc===1)return n;return n+' '+it[1]+(it[2]>it[1]?'—'+it[2]:'')+' 章';}
    function dayDone(o,P,k){var d=(o.d||{})[k]||[];return P.days[k-1]&&d.length>=P.days[k-1].length;}
    function planMark(k,i){var o=pst();if(!o)return;o.d=o.d||{};var d=o.d[k]||[],j=d.indexOf(+i);
      if(j>=0)d.splice(j,1);else d.push(+i);if(d.length)o.d[k]=d;else delete o.d[k];savePlan(o);
      var P=planOf(o);if(P&&j<0&&dayDone(o,P,k))toast(k===dayNo(o)?'今天的经文读完了':'第 '+k+' 天读完了');
      if(!sh('plan').hidden)drawPlan();planBar();}
    function openPlan(){openSh('plan');sh('plan').querySelector('.bd').innerHTML='<p class="bb-load">正在打开……</p>';planAsk=false;
      plansP().then(function(){var o=pst(),P=planOf(o);planView=P?Math.max(1,Math.min(P.days.length,dayNo(o))):0;drawPlan();},
        function(){sh('plan').querySelector('.bd').innerHTML='<p class="bb-load">下载失败，请检查网络后再试。</p>';});}
    function drawPlan(){
      var bd=sh('plan').querySelector('.bd'),o=pst(),P=planOf(o),h='';
      if(!P){
        h='<p class="bb-tip" style="margin:0 0 12px">选一个计划，每天读一段。读完点“读完了”；进度存在这台设备上，登录账号后各设备同步。</p>';
        PLD.forEach(function(p){h+='<div class="bb-pc"><b>'+esc(p.n)+'</b><small>'+esc(p.d)+' · 共 '+p.days.length+' 天</small><button type="button" class="bb-btn" data-pstart="'+p.id+'">从今天开始</button></div>';});
        bd.innerHTML=h;return;
      }
      var D=P.days.length,today=dayNo(o),done=0,firstOpen=0;
      for(var k=1;k<=D;k++){if(dayDone(o,P,k))done++;else if(!firstOpen&&k<today)firstOpen=k;}
      var dt=dayDate(o,planView),items=P.days[planView-1]||[],dd=(o.d||{})[planView]||[];
      h+='<div class="bb-ph"><b>'+esc(P.n)+'</b><small>'+(today>D?'计划已经到期':'今天是第 '+Math.max(1,today)+' 天')+' · 共 '+D+' 天 · 已读完 '+done+' 天</small>'+
        '<div class="bb-pbar"><i style="transform:scaleX('+(done/D).toFixed(3)+')"></i></div>'+
        (firstOpen?'<button type="button" class="bb-lnk" data-pday="'+firstOpen+'">前面还有没读完的日子，从第 '+firstOpen+' 天补读 ›</button>':'')+'</div>';
      h+='<div class="bb-pnav"><button type="button" class="bb-ib" data-pday="'+(planView-1)+'"'+(planView>1?'':' disabled')+' aria-label="前一天">'+ic('l')+'</button>'+
        '<span><b>第 '+planView+' 天</b>'+(dt.getMonth()+1)+' 月 '+dt.getDate()+' 日'+(planView===today?' · 今天':'')+'</span>'+
        '<button type="button" class="bb-ib" data-pday="'+(planView+1)+'"'+(planView<D?'':' disabled')+' aria-label="后一天">'+ic('r')+'</button></div>';
      items.forEach(function(it,i){var ok=dd.indexOf(i)>=0;
        h+='<div class="bb-pi'+(ok?' ok':'')+'"><button type="button" class="bb-pk" data-pdone="'+planView+'" data-pi="'+i+'" aria-pressed="'+ok+'" aria-label="读完了">'+ic('ok')+'</button>'+
          '<button type="button" class="bb-pg" data-pgo="'+planView+'.'+i+'"><b>'+esc(ilabel(it))+'</b><small>'+(ok?'读完了 · 再读一遍':'点这里开始读')+'</small></button></div>';});
      if(dayDone(o,P,planView))h+='<p class="bb-tip" style="text-align:center">这一天的经文读完了。</p>';
      h+=planAsk?'<div class="bb-pend"><span>结束这个计划？读过的记录会清空。</span><button type="button" class="bb-btn" data-pend="1">结束</button><button type="button" class="bb-btn ghost" data-pend="0">不结束</button></div>'
               :'<button type="button" class="bb-lnk" data-pend="ask" style="margin-top:18px">换一个计划</button>';
      bd.innerHTML=h;
    }
    sh('plan').addEventListener('click',function(e){
      var t=e.target,x;
      if((x=t.closest('[data-pstart]'))){savePlan({id:x.dataset.pstart,s:ymd(new Date()),d:{}});planView=1;drawPlan();planBar();toast('计划开始了：今天是第 1 天');return;}
      if((x=t.closest('[data-pday]'))){var o=pst(),P=planOf(o);if(P){planView=Math.max(1,Math.min(P.days.length,+x.dataset.pday));drawPlan();}return;}
      if((x=t.closest('[data-pgo]'))){var q=x.dataset.pgo.split('.'),P2=planOf(pst()),it=P2&&P2.days[+q[0]-1][+q[1]];if(!it)return;
        planCtx=+q[0];closeAll();dropBack();go(it[0],it[1],it.length>3?it[3]:0);return;}
      if((x=t.closest('[data-pend]'))){var v=x.dataset.pend;if(v==='ask'){planAsk=true;drawPlan();return;}if(v==='1'){savePlan(null);planAsk=false;toast('已结束这个计划');planBar();}else planAsk=false;drawPlan();}
    });
    // 读到计划里的一章：章末显示“读完了”
    var planCtx=0;
    function planBar(){
      var el=root.querySelector('.bb-plb');if(!el)return;var o=pst(),P=planOf(o);el.innerHTML='';if(!P||C.b==null)return;
      var D=P.days.length,ks=[];if(planCtx)ks.push(planCtx);var td=Math.max(1,Math.min(D,dayNo(o)));if(ks.indexOf(td)<0)ks.push(td);
      for(var n=0;n<ks.length;n++){var k=ks[n],items=P.days[k-1]||[];
        for(var i=0;i<items.length;i++){var it=items[i];if(it[0]!==C.b||C.c<it[1]||C.c>it[2])continue;
          if(it.length<=3&&C.c<it[2]){                    // 跨几章的一段：读到最后一章再打勾，前面几章只提示接着读
            el.innerHTML='<div class="bb-plc"><span><small>读经计划 · 第 '+k+' 天</small>'+esc(ilabel(it))+'</span>'+
              '<button type="button" class="bb-btn ghost" data-go="'+C.b+'.'+(C.c+1)+'" data-d="1">接着读第 '+(C.c+1)+' 章</button></div>';return;}
          var ok=((o.d||{})[k]||[]).indexOf(i)>=0;
          el.innerHTML='<div class="bb-plc'+(ok?' ok':'')+'"><span><small>读经计划 · 第 '+k+' 天</small>'+esc(ilabel(it))+'</span>'+
            '<button type="button" class="bb-btn'+(ok?' ghost':'')+'" data-pdone="'+k+'" data-pi="'+i+'">'+ic('ok')+(ok?'已读完':'读完了')+'</button></div>';return;}}
    }

    /* ---------- 跳到别处，再回来（串珠、平行经文、搜索结果） ---------- */
    var backTo=null,backEl=$('.bb-backp');
    function jump(b,c,v){
      if(C.b!=null&&!(b===C.b&&c===C.c))backTo={b:C.b,c:C.c,v:SEL.length?Math.min.apply(null,SEL):topVerse()};
      closeAll();unselect();go(b,c,v);showBack();
    }
    function showBack(){if(!backTo){backEl.hidden=true;return;}backEl.querySelector('span').textContent='回到 '+ab(backTo.b)+backTo.c+(backTo.v>1?':'+backTo.v:'');backEl.hidden=false;}
    function goBack(){var t=backTo;backTo=null;backEl.hidden=true;if(t)go(t.b,t.c,t.v>1?t.v:0);}
    function dropBack(){if(backTo){backTo=null;backEl.hidden=true;}}

    /* ---------- 串珠（相关经文） ---------- */
    function rlabel(r){return ab(r[0])+r[1]+':'+r[2]+(r[3]&&r[3]!==r[2]?'-'+r[3]:'');}
    function openXref(){
      var vs=SEL.slice().sort(function(a,b){return a-b;}),b=C.b,c=C.c,bd=openSh('det','串珠 · '+BK[b].n+' '+refLabel(SEL).replace(ab(b),''));
      bd.innerHTML='<p class="bb-load">正在查找……</p>';
      load(files(b).xr).then(function(X){
        var seen={},refs=[];
        vs.forEach(function(v){(X[c+'.'+v]||[]).forEach(function(r){var k=r.join('.');if(!seen[k]){seen[k]=1;refs.push(r);}});});
        if(!refs.length){bd.innerHTML='<p class="bb-tip">这一节没有收录相关经文。</p>';return;}
        bd.innerHTML=refs.map(function(r,i){return '<button type="button" class="bb-xr" data-xr="'+r.slice(0,3).join('.')+'"><em>'+esc(rlabel(r))+'</em><span data-xt="'+i+'" class="bb-tip">……</span></button>';}).join('')+
          '<p class="bb-tip" style="margin-top:12px">按相关程度排列。串珠数据：OpenBible.info（CC BY），由读者投票整理。点一条，打开那一节；看完点上面的“回到”，回到这里。</p>';
        var need={};refs.forEach(function(r){need[r[0]]=1;});
        Object.keys(need).forEach(function(bb){load(files(+bb).cuv).then(function(cu){refs.forEach(function(r,i){if(r[0]!==+bb)return;
          var chv=cu.v[r[1]-1]||[],t=[];for(var v=r[2];v<=(r[3]||r[2]);v++)if(chv[v-1])t.push(chv[v-1]);
          var el=bd.querySelector('[data-xt="'+i+'"]');if(el){var x=t.join('');el.textContent=x.length>90?x.slice(0,88)+'……':x;el.className='';}});},function(){});});
      },function(){bd.innerHTML='<p class="bb-load">下载失败，请检查网络后再试。</p>';});
    }
    sh('det').addEventListener('click',function(e){var x=e.target.closest('[data-xr]');if(!x)return;var p=x.dataset.xr.split('.');jump(+p[0],+p[1],+p[2]);});

    /* ---------- 搜索 ---------- */
    var WORDS=null,ALL=null,KALL=null,lastQ='';
    var HAN=/[一-鿿]/,VAR={'借':'藉','祂':'他','妳':'你','著':'着','於':'于','裏':'里','裡':'里'};
    function norm(s){return s.replace(/[借祂妳著於裏裡]/g,function(c){return VAR[c];});}
    var inp=sh('find').querySelector('input'),res=sh('find').querySelector('.bd'),qt;
    function openFind(){openSh('find');inp.value='';showRes('');setTimeout(function(){inp.focus();},60);
      if(!WORDS)load(IX.files.words).then(function(w){WORDS=w;if(lastQ)showRes(lastQ);});}
    inp.addEventListener('input',function(){clearTimeout(qt);var v=this.value;qt=setTimeout(function(){showRes(v);},120);});
    inp.addEventListener('keydown',function(e){if(e.key==='Enter'){var f=res.querySelector('.bb-rs');if(f)f.click();}});
    function bookScore(q,i){
      var b=BK[i],ql=q.toLowerCase().replace(/\s+/g,'');if(!ql)return 0;
      if(b.n===q||b.ab.indexOf(q)>=0)return 100;
      if(HAN.test(q))return b.n.indexOf(q)===0?90:b.n.indexOf(q)>0?60:0;
      var en=b.en.toLowerCase().replace(/\s+/g,''),code=b.code.toLowerCase();
      if(ql===code||ql===en)return 98;
      if(b.ini.indexOf(ql)===0)return 85+Math.min(ql.length,4);
      if(b.py.indexOf(ql)===0)return 84;
      if(ql.length>=2&&en.indexOf(ql)===0)return 80;
      if(ql.length>=2&&code.indexOf(ql)===0)return 79;
      return 0;
    }
    function books(q){var r=[];for(var i=0;i<66;i++){var s=bookScore(q,i);if(s)r.push([s,i]);}r.sort(function(a,b){return b[0]-a[0]||a[1]-b[1];});return r.map(function(x){return x[1];});}
    function parseRef(q){
      var m=/^\s*((?:[1-3]\s*)?[A-Za-z]+|[一-鿿]+?)\s*(\d+)(?:\s*(?:章|[:：.,，\s])\s*(\d+)?)?\s*节?\s*(?:[-–—~]\s*\d+)?\s*$/.exec(q);
      if(!m)return null;var bs=books(m[1].replace(/\s+/g,''));if(!bs.length)return null;
      var b=bs[0],c=+m[2],v=m[3]?+m[3]:0;if(BK[b].nc===1&&!m[3]&&c>1){v=c;c=1;}
      if(c<1||c>BK[b].nc)return null;return {b:b,c:c,v:v};
    }
    function wordsFor(q){
      if(!WORDS)return [];var r=[],ql=q.toLowerCase(),han=HAN.test(q),nq=norm(q);
      for(var i=0;i<WORDS.length&&r.length<24;i++){var w=WORDS[i];if(han?(w[0].indexOf(nq)>=0&&w[0]!==nq):(w[1].indexOf(ql)===0||ql.length>=3&&w[2].indexOf(ql)===0))r.push(w);}
      r.sort(han?function(a,b){return (b[0].indexOf(nq)===0)-(a[0].indexOf(nq)===0)||b[3]-a[3];}:function(a,b){return (b[1]===ql)-(a[1]===ql)||b[3]-a[3];});
      return r.slice(0,16);
    }
    function recentQ(){return jget('bsrch',[]);}
    function rememberQ(q){q=q.trim();if(!q)return;var r=recentQ().filter(function(x){return x!==q;});r.unshift(q);set('bsrch',JSON.stringify(r.slice(0,8)));}
    function showRes(q){
      lastQ=q;q=q.trim();var h='';
      if(!q){
        var rc=jget('brecent',[]),rq=recentQ(),mk=marks(),ml=Object.keys(mk).filter(function(k){var o=mk[k];return o[0]||o[1]||o[2];}).sort(function(a,b){return mk[b][3]-mk[a][3];});
        if(rc.length>1)h+='<p class="bb-grp">最近读过</p><div class="bb-chips">'+rc.slice(0,10).map(function(x){return '<button type="button" class="bb-chip" data-ref="'+x[0]+'.'+x[1]+'.0">'+esc(BK[x[0]].n)+' '+x[1]+'</button>';}).join('')+'</div>';
        if(rq.length)h+='<p class="bb-grp">最近搜过</p><div class="bb-chips">'+rq.map(function(x){return '<button type="button" class="bb-chip" data-q="'+esc(x)+'">'+esc(x)+'</button>';}).join('')+'</div>';
        if(ml.length){h+='<p class="bb-grp">书签、划线与笔记 · '+ml.length+'</p>';
          ml.slice(0,60).forEach(function(k){var p=k.split('.'),o=mk[k],col=['','#E9C46A','#8FD3A8','#9DBDF2','#F2A7B8'][o[0]]||'var(--rule)';
            h+='<button type="button" class="bb-ml" data-ref="'+k+'" style="border-left-color:'+col+'"><em>'+esc(BK[+p[0]].n)+' '+p[1]+':'+p[2]+(o[2]?' · 书签':'')+'</em>'+(o[1]?esc(o[1]):'<span class="bb-tip">（点开看这一节）</span>')+'</button>';});}
        h+='<p class="bb-tip" style="margin-top:14px">可以搜：书卷（<b>xbl</b>、希伯、heb）· 经文出处（<b>来11:1</b>、希伯来书11章、Heb 11:1）· 人名地名和词语（<b>xbl</b> → 希伯仑、希伯来人）· 字句（<b>信心</b>）· 英文（<b>faith</b>）</p>';
        res.innerHTML=h;return;
      }
      var ref=parseRef(q);
      if(ref)h+='<button type="button" class="bb-rs go" data-ref="'+ref.b+'.'+ref.c+'.'+ref.v+'"><b>'+esc(BK[ref.b].n)+' '+ref.c+(ref.v?':'+ref.v:'')+'</b><small>直接打开</small></button>';
      var bs=books(q),ws=[];
      if(bs.length&&!ref){h+='<p class="bb-grp">书卷</p>';bs.slice(0,6).forEach(function(i){h+='<button type="button" class="bb-rs" data-ref="'+i+'.1.0"><b>'+esc(BK[i].n)+'</b><small>'+esc(ab(i))+' · '+esc(BK[i].en)+' · 共 '+BK[i].nc+' 章</small></button>';});}
      if(!ref){
        ws=wordsFor(q);
        if(ws.length)h+='<p class="bb-grp">人名、地名和词语</p><div class="bb-chips">'+ws.map(function(w){return '<button type="button" class="bb-chip" data-q="'+esc(w[0])+'">'+esc(w[0])+'<i>'+w[3]+'</i></button>';}).join('')+'</div>';
        if(HAN.test(q))h+='<div class="bb-full"><p class="bb-grp">经文</p><p class="bb-tip">正在查找……</p></div>';
        else if(q.length>=3&&/[aeiouy]/i.test(q)&&!bs.length&&!ws.length)h+='<button type="button" class="bb-more" data-kjv="'+esc(q)+'">在 KJV 英文经文里搜“'+esc(q)+'”</button>';
      }
      if(!h)h='<p class="bb-tip">没有找到。可以换个写法，例如书卷的拼音首字母（xbl）、简称（来）或经文里的字词。</p>';
      res.innerHTML=h;
      if(!ref&&HAN.test(q))fullText(q,'cuv');
    }
    function loadAll(kind){var fs=[];for(var b=0;b<66;b++)fs.push(load(files(b)[kind]));return Promise.all(fs);}
    function fullText(q,kind,lim){
      var box=res.querySelector('.bb-full');if(!box)return;lim=lim||120;
      var have=kind==='cuv'?ALL:KALL;
      if(!have){box.querySelector('.bb-tip').textContent='第一次搜索全文，要下载整本'+(kind==='cuv'?'和合本（约 1.2 MB）':' KJV（约 1.4 MB）')+'，以后就存在手机里……';
        loadAll(kind).then(function(a){if(kind==='cuv')ALL=a.map(function(x){return x.v;});else KALL=a;if(kind==='kjv'||lastQ.trim()===q)fullText(q,kind,lim);});return;}
      var nq=kind==='cuv'?norm(q):q.toLowerCase(),hits=[],per={};
      for(var b=0;b<66;b++){var bk=have[b];for(var c=0;c<bk.length;c++){var ch=bk[c];for(var v=0;v<ch.length;v++){var t=ch[v];if(!t)continue;
        if((kind==='cuv'?norm(t):t.toLowerCase()).indexOf(nq)>=0){hits.push([b,c+1,v+1,t]);per[b]=(per[b]||0)+1;}}}}
      var h='<p class="bb-grp">经文 · 共 '+hits.length+' 节</p>';
      if(!hits.length)h+='<p class="bb-tip">经文里没有这个词。</p>';
      var bsum=Object.keys(per).map(Number).sort(function(a,b){return a-b;});
      if(bsum.length>1)h+='<div class="bb-chips" style="margin-bottom:8px">'+bsum.map(function(b){return '<button type="button" class="bb-chip" data-jb="'+b+'">'+esc(ab(b))+'<i>'+per[b]+'</i></button>';}).join('')+'</div>';
      var reS=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),re=null;
      try{re=new RegExp(kind==='cuv'?reS.replace(/./g,function(ch){var k=Object.keys(VAR).filter(function(x){return VAR[x]===ch||x===ch;});return k.length?'['+ch+k.join('')+']':ch;}):reS,'gi');}catch(e){}
      hits.slice(0,lim).forEach(function(x){var s=esc(x[3]);if(re)s=s.replace(re,function(m){return '<mark>'+m+'</mark>';});
        h+='<button type="button" class="bb-hit" data-ref="'+x[0]+'.'+x[1]+'.'+x[2]+'" data-b="'+x[0]+'"><em>'+esc(ab(x[0]))+x[1]+':'+x[2]+'</em>'+s+'</button>';});
      if(hits.length>lim)h+='<button type="button" class="bb-more" data-moreq="'+esc(q)+'" data-kind="'+kind+'" data-lim="'+(lim+300)+'">再显示 300 节（还有 '+(hits.length-lim)+' 节）</button>';
      box.innerHTML=h;
    }
    res.addEventListener('click',function(e){
      var r=e.target.closest('[data-ref]');if(r){rememberQ(inp.value);var p=r.dataset.ref.split('.');jump(+p[0],+p[1],+p[2]);return;}
      var q=e.target.closest('[data-q]');if(q){inp.value=q.dataset.q;showRes(q.dataset.q);return;}
      var k=e.target.closest('[data-kjv]');if(k){rememberQ(k.dataset.kjv);res.innerHTML='<div class="bb-full"><p class="bb-grp">KJV 经文</p><p class="bb-tip">正在查找……</p></div>';fullText(k.dataset.kjv,'kjv');return;}
      var m=e.target.closest('[data-moreq]');if(m){fullText(m.dataset.moreq,m.dataset.kind,+m.dataset.lim);return;}
      var jb=e.target.closest('[data-jb]');if(jb){var el=res.querySelector('.bb-hit[data-b="'+jb.dataset.jb+'"]');if(el)el.scrollIntoView({block:'start'});else toast('这一卷的结果在后面，请点“再显示”');}
    });

    /* ---------- 手机上左右滑动换章 ---------- */
    var tx0=0,ty0=0,tt0=0;
    main.addEventListener('touchstart',function(e){var t=e.touches[0];tx0=t.clientX;ty0=t.clientY;tt0=Date.now();},{passive:true});
    main.addEventListener('touchend',function(e){var t=e.changedTouches[0],dx=t.clientX-tx0,dy=t.clientY-ty0;
      if(Date.now()-tt0<600&&Math.abs(dx)>80&&Math.abs(dy)<45&&!window.getSelection().toString()){var p=dx>0?prev(C.b,C.c):next(C.b,C.c);if(p){dir=dx>0?-1:1;go(p[0],p[1]);}}},{passive:true});

    /* ---------- 别处改了划线（账号同步） ---------- */
    window.addEventListener('q4:bmarks-sync',function(){if(C.b!=null&&visible())repaintMarks();});
    window.addEventListener('q4:bplan',function(){if(C.b!=null&&PLD)planBar();});
    window.addEventListener('pagehide',function(){if(visible())savePos();});

    /* ---------- 开始 ---------- */
    applySet();
    loadIndex(cfg.index).then(function(ix){
      IX=ix;BK=ix.books.map(function(x){return {n:x[0],ab:x[1],en:x[2],code:x[3],ini:x[4],py:x[5],nc:x[6]};});
      var keep=Object.keys(ix.files).map(function(k){return ix.files[k];});keep.push(baseName(cfg.index));setTimeout(function(){prune(keep);},8000);
      var r=readHash();
      if(r){render(r.b,r.c,r.v);return;}
      var p=jget('bpos',null);fromRestore=true;
      if(p)go(p[0],p[1],p[2]>1?p[2]:0,'replace');else go(0,1,0,'replace');
    },function(){main.innerHTML='<p class="bb-load">打开失败，请检查网络后重试。</p>';});
    return {
      show:function(){var r=readHash();if(r&&IX&&(r.b!==C.b||r.c!==C.c||r.v))render(r.b,r.c,r.v);else if(C.b!=null)document.title=BK[C.b].n+' '+C.c+' · 圣经';},
      savePos:savePos
    };
  }
  /* 2026-10-30 用户反映圣经页打开慢：目录文件也存进手机（文件名带哈希，内容不会变）；
     网站打开后空闲时先悄悄下载目录和上次读到的那一卷（warm），点“圣经”时就不用再等两次下载 */
  function warm(index){
    return loadIndex(index).then(function(ix){var p=jget('bpos',null),b=p?p[0]:0,f=ix.files['cuv-'+('0'+b).slice(-2)];return f?load(f):null;}).catch(function(){});
  }
  window.Q4Bible={mount:mount,warm:warm};
})();

