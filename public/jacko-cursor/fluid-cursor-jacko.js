/*
 * Jacko — fluid character experiment.
 * Original browser renderer: projected spatial joints, blended signed-distance
 * silhouettes and continuously integrated pose dynamics. No borrowed artwork,
 * sprites, shader code, rigs or animation data from another cursor product.
 */
(() => {
  "use strict";
  if (window.__fluidJacko) return;
  const eligible = matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)");
  if (!eligible.matches || !document.body) return;
  window.__fluidJacko = true;
  const W=184,H=168,MAX=40,UNIT=51,GROUND=44;
  // Optional coat only. Geometry, face details and interaction code match black9.
  const APPEARANCE={fur:[.43,.435,.45],mark:[.97,.97,.96],eye:[.99,.77,.26],pattern:1};
  const root=document.createElement("div"); root.id="fluid-jacko";root.setAttribute("aria-hidden","true");
  const canvas=document.createElement("canvas"); canvas.id="fluid-jacko-skin";canvas.width=W;canvas.height=H;
  const dot=document.createElement("div");dot.id="fluid-jacko-point";
  const expression=document.createElement("div");expression.id="fluid-jacko-expression";root.append(canvas,dot,expression);
  const toggle=document.createElement("button");toggle.id="fluid-jacko-toggle";toggle.type="button";
  toggle.innerHTML='<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 8V3l4 3h6l4-3v5c0 5-3 8-7 8S3 13 3 8Z"/><path d="M7 10h.1m5.9 0h.1m-4 3h2" stroke-linecap="round"/></svg><span>Cat</span>';
  const style=document.createElement("style");
  style.textContent=`
    #fluid-jacko{position:fixed;inset:0;pointer-events:none;z-index:2147483000;visibility:hidden}
    #fluid-jacko[data-visible="true"]{visibility:visible}
    #fluid-jacko-skin{position:fixed;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;will-change:transform}
    #fluid-jacko-point{position:fixed;left:0;top:0;width:8px;height:8px;box-sizing:border-box;border:1.5px solid #fff;border-radius:50%;background:#111;box-shadow:0 0 0 .75px #111;pointer-events:none;transform-origin:center;transition:scale .12s ease-out}
    #fluid-jacko-point[data-link="true"]{box-shadow:0 0 0 .75px #111,0 0 0 3.5px #8883}
    #fluid-jacko-point[data-down="true"]{scale:.83}
    #fluid-jacko-expression{position:fixed;left:0;top:0;pointer-events:none;transform-origin:0 0;font:700 15px/1 system-ui,sans-serif;color:#eac153;text-shadow:0 1px 2px #21182470;visibility:hidden}
    #fluid-jacko-expression[data-effect="sleep"]{visibility:visible;font:italic 700 14px/1 Georgia,serif;color:#817c90}
    #fluid-jacko:not([data-visible="true"]) #fluid-jacko-expression{visibility:hidden}
    #fluid-jacko-expression[data-effect="sleep"] span{position:absolute;left:0;top:0;opacity:0;animation:fluid-z 2.7s linear infinite;text-shadow:0 1px 2px #21182455}
    #fluid-jacko-expression[data-effect="sleep"] span:nth-child(2){animation-delay:.9s}
    #fluid-jacko-expression[data-effect="sleep"] span:nth-child(3){animation-delay:1.8s}
    #fluid-jacko-expression[data-effect="dizzy"]{visibility:visible;color:#efc243;animation:fluid-star .9s ease-in-out infinite}
    #fluid-jacko-expression[data-effect="purr"]{visibility:visible;color:#d49baa;animation:fluid-star .8s ease-in-out infinite}
    @keyframes fluid-z{0%{opacity:0;transform:translate(0,0) scale(.55) rotate(-9deg)}15%{opacity:.9}46%{opacity:1;transform:translate(9px,-17px) scale(.85) rotate(4deg)}80%{opacity:.6}100%{opacity:0;transform:translate(24px,-37px) scale(1.22) rotate(-4deg)}}
    @keyframes fluid-star{0%,100%{opacity:.55}50%{opacity:1}}
    html.fluid-jacko-active,html.fluid-jacko-active body,html.fluid-jacko-active body *{cursor:none!important}
    #fluid-jacko-toggle{position:fixed;bottom:14px;left:14px;display:flex;align-items:center;gap:7px;padding:8px 12px;border:1px solid #6b6575;color:#f2eef8;background:#292630;border-radius:99px;box-shadow:0 2px 9px #0002;font:500 12px/1 system-ui,sans-serif;z-index:2147482000;cursor:pointer}
    #fluid-jacko-toggle[aria-pressed="false"]{color:#bbb6c3;background:#242229}
    #fluid-jacko-toggle:focus-visible{outline:2px solid #ae99ef;outline-offset:3px}
    @media (pointer:coarse),(hover:none),(prefers-reduced-motion:reduce){#fluid-jacko,#fluid-jacko-toggle{display:none!important}html.fluid-jacko-active,html.fluid-jacko-active body,html.fluid-jacko-active body *{cursor:revert!important}}
  `;
  const gl=canvas.getContext("webgl2",{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:false});
  if(!gl) return; // Native cursor is never hidden if graphics are unavailable.
  const vertex=`#version 300 es
    in vec2 position;
    void main(){gl_Position=vec4(position,0.,1.);}
  `;
  const fragment=`#version 300 es
    precision highp float;
    const int MAX_PARTS=${MAX};
    uniform vec4 uStart[MAX_PARTS],uEnd[MAX_PARTS];
    uniform vec4 uInfo[MAX_PARTS]; // blend, material family, unused, unused
    uniform int uCount;
    uniform vec2 uSize;
    uniform float uScale;
    uniform vec3 uHead;
    uniform float uHeadR;
    uniform vec3 uForward,uLeft,uUp,uBodyForward,uBodyLeft,uBodyUp;
    uniform vec4 uMood; // blink, mouth, daze, purr
    uniform vec2 uGaze; // small pupil displacement in face coordinates
    uniform vec3 uFur,uMark,uEye;
    uniform float uPattern;
    uniform vec4 uShadow;
    out vec4 frag;
    float mergeField(float x,float y,float width) {
      float h=clamp(.5+.5*(y-x)/width,0.,1.);
      return mix(y,x,h)-width*h*(1.-h);
    }
    float segmentField(vec2 p,vec2 a,vec2 b,float ra,float rb,out float t,out vec2 radial) {
      vec2 v=b-a;
      t=clamp(dot(p-a,v)/max(dot(v,v),.00001),0.,1.);
      radial=p-mix(a,b,t);
      return length(radial)-mix(ra,rb,t);
    }
    // Paint on the original soft joint field. This only computes pigment;
    // the original silhouette, facial features and animation are untouched.
    const vec3 darkTabby=vec3(.19,.195,.21);
    vec3 headPigment(vec3 sphere){
      float f=dot(sphere,uForward);
      vec2 q=vec2(dot(sphere,uLeft),dot(sphere,uUp));
      float side=abs(q.x),left=smoothstep(-.08,.08,q.x);
      // White blaze and muzzle. Viewer-left gray reaches just to the
      // outer eye corner, viewer-right has the larger eye/cheek patch.
      float w=mix(.67,.19,smoothstep(.08,.96,q.y))+mix(-.10,.08,left);
      float blaze=(1.-smoothstep(w-.045,w+.045,side+.018*sin(q.y*6.)))*smoothstep(-.12,.27,f);
      float jawLine=mix(-.25,.20,left)+.045*f;
      float jaw=(1.-smoothstep(jawLine-.07,jawLine+.055,q.y))*smoothstep(-.50,-.06,f);
      float cheek=(1.-smoothstep(.65,1.13,length((q-vec2(-.57,.07))/vec2(.43,.34))))*smoothstep(-.20,.23,f);
      float cornerLine=.08-.24*(q.x-.56);
      float corner=smoothstep(.47,.57,q.x)*smoothstep(cornerLine-.035,cornerLine+.04,q.y)*smoothstep(-.19,.12,f);
      float white=max(blaze,jaw)*(1.-.96*cheek*smoothstep(.22,.39,side))*(1.-.94*corner);
      float crown=smoothstep(.03,.46,q.y);
      float stripes=mix(cos(6.28318*(1.95*q.y-.61*side+.24)),cos(6.28318*(2.15*side+.40*q.y+.13*sin(side*4.))),crown);
      vec3 pigment=mix(uFur,darkTabby,smoothstep(.35,.81,stripes)*smoothstep(.14,.44,side+.12*crown)*.87);
      return mix(pigment,uMark,white);
    }
    // Bone indices are the unchanged order in build(): torso/neck, head,
    // ears, hind L/R and front L/R, then the 13 tail sections.
    vec3 furPigment(int id,float u,vec3 n,vec3 facePaint){
      float up=dot(n,uBodyUp),side=dot(n,uBodyLeft),fwd=dot(n,uBodyForward);
      if(id==2)return facePaint;
      if(id==0||id==1){
        float t=id==0?u*.73:.73+u*.27;
        float band=cos(6.28318*(3.12*t+.20*(1.-up)+.07*sin(side*4.)));
        float stripe=smoothstep(.30,.82,band)*smoothstep(-.70,-.10,up);
        vec3 pigment=mix(uFur,darkTabby,max(stripe*.91,smoothstep(.32,.92,up)*.39));
        float bib=smoothstep(.44,.83,t)*smoothstep(-.46,.10,fwd+.44*(1.-abs(side)));
        float belly=1.-smoothstep(-.29,.08,up+.06*cos(t*11.));
        return mix(pigment,uMark,max(bib,belly));
      }
      if(id<7){
        float t=(id%2==1)?u*.62:.62+u*.38;
        float inner=smoothstep(.33,.8,fwd)*smoothstep(.03,.25,t)*(1.-smoothstep(.7,1.,t));
        return mix(mix(uFur,darkTabby,smoothstep(.10,.88,t)*.45),vec3(.64,.64,.65),inner*.65);
      }
      if(id<19){
        int section=(id-7)%3;
        float t=section==0?u*.52:(section==1?.52+u*.34:.86+u*.14);
        bool fore=id>=13;
        float band=smoothstep(.35,.82,cos(6.28318*(t*2.1+.09*side)));
        vec3 pigment=mix(uFur,darkTabby,band*.63);
        float white=fore?smoothstep(.035,.24,t+.09*fwd):smoothstep(.27,.51,t+.06*fwd);
        vec3 result=mix(pigment,uMark,white);
        if(id>=13&&id<16){
          float arc=1.-dot(n,normalize(uBodyForward*.88+uBodyLeft*.40));
          float patchMask=1.-smoothstep(.73,1.12,length(vec2((t-.39)/.215,arc/.84)));
          float fleck=smoothstep(.25,.79,cos(6.28318*(t*4.25+.13*side)));
          result=mix(result,mix(uFur,darkTabby,.24+.65*fleck),patchMask);
        }
        return result;
      }
      float t=(float(id-19)+u)/13.;
      float bands=smoothstep(.22,.74,cos(6.28318*(t*4.2+.18)));
      return mix(mix(uFur,darkTabby,bands*.91),darkTabby,smoothstep(.85,.98,t));
    }
    // Analytic layer selection acts like a tiny orthographic depth buffer.
    // The edge is one continuous field, not separate outlined body parts.
    void main(){
      vec2 p=(gl_FragCoord.xy-vec2(uSize.x*.5,uSize.y*${GROUND/H}))/uScale;
      float edge=100.,front=-100.,near=100.,part=0.,along=0.;
      vec3 normal=vec3(0.,0.,1.);
      vec2 coatHN=(p-uHead.xy)/uHeadR;
      vec3 facePaint=headPigment(normalize(vec3(coatHN,max(.001,sqrt(max(0.,1.-dot(coatHN,coatHN)))))));
      vec3 paintSum=vec3(0.);
      float pigmentMass=0.,bestPaint=-100.;
      for(int i=0;i<MAX_PARTS;i++){
        if(i>=uCount)break;
        vec4 a=uStart[i],b=uEnd[i];
        float s;vec2 r;
        float d=segmentField(p,a.xy,b.xy,a.w,b.w,s,r);
        edge=mergeField(edge,d,uInfo[i].x);
        float radius=mix(a.w,b.w,s);
        float z=mix(a.z,b.z,s)+sqrt(max(radius*radius-dot(r,r),0.));
        float visible=z-2.5*max(d,0.);
        if(d<.10 && visible>front){
          front=visible;part=uInfo[i].y;along=s;
          normal=normalize(vec3(r,max(.02,sqrt(max(radius*radius-dot(r,r),0.)))));
        }
        if(d<near)near=d;
        if(d<.11){
          vec3 n=normalize(vec3(r,max(.02,sqrt(max(radius*radius-dot(r,r),0.)))));
          // Continuous blend of color only, not separate blocky per-bone paint.
          float score=12.*(z-1.9*max(d,0.));
          float nextBest=max(score,bestPaint);
          float oldScale=exp(bestPaint-nextBest);
          float weight=(1.-smoothstep(-.018,.11,d))*exp(score-nextBest);
          float light=.90+.23*max(dot(n,normalize(vec3(-.45,.65,1.))),0.);
          paintSum=paintSum*oldScale+furPigment(i,s,n,facePaint)*light*weight;
          pigmentMass=pigmentMass*oldScale+weight;
          bestPaint=nextBest;
        }
      }
      float px=1./uScale;
      float aa=px*.8;
      float fill=1.-smoothstep(-aa,aa,edge);
      float outline=1.-smoothstep(-aa,aa,edge-px*2.6);
      vec2 sh=(p-uShadow.xy)/max(uShadow.zw,vec2(.01));
      float shadow=.19*exp(-dot(sh,sh)*2.4);
      vec3 ink=uFur*(.90+.23*max(dot(normal,normalize(vec3(-.45,.65,1.))),0.));
      if(uPattern>.5&&pigmentMass>.00001)ink=paintSum/pigmentMass;
      // Facial details are surface coordinates of the moving head, never
      // screen-fixed images. Visibility changes naturally as the cat turns.
      vec2 hn=(p-uHead.xy)/uHeadR;
      float nz=sqrt(max(0.,1.-dot(hn,hn)));
      vec3 sphere=vec3(hn,nz);
      float fac=dot(sphere,uForward);
      vec2 face=vec2(dot(sphere,uLeft),dot(sphere,uUp));
      if(dot(hn,hn)<1. && part>1.55 && part<2.45){
        float mask=smoothstep(.32,.61,fac);
        float eyelid = 0.;
        for(int side=-1;side<=1;side+=2){
          vec2 e=face-vec2(float(side)*.385,.125);
          float aperture=max(.026,.176*uMood.x);
          float eyeEllipse=length(e/vec2(.183,aperture));
          float eyeCover=(1.-smoothstep(.89,1.12,eyeEllipse))*mask;
          if(uMood.x>.23){
            ink=mix(ink,vec3(.045,.036,.028),eyeCover);
            float iris=(1.-smoothstep(.79,1.0,eyeEllipse))*mask;
            ink=mix(ink,uEye,iris);
            vec2 pupil=e-uGaze*vec2(1.,uMood.x);
            float pupilR=(1.-smoothstep(.72,1.,length(pupil/vec2(.083,max(.025,aperture*.65)))))*mask*eyeCover;
            ink=mix(ink,vec3(.015,.015,.018),pupilR);
            if(uMood.z>.5){
              float wave=abs(sin(atan(e.y,e.x)*2.0+length(e)*40.));
              ink=mix(ink,uEye,(1.-smoothstep(.12,.35,wave))*.85*eyeCover);
            }else{
              float glint=(1.-smoothstep(.025,.040,length(pupil-vec2(-.036,.04))))*mask*uMood.x*eyeCover;
              ink=mix(ink,vec3(1.),glint);
            }
          }else{
            float smile=abs(e.y+.035-.12*pow(e.x/.153,2.));
            float closed=(1.-smoothstep(.017,.047,smile))*(1.-smoothstep(.11,.15,abs(e.x)))*mask;
            ink=mix(ink,uEye,closed*.85);
          }
        }
        float nose=(1.-smoothstep(.025,.05,length((face-vec2(0.,-.16))*vec2(1.,1.35))))*mask;
        ink=mix(ink,vec3(.71,.39,.43),nose*.84);
        vec2 mo=face-vec2(0.,-.265);
        float mouth=(1.-smoothstep(.7,1.,length(mo/vec2(.08,max(.018,.103*uMood.y)))))*mask;
        ink=mix(ink,vec3(.05,.025,.04),mouth);
      }
      // Shadows and the silhouette's anti-aliased enamel edge.
      vec4 col=vec4(vec3(.03,.025,.045)*shadow,shadow);
      vec4 sticker=vec4(vec3(.96,.95,.94)*outline,outline);
      col=sticker+col*(1.-sticker.a);
      vec4 body=vec4(ink*fill,fill);
      col=body+col*(1.-body.a);
      frag=col;
    }
  `;
  function compile(kind,src){const obj=gl.createShader(kind);gl.shaderSource(obj,src);gl.compileShader(obj);if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));return obj;}
  let program;
  try{program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));}
  catch(err){console.warn("Cat cursor renderer unavailable:",err);return;}
  gl.useProgram(program);
  const verts=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,verts);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const attr=gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
  const uniforms={};
  for(const key of ["uStart","uEnd","uInfo","uCount","uSize","uScale","uHead","uHeadR","uForward","uLeft","uUp","uBodyForward","uBodyLeft","uBodyUp","uMood","uGaze","uFur","uMark","uEye","uPattern","uShadow"])uniforms[key]=gl.getUniformLocation(program,key);
  const A=new Float32Array(MAX*4),B=new Float32Array(MAX*4),I=new Float32Array(MAX*4);
  const TAU=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
  const v=(x,y,z)=>[x,y,z];const mix=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));const add=(a,b)=>a.map((x,i)=>x+b[i]);
  const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const set=(n,val)=>{goal[n]=val;};
  const base=()=>({
    hip:[-.43,0,.43],chest:[.24,0,.46],head:[.51,0,.87],
    fl:[.40,.19,.08],fr:[.40,-.19,.08],hl:[-.56,.19,.08],hr:[-.56,-.19,.08],
    t1:[-.89,0,.70],t2:[-1.03,0,1.16],t3:[-.75,0,1.47],
    bodyR:[.29,.27],scale:[1,1,1],ears:[.0,.0],expression:[1,0,0,0],tilt:[0,0],look:[0,0],gaze:[0,0],swat:[0,0],air:[0]
  });
  let goal=base(),pose=base(),vel={},runBlend=0;
  Object.keys(pose).forEach(k=>vel[k]=pose[k].map(()=>0));
  // Independent second-order response per joint; no keyframe image swaps.
  function integrate(dt){
    const steps=Math.max(1,Math.ceil(dt/.008)),h=dt/steps;
    for(let k of Object.keys(pose)){
      const limb=["fl","fr","hl","hr"].includes(k);
      const omega=k.startsWith("t")&&k!=="tilt"?11:k==="expression"?29:k==="ears"?20:k==="look"?13:k==="gaze"?20:k==="swat"?55:limb?(goal.swat[0]>.5?62:lerp(25,48,runBlend)):k==="air"?32:lerp(21,32,runBlend);
      const damping=k.startsWith("t")&&k!=="tilt"?.68:.90;
      for(let i=0;i<pose[k].length;i++){
        for(let j=0;j<steps;j++){
          vel[k][i]+=((goal[k][i]-pose[k][i])*omega*omega-2*damping*omega*vel[k][i])*h;
          pose[k][i]+=vel[k][i]*h;
        }
      }
    }
  }
  let heading=Math.PI*.32,headingV=0,roll=0,pitch=0;
  let desiredHeading=heading,intentX=0,intentY=0;
  const debugHeading=new URLSearchParams(location.search).has("cursor_debug");
  let phase=0;
  let count=0,floorShift=0,minZ=0;
  const camera=Math.PI/7.4,C=Math.cos(camera),S=Math.sin(camera);
  function rotatePoint(p,shift=0){
    const [x,y,z]=p;
    const mid=.43;
    const rY=y*Math.cos(roll)-(z-mid)*Math.sin(roll);
    const rZ=y*Math.sin(roll)+(z-mid)*Math.cos(roll)+mid;
    const pX=x*Math.cos(pitch)+(rZ-mid)*Math.sin(pitch);
    const pZ=-x*Math.sin(pitch)+(rZ-mid)*Math.cos(pitch)+mid;
    const wx=pX*Math.cos(heading)-rY*Math.sin(heading),wy=pX*Math.sin(heading)+rY*Math.cos(heading);
    return [wx, (pZ+shift)*C-wy*S, wy*C+(pZ+shift)*S];
  }
  function transform(p,shift=0){return rotatePoint([p[0]*pose.scale[0],p[1]*pose.scale[1],p[2]*pose.scale[2]],shift);}
  function direction(p){const mid=rotatePoint([0,0,0]);const q=rotatePoint(p).map((n,i)=>n-mid[i]);return q;}
  // Independent neck orientation: the face and ears move together while
  // the torso keeps its original stride and heading.
  function headRotation(v){
    const [x,y,z]=v,[p,a]=pose.look;
    const f=x*Math.cos(p)+z*Math.sin(p),h=-x*Math.sin(p)+z*Math.cos(p);
    return [f*Math.cos(a)-y*Math.sin(a),f*Math.sin(a)+y*Math.cos(a),h];
  }
  function headDirection(v){return direction(headRotation(v));}
  function bone(start,end,r0,r1,blend,kind){
    if(count===MAX)return;
    const a=transform(start),b=transform(end),o=count*4;
    minZ=Math.min(minZ,a[1]*C+a[2]*S-r0,b[1]*C+b[2]*S-r1);
    A.set([a[0],a[1],a[2],r0],o);B.set([b[0],b[1],b[2],r1],o);I.set([blend,kind,0,0],o);count++;
  }
  function bezier(a,b,c,d,t){const q=1-t;return a.map((n,i)=>q*q*q*n+3*q*q*t*b[i]+3*q*t*t*c[i]+t*t*t*d[i]);}
  // Four articulated limbs and a tapered tail, all joined by the soft field.
  function build(){
    count=0;minZ=10;floorShift=0;const p=pose;
    const leg=(center,paw,side,fore)=>{
      let shoulder=add(center,[fore?.05:-.05,side*.175,-.035]);
      let k=mix(shoulder,paw,.55);
      k[0]+=(fore?-.055:.13);k[1]+=side*.024;
      // During a swat solve the folded elbow from two fixed-length bones.
      // No arm stretching: even the most elevated paw is within reach.
      if(fore&&p.swat[0]>.015&&side*p.swat[1]>.1){
        const upper=.194,lower=.188;
        const delta=paw.map((n,i)=>n-shoulder[i]);
        const d=Math.max(.0001,Math.hypot(...delta)),len=clamp(d,.06,upper+lower-.002);
        const axis=delta.map(n=>n/d);
        const end=add(shoulder,axis.map(n=>n*len));
        const along=(upper*upper+len*len-lower*lower)/(2*len);
        const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
        const pole=[-.14,side*.16,-.08],proj=pole.reduce((a,n,i)=>a+n*axis[i],0);
        const bendAxis=pole.map((n,i)=>n-proj*axis[i]);
        const norm=Math.max(.0001,Math.hypot(...bendAxis));
        const elbow=add(shoulder,axis.map((n,i)=>n*along+bendAxis[i]/norm*bend));
        const blend=smooth(p.swat[0]);
        paw=mix(paw,end,blend);k=mix(k,elbow,blend);
      }
      bone(shoulder,k,fore?.135:.16,.104,.10,3);
      bone(k,paw,.106,.09,.067,3);
      bone(paw,add(paw,[.085,0,-.006]),.105,.095,.055,3);
    };
    // Body before or after other geometry doesn't affect the continuous silhouette.
    bone(p.hip,p.chest,p.bodyR[0],p.bodyR[1],.12,1);
    bone(p.chest,mix(p.chest,p.head,.70),.23,.235,.115,1);
    bone(p.head,p.head,.37,.37,.082,2);
    for(const side of [-1,1]){
      const root=add(p.head,headRotation([-.09,side*.19,.178]));
      const mid=add(p.head,headRotation([-.12-p.ears[0]*.08,side*.255,.315-p.ears[0]*.07]));
      const tip=add(p.head,headRotation([-.17-p.ears[0]*.14,side*.27,.475-p.ears[0]*.17]));
      bone(root,mid,.137,.092,.10,4);
      bone(mid,tip,.092,.025,.055,4);
    }
    leg(p.hip,p.hl,1,false);leg(p.hip,p.hr,-1,false);leg(p.chest,p.fl,1,true);leg(p.chest,p.fr,-1,true);
    let tstart=add(p.hip,[-.24,0,.105]),last=tstart;
    for(let i=1;i<=13;i++){
      const t=i/13,end=bezier(tstart,p.t1,p.t2,p.t3,t);
      bone(last,end,lerp(.13,.052,(i-1)/13),lerp(.13,.052,t),.052,i===1?1:5);last=end;
    }
    floorShift=clamp(-minZ,-.12,.48)+Math.max(0,pose.air[0]);
    for(let i=0;i<count;i++){A[i*4+1]+=floorShift*C;B[i*4+1]+=floorShift*C;A[i*4+2]+=floorShift*S;B[i*4+2]+=floorShift*S;}
  }
  let dpr=1;
  function resize(){
    dpr=Math.min(devicePixelRatio||1,1.75);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  function render(){
    build();
    gl.uniform4fv(uniforms.uStart,A);gl.uniform4fv(uniforms.uEnd,B);gl.uniform4fv(uniforms.uInfo,I);
    gl.uniform1i(uniforms.uCount,count);gl.uniform2f(uniforms.uSize,canvas.width,canvas.height);gl.uniform1f(uniforms.uScale,UNIT*dpr);
    gl.uniform3fv(uniforms.uHead,transform(pose.head,floorShift));gl.uniform1f(uniforms.uHeadR,.37);
    gl.uniform3fv(uniforms.uForward,headDirection([1,0,0]));gl.uniform3fv(uniforms.uLeft,headDirection([0,1,0]));gl.uniform3fv(uniforms.uUp,headDirection([0,0,1]));
    gl.uniform3fv(uniforms.uBodyForward,direction([1,0,0]));gl.uniform3fv(uniforms.uBodyLeft,direction([0,1,0]));gl.uniform3fv(uniforms.uBodyUp,direction([0,0,1]));
    gl.uniform4fv(uniforms.uMood,pose.expression);gl.uniform2fv(uniforms.uGaze,pose.gaze);
    // Appearance is a replaceable palette, independent of motion.
    gl.uniform3fv(uniforms.uFur,APPEARANCE.fur);gl.uniform3fv(uniforms.uMark,APPEARANCE.mark);gl.uniform3fv(uniforms.uEye,APPEARANCE.eye);gl.uniform1f(uniforms.uPattern,APPEARANCE.pattern);
    const h=transform([pose.hip[0],0,0]),c=transform([pose.chest[0],0,0]);
    gl.uniform4f(uniforms.uShadow,(h[0]+c[0])*.5,(h[1]+c[1])*.5,.58+Math.abs(c[0]-h[0])*.28,.20+Math.abs(c[1]-h[1])*.23);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  resize();render();
  document.head.append(style);document.body.append(root,toggle);
  let enabled=true;try{enabled=localStorage.getItem("fluid-jacko-enabled")!=="0";}catch{}
  const refreshToggle=()=>{toggle.setAttribute("aria-pressed",String(enabled));toggle.setAttribute("aria-label",enabled?"Turn off animated cat":"Turn on animated cat");toggle.title=enabled?"Turn off animated cat":"Turn on animated cat";};
  refreshToggle();
  let x=0,y=0,cx=0,cy=0,has=false,frameId=0,last=0,speed=0,previousSpeed=0;
  let pointerVelocity=0,lastPointerAt=0;
  let lastMove=0,down=false,downAt=0,downX=0,downY=0,dragged=false,tapSide=1;
  let eventAt=0,eventMode="",lastRoll=0,lastDizzy=0,lastPurr=0,previousDirection=0;
  let shake=[],petting=[];
  let native=false,overLink=false,mode="idle",groundX=0,groundY=0;
  const rootHtml=document.documentElement;
  const protectedControls="input,textarea,select,[contenteditable]:not([contenteditable=false]),iframe,video[controls],canvas,[role=slider],[data-native-cursor],#fluid-jacko-toggle";
  const textNodes="p,h1,h2,h3,h4,h5,h6,li,pre,code,blockquote";
  function clear(){
    has=false;root.dataset.visible="false";rootHtml.classList.remove("fluid-jacko-active");dot.hidden=true;
    if(frameId)cancelAnimationFrame(frameId);frameId=0;down=false;dragged=false;eventMode="";last=0;dot.dataset.down="false";
  }
  function toggleState(){enabled=!enabled;try{localStorage.setItem("fluid-jacko-enabled",enabled?"1":"0");}catch{}refreshToggle();clear();}
  toggle.addEventListener("click",toggleState);
  function startEvent(m,t){eventMode=m;eventAt=t;}
  function laserTarget(px,py,yaw){
    const fx=Math.cos(yaw),fy=S*Math.sin(yaw),len=Math.hypot(fx,fy)||1;
    const ux=fx/len,uy=fy/len;
    const lead=61+23*Math.max(0,-uy)-25*Math.max(0,uy);
    const rawX=px-ux*lead,rawY=py-uy*lead;
    const tx=clamp(rawX,28,innerWidth-28),ty=clamp(rawY,70,innerHeight-12);
    const constrained=Math.abs(rawX-tx)+Math.abs(rawY-ty)>1;
    return {x:tx,y:ty,lead,ux,uy,constrained};
  }
  function mouse(e){
    if(e.pointerType!=="mouse"||!enabled||!eligible.matches||document.hidden||!(e.target instanceof Element)||e.target.closest(protectedControls) ){clear();return;}
    const now=performance.now(),dx=e.clientX-x,dy=e.clientY-y,d=Math.hypot(dx,dy),fresh=!has;
    if(fresh){speed=0;lastMove=now;phase=0;heading=Math.PI*.38;desiredHeading=heading;headingV=0;const spawn=laserTarget(e.clientX,e.clientY,heading);cx=spawn.x;cy=spawn.y;intentX=e.clientX;intentY=e.clientY;shake=[];petting=[];runBlend=0;pointerVelocity=0;lastPointerAt=now;}
    if(!fresh && d>.35){
      const sample=Math.min(2400,d/Math.max(.008,(now-lastPointerAt)/1000));
      pointerVelocity=lerp(pointerVelocity,sample,.55);
      lastPointerAt=now;
    }
    x=e.clientX;y=e.clientY;has=true;root.dataset.visible="true";
    if(!fresh){
      // Turn intent comes from the pointer's local travel, not the distance
      // between a cursor and its own trailing character. A short deadband
      // absorbs trackpad jitter while letting a close reversal turn instantly.
      const vx=x-intentX,vy=y-intentY,len=Math.hypot(vx,vy);
      if(len>=5.5){
        desiredHeading=Math.atan2(vy/S,vx);
        intentX=x-vx/len*2.4;intentY=y-vy/len*2.4;
        lastMove=now;
      }
    }
    const anchor=e.target.closest("a[href],button,[role=button],summary");overLink=!!anchor;
    native=(!overLink&&!!e.target.closest(textNodes))||getSelection()?.isCollapsed===false;rootHtml.classList.toggle("fluid-jacko-active",!native);dot.hidden=native;
    dot.dataset.link=String(overLink);dot.style.transform="translate3d("+(x-4)+"px,"+(y-4)+"px,0)";
    if(!fresh&&d>1.0){
      lastMove=now;
      if(d>15){
        const dir=Math.sign(Math.abs(dx)>Math.abs(dy)?dx:dy);
        if(previousDirection!==0&&dir!==previousDirection)shake.push(now);
        previousDirection=dir;
        shake=shake.filter(t=>now-t<780);
        if(shake.length>=4&&now-lastDizzy>3200&&!down&&eventMode!=="roll"){
          startEvent("dizzy",now);lastDizzy=now;shake=[];petting=[];
        }
      }else if(d>2.5&&d<15){
        petting.push(now);petting=petting.filter(t=>now-t<850);
        if(petting.length>=7&&Math.hypot(x-cx,y-cy)<18&&now-lastPurr>3600&&!down&&!eventMode){startEvent("purr",now);lastPurr=now;petting=[];}
      }
      if(down&&Math.hypot(x-downX,y-downY)>8)dragged=true;
    }
    if(!frameId){last=0;frameId=requestAnimationFrame(tick);}
  }
  document.addEventListener("pointermove",mouse,{passive:true});
  document.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="mouse"||e.button!==0||!has||!enabled)return;
    down=true;dragged=false;downAt=performance.now();downX=x;downY=y;dot.dataset.down="true";
    if(eventMode!=="dizzy"){tapSide=Math.cos(heading)>=0?1:-1;startEvent("tap",downAt);}
  },{passive:true});
  document.addEventListener("pointerup",()=>{if(down){down=false;dragged=false;dot.dataset.down="false";if(eventMode==="drag"){eventMode="";vel.scale[2]+=.55;}}},{passive:true});
  document.addEventListener("wheel",e=>{
    const now=performance.now();
    if(has&&Math.abs(e.deltaY)>4&&now-lastRoll>1800&&!down&&eventMode!=="dizzy"){startEvent("roll",now);lastRoll=now;vel.scale[2]-=1;}
  },{passive:true});
  document.addEventListener("pointerout",e=>{if(!e.relatedTarget)clear();},{passive:true});
  document.addEventListener("pointercancel",clear);
  document.addEventListener("selectionchange",()=>{if(getSelection()?.isCollapsed===false){rootHtml.classList.remove("fluid-jacko-active");dot.hidden=true;}});
  document.addEventListener("visibilitychange",clear);window.addEventListener("blur",clear);
  window.addEventListener("resize",()=>{clear();resize();});
  eligible.addEventListener("change",clear);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&has&&enabled)toggleState();else if(e.key==="Tab")clear();});
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();enabled=false;refreshToggle();clear();});
  function foot(baseX,side,offset,stride,lift){
    // Stance travels backwards while planted; swing follows a rounded arc.
    const f=((phase/TAU+offset)%1+1)%1;
    if(f<.58)return [baseX+lerp(stride*.5,-stride*.5,f/.58),side,.078];
    const q=(f-.58)/.42;
    return [baseX+lerp(-stride*.5,stride*.5,smooth(q)),side,.078+lift*Math.pow(Math.sin(Math.PI*q),1.3)];
  }
  function walking(now,magnitude){
    const a=clamp(magnitude/420,.2,1),stride=lerp(.34,.70,a),lift=lerp(.10,.24,a);
    set("fl",foot(.31,.19,0,stride,lift));set("hr",foot(-.48,-.19,0,stride,lift));
    set("fr",foot(.31,-.19,.5,stride,lift));set("hl",foot(-.48,.19,.5,stride,lift));
    const bob=.037*Math.sin(phase*2);
    goal.hip[2]+=.019+bob;goal.chest[2]+=.019+bob;goal.head[2]+=.02+bob;
    goal.head[0]+=.02+.12*a;goal.head[2]-=.065*a;goal.scale=[1+.10*a,1,1-.055*a];
    goal.t1=[-.91,0,.57];goal.t2=[-1.17,.10*Math.sin(phase*.5),.95];goal.t3=[-1.35,.14*Math.sin(phase*.5-1),1.20-.16*a];
  }
  // Run is a separate feline gallop, not merely a faster walk. Fore and
  // hind pairs land at different times, the spine gathers and extends, and
  // two brief suspension phases raise the entire blended body off the ground.
  const runFore=[[0,.78,.24],[.17,.65,.075],[.36,.10,.075],[.49,-.10,.23],[.70,.25,.40],[1,.78,.24]];
  const runHind=[[0,-.94,.18],[.20,-.63,.36],[.43,.12,.24],[.57,.09,.075],[.80,-.76,.075],[1,-.94,.18]];
  const spine=[
    [0,.58,.46,.16,.15], [.18,.48,.34,.13,0], [.38,.27,.42,-.10,0],
    [.54,.26,.39,-.15,.055], [.72,.44,.51,.11,0], [1,.58,.46,.16,.15]
  ];
  function cyclic(points,u){
    u=((u%1)+1)%1;
    let i=0;while(i<points.length-2&&u>=points[i+1][0])i++;
    const a=points[i],b=points[i+1],t=smooth((u-a[0])/(b[0]-a[0]));
    return a.slice(1).map((n,j)=>lerp(n,b[j+1],t));
  }
  function gallop(now,magnitude){
    const q=phase/TAU,fast=clamp(magnitude/800,.3,1);
    const [extension,hipHeight,stretch,lift]=cyclic(spine,q);
    const hoof=(keys,side,offset)=>{
      const [xx,zz]=cyclic(keys,q+offset);
      return [xx*lerp(.84,1.05,fast),side,Math.max(.075,zz)];
    };
    set("fl",hoof(runFore,.19,0));set("fr",hoof(runFore,-.19,.075));
    set("hl",hoof(runHind,.19,.06));set("hr",hoof(runHind,-.19,0));
    set("hip",[-extension,0,hipHeight]);
    set("chest",[.22+extension*.18,0,.50+stretch*.17]);
    set("head",[.53+extension*.18,0,.80+stretch*.17]);
    set("scale",[1+stretch*.84,1-stretch*.17,1-stretch*.33]);
    set("bodyR",[.28,.27]);set("air",[lift]);
    set("ears",[.40+fast*.32,0]);
    set("t1",[-.91,0,.52]);set("t2",[-1.22,.10*Math.sin(phase*.5),.72]);
    set("t3",[-1.46,.14*Math.sin(phase*.5-.8),.92+.05*Math.sin(phase)]);
  }
  function locomotion(t,magnitude){
    walking(t,magnitude);
    if(runBlend<.002)return;
    const walkPose=goal;
    goal=base();gallop(t,magnitude);
    for(const k of Object.keys(goal))goal[k]=mix(walkPose[k],goal[k],runBlend);
  }
  function seated(t){
    set("hip",[-.38,0,.26]);set("chest",[.10,0,.59]);set("head",[.34,0,.94]);
    set("fl",[.39,.18,.08]);set("fr",[.39,-.18,.08]);set("hl",[-.37,.26,.075]);set("hr",[-.37,-.26,.075]);
    set("t1",[-.79,.08,.30]);set("t2",[-.79,.54,.15]);set("t3",[-.29,.68,.11]);
    const breathe=.012*Math.sin(t*2.1);goal.head[2]+=breathe;goal.chest[2]+=breathe;goal.scale[2]+=breathe;
  }
  function curled(t,deep){
    set("hip",[-.32,0,.24]);set("chest",[.12,0,.28]);set("head",[.38,0,.31]);
    set("fl",[.49,.19,.075]);set("fr",[.22,-.16,.075]);set("hl",[-.35,.15,.11]);set("hr",[-.28,-.16,.11]);
    set("t1",[-.78,.04,.22]);set("t2",[-.57,.50,.15]);set("t3",[.14,.49,.12]);
    set("bodyR",[.31,.28]);set("scale",[1.01,1.06,.98+.015*Math.sin(t*1.6)]);
    goal.ears=[deep?.18:.3,0];goal.expression=[deep?0:1,0,0,0];
  }
  function rounded(t){
    set("hip",[-.22,0,.34]);set("chest",[.10,0,.37]);set("head",[.28,0,.53]);
    set("fl",[.28,.15,.20]);set("fr",[.28,-.15,.20]);set("hl",[-.26,.15,.18]);set("hr",[-.26,-.15,.18]);
    set("t1",[-.65,.04,.34]);set("t2",[-.48,.42,.22]);set("t3",[.07,.38,.34]);
    set("scale",[.94,1.08,1]);set("ears",[.65,0]);goal.head[2]+=.01*Math.sin(t);
  }
  function tick(now){
    frameId=0;if(!has||!enabled||!eligible.matches||document.hidden)return;
    const dt=last?clamp((now-last)/1000,.001,.045):.016;last=now;
    const t=now/1000;const age=now-lastMove;
    if(now-lastPointerAt>65)pointerVelocity*=Math.exp(-dt*9);
    let elapsed=(now-eventAt)/1000;
    if(eventMode==="tap"&&elapsed>.55)eventMode="";
    if(eventMode==="roll"&&elapsed>.98)eventMode="";
    if(eventMode==="dizzy"&&elapsed>2.45)eventMode="";
    if(eventMode==="purr"&&elapsed>1.65)eventMode="";
    if(down&&dragged&&eventMode!=="dizzy")eventMode="drag";
    if(!down&&eventMode==="drag")eventMode="";
    elapsed=(now-eventAt)/1000;

    // The cat has an inertial ground position; the actual click dot has zero lag.
    const target=laserTarget(x,y,heading);
    let tx=target.x,ty=target.y;
    // Near an edge the full trailing margin may not fit. Face the dot
    // from the available space, without moving or snapping the pointer.
    const edgeFacing=target.constrained&&Math.hypot(x-tx,y-ty)>4
      ?Math.atan2((y-ty)/S,x-tx):desiredHeading;
    let dx=tx-cx,dy=ty-cy,dist=Math.hypot(dx,dy);
    let hold=eventMode==="roll"||eventMode==="dizzy"||eventMode==="purr";
    const targetSpeed=hold?0:Math.min(930,Math.max(0,(dist-7)*9));
    speed+= (targetSpeed-speed)*(1-Math.exp(-dt*14));
    let step=hold?0:Math.min(dist,Math.max(0,speed*dt));
    if(dist>1&&step>0){cx+=step*dx/dist;cy+=step*dy/dist;}
    // Normalize gait cadence to seconds, not frames or distance alone.
    // This prevents short, rapid mouse strokes from aliasing the foot cycle.
    const paceMetric=Math.max(speed,dist>18?Math.min(pointerVelocity*.62,speed+170):0);
    const desiredRun=hold||down||speed<16?0:smooth((paceMetric-205)/215);
    runBlend+=(desiredRun-runBlend)*(1-Math.exp(-dt*11));
    if(speed>14&&!hold){
      const walkHz=1.35+1.5*clamp(speed/260,0,1);
      const runHz=3.05+1.75*clamp(speed/830,0,1);
      phase+=dt*TAU*lerp(walkHz,runHz,runBlend);
    }
    let turnStep=0,turning=false;
    if(!hold){
      // Never require an orbit around the cat. Keep yaw independent of the
      // body's following offset, including when the pointer crosses its back.
      const delta=angle(heading,edgeFacing);
      headingV+=(delta*190-headingV*25)*dt;
      const maxStep=13*dt;
      turnStep=clamp(headingV*dt,-maxStep,maxStep);
      if(Math.abs(delta)<.026&&Math.abs(headingV)<.35){heading=edgeFacing;headingV=0;turnStep=0;}
      else heading+=turnStep;
      heading=Math.atan2(Math.sin(heading),Math.cos(heading));
      turning=Math.abs(angle(heading,edgeFacing))>.10||Math.abs(headingV)>.65;
      // A nearby 180-degree reversal takes little turning steps even when the
      // torso does not travel across the screen; feet do not just spin in place.
      if(turning)phase+=Math.abs(turnStep)*2.2;
    }else{headingV*=Math.exp(-dt*13);}
    goal=base();roll=0;pitch=0;
    mode="idle";
    if(eventMode==="roll"){
      mode="roll";const p=clamp(elapsed/.98,0,1);
      rounded(t);roll=TAU*smooth(p);goal.scale[2]=1+.07*Math.sin(p*Math.PI);
      goal.expression=[.87,0,0,0];
      // Keep the turning body on the same floor plane.
    }else if(eventMode==="dizzy"){
      mode="dizzy";
      if(elapsed<.36){seated(t);pitch=.15*Math.sin(elapsed*29);roll=.12*Math.sin(elapsed*24);}
      else if(elapsed<.72){curled(t,false);roll=1.36*smooth((elapsed-.36)/.36);pitch=-.21*smooth((elapsed-.36)/.36);}
      else if(elapsed<1.92){curled(t,false);roll=1.36;pitch=-.21;}
      else{curled(t,false);roll=1.36*(1-smooth((elapsed-1.92)/.53));pitch=-.21*(1-smooth((elapsed-1.92)/.53));}
      goal.expression=[1,0,1,0];goal.ears=[.45,0];
    }else if(eventMode==="drag"){
      mode="drag";set("hip",[-.47,0,.34]);set("chest",[.28,0,.43]);set("head",[.54,0,.72]);
      set("fl",[.71,.19,.16]);set("fr",[.65,-.19,.14]);
      set("hl",foot(-.63,.22,0,.30,.07));set("hr",foot(-.63,-.22,.5,.30,.07));
      set("scale",[1.14,.97,.92]);goal.ears=[.3,0];goal.t3=[-1.38,.15,.85];
    }else if(eventMode==="tap"){
      mode="tap";
      // Anticipation, a bent-elbow lift, a short hold, then a fast
      // vertical slap and recovery. The paw stays close to the shoulder.
      const rising=smooth(elapsed/.21);
      const downstroke=clamp((elapsed-.26)/.095,0,1);
      const lift=rising*(1-downstroke*downstroke);
      const impact=elapsed>.32?Math.exp(-Math.pow((elapsed-.375)/.055,2)):0;
      goal.swat=[1,tapSide];
      set(tapSide>0?"fl":"fr",[.40+.12*lift+.045*impact,tapSide*(.19+.07*lift),.08+.52*lift]);
      goal.chest[2]+=.055*lift-.048*impact;
      goal.head[0]-=.10*lift;goal.head[2]+=.11*lift-.04*impact;
      goal.ears=[.06*impact,0];goal.scale[2]=1-.025*impact;
    }else if(eventMode==="purr"){
      mode="purr";seated(t);goal.head[2]+=.035*Math.sin(elapsed*7);
      goal.expression=[.12,.15,0,1];goal.t3[2]+=.06*Math.sin(elapsed*12);
    }else if(speed>23||dist>14||(runBlend>.075&&age<450)){
      mode=runBlend>.50?"run":"walk";locomotion(t,speed);
    }else if(turning){
      mode="turn";walking(t,75);
      goal.scale=[1,1,.99];
      goal.head[0]=.52;goal.head[2]=.88;
    }else if(age>6200){
      mode="sleep";curled(t,true);
    }else if(age>1300){
      mode="sit";seated(t);
    }else{
      goal.head[2]+=.012*Math.sin(t*2.8);goal.t3[1]=.10*Math.sin(t*2.1);
      if(overLink){goal.head[0]+=.025;goal.head[2]+=.035;}
      // Natural brief blinks; never swap facial images.
      const b=t%4.9;goal.expression[0]=1-.96*Math.exp(-Math.pow((b-4.5)/.075,2));
    }
    // Eyes lead the movement, with a restrained nod following them.
    // Do not roll the entire head down or turn the ears into a new silhouette.
    if(["walk","run","turn","sit","idle","tap","drag"].includes(mode)){
      const worldX=(x-cx)/UNIT,worldY=(y-cy)/(UNIT*S);
      const forward=worldX*Math.cos(heading)+worldY*Math.sin(heading)-goal.head[0];
      const side=-worldX*Math.sin(heading)+worldY*Math.cos(heading);
      const yaw=clamp(Math.atan2(side,Math.max(.55,forward)),-.60,.60);
      const distance=Math.max(.65,Math.hypot(forward,side));
      const near=1-smooth((distance-.7)/2.2);
      const amount=mode==="run"?.26:mode==="tap"?.55:mode==="drag"?.45:1;
      goal.gaze=[clamp(yaw*.105,-.060,.060)*amount,-(.018+.035*near)*amount];
      goal.look=[(.055+.14*near)*amount,clamp(yaw*.27,-.14,.14)*amount];
      if(mode!=="tap")goal.head[2]-=(.027+.038*near)*amount;
    }
    if(previousSpeed>150&&speed<25)vel.scale[2]-=.95;
    if(previousSpeed<25&&speed>100)vel.scale[0]+=.8;
    previousSpeed=speed;
    integrate(dt);
    // Edge clamping applies only to the animal. It never moves the true pointer.
    groundX=cx;groundY=cy;
    canvas.style.transform="translate3d("+(groundX-W*.5).toFixed(2)+"px,"+(groundY-(H-GROUND)).toFixed(2)+"px,0)";
    root.dataset.state=mode;
    if(debugHeading){root.dataset.heading=heading.toFixed(4);root.dataset.targetHeading=desiredHeading.toFixed(4);root.dataset.runBlend=runBlend.toFixed(3);root.dataset.air=pose.air[0].toFixed(3);root.dataset.gaitPhase=(phase/TAU%1).toFixed(3);root.dataset.headPitch=pose.look[0].toFixed(3);root.dataset.headYaw=pose.look[1].toFixed(3);root.dataset.gazeX=pose.gaze[0].toFixed(3);root.dataset.gazeY=pose.gaze[1].toFixed(3);root.dataset.pawReach=Math.max(pose.fl[0],pose.fr[0]).toFixed(3);root.dataset.pawHeight=Math.max(pose.fl[2],pose.fr[2]).toFixed(3);root.dataset.bodyHeight=(pose.chest[2]+pose.bodyR[1]).toFixed(3);root.dataset.laserGap=Math.hypot(x-cx,y-cy).toFixed(1);root.dataset.laserAhead=((x-cx)*target.ux+(y-cy)*target.uy).toFixed(1);}
    render();
    const fx=mode==="sleep"?"sleep":mode==="dizzy"?"dizzy":mode==="purr"?"purr":"";
    if(expression.dataset.effect!==fx){
      expression.dataset.effect=fx;expression.replaceChildren();
      if(fx==="sleep"){
        for(let i=0;i<3;i++){const z=document.createElement("span");z.textContent=i===0?"z":"Z";expression.append(z);}
      }else expression.textContent=fx==="dizzy"?"✦ ✧":fx==="purr"?"♥":"";
    }
    if(fx){const hp=transform(pose.head,floorShift);expression.style.transform="translate3d("+(cx+hp[0]*UNIT+13).toFixed(1)+"px,"+(cy-hp[1]*UNIT-28).toFixed(1)+"px,0)";}

    frameId=requestAnimationFrame(tick);
  }
})();
