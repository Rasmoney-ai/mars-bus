# Marsstøv

Den fælles stil for forløbets digitale ting: projektoverblikket, upload-siden (mars-modeller), Mars-Lab og Mars-bussen. "Marsstøv" er et foreløbigt navn.

**Kort sagt:** mørk, varm rumhimmel, kraftige overskrifter, én rød planet og få, klare farver.

## Farver

| Navn | Farve | Bruges til |
|---|---|---|
| bg | `#1a0f0c` | baggrund, og tekst på farvede flader (dark) |
| bg2 / bg3 | `#26160f` / `#361f15` | felter / kort og knapper, der hviler |
| line | `#4a2c1f` | kanter |
| ink | `#f7ede5` | tekst og hovedknappen på sider |
| soft | `#c9ada0` | forklaringer |
| mars | `#ff6a3d` | navnet, det vigtigste, Start i brillen |
| sun | `#ffd166` | beskeder, tal, det man peger på |
| mint, sky, lilac, pink, dust | `#7ee0b5` `#6fc6d0` `#b9a3ff` `#ff8fb8` `#e8a87c` | kort og små mærker |

## Skrift

- **Archivo**, meget fed (900): navn, overskrifter, tal og skilte.
- **Inter**: al anden tekst.

Begge ligger i `fonts/` (fri licens, OFL).

## Former

- Navnet står med små bogstaver i mars-rød øverst til venstre: velkommen til mars, mars-modeller, mars-lab.
- Knapper har 8 px runde hjørner, kort 12 px. Ingen skygger eller tynde rammer om kort.
- Valgt kort: farven fylder hele kortet, og teksten bliver mørk.
- Planeten: lys oppe fra venstre, mørke kratere, svagt blågrønt skær og få stjerner.
- Så lidt tekst som muligt: en overskrift og knapper, ingen forklaringer. Eleverne spørger læreren, hvis de er i tvivl.

## I bussen

- Skærme og skilte bruger farverne ovenfor. Sæderne er mars-røde, rammer og gulv varmt mørkebrune, kabinen hvid og chassiset guldfarvet.
- Dragterne er hvide med orange detaljer. Striberne har sædets farve.
- Logoet tegnes ét sted (`drawBadge` i `src/style.js`): Mars med en gul ring, "mars-bussen" og "R-10".

I koden: `src/style.js` (3D og skærme) og `css/style.css` (sider).
