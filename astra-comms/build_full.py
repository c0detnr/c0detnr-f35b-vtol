import json
from pathlib import Path
root=Path(__file__).parent
demo=(root/'ASTRA-Night-Shift.html').read_text()
data=json.loads((root/'lines.json').read_text())
cast=data['cast']
lines=[]
for i,(uid,role,text) in enumerate(data['lines']):
    lines.append([role.upper(),cast[role][0],text,round(1.1+(i*17%8)*.1,2),uid])
for uid,word in zip(['d'+str(i) for i in range(10)]+['point','north','south','east','west','coordIntro','numIntro'],
    'zero one two three four five six seven eight nine point north south east west'.split()+['Astra One, copy coordinates.','Astra One, reference number...']):
    lines.append(['PART','Kore',word,.55,uid])
s=demo[:demo.index('const lines=')].replace('Gece vardiyası · 3 ses · 8 replik','6 ses · 40 replik · 17 sayı ve koordinat parçası').replace('üzerinden 8','üzerinden en fazla 57').replace('Demoyu üret','Tüm sesleri üret').replace('max="8"','max="57"').replace('WAV indir','Dinleme WAV').replace('<audio id=', '<p><a id="zip" hidden download="ASTRA-Voices.zip">Ses paketini indir</a></p><audio id=')
s+='const lines='+json.dumps(lines,ensure_ascii=False,indent=1)+'\n'
s+=demo[demo.index('const $='):demo.index('async function main()')]
s=s.replace('function radio(a){','function radio(a,part=false){').replace(' const click=.16',' const click=part?0:.16').replace('const level=.004','const level=part?0:.004').replace(' return b\n}', ' return part?b.slice(2160,2160+a.length):b\n}')
s=s.replace('const direction={',"""const direction={
 Fenrir:'American wingman. Crisp, understated and conversational with dry humor.',
 Algenib:'American deck chief. Weathered low voice, clear and direct, slightly projecting.',
 Aoede:'Neutral female American cockpit annunciator. Even and precise. No added words.',""")
s=s.replace('take(key,voice,text)','take(key,voice,text,role)').replace('const input=direction[voice]+',"""const input=direction[voice]+(role==='PART'?' A single fragment from a numeric readback. Level pitch. Read only this fragment once. No extra words.\\n':role==='SYSTEM'?' Speak this short alert once, verbatim.\\n':""").replace("verbatim:\\n'+text","verbatim:\\n')+text").replace('b.byteLength<12000','b.byteLength<4800')
s+=(root/'full.js').read_text()+'\n</script></html>\n'
(root/'ASTRA-Full.html').write_text(s)
