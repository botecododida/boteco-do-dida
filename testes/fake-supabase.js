/* Supabase de mentira, no navegador: repassa tudo para o "servidor" de teste (window.__sb). */
window.supabase={createClient:function(){
  var user=null, listeners=[];
  try{ user=JSON.parse(localStorage.getItem("fake-sess")||"null"); }catch(e){}
  function emit(ev){ listeners.forEach(function(f){ f(ev,user?{user:user}:null); }); }
  function net(){ return window.__offline?Promise.resolve({data:null,error:{message:"TypeError: Failed to fetch",code:""}}):null; }
  return {
    auth:{
      onAuthStateChange:function(cb){ listeners.push(cb); setTimeout(function(){ cb("INITIAL_SESSION",user?{user:user}:null); },0); return {data:{subscription:{unsubscribe:function(){}}}}; },
      signInWithPassword:function(c){ return window.__sb("signIn",c).then(function(r){
        if(!r.error){ user=r.user; localStorage.setItem("fake-sess",JSON.stringify(user)); emit("SIGNED_IN"); }
        return {data:{session:r.error?null:{user:user}},error:r.error}; }); },
      signUp:function(c){ return window.__sb("signUp",c).then(function(r){ return {data:{session:null},error:r.error}; }); },
      signOut:function(){ user=null; localStorage.removeItem("fake-sess"); emit("SIGNED_OUT"); return Promise.resolve({error:null}); }
    },
    rpc:function(name,args){ return net()||window.__sb("rpc",{uid:user&&user.id,name:name,args:args||{}}); },
    from:function(){ var q={select:function(){return q;},order:function(){return q;},
      range:function(a,b){ return net()||window.__sb("select",{uid:user&&user.id,from:a,to:b}); }}; return q; },
    channel:function(){ var ch={on:function(e,f,cb){ ch.cb=cb; return ch; },subscribe:function(st){ window.__chan=ch; setTimeout(function(){ st("SUBSCRIBED"); },0); return ch; }}; return ch; },
    removeChannel:function(ch){ if(window.__chan===ch) window.__chan=null; }
  };
}};
window.__sbEvent=function(p){ if(window.__chan&&window.__chan.cb&&!window.__offline) window.__chan.cb(p); };
