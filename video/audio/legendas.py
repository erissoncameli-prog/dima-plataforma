"""Gera saida/legendas<sufixo>.srt a partir de <build>/linha.json.  uso: python audio/legendas.py [build] [sufixo]
Uma legenda por frase (mesmo corte da legenda na tela: ponto, dois-pontos, vírgula depois de 8 palavras, no máximo 14)."""
import json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L = json.load(open(os.path.join(R, sys.argv[1] if len(sys.argv) > 1 else 'build', 'linha.json'), encoding='utf-8'))
SUF = sys.argv[2] if len(sys.argv) > 2 else ''
def tc(s): h, s = divmod(s, 3600); m, s = divmod(s, 60); return f'{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)):03d}'.replace(',1000', ',999')
out = []
for c in L['cenas']:
    ps = c['palavras']; blocos = [[]]
    for i, p in enumerate(ps):
        b = blocos[-1]; b.append(p)
        if ((re.search(r'[.:;?!]$', p['w']) and len(b) >= 4) or (p['w'].endswith(',') and len(b) >= 8) or len(b) >= 14) and i < len(ps) - 1: blocos.append([])
    for k, b in enumerate(blocos):
        fim = blocos[k + 1][0]['ini'] - .05 if k + 1 < len(blocos) else b[-1]['fim'] + .3
        out.append(f"{len(out) + 1}\n{tc(b[0]['ini'])} --> {tc(fim)}\n{' '.join(p['w'] for p in b)}\n")
os.makedirs(os.path.join(R, 'saida'), exist_ok=True)
open(os.path.join(R, 'saida', f'legendas{SUF}.srt'), 'w', encoding='utf-8').write('\n'.join(out))
print('ok', len(out))
