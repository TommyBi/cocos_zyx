// Reassign the shared edge of the satchel and the seated customer at master resolution.
const sharp = require('sharp');
const assert = require('node:assert/strict');

const crop = {x:1140, y:2400, width:700, height:840};
const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => { const t=clamp(n); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
function offset(layer,x,y) { return 4*((y-layer.y)*layer.width+x-layer.x); }

// Recover the exact 8-bit source-over value, including antialiased silhouette pixels.
function setOver(data, index, target, base, initialAlpha) {
    let a=initialAlpha;
    for(let k=0;k<3;k++) {
        const delta=target[k]-base[k];
        if(delta) a=Math.max(a,Math.ceil((255*Math.abs(delta)-127)/(delta>0?255-base[k]:base[k])));
    }
    for(let k=0;k<3;k++) {
        data[index+k]=a?Math.max(0,Math.min(255,Math.round(base[k]+255*(target[k]-base[k])/a))):0;
    }
    data[index+3]=a;
}

module.exports = async function refineSatchel(pieces,empty,master,sceneWidth) {
    const bag=pieces.get('satchel'), boy=pieces.get('drum-noodle-counter');
    const {width,height}=crop;
    const source=await sharp('plates/seated-customer.png').resize(1024,1024)
        .extract({left:236,top:184,width,height}).ensureAlpha().raw().toBuffer();
    const ownership=await sharp('satchel-occlusion.svg').extractChannel(3).raw().toBuffer();
    // Only the seated body, chair and their contact shadow enter the interchangeable plate.
    const chair=Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"700\" height=\"840\"><g fill=\"white\"><path d=\"M0 0H318Q338 46 360 127Q379 204 380 261L380 398Q375 407 360 411Q363 431 349 444Q345 485 307 501L99 557L67 586Q60 612 0 652Z\"/><path d=\"M374 263Q417 264 449 273Q456 277 457 285L454 332Q453 337 443 338L436 339L430 438L432 448L432 470L417 490L429 656Q408 668 385 660L377 501L322 543Q317 555 316 558L322 730Q311 746 269 741L264 558L161 559L160 665L145 676L121 671L120 560L108 560L112 775Q97 793 67 784L65 560L66 541Q75 528 106 520L308 492Q343 480 345 454L351 425L397 432L405 336L373 332Z\"/><path d=\"M32 694L69 699L70 733L40 728ZM104 641L148 622L150 642L103 671ZM153 602L270 607L270 634L155 628ZM315 607L395 574L399 599L317 636Z\"/></g></svg>");
    const exposure=await sharp(chair).extractChannel(3).blur(2).raw().toBuffer();
    const crown=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="700" height="840"><path fill="white" d="M263 169C274 136 287 124 311 123C323 125 338 118 351 122C368 124 375 135 387 150L395 172L280 179Z"/></svg>');
    const cap=await sharp(crown).extractChannel(3).blur(1.2).raw().toBuffer();
    const size=width*height, fill=Buffer.alloc(size*3);
    const correction=new Float32Array(size*3), domain=[];
    // Solve for a continuous fill against the original visible clothing, including its white inner hem.
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
        const j=y*width+x, sx=crop.x+x, sy=crop.y+y, i=4*(sy*sceneWidth+sx);
        const bagIndex=offset(bag.layer,sx,sy);
        const within=sx>=bag.layer.x && sx<bag.layer.x+bag.layer.width && sy>=bag.layer.y && sy<bag.layer.y+bag.layer.height;
        const coverage=within?Math.max(bag.data[bagIndex+3],cap[j])/255:0;
        // The native line contains antialiasing. Include its outside one-pixel fringe in the fill.
        if(x+2<width && y+1<height)ownership[j]=Math.min(ownership[j],ownership[j+2],ownership[j+width+1]);
        const strength=(1-smooth((x-180)/118))*smooth((y-264)/45)*(1-smooth((y-440)/42));
        const top=326+(x-179)*.86, bottom=389+(x-179)*.79;
        const hemShift=mix(23,-10,smooth((y-top)/(bottom-top)))*strength;
        const chairShift=-Math.min(112,Math.max(0,y-535)*.60)*(1-smooth((x-150)/240));
        const sampleY=Math.max(0,Math.min(height-1,y+hemShift+chairShift));
        const y0=Math.floor(sampleY),y1=Math.min(height-1,y0+1);
        const softness=mix(exposure[y0*width+x],exposure[y1*width+x],sampleY-y0)/255;
        for(let k=0;k<3;k++) {
            const painted=mix(source[4*(y0*width+x)+k],source[4*(y1*width+x)+k],sampleY-y0);
            fill[3*j+k]=Math.round(mix(empty[i+k],painted,softness));
        }
        if(ownership[j]>252 || coverage<.015 || x===0 || y===0 || x===width-1) {
            for(let k=0;k<3;k++)correction[3*j+k]=master[i+k]-fill[3*j+k];
        } else if(x<470 && softness>0)domain.push(j);
    }
    // Screened Poisson interpolation removes the cut outline without copying any canvas into the shirt.
    for(let iteration=0;iteration<95;iteration++) {
        for(const j of domain){
            const at=3*j, up=j>=width?at-3*width:at, down=j+width<size?at+3*width:at;
            for(let k=0;k<3;k++){
                const v=(correction[at-3+k]+correction[at+3+k]+correction[up+k]+correction[down+k])/4.003;
                correction[at+k]+=1.65*(v-correction[at+k]);
            }
        }
    }
    const stencil={...boy.layer};
    const right=Math.max(boy.layer.x+boy.layer.width,crop.x+width);
    const newWidth=right-boy.layer.x;
    const enlarged=Buffer.alloc(newWidth*boy.layer.height*4);
    for(let y=0;y<boy.layer.height;y++)boy.data.copy(enlarged,4*y*newWidth,4*y*boy.layer.width,4*(y+1)*boy.layer.width);
    boy.layer.width=newWidth;
    const oldBoy=boy.data;
    boy.data=enlarged;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
        const sx=crop.x+x,sy=crop.y+y,j=y*width+x;
        if(sx<bag.layer.x||sx>=bag.layer.x+bag.layer.width||sy<bag.layer.y||sy>=bag.layer.y+bag.layer.height)continue;
        const bi=offset(bag.layer,sx,sy), oldAlpha=Math.max(bag.data[bi+3],cap[j]);
        if(!oldAlpha)continue;
        assert(sx>=boy.layer.x && sx<right && sy>=boy.layer.y && sy<boy.layer.y+boy.layer.height);
        const scene=4*(sy*sceneWidth+sx), pi=offset(boy.layer,sx,sy);
        const background=empty.subarray(scene,scene+3), foreground=master.subarray(scene,scene+3);
        const insideOld=sx<stencil.x+stencil.width, oi=offset(stencil,sx,sy);
        const previous=insideOld?oldBoy[oi+3]:0;
        const keep=1-ownership[j]/255;
        const target=[];
        for(let k=0;k<3;k++) {
            const orig=insideOld?Math.round(mix(background[k],oldBoy[oi+k],previous/255)):background[k];
            const under=Math.max(0,Math.min(255,fill[3*j+k]+correction[3*j+k]));
            target[k]=Math.round(mix(foreground[k],mix(orig,under,oldAlpha/255),keep));
        }
        const opaque=target.some((channel,k)=>channel!==background[k])?255:0;
        setOver(boy.data,pi,target,background,opaque);
        setOver(bag.data,bi,foreground,target,Math.round(oldAlpha*keep));
    }
};
