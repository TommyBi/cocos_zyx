from instruments import *
# Roots, fifths, close guitar voicings. Keep the melody in a separate, higher register.
voicings={
'C':'C2 G2 E3 G3 C4','C6':'C2 G2 E3 A3 C4','CM':'C2 G2 E3 G3 B3','C/E':'E2 G2 E3 G3 C4',
'Cs':'C2 G2 F3 G3 Bb3','C7':'C2 G2 E3 G3 Bb3','Cm':'C2 G2 Eb3 G3 Bb3','Co':'C#2 G2 E3 G3 Bb3',
'D':'D2 A2 F#3 A3 D4','D6':'D2 A2 F#3 A3 B3','Dm':'D2 A2 F3 A3 C4','D7':'D2 A2 F#3 A3 C4',
'Dm6':'D2 A2 F3 A3 B3','D/F#':'F#2 A2 F#3 A3 D4','Ds':'D2 A2 G3 A3 C4','DM':'D2 A2 F#3 A3 C#4',
'Em':'E2 B2 G3 B3 D4','E7':'E2 B2 G#3 B3 D4','Em/B':'B1 E2 G3 B3 D4','E/G#':'G#2 B2 G#3 B3 D4',
'F':'F2 C2 F3 A3 C4','Fm':'F2 C2 F3 Ab3 C4','F6':'F2 C2 F3 A3 D4','FM':'F2 C2 E3 A3 C4',
'F#m':'F#2 C#2 E3 A3 C#4','Fo':'F#2 C2 F#3 A3 C4','F7':'F2 C2 Eb3 A3 C4','F/A':'A2 C2 F3 A3 C4',
'G':'G2 D2 D3 G3 B3','G6':'G2 D2 E3 G3 B3','GM':'G2 D2 F#3 B3 D4','G7':'G2 D2 F3 G3 B3',
'Gm':'G2 D2 F3 Bb3 D4','G/B':'B1 D2 D3 G3 B3','Gs':'G2 D2 F3 A3 C4','G9':'G2 D2 F3 A3 B3',
'A':'A2 E2 E3 A3 C#4','Am':'A2 E2 E3 G3 C4','A7':'A2 E2 E3 G3 C#4','As':'A2 E2 E3 G3 D4',
'Am/C':'C2 E2 E3 A3 C4','Bm':'B1 F#2 F#3 A3 D4','B7':'B1 F#2 F#3 A3 D#4',
'Bb':'Bb1 F2 F3 A3 D4','Bb6':'Bb1 F2 F3 G3 D4'}
def chord(name):return [midi(x) for x in voicings[name].split()]
def beat(s,b):
    v=s.num
    phrase=b%8;light=b in [7,15,23];l=.85 if 8<=b<=9 else 1
    # The second and fourth beats sit just behind the bass. Soft notes vary with the phrase.
    kicks={8:[(0,1),(1.5,.54),(2,.85),(3.5,.46)],
           9:[(0,.9),(.75,.52),(2,.9),(2.75,.58)],
           10:[(0,1),(1.75,.61),(2.5,.86)]}[v]
    for t,g in kicks:
        if light and t>=2.5 or (v==8 and (b%2==1 and t==1.5 or b%2==0 and t==3.5)):continue
        s.hit(b,t,'kick',g*l)
    if v==10 and phrase in (2,6):s.hit(b,3.5,'kick',.39)
    for t,g in [(1,.283),(3,.328)]:
        if not (light and t==3):
            s.hit(b,t,'brush',g*l*(.52 if v==10 else 1),.021 if v!=9 else .013)
            if v==10:
                s.hit(b,t,'skin',.25,.014)
                s.hit(b,t-.21,'drag',.044 if t==3 else .019)
    if b%2==0 and v!=9:s.hit(b,2.75,'brush',.068,.013)
    if v==8 and b%2==1:s.hit(b,2.57,'drag',.022)
    if light:
        s.hit(b,2.75,'drag',.048)
        s.hit(b,3.5,'brush',.18,.009)
    swingVol={8:[.63,.26,.92,.54,.6,.25,.99,.47],9:[.57,.84,.47,.8,.57,.76,.42,.89],10:[.75,.59,.85,.37,.63,.53,.98,.29]}[v]
    for j,amp in enumerate(swingVol):
        if light and j==7 or (v==10 and j in (3,5) and b%2==1):continue
        open_=j==7 and b%4==2
        s.hit(b,j*.5,'open' if open_ else 'sand',amp*.195*l,.004)
    if v==9:
        for t,g in ([(.5,.31),(1.75,.48),(3,.25)] if b%2==0 else [(.75,.19),(1.5,.28),(2.5,.49)]):
            s.hit(b,t,'skin',g,.011)
    if v==10 and b%4==3:s.hit(b,3.25,'muted',.23)
