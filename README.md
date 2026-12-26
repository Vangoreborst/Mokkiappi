# Mökkiappi 2.4

Itsenäinen suomenkielinen PWA-sovellus mökin huoltoihin, kustannuksiin, tapahtumiin, valokuviin ja tehtäviin. 
Ei Pythonia, Flaskia, Pydroidia, Termuxia, maksullisia palveluja, kirjautumista eikä ulkoisia JavaScript-kirjastoja.

## GitHub Pages -asennus

1. Luo GitHubiin oma repositorio (esimerkiksi `Mokkiappi`). Ilmaisella GitHub-tilillä Pages-julkaisua varten käytetään yleensä julkista repoa.
2. Pura sovelluksen ZIP. Lataa **kaikki ZIP:n juuren tiedostot sekä assets-kansio** repositorion juureen. Älä lataa ZIP:iä sellaisenaan äläkä ylimääräistä ylätason kansiota. Säilytä myös `.nojekyll`-tiedosto. 
3. Avaa repositorion Settings → Pages. Valitse Build and deployment → Source: Deploy from a branch, branch: main, folder: / (root). Tallenna.
4. Odota Pages-julkaisua. Avaa GitHubin näyttämä HTTPS-osoite Chromessa Android-puhelimessa. Valitse ⋮ → Asenna sovellus tai Lisää aloitusnäytölle.
5. Avaa Mökkiapin Asetukset → Palauta varmuuskopiosta ja valitse **vanhan sovelluksen mokkiappi-varmuuskopio-...zip**. Tarkista ilmoitetut lukumäärät ja hyväksy palautus.
6. Tarkista historiasta ja kategorioista, että merkinnät, summat ja kuvat näkyvät. Säilytä vanha Mökkiappi sekä sen ZIP kunnes olet varmistanut uuden version.

PWA toimii myös offline-tilassa kun ensimmäinen verkkolataus ja service workerin välimuisti on luotu onnistuneesti. 
Testaa esimerkiksi avaamalla sovellus, laittamalla puhelin lentotilaan ja avaamalla sovellus uudelleen.

## Päivittäminen

Pidä sama Pages-osoite ja repositorio. Korvaa sovellustiedostot uudella versiolla. Uusi sovellusversio tulee käyttöön palvelutyöntekijän päivityksen ja uudelleenavaamisen jälkeen. Ota aina varmuuskopio ensin. Sovelluksen paikalliset tiedot eivät ole GitHubin tiedostoissa.

## Tietosuoja ja varmuuskopiot

- GitHub-repoon viedään vain sovelluksen koodi ja yleiset graafiset resurssit. ÄLÄ vie sinne vanhoja tai uusia ZIP-varmuuskopioita, SQLite-tietokantaa tai henkilökohtaisia kuvia.
- Merkinnät, asetukset ja kuvat tallennetaan puhelimen selaimen IndexedDB-tietokantaan. Sovellus ei lähetä niitä verkkoon eikä synkronoi niitä toiseen puhelimeen. ZIP-tiedoston voi itse kopioida puhelimen ulkopuolelle esimerkiksi Google Drive -sovelluksella.
- Tietoja ei erikseen salata. Sama selainprofiili ja sama verkkosivuston alkuperä (origin) jakavat tallennustilan, joten vältä tuntemattomia sovelluksia samalla GitHub Pages -verkkotunnuksella.
- Jos selaimen sivustotiedot poistetaan, sovellus poistetaan tietoineen tai vaihdetaan puhelinta, paikalliset tiedot voivat hävitä. Lataa säännöllisesti ZIP-varmuuskopio, säilytä se turvallisesti ja tarvittaessa palauta se uudessa sovelluksessa.
- Asetuksissa voi pyytää pysyvää tallennustilaa. Selain päättää, myönnetäänkö pyyntö; tämä ei korvaa varmuuskopiointia.
- Palautus korvaa nykyiset merkinnät. Varmuuskopioi nykyinen tilanne ensin. Palautettavan ZIP:n sisältö, tarkistussummat ja tietorakenne tarkistetaan ennen korvausta.
- Vanhassa ZIP:ssä tulee olla mokkiappi.db ja photos/-kansio. Uusi ZIP käyttää mokkiappi.json-tiedostoa ja photos/-kansiota. Uuden version ZIP ei ole tarkoitettu palautettavaksi vanhaan Flask-sovellukseen.

## Toiminnot

