"""ASTRA English voice bank. Python 3.10+ and FFmpeg with libvorbis."""
import base64, argparse, array, getpass, hashlib, json, math, os, random, subprocess, sys, wave
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

ROOT=Path(__file__).resolve().parent
RATE=24000
MODEL='google/gemini-2.5-pro-tts'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def synth(body,key):
    req=Request('https://openrouter.ai/api/v1/audio/speech',data=body,
                headers={'Content-Type':'application/json','Authorization':'Bearer '+key})
    try:
        with build_opener(NoRedirect).open(req,timeout=100) as r:
            if not r.headers.get_content_type().startswith(('audio/','application/octet-stream')):
                raise SystemExit('Beklenmeyen yanıt, üretim durdu.')
            return r.read(RATE*32)
    except HTTPError as e:
        raise SystemExit(f'OpenRouter HTTP {e.code}. Anahtarı, krediyi ve modeli kontrol et.')
    except URLError as e:
        raise SystemExit(f'OpenRouter bağlantısı kurulamadı. {e.reason}')

def ff(data,*args):
    return subprocess.check_output(['ffmpeg','-v','error','-f','s16le','-ar',str(RATE),
        '-ac','1','-i','pipe:0',*args,'pipe:1'],input=data)

def samples(data):
    a=array.array('h',data)
    if sys.byteorder!='little': a.byteswap()
    return a

