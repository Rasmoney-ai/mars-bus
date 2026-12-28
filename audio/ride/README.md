# Busturen: speak og musik

`speak-og-musik.mp3` er Rasmus' speak og musik til hele busturen (fra bussen toner frem, til turen er slut), blandet til ét lydspor. Den spilles, som den er, uden bussens højttalerlyd. Speak og musik er blandet i samme forhold som i de to leverede filer (begge er sænket 1 dB). Musikfilen er allerede dæmpet under talen, ca. 13 dB under speaket, og går op i pauserne, så den skal ikke sænkes yderligere.

Skal musikken op eller ned, laves filen igen af de to originaler, som Rasmus har. Ret tallet for musikken (`[1:a]`):

```
ffmpeg -i speak.mp3 -i musik.mp3 -filter_complex "[0:a]volume=-1dB[s];[1:a]volume=-1dB[m];[s][m]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.89:level=false[o]" -map "[o]" -map_metadata -1 -b:a 160k speak-og-musik.mp3
```

Filen er 6:56 lang og følger tiderne i `docs/speak/manuskript.md`.
