/* Time warp: soft irregular bodies in depth, swirl and shear while travelling, a ripple on arrival.
   The platform prepends precision and uniform declarations (u_resolution, u_time, u_velocity, u_energy,
   u_since, u_distance, u_dark, u_base, u_color_a, u_color_b, p_swirl, p_ripple). */
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
void main(){
  vec2 res=u_resolution;
  float time=u_time,vel=u_velocity,turb=u_energy,pulse=u_since,dark=u_dark;
  float travel=u_distance*.11+u_time*.022;
  vec3 base=u_base,c1=u_color_a,c2=u_color_b;
  vec2 uv=(gl_FragCoord.xy-.5*res)/res.y;
  float r=length(uv);
  uv=rot(vel*1.5*p_swirl*exp(-r*1.5)+.05*sin(time*.07))*uv;
  vec2 w=vec2(fbm(uv*1.7+time*.035),fbm(uv*1.7+vec2(5.2,1.3)-time*.028))-.44;
  vec2 q=uv+w*(.4+turb*.55);
  vec3 col=mix(base,c1,smoothstep(.3,.75,fbm(q*1.4+travel*.12))*.75);
  col=mix(col,c2,smoothstep(.4,.8,fbm(q*2.2-vec2(travel*.17,time*.02)))*.6);
  for(int i=0;i<5;i++){
    float fi=float(i),z=fract(fi/5.+travel*.16);
    vec2 st=(q+w*.12)*mix(8.,1.,z)+fi*17.31;
    vec2 id=floor(st),f=fract(st)-.5;
    float k=h(id+fi*3.7);
    if(k>.6){
      vec2 d=rot(k*40.+time*.05)*(f-(vec2(h(id+1.3),h(id+7.9))-.5)*.34);
      d.y*=.7+h(id+2.2)*.9;
      float rad=.05+.25*pow(h(id+4.4),2.);
      float edge=smoothstep(rad,rad*-.5,length(d)+(n(st*3.3+time*.16)-.5)*.2)
        *smoothstep(.5,.34,max(abs(f.x),abs(f.y)))*smoothstep(0.,.25,z)*smoothstep(1.,.62,z);
      col=mix(col,h(id+9.1)>.5?c2:c1*(dark>.5?1.9:.82),edge*(.7+turb*.25));
    }
  }
  if(turb>.01){
    float an=atan(uv.y,uv.x),lr=log(r+.04);vec3 s;
    float patchy=smoothstep(.2,.7,fbm(q*3.4+travel*.6));
    for(int c=0;c<3;c++){
      float a=an+(float(c)-1.)*.03*turb+w.x*1.5+(n(uv*7.+travel)-.5)*.35;
      vec2 dir=vec2(cos(a),sin(a));
      s[c]=smoothstep(.25,.64,n(dir*11.+vec2(lr*1.3-travel*2.4,lr*.7))*n(dir*4.-travel))*patchy;
    }
    vec3 lit=dark>.5?col+s*(c2+.2):mix(col,c2*vec3(.88,.85,1.),min(s,vec3(.85)));
    col=mix(col,lit,turb*smoothstep(.04,.6,r));
  }
  if(dark<.5)col=mix(base,col,mix(.38,.66,turb));
  if(pulse<2.4){
    float rr=r+(fbm(uv*5.+3.)-.5)*.32;
    float ring=smoothstep(.17,0.,abs(rr-pulse*.75));
    ring=max(ring,smoothstep(.1,0.,abs(rr-pulse*.75+.3))*.6*(1.-dark));
    vec3 tone=dark>.5?c2*1.6:c2*vec3(.88,.86,1.);
    col=mix(col,tone,p_ripple*ring*exp(-pulse*mix(1.,1.5,dark))*mix(.7,.75,dark));
  }
  gl_FragColor=vec4(col+(h(gl_FragCoord.xy+fract(time))-.5)*.022,1.);
}
