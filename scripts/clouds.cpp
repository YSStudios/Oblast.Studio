// Offline atmospheric assets. Produces straight-alpha WebP textures.
// macOS with Homebrew libwebp: clang++ -O3 -ffast-math -std=c++20 -I/opt/homebrew/include clouds.cpp -L/opt/homebrew/lib -lwebp -o clouds && ./clouds
#include <webp/encode.h>
#include <cstdio>
#include <cmath>
#include <algorithm>
#include <cstdlib>
#include <vector>
#include <thread>
#include <atomic>
using namespace std;
using F = float;
struct V{
 F x,y,z;
 V operator+(V o)const{return{x+o.x,y+o.y,z+o.z};}
 V operator-(V o)const{return{x-o.x,y-o.y,z-o.z};}
 V operator*(F s)const{return{x*s,y*s,z*s};}
 V operator*(V s)const{return{x*s.x,y*s.y,z*s.z};}
};
F sat(F a){return max(0.f,min(1.f,a));}
template<typename T>T mix(T a,T b,F d){return a+(b-a)*d;}
F smooth(F t){return t*t*(3-2*t);}
F fade(F lo,F hi,F t){return smooth(sat((t-lo)/(hi-lo)));}
F dot(V v,V u){return v.x*u.x+v.y*u.y+v.z*u.z;}
V normalize(V v){return v*(1/sqrtf(dot(v,v)));}
unsigned rng(unsigned x){
 x ^= x>>16; x*=0x7feb352d; x^=x>>15; x*=0x846ca68b; x^=x>>16; return x;
}
F randomVal(unsigned x){return rng(x)*2.3283064e-10f;}
F field[128*128+128*128];
F noise(V p){
 int i=floorf(p.x),j=floorf(p.y),k=floorf(p.z);
 F x=smooth(p.x-i),y=smooth(p.y-j),z=smooth(p.z-k);
 int n=(i+j*128+k*5399)&16383;
 const F* a=field+n;
 return mix(mix(mix(a[0],a[1],x),mix(a[128],a[129],x),y),mix(mix(a[5399],a[5400],x),mix(a[5527],a[5528],x),y),z);
}
F fbm(V q,int octaves,F decay=.53f){
 F f=0,w=1;
 for(int i=0;i<octaves;i++){
   f+=noise(q)*w;
   q={q.z*2.037f+1.3f,q.x*2.013f+5.1f,q.y*2.01f};
   w*=decay;
 }
 return f;
}
int mode=0;
struct Sphere{V p;F r;};
Sphere masses[][8]={
 {{{-.54f,-.12f,0},.18f}, {{-.34f,-.06f,.04f},.25f}, {{-.13f,.07f,0},.277f}, {{.1f,.022f,0},.198f},{{.25f,-.062f,.04f},.24f},{{.44f,-.086f,-.01f},.15f},{{.57f,-.134f,0},.132f},{{.0f,-.138f,-.04f},.21f}},
 {{{-.57f,-.07f,0},.202f}, {{-.36f,-.16f,.04f},.163f}, {{-.21f,-.114f,0},.18f}, {{.034f,-.05f,0},.226f},{{.285f,.04f,.15f},.294f},{{.475f,-.056f,-.01f},.19f},{{.615f,-.084f,0},.125f},{{.31f,-.128f,-.096f},.175f}}
};
F density(V p,int octaves) {
 if(mode==3){
   F h=p.y+.13f+noise(p*.92f)*.095f+noise(p*2.82f)*.026f;
   if(h<-.32f||h>.46f)return 0;
   V q=p+V{.01f,0,1.2f};
   F n=fbm(q*1.5f,3,.59);
   F r=.12f-abs(h-.03f)+.105f*n;
   if(r<-.071f)return 0;
   return sat(14*(r+.055f*fbm(q*8.f,octaves,.64f)-.026f));
 }
 V q=p+V{7.6f*mode,1.3f,0};
 if(mode==2){
   F t=p.y+.02f-.112f*p.x-.079f*noise(q*3.0f);
   F r=1.f-1.4f*p.x*p.x-22.f*t*t-p.z*p.z*16.f;
   if(r<-.8f)return 0;
   return sat(.75f*(r-.51f+.74f*fbm(q*V{3,10,6},octaves,.67f)));
 }
 F r=-1;
 for(auto& sphere:masses[mode]){
   V d=p-sphere.p;
   r=max(r,sphere.r-sqrtf(dot(d,d)));
 }
 r=min(r,p.y+.247f+.046f*noise(q*5.f));
 if(r<-.151f)return 0;
 F n=fbm(q*7.7f,octaves,.605f);
 return sat((r+.086f*n-.017f)*14);
}
struct Pixel {V rgb; F alpha;};
V sun=normalize({-1.44f,.69f,-.19f});
Pixel render(F x,F y,F jitter){
 V ray={0,0,1}, cam={x,y,-.45f};
 F start=0,end=.86f,ds=.0067f,ext=42;
 V sky={};
 if(mode==3){
   // Ray through the cloud deck, down positive z.
   ray={x,y+.067f,1};
   cam={5.36f,.59f,1.53f};
   F t=fade(.538f,-.109f,y);
   V high=mix(V{33,72,143},V{65,112,186},sat((.59f-y)*1.49f));
   sky=mix(high,V{176,207,241},powf(t,2.3f));
   F glow=dot(normalize(ray),normalize({-1,.2f,1}));
   sky=sky+V{42,38,27}*powf(sat(glow),5);
   V q={x*1.7f+6,y*5.f+1.f,.3f};
   sky=mix(sky,V{244,248,255},.125f*fade(.32f,1.4f,fbm(q+V{0,.33f*noise(q),.11f},8,.63f)));
   sky=mix(sky,V{202,218,235},.7f*fade(.032f,-.105f,y));
   if(ray.y>-.005f)return {sky,1};
   start=-.126f/ray.y;
   end=min(19.f,-.968f/ray.y);
   if(start>end)return {sky,1};
   ds=.013f; ext=29;
 }
 if(mode==2){ds=.014f;ext=12;}
 F tr=1;
 V c{};
 for(F t=start+ds*jitter;t<end&&tr>.005f;t+=ds){
   if(mode==3)ds=.004f+.0024f*t;
   V p=cam+ray*t;
   F d=density(p,mode==3&&t>4?4:7);
   if(d<.001f)continue;
   F occ=0;
   F s=0,st=.012f;
   for(int i=0;i<7;i++){
     occ+=density(p+sun*(s+st*.5f),i<3?4:2)*st;
     s+=st;st*=1.58f;
   }
   F light=.56f*expf(-occ*25.f)+.44f*expf(-occ*5.8f);
   F altitude=sat(.44f+p.y*1.6f);
   V shadow=mix(V{90,115,154},V{159,183,215},altitude);
   V color=mix(shadow,V{270,269,266},light);
   if(mode==2)color=mix(color,V{238,246,255},.46f);
   if(mode==3){
      color=mix(V{167,188,220},color,1.10f);
      color=mix(color,sky,1-expf(-.115f*(t-.6f)));
   }
   F alpha=1-expf(-ext*ds*d);
   c=c+color*(alpha*tr);
   tr*=1-alpha;
 }
 if(mode==3)return {c+sky*tr,1};
 return {c*(1/max(.0001f,1-tr)),(1-tr)*fade(.998f,.80f,abs(x))*fade(.56f,.424f,abs(y))};
}
int main(int argc,char**argv){
 for(int i=0;i<32768;i++)field[i]=randomVal(i&16383)*2-1;
 const char*names[]={"cumulus.webp","bank.webp","wisp.webp","sky.webp"};
 for(mode=argc>1?atoi(argv[1]):0;mode<(argc>1?atoi(argv[1])+1:4);mode++){
   int k=argc>2?atoi(argv[2]):1;
   int w=(mode==3?2304:1280)/k,h=(mode==3?1440:720)/k;
   vector<unsigned char> out(w*h*4); vector<thread> workers;
   atomic<int> row(0);
   for(int i=0;i<7;i++)workers.emplace_back([&](){
     for(int j=row++;j<h;j=row++){
       for(int i=0;i<w;i++){
          int id=i+j*w;
          Pixel color={{},0};
          F phase=randomVal(id);
          for(int sample=0;sample<4;sample++){
             F jitter=phase+.25f*sample;
             Pixel sub=render((2.f*i+.5f+(sample&1)-w)/w,(h-2.f*j-.5f-(sample>>1))/w,jitter-floorf(jitter));
             color.rgb=color.rgb+sub.rgb*sub.alpha;
             color.alpha+=sub.alpha;
          }
          color.rgb=color.rgb*(1/max(.00001f,color.alpha));
          color.alpha*=.25f;
          auto* o=out.data()+4*id;
          F dither=randomVal(id+10432);
          o[0]=clamp(int(color.rgb.x+dither),0,255);
          o[1]=clamp(int(color.rgb.y+dither),0,255);
          o[2]=clamp(int(color.rgb.z+dither),0,255);
          o[3]=clamp(int(255*color.alpha+.5f),0,255);
       }
     }
   });
   for(auto&t:workers)t.join();
   uint8_t*data;
   size_t n=WebPEncodeRGBA(out.data(),w,h,4*w,94,&data);
   FILE*f=fopen(names[mode],"wb");fwrite(data,1,n,f);fclose(f);WebPFree(data);
   fprintf(stderr,"%s: %lu bytes\n",names[mode],n);
 }
}
