/* Mahavir Packaging workflow demo — shared constants, costing formula and demo data (no DOM) */
var ROLES={admin:'Admin / Owner',sales:'Sales',stores:'Roll preparation',print:'Printing',conv:'Cutting',pack:'Packaging',dispatch:'Dispatch',customer:'Customer portal'};
var USERS=[
 {id:'o1',name:'Owner 1',role:'admin'},{id:'o2',name:'Owner 2',role:'admin'},{id:'o3',name:'Owner 3',role:'admin'},{id:'o4',name:'Owner 4',role:'admin'},
 {id:'s1',name:'Ravi',role:'sales'},{id:'s2',name:'Imran',role:'sales'},{id:'s3',name:'Suresh',role:'sales'},{id:'s4',name:'Pooja',role:'sales'},{id:'s5',name:'Farhan',role:'sales'},
 {id:'st',name:'Kishore',role:'stores'},{id:'pr',name:'Dinesh',role:'print'},{id:'cv',name:'Salim',role:'conv'},{id:'pk',name:'Meena',role:'pack'},{id:'dp',name:'Arjun',role:'dispatch'},
 {id:'c1',name:'ALVI Textorium',role:'customer',cust:'C001'},{id:'c2',name:'Ganwal Sons',role:'customer',cust:'C002'},{id:'c3',name:'A Gohil Cotton Hub',role:'customer',cust:'C003'}
];
var DESIGNS=['D-cut','Loop handle','W-cut','U-cut','Flat / sheet','Roll'];
var STAGES={roll:{n:'Roll preparation',r:'stores'},print:{n:'Printing',r:'print'},cut:{n:'Cutting',r:'conv'},pack:{n:'Packaging',r:'pack'},disp:{n:'Dispatch',r:'dispatch'},done:{n:'Dispatched',r:'admin'},closed:{n:'Closed',r:'admin'}};
var ORDER=['roll','print','cut','pack','disp','done','closed'];
/* job card stages once the customer confirms: printed bags 5 stages, plain bags 4 */
var NORM={mat:'roll',pur:'roll',pqc:'cut',conv:'cut',fqc:'pack',deliv:'done',bill:'done'};
function normJob(j){if(j&&NORM[j.stage]){j=Object.assign({},j);j.stage=NORM[j.stage]}return j}
var PRINT_M=['Flexo P1 · 2-colour','Flexo P2 · 4-colour'];
var BAG_M=['BM1 · D-cut punching','BM2 · D-cut punching','BM3 · Loop handle','BM4 · Side seal / flat'];
var COURIERS=['DTDC','Delhivery','Blue Dart','Professional Couriers','Shree Maruti Courier','Own vehicle','Transporter (LR)'];
var SUPPLIERS=['Nylon Unicon','Supplier B (sample)','Supplier C (sample)'];
var CATALOGUE=[
 {id:'p1',name:'HM Milky Plain D-cut',mat:'hm-milky',design:'D-cut',gauge:120,sizes:['10x15','12x18','14x20','16x22','17x23','20x26'],pf:0},
 {id:'p2',name:'HM Milky Design D-cut',mat:'hm-milky',design:'D-cut',gauge:120,sizes:['6x9','7x10','8x12','9x13','10x15','12x18','14x20'],pf:1,pb:1,std:1},
 {id:'p3',name:'HM Plain Colour D-cut',mat:'hm-colour',design:'D-cut',gauge:120,sizes:['10x15','12x18','14x20'],pf:0},
 {id:'p4',name:'HM Natural Classic D-cut',mat:'hm-natural',design:'D-cut',gauge:120,sizes:['13x19'],pf:0},
 {id:'p5',name:'LD White D-cut 300G',mat:'ld-milky',design:'D-cut',gauge:300,sizes:['10x15','12x18','14x20'],pf:0},
 {id:'p6',name:'HDPE D-cut bag',mat:'hdpe',design:'D-cut',gauge:100,sizes:['10x14','12x18','15x21'],pf:0},
 {id:'p7',name:'HDPE U-cut bag',mat:'hdpe',design:'U-cut',gauge:100,sizes:['13x16','16x20','20x26'],pf:0},
 {id:'p8',name:'Non-woven D-cut bag',mat:'nw',design:'D-cut',gauge:60,sizes:['8x10','9x12','10x14','12x16','12x18','14x19','16x21'],pf:0},
 {id:'p9',name:'Non-woven U-cut bag',mat:'nw',design:'U-cut',gauge:60,sizes:['11x14','13x16','16x20'],pf:0},
 {id:'p10',name:'HM Liner',mat:'hm-natural',design:'Flat / sheet',gauge:100,sizes:['18x24','20x30','24x36','30x50'],pf:0},
 {id:'p11',name:'Garbage bag',mat:'hm-natural',design:'Flat / sheet',gauge:120,sizes:['19x21','25x30','29x39','30x50'],pf:0},
 {id:'p12',name:'Garment bag',mat:'ld-natural',design:'Flat / sheet',gauge:150,sizes:['10x14','12x16','14x18'],pf:0}
];
function p2(n){return String(n).padStart(2,'0')}
function dstr(d){return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())}
function addDays(s,n){var a=s.split('-');var d=new Date(+a[0],+a[1]-1,+a[2]+n);return dstr(d)}
function r2(x){return Math.round(x*100)/100}

