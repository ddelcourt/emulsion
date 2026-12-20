const rgb=(r,g,b,a=1)=>[r/255,g/255,b/255,a];
const solid=(c)=>({type:'solid',stops:[[c,0]]});
const lin=(dir,...stops)=>({type:'linear',dir,stops});
const rad=(at,...stops)=>({type:'radial',at,stops});
const T=[0,0,0,0];
export const PRESETS=[
 {name:'Original',f:[],L:[]},
 {name:'1977',f:[['contrast',1.1],['brightness',1.1],['saturate',1.3]],L:[null,{m:'screen',fill:solid(rgb(243,106,188,.3))}]},
 {name:'Aden',f:[['hue-rotate',-20],['contrast',.9],['saturate',.85],['brightness',1.2]],L:[null,{m:'darken',fill:lin('right',[rgb(66,10,14,.2)],[T])}]},
 {name:'Brannan',f:[['sepia',.5],['contrast',1.4]],L:[null,{m:'lighten',fill:solid(rgb(161,44,199,.31))}]},
 {name:'Brooklyn',f:[['contrast',.9],['brightness',1.1]],L:[null,{m:'overlay',fill:rad([.5,.5],[rgb(168,223,193,.4),.7],[rgb(196,183,200)])}]},
 {name:'Clarendon',f:[['contrast',1.2],['saturate',1.35]],L:[{m:'overlay',fill:solid(rgb(127,187,227,.2))},null]},
 {name:'Earlybird',f:[['contrast',.9],['sepia',.2]],L:[null,{m:'overlay',fill:rad([.5,.5],[rgb(208,186,142),.2],[rgb(54,3,9),.85],[rgb(29,2,16),1])}]},
 {name:'Gingham',f:[['brightness',1.05],['hue-rotate',-10]],L:[null,{m:'soft-light',fill:solid(rgb(230,230,250))}]},
 {name:'Hudson',f:[['brightness',1.2],['contrast',.9],['saturate',1.1]],L:[null,{m:'multiply',o:.5,fill:rad([.5,.5],[rgb(166,177,255),.5],[rgb(52,33,52)])}]},
 {name:'Inkwell',f:[['sepia',.3],['contrast',1.1],['brightness',1.1],['grayscale',1]],L:[]},
 {name:'Kelvin',f:[],L:[{m:'color-dodge',fill:solid(rgb(56,44,52))},{m:'overlay',fill:solid(rgb(183,125,33))}]},
 {name:'Lark',f:[['contrast',.9]],L:[{m:'color-dodge',fill:solid(rgb(34,37,63))},{m:'darken',fill:solid(rgb(242,242,242,.8))}]},
 {name:'Lo-Fi',f:[['saturate',1.1],['contrast',1.5]],L:[null,{m:'multiply',fill:rad([.5,.5],[T,.7],[rgb(34,34,34),1.5])}]},
 {name:'Maven',f:[['sepia',.25],['brightness',.95],['contrast',.95],['saturate',1.5]],L:[null,{m:'hue',fill:solid(rgb(3,230,26,.2))}]},
 {name:'Mayfair',f:[['contrast',1.1],['saturate',1.1]],L:[null,{m:'overlay',o:.4,fill:rad([.4,.4],[rgb(255,255,255,.8)],[rgb(255,200,200,.6)],[rgb(17,17,17),.6])}]},
 {name:'Moon',f:[['grayscale',1],['contrast',1.1],['brightness',1.1]],L:[{m:'soft-light',fill:solid(rgb(160,160,160))},{m:'lighten',fill:solid(rgb(56,56,56))}]},
 {name:'Nashville',f:[['sepia',.2],['contrast',1.2],['brightness',1.05],['saturate',1.2]],L:[{m:'darken',fill:solid(rgb(247,176,153,.56))},{m:'lighten',fill:solid(rgb(0,70,150,.4))}]},
 {name:'Perpetua',f:[],L:[null,{m:'soft-light',o:.5,fill:lin('bottom',[rgb(0,91,154)],[rgb(230,193,61)])}]},
 {name:'Reyes',f:[['sepia',.22],['brightness',1.1],['contrast',.85],['saturate',.75]],L:[null,{m:'soft-light',o:.5,fill:solid(rgb(239,205,173))}]},
 {name:'Rise',f:[['brightness',1.05],['sepia',.2],['contrast',.9],['saturate',.9]],L:[{m:'multiply',fill:rad([.5,.5],[rgb(236,205,169,.15),.55],[rgb(50,30,7,.4)])},{m:'overlay',o:.6,fill:rad([.5,.5],[rgb(232,197,152,.8)],[T,.9])}]},
 {name:'Slumber',f:[['saturate',.66],['brightness',1.05]],L:[{m:'lighten',fill:solid(rgb(69,41,12,.4))},{m:'soft-light',fill:solid(rgb(125,105,24,.5))}]},
 {name:'Stinson',f:[['contrast',.75],['saturate',.85],['brightness',1.15]],L:[{m:'soft-light',fill:solid(rgb(240,149,128,.2))},null]},
 {name:'Toaster',f:[['contrast',1.5],['brightness',.9]],L:[null,{m:'screen',fill:rad([.5,.5],[rgb(128,78,15)],[rgb(59,0,59)])}]},
 {name:'Valencia',f:[['contrast',1.08],['brightness',1.08],['sepia',.08]],L:[null,{m:'exclusion',o:.5,fill:solid(rgb(58,3,57))}]},
 {name:'Walden',f:[['brightness',1.1],['hue-rotate',-10],['sepia',.3],['saturate',1.6]],L:[null,{m:'screen',o:.3,fill:solid(rgb(0,68,204))}]},
 /* Willow's ::before uses an invalid background-color gradient in CSSgram, so browsers drop it; only ::after applies. */
 {name:'Willow',f:[['grayscale',.5],['contrast',.95],['brightness',.9]],L:[null,{m:'color',fill:solid(rgb(216,205,203))}]},
 {name:'X-Pro II',f:[['sepia',.3]],L:[null,{m:'color-burn',fill:rad([.5,.5],[rgb(230,231,224),.4],[rgb(43,42,161,.6),1.1])}]},
];
export const MODES={normal:0,multiply:1,screen:2,overlay:3,darken:4,lighten:5,'color-dodge':6,'color-burn':7,'soft-light':8,exclusion:9,hue:10,color:11};
/* ops whose effect is visible on the neutral grey ramp and can be baked into 1-D curves */
export const CURVE_OPS=new Set(['brightness','contrast','sepia','grayscale']);

