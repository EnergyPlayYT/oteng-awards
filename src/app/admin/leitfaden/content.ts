// Leitfaden für die Leitung. Wird nur an eingeloggte Admins ausgeliefert (siehe route.ts).
export const GUIDE_HTML = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Oteng Awards Leitfaden</title>
<meta name="robots" content="noindex, nofollow">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Manrope:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:dark;--bg:#050505;--panel:#111111;--line:#2a2416;--ink:#ece8df;--mute:#a39e93;--gold:#d4af37;--gold2:#f5d76e;--silver:#c0c0c0;--bronze:#cd7f32;--warn:#e8694a}
:root[data-theme=light],:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:72px}
body{margin:0;background:var(--bg);color:var(--ink);font:16.5px/1.6 Manrope,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:Cinzel,Georgia,serif;font-weight:700;line-height:1.08;margin:0}
h1{font-size:clamp(34px,6vw,54px);color:var(--gold2)}
h2{font-size:clamp(24px,3.4vw,34px);color:var(--gold2);margin-bottom:18px}
h3{font-size:19px;color:var(--ink);margin:26px 0 10px}
p{margin:0 0 12px;max-width:68ch}
a{color:var(--gold2);text-underline-offset:3px}
code{font:600 14px/1.4 ui-monospace,Consolas,monospace;color:var(--gold2);background:#1a1710;padding:2px 6px;border-radius:5px;overflow-wrap:anywhere}
.band{padding-block:clamp(36px,5vw,72px);padding-inline:max(5vw,16px)}
.wrap{max-width:1180px;margin:0 auto}
header.band{background:radial-gradient(120% 90% at 50% 0%,#2b2210 0%,#0d0b07 45%,#050505 75%);border-bottom:1px solid var(--line);padding-bottom:40px}
.mark{font:500 15px Cinzel,serif;color:var(--gold);margin-bottom:22px}
.lede{font-size:clamp(17px,2vw,20px);color:var(--ink);max-width:62ch;margin-top:16px}
.must{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:14px;margin-top:28px}
.must div{background:#140f06;border:1px solid #4a3a14;border-radius:14px;padding:16px 18px}
.must b{display:block;color:var(--gold2);font-size:15.5px;margin-bottom:4px}
.must span{color:var(--mute);font-size:15px}
/* Phasen-Zeitleiste */
.flow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;margin-top:40px;position:relative}
.flow::before{content:"";position:absolute;left:12.5%;right:12.5%;top:27px;height:2px;background:linear-gradient(90deg,var(--gold),var(--gold2))}
.ph{text-align:center;padding:0 8px;position:relative}
.dot{width:56px;height:56px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;background:var(--bg);border:2px solid var(--gold);font:700 21px Cinzel,serif;color:var(--gold2);position:relative}
.ph.lock .dot::after{content:"";position:absolute;right:-8px;top:-6px;width:20px;height:20px;border-radius:50%;background:var(--warn);box-shadow:0 0 0 3px var(--bg)}
.ph b{display:block;font:700 16px Cinzel,serif;color:var(--ink)}
.ph small{display:block;color:var(--mute);font-size:14px;margin-top:4px;line-height:1.4}
.legend{color:var(--mute);font-size:14px;margin-top:20px;text-align:center}
.legend i{display:inline-block;width:11px;height:11px;border-radius:50%;background:var(--warn);margin-right:6px;vertical-align:-1px}
@media(max-width:640px){.flow{grid-template-columns:1fr;gap:18px}.flow::before{left:27px;right:auto;top:28px;bottom:28px;width:2px;height:auto;background:linear-gradient(180deg,var(--gold),var(--gold2))}.ph{display:grid;grid-template-columns:56px 1fr;gap:14px;text-align:left;align-items:center;padding:0}.dot{margin:0}}
nav{position:sticky;top:0;z-index:5;background:rgba(5,5,5,.94);border-bottom:1px solid var(--line);padding-inline:max(5vw,16px)}
nav .scroll{display:flex;gap:22px;max-width:1180px;margin:0 auto;white-space:nowrap}
nav a{display:inline-block;padding:14px 0;color:var(--mute);text-decoration:none;font-size:15px}
nav a:hover,nav a:focus-visible{color:var(--gold2)}
.scroll{overflow-x:auto}.scroll a{flex:none}
section.band{border-bottom:1px solid #161410}
section.band:nth-of-type(even){background:#0a0907}
.links{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:14px}
.link{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 18px}
.link b{display:block;margin-bottom:6px}
.link a{font-weight:600;overflow-wrap:anywhere}
.link small{display:block;color:var(--mute);margin-top:6px;font-size:14px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:18px 40px}
ol.steps{list-style:none;counter-reset:s;padding:0;margin:0}
ol.steps>li{counter-increment:s;position:relative;padding:0 0 16px 46px;max-width:70ch}
ol.steps>li::before{content:counter(s);position:absolute;left:0;top:0;width:30px;height:30px;border-radius:50%;border:1.5px solid var(--gold);color:var(--gold2);display:grid;place-items:center;font:700 14px Manrope,sans-serif}
ul{margin:6px 0 0;padding-left:20px}ul li{margin:4px 0}
.note{border-left:3px solid var(--gold);background:#120f08;padding:14px 18px;border-radius:0 12px 12px 0;margin:18px 0;max-width:72ch}
.alert{border-left-color:var(--warn);background:#1a0d08}
.alert strong{color:#ff9a7f}
.btns{display:grid;gap:10px;margin:14px 0 8px;max-width:760px}
.btn{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr);gap:16px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 16px}
.btn span{font:700 13.5px Manrope,sans-serif;color:#1a1306;background:linear-gradient(180deg,var(--gold2),var(--gold));border-radius:999px;padding:8px 14px;text-align:center}
.btn.win span{background:linear-gradient(180deg,#fff2b8,var(--gold2));box-shadow:0 0 18px rgba(245,215,110,.45)}
@media(max-width:560px){.btn{grid-template-columns:1fr;gap:8px}.btn span{justify-self:start}}
.keys{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
kbd{font:700 14px Manrope,sans-serif;color:var(--ink);background:#1b1a17;border:1px solid #3a352a;border-bottom-width:3px;border-radius:7px;padding:5px 10px}
.keys div{display:flex;align-items:center;gap:8px;color:var(--mute);font-size:15px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px 12px}
.places{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0;max-width:640px}
.places div{border-radius:12px;padding:14px 10px;text-align:center;background:var(--panel);border:1px solid var(--line);font:700 16px Cinzel,serif}
.places small{display:block;font:500 13px Manrope,sans-serif;color:var(--mute);margin-top:4px}
table{border-collapse:collapse;width:100%;font-size:15.5px}
th,td{text-align:left;vertical-align:top;padding:12px 14px;border-bottom:1px solid var(--line)}
th{font:700 14px Manrope,sans-serif;color:var(--gold2);border-bottom-color:#4a3a14}
td:first-child{color:var(--ink);font-weight:600;width:42%}
td{color:#cfcac0}
details{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:4px 18px;max-width:900px}
summary{cursor:pointer;padding:14px 0;font-weight:700;color:var(--gold2);min-height:44px}
summary:focus-visible,a:focus-visible{outline:2px solid var(--gold2);outline-offset:3px;border-radius:4px}
footer{padding:28px max(5vw,16px);color:var(--mute);font-size:14px;text-align:center}
@media(max-width:600px){table{font-size:14px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px;border-bottom:1px solid var(--line)}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:0;width:auto}.stack td::before{content:attr(data-l);display:block;color:var(--gold2);font-size:12.5px;font-weight:700}.stack td:empty{display:none}}
</style>
<script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script>
</head>
<body>

<header class="band">
  <div class="wrap">
    <div class="mark"><a href="/admin" style="text-decoration:none">← Admin-Panel</a> · Oteng Award's · Leitfaden für die Leitung</div>
    <h1>So leitest du die Preisverleihung</h1>
    <p class="lede">Die Show läuft in vier Phasen. Fast alles lässt sich jederzeit neu laden oder korrigieren, aber zwei Klicks sind endgültig: Voting starten und Voting beenden.</p>

    <div class="flow" aria-label="Ablauf in vier Phasen">
      <div class="ph"><div class="dot">1</div><div><b>Vorbereitung</b><small>Einsendungen, Kategorien, Kandidaten, Clips</small></div></div>
      <div class="ph lock"><div class="dot">2</div><div><b>Voting</b><small>Zuschauer stimmen ab, alles eingefroren</small></div></div>
      <div class="ph lock"><div class="dot">3</div><div><b>Beendet</b><small>Ergebnisse berechnet, noch geheim</small></div></div>
      <div class="ph"><div class="dot">4</div><div><b>Show</b><small>Enthüllung live im Stream</small></div></div>
    </div>
    <p class="legend"><i></i>Der Klick in diese Phase lässt sich nicht rückgängig machen</p>

    <div class="must">
      <div><b>Passwort nur persönlich</b><span>Nie per Chat schicken, nie aufschreiben, nie im Stream zeigen.</span></div>
      <div><b>Steuerung nie im Stream</b><span>Das Admin-Gerät zeigt vorab, wer gewinnt.</span></div>
      <div><b>Vor dem Start genau prüfen</b><span>Danach ist an Kategorien, Kandidaten und Clips nichts mehr änderbar.</span></div>
    </div>
  </div>
</header>

<nav aria-label="Abschnitte"><div class="scroll">
  <a href="#links">Links</a><a href="#zugang">Zugang</a><a href="#vorbereitung">Vorbereitung</a><a href="#voting">Voting</a><a href="#show">Show</a><a href="#danach">Danach</a><a href="#probleme">Probleme</a><a href="#datenschutz">Datenschutz</a><a href="#technik">Technik</a>
</div></nav>

<section class="band" id="links"><div class="wrap">
  <h2>Die wichtigsten Adressen</h2>
  <div class="links">
    <div class="link"><b>Für Zuschauer</b><a href="https://oteng-awards.vercel.app">oteng-awards.vercel.app</a><small>Diesen Link im Chat teilen</small></div>
    <div class="link"><b>Admin-Panel</b><a href="https://oteng-awards.vercel.app/admin">oteng-awards.vercel.app/admin</a><small>Verwaltung und Start / Ende des Votings</small></div>
    <div class="link"><b>Einsende-Formular</b><a href="https://oteng-awards.vercel.app/einreichen">oteng-awards.vercel.app/einreichen</a><small>Vor dem Voting im Chat teilen</small></div>
    <div class="link"><b>Einsendungen prüfen</b><a href="https://oteng-awards.vercel.app/admin/einsendungen">oteng-awards.vercel.app/admin/einsendungen</a><small>Vorschläge übernehmen oder ablehnen</small></div>
    <div class="link"><b>Testbereich</b><a href="https://oteng-awards.vercel.app/admin/test">oteng-awards.vercel.app/admin/test</a><small>Alles gefahrlos ausprobieren</small></div>
    <div class="link"><b>Reveal-Steuerung</b><a href="https://oteng-awards.vercel.app/admin/reveal">oteng-awards.vercel.app/admin/reveal</a><small>Nur auf deinem eigenen Gerät öffnen</small></div>
    <div class="link"><b>OBS-Bühne</b><a href="https://oteng-awards.vercel.app/reveal">oteng-awards.vercel.app/reveal</a><small>Mit Soundeffekten: <code>/reveal?sound=1</code></small></div>
  </div>
</div></section>

<section class="band" id="zugang"><div class="wrap">
  <h2>Zugang zum Admin-Panel</h2>
  <div class="cols">
    <div>
      <p>Benutzername ist <code>Admin</code>. Das Passwort bekommst du persönlich. Wer es kennt, hat die volle Kontrolle über die Verleihung.</p>
    </div>
    <ul>
      <li>Nach <strong>8 falschen Versuchen in 5 Minuten</strong> ist der Login kurz gesperrt. Dann ein paar Minuten warten.</li>
      <li>Eine Admin-Sitzung läuft nach <strong>12 Stunden</strong> ab. Vor der Show frisch einloggen.</li>
    </ul>
  </div>
</div></section>

<section class="band" id="vorbereitung"><div class="wrap">
  <h2>Phase 1: Vorbereitung</h2>
  <p>In dieser Phase ist alles frei änderbar. Den aktuellen Status siehst du oben im Admin-Panel.</p>
  <ol class="steps">
    <li><strong>Kategorien</strong> anlegen, umbenennen oder löschen (Name, Abkürzung, Beschreibung). Beim Anlegen wählst du zuerst den Typ: <strong>Kandidaten</strong> (Personen) oder <strong>Clips</strong> (Twitch-Clips). Voreingestellt sind Mod of the Year, Chatter of the Year und Clipper of the Year.</li>
    <li><strong>Kandidaten hinzufügen:</strong> Unter einer Kategorie auf <strong>+</strong> klicken, den Twitch-Namen suchen, die Person auswählen und „Kandidat hinzufügen“ drücken.
      <ul><li>Dieselbe Person darf in mehreren Kategorien stehen, aber nicht doppelt in einer.</li><li>Jede Kategorie braucht mindestens einen Kandidaten, sonst startet das Voting nicht.</li></ul></li>
    <li><strong>Clips hinzufügen:</strong> In einer Clip-Kategorie den Twitch-Link des Clips einfügen. Titel, Bild und Ersteller kommen automatisch von Twitch. Clips kannst du abspielen, entfernen oder in eine andere Clip-Kategorie verschieben.</li>
    <li><strong>Reveal Priority</strong> festlegen, mit den Pfeilen oder per Ziehen. <strong>Oben steht die wichtigste Kategorie.</strong> In der Show wird von unten nach oben enthüllt, die oberste Kategorie ist also das große Finale.</li>
  </ol>

  <h3>Vorher alles testen</h3>
  <p>Im Admin-Panel oben auf <strong>„Testbereich“</strong>. Dort spielst du Einsendung, Voting und Show mit einer Kopie deiner Kategorien durch. Das echte Event bleibt unverändert, und Zuschauer sehen davon nichts.</p>
  <ul>
    <li><strong>Einsendung:</strong> Clip-Link oder Twitch-Namen eingeben. Die Angaben kommen dabei wirklich von Twitch.</li>
    <li><strong>Voting:</strong> selbst abstimmen, danach kommen erfundene Stimmen dazu. Auch ein Gleichstand lässt sich testen.</li>
    <li><strong>Show:</strong> die echte Steuerung mit Testdaten. Für OBS gibt es die Adresse <code>/reveal/test?sound=1</code>, dort läuft eine Testshow mit Ton von selbst. Nach dem Test in OBS wieder <code>/reveal</code> eintragen.</li>
    <li>Auf jeder Testbühne steht oben links „TESTLAUF“.</li>
  </ul>

  <h3>Einsendungen der Zuschauer</h3>
  <p>Bis zum Votingstart können Zuschauer mit Twitch-Login Kategorien, Kandidaten und Clips vorschlagen. Die Vorschläge landen nur bei dir, nichts erscheint automatisch im Voting.</p>
  <ul>
    <li>Im Admin-Panel oben auf <strong>„Einsendungen“</strong>. Die Zahl zeigt, wie viele noch offen sind.</li>
    <li>Mit den Filtern nach Typ und Status (Neu, Angenommen, Abgelehnt) sortieren. Wird ein Kandidat mehrfach vorgeschlagen, siehst du die Anzahl.</li>
    <li><strong>„Ins Voting übernehmen“</strong> fügt den Vorschlag sofort hinzu, <strong>„Ablehnen“</strong> legt ihn ab. Beides bleibt nachvollziehbar.</li>
    <li>Clips vor dem Übernehmen immer ganz ansehen.</li>
  </ul>
  <div class="note"><strong>Wichtig:</strong> Mit dem Votingstart schließt das Formular. Offene Einsendungen lassen sich danach nicht mehr übernehmen.</div>
</div></section>

<section class="band" id="voting"><div class="wrap">
  <h2>Phase 2 und 3: Voting starten und beenden</h2>
  <div class="cols">
    <div>
      <h3>Voting starten</h3>
      <ol class="steps">
        <li>Auf <strong>„▶ Voting starten“</strong> klicken. Eine Übersicht zeigt alle Kategorien, Kandidaten und die Reihenfolge. Genau prüfen, dann bestätigen.</li>
        <li>Den Zuschauer-Link im Chat teilen.</li>
        <li>Zuschauer melden sich mit Twitch an, wählen pro Kategorie eine Person oder einen Clip und senden ab. Jeder Twitch-Account kann alle 24 Stunden erneut abstimmen. Nach dem Absenden sieht er einen goldenen Countdown bis zum nächsten Vote, jede Abstimmung zählt voll. „Abgegebene Votes“ im Dashboard zählt deshalb alle Abstimmungen, nicht die Personen.</li>
        <li>Im Admin-Panel siehst du live, wie viele abgestimmt haben. Die Ergebnisse sind hinter einem Spoiler-Schalter versteckt.</li>
      </ol>
    </div>
    <div>
      <h3>Voting beenden</h3>
      <ol class="steps">
        <li>Auf <strong>„■ Voting beenden“</strong> klicken und bestätigen. Danach sind keine Stimmen mehr möglich.</li>
        <li>Die Ergebnisse werden berechnet, bleiben aber geheim. Zuschauer sehen nur, dass das Voting vorbei ist.</li>
      </ol>
    </div>
  </div>
  <div class="note alert"><strong>Nicht rückgängig zu machen:</strong> Ab dem Start sind Kategorien, Kandidaten, Clips und Reihenfolge eingefroren, auch für den Admin. Das Beenden ist ebenfalls endgültig.</div>
</div></section>

<section class="band" id="show"><div class="wrap">
  <h2>Phase 4: Die Show</h2>
  <div class="cols">
    <div>
      <h3>OBS einrichten</h3>
      <ol class="steps">
        <li>Neue <strong>Browserquelle</strong> mit der Bühnen-Adresse anlegen, Breite <strong>1920</strong>, Höhe <strong>1080</strong>.</li>
        <li>Für Soundeffekte <code>/reveal?sound=1</code> nehmen und in der Quelle „Audio über OBS steuern“ einschalten.</li>
        <li>Die Bühne zeigt vor dem Start einen Wartebildschirm und kann schon vorher eingeblendet werden.</li>
      </ol>
    </div>
    <div>
      <h3>Steuern</h3>
      <ol class="steps">
        <li>Im Admin-Panel <strong>„✦ Reveal-Modus starten“</strong>.</li>
        <li>Die Reveal-Steuerung auf einem zweiten Gerät oder in einem Fenster öffnen, das nicht gestreamt wird. Dort siehst du eine kleine Live-Vorschau der Bühne.</li>
        <li>Der große Knopf macht immer den nächsten Schritt.</li>
      </ol>
    </div>
  </div>

  <div class="btns" aria-label="Der große Knopf im Ablauf">
    <div class="btn"><span>Reveal starten</span><div>Zeigt die erste Kategorie.</div></div>
    <div class="btn"><span>Nächste Enthüllung</span><div>Deckt die nächste Platzierung auf, vom letzten Platz nach oben.</div></div>
    <div class="btn win"><span>Gewinner enthüllen</span><div>Die große Gewinner-Animation mit „And the winner is…“.</div></div>
    <div class="btn"><span>Nächste Kategorie</span><div>Erst möglich, wenn alle Plätze der Kategorie enthüllt sind.</div></div>
    <div class="btn"><span>Abschluss zeigen</span><div>Nach der letzten Kategorie: Schlussbild mit allen Gewinnern.</div></div>
  </div>

  <div class="keys" aria-label="Tastenkürzel">
    <div><kbd>Leertaste</kbd> oder <kbd>→</kbd> weiter</div>
    <div><kbd>←</kbd> zurück</div>
    <div><kbd>P</kbd> Pause</div>
  </div>
  <ul>
    <li><strong>„← Zurück“</strong> nimmt die letzte Enthüllung zurück, falls du dich verklickt hast.</li>
    <li><strong>„❚❚ Pausieren“</strong> blendet auf der Bühne eine Pause ein, <strong>„▶ Fortsetzen“</strong> macht weiter.</li>
    <li>Nach jedem Klick ist der Knopf kurz gesperrt („Animation läuft…“), damit keine Animation abgeschnitten wird. Beim Gewinner dauert das etwa 9 Sekunden.</li>
  </ul>

  <h3>Clips in der Show</h3>
  <ul>
    <li>Clip-Kategorien laufen mit denselben Knöpfen. Auf der Bühne erscheinen Clip-Bild, Titel, Ersteller, Platz und Stimmen.</li>
    <li>Nach einer Enthüllung kannst du den Clip unter <strong>„Clip auf der Bühne“</strong> mit <strong>„Abspielen“</strong> groß zeigen. Er endet mit „Beenden“ oder der nächsten Enthüllung.</li>
    <li>Damit der Clip-Ton im Stream landet, in der OBS-Browserquelle „Audio über OBS steuern“ einschalten. Vor der Show einmal im Testbereich prüfen.</li>
  </ul>

  <div class="note alert"><strong>Spoiler-Gefahr:</strong> Die Reveal-Steuerung zeigt unter „Als Nächstes“ schon, wer kommt. Dieses Fenster darf nie im Stream oder auf einem geteilten Bildschirm zu sehen sein.</div>

  <h3>Was die Zuschauer sehen</h3>
  <div class="places">
    <div style="color:var(--gold2);border-color:#5a4714">1. Platz<small>Gold</small></div>
    <div style="color:var(--silver)">2. Platz<small>Silber</small></div>
    <div style="color:var(--bronze)">3. Platz<small>Bronze</small></div>
    <div>Ab 4.<small>Weiß</small></div>
  </div>
  <ul>
    <li>Die Stimmenzahl wird bei jeder Platzierung angezeigt.</li>
    <li>Bei <strong>Gleichstand</strong> werden die Personen gemeinsam auf demselben Platz enthüllt, zum Beispiel zweimal Platz 2.</li>
    <li>Alles ist gespeichert: Neu laden, Browser-Absturz oder OBS-Neustart verlieren keinen Fortschritt.</li>
    <li>Änderungen kommen mit etwa 1 bis 2 Sekunden Verzögerung auf der Bühne an. Kurz warten, nicht doppelt klicken.</li>
  </ul>
</div></section>

<section class="band" id="danach"><div class="wrap">
  <h2>Nach der Show</h2>
  <p>Sobald der Abschlussbildschirm läuft, kannst du im Admin-Panel ein <strong>„Neues Event“</strong> anlegen, etwa fürs nächste Jahr. Kategorien und Kandidaten werden übernommen und sind wieder bearbeitbar. Das alte Event bleibt gespeichert.</p>
</div></section>

<section class="band" id="probleme"><div class="wrap">
  <h2>Wenn etwas nicht klappt</h2>
  <div class="scroll">
  <table class="stack">
    <thead><tr><th>Problem</th><th>Lösung</th></tr></thead>
    <tbody>
      <tr><td>Bühne in OBS hängt oder zeigt einen alten Stand</td><td>In OBS bei der Browserquelle „Aktualisieren“ klicken. Der Fortschritt bleibt erhalten.</td></tr>
      <tr><td>„Mit Twitch anmelden“ funktioniert nicht</td><td>Kurz später erneut versuchen. Bleibt es kaputt, den Entwickler kontaktieren.</td></tr>
      <tr><td>Ein Zuschauer kann nicht abstimmen</td><td>Er hat schon abgestimmt (dann sieht er den Dankesbildschirm), oder das Voting ist noch nicht gestartet bzw. schon beendet.</td></tr>
      <tr><td>Clip startet auf der Bühne nicht von selbst</td><td>In einem normalen Browserfenster einmal auf die Bühne klicken, sonst blockiert der Browser den Ton. In der kleinen Live-Vorschau ist das Standbild normal.</td></tr>
      <tr><td>Clip-Link wird abgelehnt</td><td>Nur echte Twitch-Clip-Links gehen, keine VODs oder YouTube-Videos. Gelöschte Clips findet Twitch nicht mehr.</td></tr>
      <tr><td>Kandidatensuche findet niemanden</td><td>Den genauen Twitch-Loginnamen eingeben, nicht den Anzeigenamen mit Sonderzeichen.</td></tr>
      <tr><td>Admin-Login gesperrt</td><td>Ein paar Minuten warten. Die Sperre schützt vor Rateversuchen.</td></tr>
      <tr><td>Seite ist komplett nicht erreichbar</td><td>Den Entwickler kontaktieren.</td></tr>
    </tbody>
  </table>
  </div>
</div></section>

<section class="band" id="datenschutz"><div class="wrap">
  <h2>Rechtliches und Datenschutz</h2>
  <ul>
    <li>Betreiber laut Impressum ist <strong>{{LEGAL_NAME}}</strong>. Datenschutz-Anfragen kommen an <strong>{{LEGAL_EMAIL}}</strong>.</li>
    <li>Möchte jemand gelöscht werden, muss das umgesetzt werden. Dafür gibt es keinen Knopf im Admin-Panel, also an den Entwickler weitergeben.</li>
    <li>Wer nicht nominiert sein will, wird <strong>vor dem Votingstart</strong> einfach als Kandidat entfernt. Dasselbe gilt für Clips.</li>
    <li>Impressum und Datenschutzerklärung sind auf der Startseite unten verlinkt.</li>
  </ul>
</div></section>

<section class="band" id="technik"><div class="wrap">
  <h2>Technik</h2>
  <details>
    <summary>Nur für den Entwickler</summary>
    <ul>
      <li>Code: <a href="https://github.com/EnergyPlayYT/oteng-awards">github.com/EnergyPlayYT/oteng-awards</a> (öffentlich, ohne Passwörter oder Adressen).</li>
      <li>Hosting bei Vercel, Projekt <code>oteng-awards</code> im Team „Energy“. Datenbank: Neon Postgres in Frankfurt, über Vercel.</li>
      <li>Neu veröffentlichen im Projektordner mit <code>vercel deploy --prod</code>. Ein Push auf GitHub veröffentlicht nicht automatisch.</li>
      <li>Einstellungen unter Vercel, Settings, Environment Variables: <code>APP_URL</code>, <code>ADMIN_USERNAME</code>, <code>ADMIN_PASSWORD</code>, <code>TWITCH_CLIENT_ID</code>, <code>TWITCH_CLIENT_SECRET</code>, <code>NEXT_PUBLIC_REALTIME_MODE</code>, <code>NEXT_PUBLIC_TWITCH_CHANNEL_URL</code>, <code>LEGAL_NAME</code>, <code>LEGAL_ADDRESS</code>, <code>LEGAL_EMAIL</code>.</li>
      <li>Twitch-App unter <a href="https://dev.twitch.tv/console">dev.twitch.tv/console</a>, Redirect-URL <code>https://oteng-awards.vercel.app/api/auth/twitch/callback</code>. Wird das Client Secret erneuert, muss es auch bei Vercel eingetragen und neu veröffentlicht werden.</li>
      <li>Admin-Passwort ändern: <code>ADMIN_PASSWORD</code> bei Vercel zu ändern reicht nicht, weil es nur beim allerersten Login übernommen wird. Das gespeicherte Passwort muss in der Datenbank geändert werden.</li>
    </ul>
  </details>
</div></section>

<footer>Oteng Award's · Leitfaden für die Leitung</footer>
</body>
</html>
`;