function defaultSettings(){return {id:'main',layers:2,wastage:6,printKg:9,inkG:12,inkRate:420,cyl:1800,
 cut:{'D-cut':3,'Loop handle':0,'W-cut':4,'U-cut':4,'Flat / sheet':0,'Roll':0},
 conv:{'D-cut':16,'Loop handle':22,'W-cut':14,'U-cut':14,'Flat / sheet':10,'Roll':5},
 loop:120,pack:3,freight:4,margin:15,minMargin:8,gst:18,updatedBy:'Owner 1'}}

/* Quotation formula. q = spec, st = settings, m = raw material (with today's rate) */
function calc(q,st,m){
 var wt=(+q.w||0)+(+q.g1||0)+(+q.g2||0),l=+q.l||0,th=+q.gauge||0,qty=+q.qty||0;
 var theo=m.unit==='gsm'? wt*l*0.00064516*st.layers*th : wt*l*6.4516*st.layers*th*0.254e-4*m.density;
 theo*=1-((st.cut[q.design]||0)/100);
 var bagG=(+q.sampleG>0)?+q.sampleG:theo;
 var colours=(+q.pf||0)+(+q.pb||0);
 var c={theoG:theo,bagG:bagG,colours:colours,rate:m.rate};
 c.netKg=qty*bagG/1000; c.issueKg=c.netKg*(1+st.wastage/100);
 c.mat=c.issueKg*m.rate;
 c.print=colours*st.printKg*c.netKg;
 c.ink=c.netKg*colours*st.inkG/1000*st.inkRate;
 c.cyl=(q.newCyl&&colours)?colours*st.cyl:0;
 c.conv=(st.conv[q.design]||0)*c.netKg;
 c.handle=q.design==='Loop handle'?qty/1000*st.loop:0;
 c.pack=st.pack*c.netKg; c.freight=st.freight*c.netKg;
 c.cost=c.mat+c.print+c.ink+c.cyl+c.conv+c.handle+c.pack+c.freight;
 c.price=(+q.rateKg>0)?+q.rateKg*c.netKg:c.cost*(1+st.margin/100);
 c.margin=c.price?(c.price-c.cost)/c.price*100:0;
 c.rateKg=c.netKg?c.price/c.netKg:0; c.perPc=qty?c.price/qty:0;
 c.gst=c.price*st.gst/100; c.total=c.price+c.gst; c.low=c.margin<st.minMargin;
 for(var k in c) if(typeof c[k]==='number') c[k]=Math.round(c[k]*1000)/1000;
 return c;
}

function stagesFor(j){return ['roll','print','cut','pack','disp'].filter(function(s){return s!=='print'||j.colours>0})}
function stageIdx(j){var st=stagesFor(j);if(j.stage==='done'||j.stage==='closed')return st.length;return st.indexOf(j.stage)}