/* CSS filter functions as 3x3 matrix + offset (Filter Effects spec, sRGB) */
export function filterOp([fn,a]){
  const I=[1,0,0,0,1,0,0,0,1],Z=[0,0,0];
  if(fn==='brightness')return{m:[a,0,0,0,a,0,0,0,a],o:Z};
  if(fn==='contrast')return{m:[a,0,0,0,a,0,0,0,a],o:[.5-.5*a,.5-.5*a,.5-.5*a]};
  if(fn==='saturate')return{m:[.213+.787*a,.715-.715*a,.072-.072*a,.213-.213*a,.715+.285*a,.072-.072*a,.213-.213*a,.715-.715*a,.072+.928*a],o:Z};
  if(fn==='grayscale'){const s=1-Math.min(a,1);return{m:[.2126+.7874*s,.7152-.7152*s,.0722-.0722*s,.2126-.2126*s,.7152+.2848*s,.0722-.0722*s,.2126-.2126*s,.7152-.7152*s,.0722+.9278*s],o:Z}}
  if(fn==='sepia'){const s=1-Math.min(a,1);return{m:[.393+.607*s,.769-.769*s,.189-.189*s,.349-.349*s,.686+.314*s,.168-.168*s,.272-.272*s,.534-.534*s,.131+.869*s],o:Z}}
  if(fn==='hue-rotate'){const r=a*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return{m:[.213+c*.787-s*.213,.715-c*.715-s*.715,.072-c*.072+s*.928,.213-c*.213+s*.143,.715+c*.285+s*.140,.072-c*.072-s*.283,.213-c*.213-s*.787,.715-c*.715+s*.715,.072+c*.928+s*.072],o:Z}}
  return{m:I,o:Z};
}
/* CSS gradient stop fix-up: missing positions, monotonic, premultiplied colours */
export function stopsOf(fill){
  const s=fill.stops.map(([c,p])=>({c,p:p==null?null:p}));
  if(s[0].p==null)s[0].p=0;
  if(s.length>1&&s[s.length-1].p==null)s[s.length-1].p=1;
  for(let i=1;i<s.length;i++){if(s[i].p!=null&&s[i].p<s[i-1].p)s[i].p=s[i-1].p}
  for(let i=1;i<s.length-1;i++){if(s[i].p==null){let j=i;while(s[j].p==null)j++;const a=s[i-1].p,b=s[j].p,n=j-i+1;for(let k=i;k<j;k++)s[k].p=a+(b-a)*(k-i+1)/n}}
  return s.map(({c,p})=>({c:[c[0]*c[3],c[1]*c[3],c[2]*c[3],c[3]],p}));
}