def play(num,title,bpm,swing,sequence,lines,gains,answers):
    comp=sequence.split()
    assert len(comp)==len(lines)*2==48
    s=Band(num,title,bpm,swing)
    for b in range(24):
        beat(s,b)
        for half in (0,1):
            i=b*2+half;v=chord(comp[i]);nxt=chord(comp[(i+1)%len(comp)])
            beat0=half*2;end=b%8==7 and half
            # Each two-beat harmonic cell gets a stable root plus a lighter syncopated response.
            arrival=[-.006,-.001,.002,.005][i%4]
            bass_d={8:[1.13,.85,1.27,.86],9:[.588,.641,.634,.604],10:[1.23,.88,.943,1.4]}[num][i%4]
            s.note('bass',b,beat0,v[0],bass_d,1 if not half else .893,'bass',arrival)
            if num==9:
                if not end:s.note('bass',b,beat0+.75,v[1],.51,.594,'bass')
                if i%4==3:s.note('bass',b,beat0+1.5,v[0],.27,.53,'bass')
            elif num==8:
                if i%4!=2:s.note('bass',b,beat0+1.5,v[1] if i%4==0 else nxt[0]+(2 if nxt[0]<=40 else -2),.309,.508,'bass')
            else:
                if i%4!=3:s.note('bass',b,beat0+1.5,v[1],.368,.571,'bass')
            section=b//8
            if num==8:
                pats=[[(.5,.28,.83),(1.5,.245,.58)],[(.5,.276,.73),(1,.59,.42)],[(.5,.278,.87)],[(0,.427,.61),(1,.33,.634)]]
                if section==1:pats=[[(0,.72,.54),(1.5,.29,.791)],[(.5,.44,.778)],[(.5,.31,.694),(1.5,.225,.582)],[(.5,.38,.69)]]
            elif num==9:
                pats=[[(0,.459,.628),(.75,.295,.843),(1.5,.333,.654)],[(.5,.294,.738),(1.25,.42,.83)],
                      [(0,.386,.69),(.75,.346,.755)],[(0,.398,.604),(.75,.27,.85),(1.5,.26,.57)]]
            else:
                pats=[[(.5,.355,.91),(1.75,.193,.569)],[(.5,.609,.783)],[(.75,.492,.76),(1.5,.248,.56)],[(.5,.327,.92),(1.25,.401,.613)]]
            if end:pats[i%4]=[(.5,.38,.651)]
            for t,d,level in pats[i%4]:
                voicing=v[2:] if t<1.12 else v[2:4]
                if num==10 and len(voicing)>2:
                    # Leave the two upper strings resonating through the next bass note.
                    for j,p in enumerate(voicing):
                        s.note('guitar',b,beat0+t+.165*j,p,d+.247,.825*level*(1-.09*j),'chop',.013)
                else:s.chord(b,beat0+t,voicing,d,level,'chop')
            if num!=10:
                # Keys are backing chords only. The piano never doubles the tune.
                if (not half and b%4!=1) or (half and b%4 in [1,2]):
                    timing=0 if not half else .5
                    s.chord(b,beat0+timing,v[2::2],1.24 if not half else .92,.52 if not half else .42,'keys' if num==8 else 'ep')
        s.melody(b,lines[b],(.949 if b<8 else .99 if b<16 else 1.035)*[1,.894,.994,.867][b%4])
        if b in answers:
            for row in answers[b].split():
                t,n,d=row.split('/')
                s.note('guitar',b,float(t),n,float(d),.785,'phrase',.022)
    s.printmix(gains)