/* Material reconciliation + actual cost for a job */
function actual(j,st){
 var a={},iss=j.issues||[],p=j.printing||{},pq=j.pqc||{},cv=j.conv||{},fq=j.fqc||{};
 a.issued=0;var val=0;iss.forEach(function(i){a.issued+=+i.kg;val+=i.kg*i.rate});
 a.avgRate=a.issued?val/a.issued:0;
 a.returned=(+p.returnedKg||0)+(j.colours?0:(+cv.leftoverKg||0));
 a.consumed=a.issued-a.returned;
 a.bagG=+cv.avgG||j.bagG;
 a.printWaste=(+p.setupW||0)+(+p.runW||0)+(+p.rejW||0)+(+pq.rejKg||0);
 a.printVar=p.inputKg!=null&&p.done?(+p.inputKg)-((+p.acceptedKg)+(+p.setupW)+(+p.runW)+(+p.rejW)+(+p.returnedKg)):0;
 a.goodPcs=(+cv.pcs||0)-(+fq.rejPcs||0);
 a.defKg=(+cv.defPcs||0)*a.bagG/1000; a.fqcKg=(+fq.rejPcs||0)*a.bagG/1000;
 a.convWaste=cv.done?a.defKg+(+cv.trimKg||0)+(+cv.otherKg||0)+a.fqcKg:0;
 a.leftover=j.colours?(+cv.leftoverKg||0):0;
 a.convVar=cv.done?(+cv.inputKg)-((+cv.pcs)*a.bagG/1000+a.defKg+(+cv.trimKg)+(+cv.otherKg)+(+cv.leftoverKg)):0;
 a.waste=a.printWaste+a.convWaste;
 a.wastePct=a.consumed>0&&cv.done?a.waste/a.consumed*100:null;
 a.dispatched=(j.dispatches||[]).reduce(function(s,d){return s+(+d.pcs)},0);
 a.matCost=a.consumed*a.avgRate;
 a.ink=(+p.inkKg||0)*st.inkRate;
 a.print=j.colours*st.printKg*(+p.acceptedKg||0)+(j.est?j.est.cyl:0);
 a.conv=(st.conv[j.design]||0)*(+cv.inputKg||0)+(j.design==='Loop handle'?(+cv.pcs||0)/1000*st.loop:0);
 a.pack=j.pack?st.pack*a.goodPcs*a.bagG/1000:0;
 a.freight=(j.dispatches||[]).reduce(function(s,d){return s+(+d.charges||0)},0);
 a.cost=a.matCost+a.ink+a.print+a.conv+a.pack+a.freight;
 a.billPcs=(j.stage==='done'||j.stage==='closed')?Math.min(a.dispatched,j.qty):Math.min(a.goodPcs||a.dispatched,j.qty);
 a.revenue=a.billPcs*(j.est?j.est.perPc:0);
 a.costed=!!cv.done;
 a.margin=a.costed&&a.revenue?(a.revenue-a.cost)/a.revenue*100:null;
 return a;
}

