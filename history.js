(function(root){'use strict';
function snapshot(d){return {...d,shop:d.shop?{...d.shop}:undefined,blocks:d.blocks.map(b=>({...b,marks:(b.marks||[]).map(m=>({...m}))}))};}
class ArticleHistory{
 constructor(d,limit=40){this.current=snapshot(d);this.past=[];this.future=[];this.limit=limit;this.key=null;this.time=0;}
 record(d,key=null,now=Date.now()){const coalesce=key&&key===this.key&&now-this.time<800&&!this.future.length;if(!coalesce){this.past.push(this.current);if(this.past.length>this.limit)this.past.shift();}this.current=snapshot(d);this.future=[];this.key=key;this.time=now;}
 undo(){if(!this.past.length)return null;this.future.push(this.current);this.current=this.past.pop();this.key=null;return snapshot(this.current);}
 redo(){if(!this.future.length)return null;this.past.push(this.current);this.current=this.future.pop();this.key=null;return snapshot(this.current);}
 boundary(){this.key=null;}
}
root.ArticleHistory=ArticleHistory;if(typeof module!=='undefined')module.exports=ArticleHistory;
})(typeof window!=='undefined'?window:globalThis);
