# Xbox Bildverbesserung

[English](README.md)

Inoffizielle Chrome-Erweiterung, die das Bild von Xbox Remote Play skaliert, schärft und beruhigt. Sie steht in keiner Verbindung zu Microsoft oder AMD.

Zum Hochskalieren läuft [AMD FidelityFX Super Resolution 1.0](NOTICE.txt) (EASU und RCAS) als WebGL2-Shader in Chrome. Dafür ist keine AMD-Grafikkarte nötig. NVIDIA, Intel und AMD funktionieren, auch integrierte Grafik, solange Chrome einen WebGL2-Kontext erzeugen kann. Fehlt WebGL2, bleibt das Originalbild sichtbar.

![Original links, Bildverbesserung rechts](Differnce.jpg)

*Derselbe Moment aus einem Stream. Links das Original, rechts die Bildverbesserung.*

## Panel

Das Panel sitzt unten links auf dem Stream. Am Titel lässt es sich verschieben. Das × im Panel schließt es.

Links am Bildrand, auf halber Höhe, bleibt ein Knopf. Ein Klick klappt das Panel ein, der nächste holt es wieder hervor. Grün heißt, der Filter ist an, dunkel heißt, er ist aus. Strg+Umschalt+Y schaltet den Filter, ohne das Panel zu öffnen.

## Sprache

Im Popup der Symbolleiste und im Bild-Panel gibt es unten **Sprache**. Deutsch und English gelten für Popup, Panel und das Symbol in der Leiste und bleiben gespeichert. Ohne eigene Wahl folgt das Tool der Sprache von Chrome.

Der Name unter `chrome://extensions` folgt weiter der Sprache von Chrome selbst.

## Installation

Chrome 111 oder neuer.

1. `chrome://extensions` öffnen.
2. **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** und diesen Ordner wählen, also den Ordner, der direkt `manifest.json` enthält.
4. Die Remote-Play-Seite neu laden und einen Stream starten.
5. Unten links erscheint **Bild**, sobald das Video da ist.

Strg+Umschalt+Y schaltet den Filter um. Die Taste lässt sich unter `chrome://extensions/shortcuts` ändern.

## Was sich einstellen lässt

- Schärfe, geglättete Kompression und weichere Bewegung
- Looks: realistischer, kräftig, ultra, eigen oder nur scharf
- Vergleich mit dem Original links
- Leistung: voll, oder leicht, wenn der Filter schwer wird
- Stream von der Konsole: automatisch, 1080p HQ oder 1080p

Automatisch lässt die Seite die höchste Stufe schicken. 1080p HQ nur wählen, wenn der Stream unter 1440p hängen bleibt. Die Stufe gilt erst nach erneutem Verbinden.

## Vorschau ohne Konsole

`demo/index.html` im Browser öffnen. Dieselbe Filterkette läuft dort auf einem kleinen Testbild.

## Lizenz

Die Erweiterung steht unter [MIT](LICENSE). FidelityFX Super Resolution 1.0 ist Copyright (c) 2021 Advanced Micro Devices, Inc., ebenfalls MIT, abgedruckt in [NOTICE.txt](NOTICE.txt). Die GLSL-Fassung folgt der WebGL-Portierung von goingdigital: https://www.shadertoy.com/view/stXSWB