/* ---------- Illustrative demo data ---------- */
function buildSeed(T,now){
 var DAY=864e5,S={settings:{},materials:{},customers:{},rolls:{},quotes:{},jobs:{},notifs:{}};
 var st=defaultSettings();S.settings.main=st;
 var ym=T.slice(2,4)+T.slice(5,7);
 function at(d,h){var a=addDays(T,d).split('-');return new Date(+a[0],+a[1]-1,+a[2],h||10,(h*7)%60).getTime()}
 [['hm-milky','HM Milky White','HM',.95,'gauge',128,150],['hm-natural','HM Natural','HM',.95,'gauge',121,150],['hm-colour','HM Colour','HM',.95,'gauge',132,80],
  ['ld-milky','LD Milky White','LD',.92,'gauge',136,100],['ld-natural','LD Natural','LD',.92,'gauge',130,100],['hdpe','HDPE Natural','HDPE',.95,'gauge',118,120],
  ['pp','PP Clear','PP',.90,'gauge',142,60],['nw','Non-woven (GSM)','Non-woven',1,'gsm',158,60]].forEach(function(r,i){
  var h=[];for(var d=-9;d<=0;d++)h.push({d:addDays(T,d),rate:r[5]+Math.round(Math.sin(i+d)*3)-(d===0?0:1),by:'Owner '+(1+((d+9)%4))});
  h[h.length-1].rate=r[5];
  S.materials[r[0]]={id:r[0],name:r[1],type:r[2],density:r[3],unit:r[4],rate:r[5],reorder:r[6],history:h};
 });
 [['C001','ALVI Textorium','Proprietor (sample)','+91 90000 00001','Retail',"Masjid Office"],
  ['C002','Ganwal Sons','Proprietor (sample)','+91 90000 00002','Wholesale',"Masjid Office"],
  ['C003','A Gohil Cotton Hub','Proprietor (sample)','+91 90000 00003','Retail',"Masjid Office"],
  ['C004','Shree Balaji Kirana (sample)','Store manager','+91 90000 00004','Kirana',"Main Bazaar godown"],
  ['C005','Royal Garments House (sample)','Purchase head','+91 90000 00005','Garments',"Industrial Area, Unit 4"]].forEach(function(r){
  S.customers[r[0]]={id:r[0],name:r[1],contact:r[2],phone:r[3],email:'',gst:'',category:r[4],billing:r[5],delivery:r[5],terms:'15 days'};
 });
 var rn=1000;
 function roll(mat,kg,sup,dOff,rate,extra){var id='R-'+(++rn);S.rolls[id]=Object.assign({id:id,materialId:mat,supplier:sup,grade:'Virgin',width:'',gauge:'',colour:'',kg:kg,bal:kg,batch:'B'+(4400+rn),date:addDays(T,dOff),rate:rate,loc:'Rack '+String.fromCharCode(65+rn%5),status:'Available'},extra||{});return id}
 var R={};
 R.hmm1=roll('hm-milky',120,'Nylon Unicon',-8,126,{width:'24 in',gauge:'200'});R.hmm2=roll('hm-milky',12,'Nylon Unicon',-15,124,{width:'26 in',gauge:'200'});
 R.ldm=roll('ld-milky',45,'Nylon Unicon',-20,134,{width:'40 in',gauge:'350'});R.hmn=roll('hm-natural',210,'Supplier B (sample)',-6,120);
 R.hdpe=roll('hdpe',160,'Supplier C (sample)',-10,117);R.nw=roll('nw',95,'Supplier B (sample)',-12,156,{gauge:'60 GSM'});
 R.hmc=roll('hm-colour',140,'Supplier B (sample)',-18,131);R.ldn=roll('ld-natural',60,'Supplier C (sample)',-11,129);R.pp=roll('pp',75,'Nylon Unicon',-25,140);
 R.old1=roll('hm-milky',95,'Nylon Unicon',-34,123);R.old2=roll('hm-natural',300,'Supplier B (sample)',-22,118);R.old3=roll('ld-natural',150,'Supplier C (sample)',-16,127);R.old4=roll('hdpe',140,'Supplier C (sample)',-12,115);
 var qn=0,jn=0,nn=0;
 function note(ts,to,jid,text,by,extra){var id='N-'+(++nn);S.notifs[id]=Object.assign({id:id,ts:ts,to:to,jobId:jid,text:text,by:by},extra||{})}
 function quote(sp,dOff,status,by){
  var id='QT-'+ym+'-'+p2(++qn).padStart(3,'0');var m=S.materials[sp.materialId];
  var q=Object.assign({id:id,date:addDays(T,dOff),ts:at(dOff,11),salesBy:by,source:'Field visit',status:status,history:[{ts:at(dOff,11),by:by,text:'Quotation generated'}]},sp);
  q.calc=calc(q,st,m);q.colours=q.calc.colours;S.quotes[id]=q;return q;
 }
 function job(q,dOff){
  var id='JC-'+ym+'-'+p2(++jn).padStart(3,'0');var t=at(dOff,12);
  var j={id:id,orderId:'MP-'+ym+'-'+p2(jn).padStart(3,'0'),quoteId:q.id,customerId:q.customerId,product:q.product,materialId:q.materialId,design:q.design,w:q.w,g1:q.g1,g2:q.g2,l:q.l,gauge:q.gauge,pf:q.pf,pb:q.pb,printColour:q.printColour,colours:q.calc.colours,qty:q.qty,bagG:q.calc.bagG,delivery:q.delivery,packing:q.packing||'',notes:q.notes||'',salesBy:q.salesBy,est:q.calc,priority:q.priority||'Normal',createdAt:t,stage:'mat',started:false,issues:[],dispatches:[],timeline:[{ts:t,by:q.salesBy,text:'Job card created from '+q.id}]};
  q.status='Converted';q.jobId=id;q.history.push({ts:t,by:q.salesBy,text:'Customer confirmed · job card '+id});
  S.jobs[id]=j;note(t,'stores',id,'New job card '+id+' — prepare roll for '+q.qty+' pcs '+q.product,q.salesBy);
  return j;
 }
 function tl(j,ts,by,text){j.timeline.push({ts:ts,by:by,text:text})}
 function issue(j,rid,kg,ts){var r=S.rolls[rid];kg=Math.min(kg,r.bal);r.bal=r2(r.bal-kg);r.status=r.bal<0.5?'Consumed':'Available';j.issues.push({rollId:rid,kg:r2(kg),rate:r.rate,ts:ts,by:'Kishore'});tl(j,ts,'Kishore','Issued '+r2(kg)+' kg from '+rid)}
 /* run a job through stages with waste ratios */
 function run(j,upto,o,d0){
  var order=['mat','pur','print','pqc','conv','fqc','pack','disp','deliv','bill','closed'].filter(function(s){return s==='pur'?!!j.purchase:(s==='print'||s==='pqc')?j.colours>0:true}),t=at(d0,9),step=0;function T2(){step++;return t+step*5.5*3600e3}
  var reach=function(s){return order.indexOf(s)<=order.indexOf(upto)&&upto!==s};
  var issueKg=r2(j.est.issueKg*(o.extra||1.03));if(o.exact){S.rolls[o.roll].kg=issueKg;S.rolls[o.roll].bal=issueKg}issue(j,o.roll,issueKg,T2());
  if(o.purchase){j.purchase=o.purchase}
  if(!reach('mat')){j.stage='mat';return}
  var input=j.issues.reduce(function(s,i){return s+i.kg},0),conIn=input;
  if(j.colours){
   j.stage='print';
   if(!reach('print')){j.started=!!o.startedHere;if(o.startedHere){j.printing={machine:o.pm,operator:'Dinesh',start:T2()};tl(j,j.printing.start,'Dinesh','Printing started on '+o.pm)}return}
   var setup=1.2*j.colours,run_=input*(o.pr||0.025),rej=input*0.008,ret=o.ret||0,acc=r2(input-setup-run_-rej-ret);
   var ps=T2();j.printing={machine:o.pm,operator:'Dinesh',inputKg:r2(input),inkKg:r2(j.est.netKg*j.colours*0.011),setupW:r2(setup),runW:r2(run_),rejW:r2(rej),acceptedKg:acc,returnedKg:ret,start:ps,end:T2(),done:true,note:''};
   if(ret){var r=S.rolls[j.issues[0].rollId];r.bal=r2(r.bal+ret);r.status='Available'}
   tl(j,ps,'Dinesh','Printing started on '+o.pm);tl(j,j.printing.end,'Dinesh','Printing completed · accepted '+acc+' kg');
   j.stage='pqc';if(!reach('pqc')){return}
   j.pqc={result:'Approved',checks:{Colour:1,Alignment:1,Clarity:1,Registration:1},rejKg:0,by:'Meena',ts:T2()};tl(j,j.pqc.ts,'Meena','Printing QC approved');
   conIn=acc;
  }
  j.stage='conv';
  if(!reach('conv')){if(o.startedHere){j.started=true;j.conv={machine:o.bm,operator:'Salim',start:T2()};tl(j,j.conv.start,'Salim','Bag making started on '+o.bm)}return}
  var bagG=j.bagG*(o.wf||1.01),trim=conIn*(o.trim||0.04),other=conIn*0.005,left=conIn*(o.left||0.01);
  var pcs=Math.floor((conIn-trim-other-left)*1000/bagG*0.994),def=Math.round(pcs*0.006);
  var cs=T2();j.conv={machine:o.bm,operator:'Salim',inputKg:r2(conIn),avgG:r2(bagG),pcs:pcs-def,defPcs:def,trimKg:r2(trim),otherKg:r2(other),leftoverKg:r2(left),start:cs,end:T2(),done:true,note:''};
  var cv=j.conv;cv.otherKg=r2(cv.inputKg-((cv.pcs)*cv.avgG/1000+cv.defPcs*cv.avgG/1000+cv.trimKg+cv.leftoverKg));
  if(!j.colours&&left){var r1=S.rolls[j.issues[0].rollId];r1.bal=r2(r1.bal+left);r1.status='Available'}
  tl(j,cs,'Salim','Bag making started on '+o.bm);tl(j,cv.end,'Salim','Bag making completed · '+cv.pcs+' pcs');
  j.stage='fqc';if(!reach('fqc'))return;
  var rp=Math.round(cv.pcs*(o.fr||0.003));j.fqc={result:'Approved',checks:{Dimensions:1,Gauge:1,Sealing:1,Handle:1,Printing:1,Quantity:1,Packaging:1},rejPcs:rp,reason:rp?'Weak seal on few pieces':'',by:'Meena',ts:T2()};tl(j,j.fqc.ts,'Meena','Final QC approved'+(rp?' · '+rp+' pcs rejected':''));
  j.stage='pack';var good=cv.pcs-rp;
  j.pack={packedPcs:good,bundles:Math.ceil(good/500),cartons:Math.ceil(good/2000),date:addDays(T,d0+2),by:'Arjun',ts:T2()};tl(j,j.pack.ts,'Arjun','Packed '+good+' pcs in '+j.pack.bundles+' bundles');
  j.stage='disp';if(!reach('disp')&&!o.partial)return;
  var dp=o.partial||good;var dt=T2();
  j.dispatches.push({id:'D1',date:dstr(new Date(dt)),courier:o.courier||'Transporter (LR)',awb:o.awb||'LR-55'+jn+'21',pcs:dp,charges:o.freight||Math.round(dp*j.bagG/1000*4),ts:dt,by:'Arjun',delivered:!o.partial});
  tl(j,dt,'Arjun','Dispatched '+dp+' pcs via '+(o.courier||'Transporter (LR)'));
  note(dt,'customer',j.id,'Your order '+j.orderId+': '+dp+' pcs dispatched via '+(o.courier||'Transporter (LR)')+', tracking '+(o.awb||'LR-55'+jn+'21')+'.','Arjun',{cust:j.customerId});
  if(o.partial)return;
  j.stage='deliv';if(!reach('deliv'))return;
  tl(j,T2(),'Arjun','Delivery confirmed (POD received)');
  j.stage='bill';if(!reach('bill'))return;
  var ct=T2();j.closed={invoice:'INV-'+ym+'-0'+(40+jn),ts:ct,by:'Owner 1'};tl(j,ct,'Owner 1','Invoice '+j.closed.invoice+' raised · order closed');
  j.stage='closed';
 }
 /* historical / in-flight jobs (illustrative) */
 var q6=quote({customerId:'C002',product:'HM Milky White D-cut, 1+1 printed',materialId:'hm-milky',design:'D-cut',w:12,g1:0,g2:0,l:18,gauge:200,pf:1,pb:1,printColour:'Blue',newCyl:true,qty:5000,delivery:addDays(T,-26)},-34,'Sent','Ravi');
 run(job(q6,-33),'closed',{roll:R.old1,exact:1,pm:PRINT_M[0],bm:BAG_M[1],trim:0.068,pr:0.03,courier:'Transporter (LR)'},-32);
 var q4=quote({customerId:'C004',product:'HM Natural plain D-cut',materialId:'hm-natural',design:'D-cut',w:10,g1:0,g2:0,l:15,gauge:120,pf:0,pb:0,qty:20000,rateKg:168,delivery:addDays(T,-12)},-20,'Sent','Imran');
 run(job(q4,-19),'closed',{roll:R.old2,exact:1,bm:BAG_M[0],trim:0.038,courier:'Own vehicle',awb:'Own vehicle · MH-04 AB 1123'},-18);
 var q5=quote({customerId:'C005',product:'LD Natural garment bag, 1 colour',materialId:'ld-natural',design:'Flat / sheet',w:12,g1:0,g2:0,l:16,gauge:150,pf:1,pb:0,printColour:'Black',newCyl:true,qty:8000,rateKg:232,delivery:addDays(T,-6)},-14,'Sent','Pooja');
 run(job(q5,-13),'closed',{roll:R.old3,exact:1,pm:PRINT_M[1],bm:BAG_M[3],trim:0.022,pr:0.02,courier:'DTDC',awb:'DT8812045531'},-12);
 var q7=quote({customerId:'C005',product:'HDPE U-cut plain',materialId:'hdpe',design:'U-cut',w:16,g1:0,g2:0,l:20,gauge:80,pf:0,pb:0,qty:10000,delivery:addDays(T,-1)},-10,'Sent','Pooja');
 run(job(q7,-9),'disp',{roll:R.old4,exact:1,bm:BAG_M[1],trim:0.061,partial:6000,courier:'Delhivery',awb:'DLV7781200934'},-8);
 var q8=quote({customerId:'C004',product:'HDPE D-cut, 1 colour',materialId:'hdpe',design:'D-cut',w:12,g1:0,g2:0,l:18,gauge:80,pf:1,pb:0,printColour:'Green',newCyl:false,qty:4000,delivery:addDays(T,-1)},-8,'Sent','Imran');
 run(job(q8,-7),'fqc',{roll:R.hdpe,pm:PRINT_M[0],bm:BAG_M[0],trim:0.041},-6);
 var q9=quote({customerId:'C003',product:'Non-woven D-cut, 1 colour',materialId:'nw',design:'D-cut',w:12,g1:0,g2:0,l:16,gauge:60,pf:1,pb:0,printColour:'Maroon',newCyl:true,qty:3000,delivery:addDays(T,4)},-4,'Sent','Suresh');
 run(job(q9,-3),'pqc',{roll:R.nw,pm:PRINT_M[1],bm:BAG_M[0]},-3);
 /* the three orders from the brief */
 var q1=quote({customerId:'C001',product:'LD Milky White loop-handle bag',materialId:'ld-milky',design:'Loop handle',w:14,g1:3,g2:3,l:18,gauge:350,pf:1,pb:1,printColour:'As per sample sent from Mumbai',newCyl:true,qty:3000,delivery:addDays(T,6),packing:'Bundles of 100',notes:'Material to come from Nylon Unicon. Dispatch: Masjid Office.'},-2,'Sent','Ravi');
 var j1=job(q1,-2);
 issue(j1,R.ldm,45,at(-1,10));j1.purchase={reqKg:r2(j1.est.issueKg-45),supplier:'Nylon Unicon',ts:at(-1,10),by:'Kishore',status:'PO sent'};j1.stage='pur';
 tl(j1,at(-1,10),'Kishore','Shortage of '+j1.purchase.reqKg+' kg LD Milky — purchase requisition raised to Nylon Unicon');
 note(at(-1,10),'stores',j1.id,'Purchase requisition: '+j1.purchase.reqKg+' kg LD Milky White from Nylon Unicon for '+j1.id,'Kishore');
 var q2=quote({customerId:'C002',product:'HM Milky White D-cut, 1+1 same colour',materialId:'hm-milky',design:'D-cut',w:12,g1:0,g2:0,l:18,gauge:200,pf:1,pb:1,printColour:'Same colour both sides',newCyl:false,qty:6000,delivery:addDays(T,3),notes:'Material available in stock. Dispatch: Masjid Office.'},-4,'Sent','Imran');
 var j2=job(q2,-4);run(j2,'print',{roll:R.hmm1,pm:PRINT_M[0],startedHere:true},-3);
 note(at(-3,15),'print',j2.id,'Material issued for '+j2.id+' — ready for printing','Kishore');
 quote({customerId:'C003',product:'HM Milky White D-cut, 1+1 maroon both sides',materialId:'hm-milky',design:'D-cut',w:12,g1:0,g2:0,l:18,gauge:200,pf:1,pb:1,printColour:'Maroon, both sides',newCyl:true,qty:5000,delivery:addDays(T,7),notes:'Material from Nylon Unicon. Dispatch: Masjid Office.'},0,'Sent','Suresh');
 note(at(-3,16),'conv',S.quotes[q9.id].jobId,'Printing done (QC passed) for '+S.quotes[q9.id].jobId+' — ready for cutting','Dinesh');
 note(at(-1,17),'pack',S.quotes[q8.id].jobId,'Cutting done — bags ready for packaging: '+S.quotes[q8.id].jobId,'Salim');
 for(var k in S.jobs){S.jobs[k]=normJob(S.jobs[k]);S.jobs[k].timeline.forEach(function(e){e.text=e.text.replace('Printing QC approved','Printing QC passed').replace('Bag making','Cutting').replace('Final QC approved','Final QC passed at packaging')})}
 return S;
}
if(typeof module!=='undefined')module.exports={buildSeed:buildSeed,calc:calc,actual:actual,defaultSettings:defaultSettings};