def render(data,role,uid,fragment=False):
    if len(data)%2 or not RATE*.4<len(data)<RATE*32 or data[:4] in (b'RIFF',b'OggS',b'fLaC'):
        raise ValueError('Beklenen biçim mono 24 kHz signed PCM16')
    a=samples(data)
    if max(map(abs,a))<130: raise ValueError('Sessiz kayıt')
    # Preserve breaths and quiet consonants on either side of the utterance.
    edge=max(60,max(map(abs,a))*.007)
    i=next(i for i,x in enumerate(a) if abs(x)>edge)
    j=next(i for i,x in enumerate(reversed(a)) if abs(x)>edge)
    data=data[max(0,i-(600 if fragment else 2400))*2:(len(a)-max(0,j-(840 if fragment else 3600)))*2]
    radio=role!='system'
    filt=('highpass=f=285:p=2,lowpass=f=3650:p=2,equalizer=f=1850:t=q:w=1.2:g=2.8'
          if radio else 'highpass=f=115,lowpass=f=8500')
    audio=samples(ff(data,'-af',filt+',acompressor=threshold=0.065:ratio=3:attack=4:release=95','-f','s16le'))
    rms=math.sqrt(sum(x*x for x in audio)/max(1,len(audio)))
    if rms<25: raise ValueError('Düşük sinyal')
    gain=min(24,4200/rms)
    out=array.array('h')
    rng=random.Random(uid)
    low=base=0
    pre,post=(2040,3840) if radio else (360,960)
    if fragment: pre=post=0
    for k in range(-pre,len(audio)+post):
        x=audio[k]*gain if 0<=k<len(audio) else 0
        if radio:
            low+=.57*(rng.uniform(-1,1)-low)
            base+=.12*(low-base)
            tail=k-len(audio)
            amp=110 if role!='deck' else 180
            if k<0: amp+=2400*math.exp(-(k+pre)/410)
            if tail>=0: amp+=2000*math.exp(-tail/950)
            click=min(k+pre,tail-1550 if tail>=1550 else 9999)
            x=15800*math.tanh(x/15800)+(low-base)*amp
            if not fragment: x+=4100*math.exp(-click/95)*math.sin(click*.31)
        fade=min(1,(k+pre)/12,(len(audio)+post-k)/300)
        out.append(round(max(-30000,min(30000,x*fade))))
    if sys.byteorder!='little': out.byteswap()
    return out.tobytes()

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--demo',action='store_true')
    p.add_argument('--offline',action='store_true',help='Sadece kayıtlı PCM dosyalarını işle')
    p.add_argument('--check',action='store_true',help='Anahtarsız ve ücretsiz bağlantı testi')
    p.add_argument('--fixed-only',action='store_true',help='Sadece sabit replikler')
    args=p.parse_args()
    if args.check:
        try:
            with build_opener(NoRedirect).open('https://openrouter.ai/api/v1/audio/speech/models',timeout=15) as r:
                models=json.load(r)['data']
                if not any(m.get('id')==MODEL for m in models):
                    raise SystemExit('Bağlantı var ancak model listede yok.')
                print('OpenRouter OK',MODEL)
                return
        except URLError as e:
            raise SystemExit(f'OpenRouter bağlantısı kurulamadı. {e.reason}')
    bank=json.loads((ROOT/'lines.json').read_text())
    lines=bank['lines']
    if args.demo:
        lines=[r for r in lines if r[0] in ('check','read','crew','rolling','up','welcome','lights','home')]
    fixed=[r[0] for r in lines]
    if not args.fixed_only:
        tokens=dict(enumerate('zero one two three four five six seven eight nine'.split()))
        lines += [('d'+str(i),'control',word) for i,word in tokens.items()]
        lines += [(w,'control',w) for w in ('point','north','south','east','west')]
        lines += [('coordIntro','control','Astra One, copy coordinates.'),
                  ('numIntro','control','Astra One, reference number...')]
    dest=ROOT/'output'
    cache=ROOT/'raw'
    for folder in (dest,cache): folder.mkdir(exist_ok=True)
    key=None
    reel=bytearray()
    manifest={}
    clips={}
    for uid,role,text in lines:
        fragment=uid not in fixed
        voice,direction=bank['cast'][role]
        if fragment:
            direction+=' Read this one fragment once, as part of a continuous numeric readback. Level pitch, no emphasis, no extra words.'
        elif role!='system':
            direction+=' Say the entire transmission in one natural take. Let the callsign breathe, pause briefly at commas and take a half beat between sentences. No dramatic announcer cadence.'
        prompt=bank['style']+' '+direction+' Speak only the following line, verbatim:\n'+text
        body=json.dumps(dict(model=MODEL,voice=voice,input=prompt,response_format='pcm')).encode()
        path=cache/(uid+'-'+hashlib.sha256(body).hexdigest()[:16]+'.pcm')
        print(uid,text,flush=True)
        if not path.exists():
            if args.offline: raise SystemExit('Eksik kayıt: '+uid)
            if not key: key=os.getenv('OPENROUTER_API_KEY') or getpass.getpass('OpenRouter API key: ').strip()
            if not key: raise SystemExit('Anahtar gerekli.')
            data=synth(body,key)
            tmp=path.with_suffix('.tmp')
            tmp.write_bytes(data)
            tmp.replace(path)
        pcm=render(path.read_bytes(),role,uid,fragment)
        if len(pcm)/48000>max(3,len(text.split())*.65+1.5):
            raise SystemExit(f'Beklenenden uzun kayıt. Talimat okunmuş olabilir. Kontrol et: {path}')
        (dest/(uid+'.ogg')).write_bytes(ff(pcm,'-c:a','libvorbis','-q:a','6','-f','ogg'))
        clips[uid]=base64.b64encode((dest/(uid+'.ogg')).read_bytes()).decode()
        if fragment: continue
        if reel:
            pause=random.Random(uid).uniform(.95,1.6)
            if uid in ('check','rolling','lift','coast','rain','weak','return','stall'): pause+=.85
            reel.extend(bytes(round(pause*RATE)*2))
        manifest[uid]=dict(role=role,text=text,start=round(len(reel)/48000,3),seconds=round(len(pcm)/48000,3))
        reel.extend(pcm)
    name='demo' if args.demo else 'reel'
    with wave.open(str(dest/(name+'.wav')),'wb') as w:
        w.setparams((1,2,RATE,0,'NONE','NONE'))
        w.writeframes(reel)
    (dest/(name+'.json')).write_text(json.dumps(manifest,indent=2))
    page=(ROOT/'player.html').read_text().replace('/*RADIO*/',(ROOT/'radio.js').read_text())
    payload='const bank='+json.dumps(clips)+', ids='+json.dumps(fixed)
    (dest/(name+'.html')).write_text(page.replace('/*DATA*/',payload))
    print(dest/(name+'.html'))
    print(dest/(name+'.wav'))
if __name__=='__main__': main()