- Etusivulla viimeisimmät tapahtumat, erääntyvät huollot, kulujen yhteenveto ja haettavat kategoriat.
- Vanhan sovelluksen kategoriat sekä itse luotavat kategoriat, emoji tai värillinen alkukirjain, oma yksikkö.
- Merkintä, määrä, yksikkö, hinta, muistiinpanot, yksi tai useita kuvia, viimeisen tapahtuman seuraava eräpäivä.
- Huoltoväli vuosina, kuukausina, viikkoina ja päivinä tai arvio viimeisimpien enintään neljän eri tapahtumapäivien välisen ajan keskiarvosta.
- Tulevat ja erääntyneet huollot, toistuva vuosikalenteri sekä yksittäinen tehtävälista.
- CSV-vienti, vuosikulut ja kuukausikulujen kuvaajat (summat Hinta € -kentästä; negatiiviset arvot vähentävät kokonaiskuluja). 
- Historiassa haku, vuosi- ja kategoriasuodatus sekä pelkät kuvalliset merkinnät.
- Huoltopäivien ICS-vienti puhelimen kalenteriin. Ei taattuja taustalla toimivia push-ilmoituksia: kalenterin muistutukset riippuvat kalenterisovelluksesta. Tuo muuttuneet päivät tarvittaessa uudelleen ja poista vanhat kalenterimerkinnät, jos kalenteri ei päivitä niitä.
- Neljä teemaa: Metsä, Yö, Järvi ja Ruska.
- ZIP-varmuuskopiointi, mukana kaikki tapahtumat, kuvat, kategoriat, huoltovälit, tehtävät ja teema.

## Testaus

Tarkistettu JavaScriptin syntaksi, näkymien muodostus, vanhan SQLite/ZIP-varmuuskopion tietojen lukeminen ja uuden ZIP-varmuuskopion edestakainen palautus. Varsinaisen Android-selainkäytön, asennuksen ja offline-toiminnan lopullinen testi on tehtävä julkaistun Pages-osoitteen kautta.

Jos ongelmia ilmenee, säilytä vanha varmuuskopio. Älä tyhjennä selaimen sivustotietoja ennen kuin olet ladannut uuden varmuuskopion.

## Varmuuskopiointimuistutus

Asetuksissa voi valita muistutuksen välin (oletus 7 päivää). Lataa ZIP, kopioi se itse laitteen ulkopuolelle (esim. Google Driveen tai tietokoneelle) ja tarkista kopio. Paina sitten **Varmuuskopio tallessa muualla**. Vasta vahvistus nollaa muistutuksen. Aiemman version vahvistetun Drive-varmuuskopion päivämäärä ja muistutusväli säilyvät, jos ne ovat kelvollisia. Aiemmat Drive-tiedostot säilyvät ennallaan, mutta ne palautetaan lataamalla ZIP Drive-sovelluksesta ja käyttämällä paikallista palautusta. Sovellus ei enää tarvitse OAuth-tunnusta eikä tee pilvilatauksia.

## Tuya-lataushistoria

Tuyan Export-toiminnon CSV (Date, Start, End, Duration, Energy(kWh)) voidaan tuoda paikallisesti Sähköauto-kategoriasta. Esikatselu tunnistaa aiemmat Tuya-tuonnit sekä käsin kirjatut samat päivät ja kWh-määrät tai päivän yhteissummat. Epäselvät lataukset ovat oletuksena valitsematta. Päivämääränä käytetään latauksen aloituspäivää; päättymisaika ja kesto tallentuvat muistiinpanoihin. Tuonnissa ei lähetetä tiedostoja palvelimelle eikä poisteta aiempia tapahtumia tai kuvia.

Androidin Chromeen asennettu PWA voi vastaanottaa CSV-tiedoston järjestelmän jakovalikosta Web Share Target API:n kautta. Jos Mökkiappi ei ilmesty jakovalikkoon, avaa sovellus ja odota Chrome-asennuksen manifestipäivitystä tai käytä Sähköauto → Tuo Tuya-lataukset (CSV). Älä tyhjennä sovelluksen sivustotietoja.

## Caruna-kuukausituonti

Valitse Sähkö-kategoriasta **Tuo Carunan kuukausiraportti**. Sovellus lukee paikallisesti yhden tai useamman kuukausikohtaisen XLSX- tai CSV-tiedoston ja tuo Kokonaissiirto (kWh) sekä Kokonaismaksu (€) -sarakkeet. Saman kuukauden identtiset rivit ohitetaan, muuttuneet voi päivittää esikatselussa, ja mahdolliset käsin kirjatut kuukausimerkinnät pyydetään tarkistamaan. Tarkalleen täsmäävät vuosimerkinnät voidaan arkistoida vahvistamalla: kWh ja hinta poistuvat laskentasummista, mutta alkuperäinen merkintä, muistiinpanot, luvut ja kuvat säilyvät. Varmuuskopioi ennen tuontia. Vajaa kuukausi voidaan päivittää myöhemmin uudesta raportista. Carunan Kokonaismaksu tarkoittaa raportin verkkopalvelumaksua, ei erillisen sähkönmyyjän laskua.