def rocker():
    # Four-note rising idea (E G A G), then a descending reply. Always return to the original register.
    call='0/E4/.675/.97 1/G4/.34/.859 1.5/A4/.82/.94 2.5/G4/1.067/.84'
    answer='0/E4/.755/.88 1/D4/.41/.691 1.5/C4/1.52/.979'
    turn='0/F4/.709/.89 1/E4/.34/.68 1.5/D4/1.18/.861'
    opening=[call,answer,call,turn,
             '0/A4/.63/.847 1/G4/.31/.663 1.5/E4/1.37/.934',
             '0/G4/.663/.843 1/E4/.38/.69 1.5/D4/1.38/.83',
             '0/C4/.64/.71 1/D4/.314/.621 1.5/E4/.74/.938 2.5/G4/.512/.775',
             '0/D4/1.58/.876']
    middle=['0/A4/.703/1 1/G4/.318/.667 1.5/A4/1.38/.912',
            '0/C5/.942/.866 1.5/A4/.57/.825 2.5/G4/.81/.729',
            '0/E4/.673/.866 1/D4/.337/.616 1.5/E4/1.45/.849',
            '0/G4/1.53/.921 2.5/E4/.61/.653',
            '0/F4/.681/.858 1/A4/.324/.757 1.5/C5/.818/.817 2.5/A4/.78/.764',
            '0/G4/.82/.875 1.5/E4/1.41/.788',
            '0/F4/.74/.862 1/E4/.38/.664 1.5/D4/1.49/.812',
            '0/B3/1.15/.81 2.5/C4/.354/.55 3/D4/.56/.67']
    end=opening[:4]+[opening[4],opening[5],
             '0/E4/.67/.834 1/G4/.31/.7 1.5/A4/.774/.904 2.5/G4/.371/.718 3/E4/.58/.695',
             '0/D4/.7/.79 1/C4/1.71/.962']
    play(8,'摇椅上的午后',92,.606,
    '''C6 Am G C C/E Am Dm G7 F6 C/E G6 Am Dm C/E Gs G7
       F F6 F/A G C/E Am Em Am FM F6 Em Am Dm Dm G G7
       C6 Am G C C/E Am Dm G7 F6 C/E G6 Am CM Am Gs C''',
       opening+middle+end,[-24.8,-27.56,-31.5,-37.6,-30.7,-41.25],
       {1:'3.18/G3/.288 3.53/B3/.311',3:'3/B3/.315 3.52/D4/.323',7:'2.5/G3/.374 3/B3/.31 3.5/D4/.334',
        10:'3/G3/.315 3.5/B3/.317',13:'3/A3/.356 3.5/C4/.328',17:'3.18/G3/.288 3.53/B3/.311',19:'3/B3/.315 3.52/D4/.323'})

