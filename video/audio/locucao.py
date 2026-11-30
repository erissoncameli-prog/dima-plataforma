"""Gera a locução de cada cena e mede as palavras com o Whisper.

Duas fontes de voz:
  · elevenlabs (v2): vozes brasileiras da biblioteca da ElevenLabs (Elvis = locutor, Carla = locutora), modelo
    eleven_multilingual_v2. A chave fica nos segredos do ambiente (o proxy põe o cabeçalho xi-api-key) ou em
    ELEVENLABS_API_KEY; nunca no código. O MP3 de cada cena fica em <build>/voz-eleven/ com o texto ao lado:
    rodar de novo só gasta crédito na cena cujo texto ou voz mudou.
  · <pasta-dos-modelos> (v1): Kokoro-82M offline (pf_dora / pm_alex), ver baixar_modelos.sh.

uso: python audio/locucao.py elevenlabs [roteiro.json] [build]
      corte de 30 s: python audio/locucao.py elevenlabs roteiro-30s.json build/corte30
saída: <build>/voz/<cena>.wav e <build>/locucao.json (duração e tempo de cada palavra, para as legendas)
"""
import json, sys, os, re, unicodedata, subprocess, hashlib, urllib.request
from math import gcd
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
M = sys.argv[1]
ROT = sys.argv[2] if len(sys.argv) > 2 else 'roteiro.json'
BD = os.path.join(RAIZ, sys.argv[3] if len(sys.argv) > 3 else 'build')
OUT = os.path.join(BD, 'voz'); os.makedirs(OUT, exist_ok=True)
R = json.load(open(os.path.join(RAIZ, ROT), encoding='utf-8'))
VEL = {'alex': 1.0, 'dora': 1.06}

def aparar(a, sr, lim=0.012, folga=0.06):
    idx = np.where(np.abs(a) > lim)[0]
    if not len(idx): return a
    i0 = max(0, idx[0] - int(folga * sr)); i1 = min(len(a), idx[-1] + int(folga * 2 * sr))
    return a[i0:i1]

ELEVEN = M == 'elevenlabs'
# vozes da biblioteca da ElevenLabs adicionadas à conta (papel → voice_id)
VOZ_ELEVEN = {'alex': ('zNEsdgTUa3ndwKry8Xcq', 'Elvis - Resonating, Deep and Engaging'), 'dora': ('x8FWrDHAK5xiFTJLpnHq', 'Carla - Rural, Dynamic and Articulate')}
AJUSTE_ELEVEN = {'stability': 0.5, 'similarity_boost': 0.75, 'style': 0.15, 'use_speaker_boost': True}
VELOC_ELEVEN = {'alex': 1.06, 'dora': 1.1}           # ajuste de velocidade da própria ElevenLabs (0,7–1,2)

def frases(texto, lim=180):
    """Texto longo vira blocos de frases inteiras (a fala longa numa chamada só às vezes pula um trecho)."""
    partes, bl = [], ''
    for f in re.split(r'(?<=[.?!:])\s+', texto.strip()):
        if bl and len(bl) + len(f) > lim: partes.append(bl); bl = f
        else: bl = (bl + ' ' + f).strip()
    return partes + [bl]

def eleven_bloco(texto, papel, antes, depois):
    vid = VOZ_ELEVEN[papel][0]
    aj = dict(AJUSTE_ELEVEN, speed=VELOC_ELEVEN[papel])
    pasta = os.path.join(BD, 'voz-eleven'); os.makedirs(pasta, exist_ok=True)
    chave = hashlib.sha256(json.dumps([texto, vid, aj, antes, depois]).encode()).hexdigest()[:16]
    mp3 = os.path.join(pasta, f'{chave}.mp3')
    if not os.path.exists(mp3):
        corpo = {'text': texto, 'model_id': 'eleven_multilingual_v2', 'language_code': 'pt', 'voice_settings': aj}
        if antes: corpo['previous_text'] = antes
        if depois: corpo['next_text'] = depois
        req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128', data=json.dumps(corpo).encode(),
              headers={'Content-Type': 'application/json', 'xi-api-key': os.environ.get('ELEVENLABS_API_KEY', 'proxy-injected')})
        open(mp3 + '.tmp', 'wb').write(urllib.request.urlopen(req, timeout=120).read()); os.replace(mp3 + '.tmp', mp3)
        open(mp3[:-4] + '.txt', 'w', encoding='utf-8').write(texto)
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-f', 'f32le', '-ac', '1', '-ar', '44100', '-'], capture_output=True, check=True).stdout
    return aparar(np.frombuffer(pcm, np.float32).copy(), 44100)

def eleven(texto, papel):
    bl = frases(texto)
    pausa = np.zeros(int(0.22 * 44100), np.float32)
    partes = []
    for i, t in enumerate(bl):
        partes += [eleven_bloco(t, papel, ' '.join(bl[:i]), ' '.join(bl[i + 1:])), pausa]
    return np.concatenate(partes[:-1]), 44100

if not ELEVEN:
    # vozes do Kokoro (onnx-community) → npz que o kokoro-onnx lê
    vz = {v: np.fromfile(f'{M}/{v}.bin', dtype=np.float32).reshape(-1, 1, 256) for v in R['vozes'].values()}
    np.savez(f'{M}/voices.npz', **vz)
    from kokoro_onnx import Kokoro
    k = Kokoro(f'{M}/kokoro-v1.0.onnx', f'{M}/voices.npz')

from faster_whisper import WhisperModel
asr = WhisperModel('small', device='cpu', compute_type='int8')
norm = lambda s: re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode())

saida = []
for c in R['cenas']:
    a, sr = eleven(c['texto'], c['voz']) if ELEVEN else k.create(c['texto'], voice=R['vozes'][c['voz']], speed=VEL[c['voz']], lang='pt-br')
    a = aparar(a.astype(np.float32), sr)
    arq = os.path.join(OUT, c['id'] + '.wav'); sf.write(arq, a, sr)
    g = gcd(sr, 16000); a16 = resample_poly(a, 16000 // g, sr // g).astype(np.float32)
    segs, _ = asr.transcribe(a16, language='pt', beam_size=5, word_timestamps=True, initial_prompt=c['texto'])
    pal = [{'w': w.word.strip(), 'ini': round(w.start, 3), 'fim': round(w.end, 3)} for s in segs for w in s.words]
    for i in range(len(pal) - 1, 0, -1):                     # "e" + "-mail" → "e-mail"
        if pal[i]['w'].startswith('-'): pal[i - 1]['w'] += pal[i]['w']; pal[i - 1]['fim'] = pal[i]['fim']; del pal[i]
    ouvido = ' '.join(p['w'] for p in pal)
    # palavras do texto original (com acento e pontuação certos) sobre os tempos medidos
    orig = c['texto'].split()
    if len(orig) == len(pal):
        for p, o in zip(pal, orig): p['w'] = o
    ok = norm(ouvido) == norm(c['texto'])
    saida.append({'id': c['id'], 'voz': c['voz'], 'texto': c['texto'], 'arquivo': f"voz/{c['id']}.wav", 'dur': round(len(a) / sr, 3), 'palavras': pal, 'conferido': ok})
    print(f"{'✓' if ok else '≠'} {c['id']:11s} {len(a)/sr:5.2f}s  {ouvido}")

json.dump(saida, open(os.path.join(BD, 'locucao.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('total', round(sum(s['dur'] for s in saida), 1), 's')