def icedtea():
    # Two repeated pickup notes then a skip upwards, answered one step lower.
    head='0/D4/.318/.771 .5/D4/.38/.78 1.5/G4/.701/.952 2.5/B4/1.17/.897'
    reply='0/A4/.6/.878 1/G4/.448/.789 1.75/E4/1.502/.933'
    fall='0/A4/.604/.842 1/F#4/.42/.713 1.75/D4/1.56/.916'
    hook=[head,reply,head,fall,
       '0/E4/.34/.724 .5/E4/.406/.681 1.5/A4/.698/.926 2.5/C5/.951/.883',
       '0/B4/.776/.876 1.5/A4/.365/.681 2/G4/1.473/.884',
       '.5/E4/.43/.73 1/G4/.421/.691 1.75/A4/.635/.969 2.75/F#4/.711/.744',
       '0/G4/2.128/.961']
    bridge=['0/B4/1.409/.944 1.75/A4/.649/.824 2.75/G4/.778/.734',
       '0/E4/1.619/.936 2.5/E4/.328/.639 3/G4/.467/.724',
       '0/A4/1.486/.941 1.75/G4/.714/.81 2.75/E4/.716/.753',
       '0/D4/1.784/.908',
       '0/E4/.334/.774 .5/E4/.425/.671 1.5/G4/.728/.948 2.5/B4/.965/.845',
       '0/A4/.654/.934 1/G4/.464/.792 1.75/F#4/1.444/.853',
       '0/E4/.35/.774 .5/E4/.414/.727 1.5/A4/.756/.933 2.5/G4/.977/.743',
       '0/F#4/1.63/.868 2.75/E4/.32/.69 3.25/D4/.444/.76']
    ending=hook[:6]+['0/E4/.338/.791 .5/E4/.42/.713 1.5/A4/.76/.893 2.5/F#4/1.075/.757',hook[-1]]
    play(9,'树荫下的冰茶',99,.515,
       '''G G6 Am C6 G/B Em Am D7 Am Am Bm Em Am D7 G G6
          Em Em C6 CM Am Am G/B G C6 CM D D6 Am Am D7 D7
          G G6 Am C6 G/B Em Am D7 Am Am Bm Em Am D7 G G6''',
       hook+bridge+ending,[-24.4,-27.72,-31.36,-36.9,-31.45,-39.65],
       {3:'3.47/A3/.36',7:'2.5/D4/.366 3/B3/.37 3.5/A3/.389',11:'2.5/G3/.37 3/B3/.39',19:'3.47/A3/.36'})

def linen():
    # A longer arch over a slower backbeat. No piano or electric keys.
    head='0/F#4/1.37/.902 1.5/E4/.358/.684 2/D4/.665/.85 3/A3/.662/.795'
    answer='0/B3/.73/.831 1/D4/.387/.74 1.5/E4/1.83/.945'
    back='0/B3/.778/.827 1/C#4/.341/.715 1.5/D4/1.877/.966'
    hook=[head,answer,head,back,
       '0/G4/1.319/.956 1.5/F#4/.357/.664 2/E4/1.3/.87',
       '0/F#4/.766/.911 1/A4/.831/.84 2.5/D4/.919/.893',
       '0/B3/.744/.836 1/D4/.342/.697 1.5/E4/.723/.906 2.5/D4/.76/.77',
       '0/C#4/1.962/.917']
    bridge=['0/D4/1.314/.899 1.5/E4/.341/.694 2/F#4/1.463/.941',
       '0/A4/1.734/.965 2.5/F#4/.802/.818',
       '0/G4/1.298/.969 1.5/F#4/.384/.716 2/E4/.671/.865 3/B3/.635/.76',
       '0/D4/1.858/.927',
       '0/B3/.72/.861 1/D4/.375/.736 1.5/G4/1.491/.924',
       '0/A4/.805/.907 1/F#4/.351/.76 1.5/E4/1.568/.88',
       '0/D4/.7/.879 1/E4/.369/.709 1.5/F#4/.718/.955 2.5/D4/.974/.758',
       '0/E4/2.051/.872']
    ending=hook[:6]+['0/B3/.694/.853 1/D4/.372/.713 1.5/E4/.772/.882 2.5/C#4/.846/.803','0/D4/2.027/.985']
    play(10,'风吹白窗帘',84,.566,
       '''D Bm G6 A D/F# Bm G D G6 Em D/F# Bm Em As A A7
          Bm Bm D D Em Em G D G G D/F# A Bm Bm As A
          D Bm G6 A D/F# Bm G D G6 Em D/F# Bm Em A D D6''',
       hook+bridge+ending,[-24.2,-27.6,-31.45,None,-31.96,-42.15],
       {3:'3.5/A3/.345',7:'2.5/E3/.414 3/A3/.381 3.5/C#4/.33',11:'2.5/A3/.361 3/D4/.4',15:'3/A3/.32 3.5/C#4/.341',19:'3.5/A3/.345'})

if __name__=='__main__':
    rocker()
    icedtea()
    linen()
