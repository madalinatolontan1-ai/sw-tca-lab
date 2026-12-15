/* Alarm lab data (signature analyzer lab), block-diagram version.
   Product: RET actuator of a base-station antenna, simplified to the blocks of a typical acquisition-and-control diagram.
   Each block has a catalogue of candidate alarms: real faults of the block plus one fault that belongs to another block.
   Analog faults are monitored by a threshold comparator on a signal; digital faults by a signature analyzer (CRC). */
"use strict";

/* product blocks; x,y = position in the reference layout (used by the demo); x:true = not part of the product */
const BLOCKS = {
  ALIM:{t:"Alimentare",s:"10–30 V din cablu → 3,3 V",x:560,y:120, an:true},
  POS: {t:"Senzor poziție",s:"potențiometru pe defazor",x:200,y:20, an:true},
  TEMP:{t:"Senzor temperatură",s:"NTC lângă driver",x:380,y:20, an:true},
  COND:{t:"Condiționare semnal",s:"filtru RC, divizor → ADC",x:290,y:120,fixed:true},
  MCU: {t:"Microcontroler (µC)",s:"monitoare + manager alarme",x:290,y:220,fixed:true},
  MEM: {t:"Memorie",s:"Flash, EEPROM, RAM",x:20,y:220,an:false},
  DRV: {t:"Driver motor + motor",s:"punte H, motor DC",x:560,y:20,an:true},
  COM: {t:"Comunicație AISG",s:"RS-485, cadre HDLC",x:290,y:330,an:false},
  BS:  {t:"Stația de bază",s:"DC + date pe cablul AISG",x:560,y:330,fixed:true},
  ACU: {t:"Acumulator",s:"baterie de rezervă",no:true,why:"RET-ul nu are baterie: se alimentează pe cablul AISG."},
  LCD: {t:"Afișaj LCD",s:"starea dispozitivului",no:true,why:"Un dispozitiv montat pe stâlp nu are afișaj; starea se citește de la distanță."}
};
/* product description given to the student, and the reference links: [from, to, undirected, message when missing] */
/* product description: one line per relation, so every link can be read from the text */
const PROD_TXT = ["Schema pe care o construiești este actuatorul RET: toate blocurile, în afară de stația de bază, sunt părți ale lui. O săgeată arată sensul în care merg energia, un semnal sau datele de la un bloc la altul.",
  "Cablul AISG care vine de la stația de bază are fire separate pentru tensiunea de alimentare (10–30 V DC) și pentru date (RS-485). Actuatorul nu are altă sursă de energie: stația de bază îl alimentează pe acest cablu, iar blocul de alimentare face din tensiune 3,3 V pentru microcontroler.",
  "Stația de bază și actuatorul schimbă comenzi și răspunsuri prin blocul de comunicație AISG (RS-485, cadre HDLC), care le duce la microcontroler și înapoi.",
  "Microcontrolerul comandă driverul motorului; motorul mișcă defazorul, iar mecanica e inclusă în blocul driverului.",
  "Poziția defazorului e măsurată de un potențiometru (senzorul de poziție), iar temperatura driverului de un NTC (senzorul de temperatură).",
  "Semnalele analogice ale celor doi senzori trec printr-un bloc de condiționare (filtru RC, divizor, protecție) înainte să ajungă la ADC-ul microcontrolerului.",
  "Microcontrolerul își citește programul, tabelul de calibrare și configurarea din memorie (Flash, EEPROM).",
  "Stația de bază primește alarmele actuatorului și le trimite mai departe la sistemul de management al rețelei (OSS); OSS-ul nu e pe schemă."];
const PROD_REQ = [["BS","ALIM",false,"Blocul de alimentare nu primește energie de nicăieri."],["ALIM","MCU",false,"Electronica de comandă nu e alimentată."],["POS","COND",false,"Semnalul senzorului de poziție nu ajunge la µC pe calea descrisă."],["TEMP","COND",false,"Semnalul senzorului de temperatură nu ajunge la µC pe calea descrisă."],
  ["COND","MCU",false,"Semnalele condiționate nu ajung la blocul care le citește."],["MCU","DRV",false,"Comanda motorului nu pleacă de la blocul care o calculează."],["MEM","MCU",true,"Memoria nu e legată de blocul care o folosește."],
  ["MCU","COM",true,"Comenzile AISG nu ajung la blocul care le execută."],["COM","BS",true,"Comunicația nu are cu cine comunica."]];
/* links that are accepted but not required (power distribution, the mechanical link motor → defazor → sensor) */
const PROD_OPT = [["ALIM","COND"],["ALIM","DRV"],["ALIM","POS"],["ALIM","TEMP"],["ALIM","COM"],["ALIM","MEM"],["DRV","POS"]];
const PROD_WRONG = {"ALIM>BS":"Sensul e invers: energia vine de la stația de bază.","COM>ALIM":"Comunicația transportă comenzi, nu alimentează actuatorul.","POS>MCU":"Semnalul senzorului de poziție trece întâi prin condiționare.","TEMP>MCU":"Semnalul NTC-ului trece întâi prin condiționare.","MCU>POS":"Sensul e invers: senzorul dă semnal, nu primește.","MCU>TEMP":"Sensul e invers: senzorul dă semnal, nu primește.",
  "COND>POS":"Sensul e invers: semnalul pleacă de la senzor.","COND>TEMP":"Sensul e invers: semnalul pleacă de la senzor.","MCU>COND":"Sensul e invers: condiționarea dă semnalul spre µC.","DRV>MCU":"Sensul e invers: µC-ul comandă driverul.","MCU>ALIM":"Sensul e invers: alimentarea alimentează µC-ul.",
  "COM>DRV":"Comenzile AISG nu merg direct la driver: le interpretează µC-ul.","BS>MCU":"Stația de bază nu e legată direct de µC: între ele e comunicația AISG.","MCU>BS":"Stația de bază nu e legată direct de µC: între ele e comunicația AISG."};
/* blocks of a diagnostic chain */
const CHB = {
  ADC:{t:"Condiționare + ADC",s:"filtru, conversie A/D"},
  CMP:{t:"Comparator",s:"cu prag sau cu referința"},
  SIG:{t:"Analizator de semnătură",s:"LFSR / CRC"},
  FIL:{t:"Filtru (debounce)",s:"contor sau timp"},
  DEM:{t:"Manager de alarme",s:"ridică și șterge alarma"},
  REA:{t:"Reacție",s:"starea sigură"},
  REP:{t:"Raportare",s:"spre stația de bază"},
  PRBS:{t:"Generator PRBS",s:"secvență de test",no:true,why:"Generatorul PRBS dă stimulul la o testare (ca la BER); nu monitorizează un semnal în funcționare."},
  AMP:{t:"Amplificator de putere",s:"",no:true,why:"Un amplificator de putere nu face parte din lanțul de diagnoză."}
};
const FTB = {"11":"Scurtcircuit la masă","13":"Circuit întrerupt","16":"Tensiune sub prag","17":"Tensiune peste prag","19":"Curent peste prag",
  "44":"Defect memorie de date","45":"Defect memorie de program","4B":"Supratemperatură","54":"Lipsă calibrare","71":"Actuator blocat","81":"Date seriale invalide primite","87":"Mesaj lipsă"};
const CLR = {c1:"Ținută: alarma rămâne activă până la acțiunea operatorului (Clear Active Alarms, calibrare, descărcare software); rămâne în jurnalul de alarme",
  c2:"Automată: alarma se șterge când testul trece din nou (cu histerezis); rămâne în jurnalul de alarme",
  c3:"Imediată: alarma se șterge la primul test trecut și nu rămâne în jurnal"};
/* filter (debounce) values offered by the slider, in ms */
const SEV = {critical:"Critical",major:"Major",minor:"Minor",warning:"Warning"};
const SEVDEF = {critical:"serviciul e pierdut; intervenție imediată",major:"serviciul e afectat grav; intervenție urgentă",minor:"defect care nu afectează serviciul, dar trebuie remediat",warning:"situație care poate deveni defect"};
const FILT = [0,1,2,5,10,20,50,100,200,500,1000,2000,5000,10000];
/* signature lengths and generator polynomials (MSB first, without the leading term) */
const CRC = {4:{p:0x3,name:"CRC-4 (x⁴+x+1)"},8:{p:0x07,name:"CRC-8"},16:{p:0x1021,name:"CRC-16 (CCITT, ca FCS-ul AISG)"},32:{p:0x04C11DB7,name:"CRC-32"}};

/* analog fault: u unit, ax [min,max] axis, st slider step, spec [lo,hi] allowed by the specification (null = no limit),
   norm [lo,hi] normal signal, dir below|above, f fault value, gl glitch {v,d ms} or null, dl time limit ms, ramp = signal is a time since last reply.
   digital fault: req maximum probability of an undetected error, n {4,8,16,32: [grade, why]}, mom and fil: [text, grade, kind, why].
   x: the fault belongs to another block (home). */
const FAULTS = {
 a1:{aid:101,aisg:"0x11 HardwareError",pc:"powerProblem",sev:{major:["ok","Mișcarea e suspendată cât timp tensiunea e mică; serviciul radio continuă, dar tilt-ul nu mai poate fi schimbat."],minor:["acc","Acceptabil dacă subtensiunea e rară; antena funcționează cu tilt-ul curent."],critical:["bad","Serviciul radio nu e pierdut."],warning:["bad","Defectul e deja prezent, nu doar posibil."]},b:"ALIM",t:"Subtensiune la intrare",ftb:"16",base:"B1A20",kind:"an",u:"V",ax:[0,40],st:0.5,spec:[10,30],norm:[22,26],dir:"below",f:7,gl:{v:9,d:20},dl:1000,
  d:"Un contact al conectorului AISG s-a oxidat. Când pornește motorul, tensiunea de intrare scade la 7 V și rămâne acolo.",
  gtxt:"la pornirea motorului, pe un cablu lung, tensiunea scade normal la 9 V timp de 20 ms",dtxt:"mișcarea trebuie suspendată în cel mult 1 s",
  alm:"0x11 HardwareError (AISG nu are cod pentru subtensiune)",
  react:[["Suspendă mișcarea; comunicația continuă; reia după revenirea tensiunii","ok","Protejează poziția și lasă dispozitivul să raporteze."],["Continuă mișcarea","bad","Motorul poate pierde pași, iar µC-ul se poate reseta în mijlocul mișcării."],["Repornește dispozitivul","bad","Resetul nu ridică tensiunea."],["Oprește complet dispozitivul","bad","Fără comunicație alarma nu mai ajunge la operator."]],
  clr:{c2:["ok","Defectul e reversibil; alarma dispare când tensiunea revine."],c1:["acc","Merge, dar operatorul trebuie să intervină pentru un defect care a dispărut singur."],c3:["bad","Istoricul se pierde, iar fără histerezis alarma pâlpâie la fiecare pornire a motorului."]}},
 a2:{aid:102,aisg:"0x11 HardwareError",pc:"powerProblem",sev:{major:["ok","Piesele sunt în pericol și mișcarea e suspendată; intervenție urgentă."],critical:["acc","Serviciul radio nu e pierdut, dar piesele se pot distruge."],minor:["acc","Subestimat: supratensiunea poate distruge piese."],warning:["bad","Defectul e deja prezent."]},b:"ALIM",t:"Supratensiune la intrare",ftb:"17",base:"B1A20",kind:"an",u:"V",ax:[0,40],st:0.5,spec:[10,30],norm:[22,26],dir:"above",f:36,gl:{v:33,d:5},dl:100,
  d:"La o intervenție s-a conectat o sursă de 36 V în locul celei de 24 V.",
  gtxt:"la comutarea altui echipament de pe stâlp apar vârfuri de 33 V timp de 5 ms",dtxt:"piesele suportă supratensiunea cel mult 100 ms",
  alm:"0x11 HardwareError",
  react:[["Deconectează sarcinile prin comutatorul de protecție și suspendă mișcarea","ok","Protejează piesele cât timp tensiunea e prea mare."],["Continuă normal","bad","Piesele se degradează."],["Repornește dispozitivul","bad","Tensiunea rămâne aceeași."],["Doar raportează","bad","Piesele rămân sub supratensiune."]],
  clr:{c2:["ok","Se șterge când sursa e corectată."],c1:["acc","Merge, dar cere o acțiune în plus."],c3:["bad","Istoricul se pierde."]}},
 a3:{aid:103,aisg:"0x11 HardwareError",pc:"powerProblem",sev:{major:["ok","Microcontrolerul lucrează la limită; produsul trece în mod sigur."],critical:["acc","Serviciul radio continuă."],minor:["bad","Subestimat: µC-ul poate executa greșit."],warning:["bad","Defectul e deja prezent."]},b:"ALIM",t:"Tensiunea internă de 3,3 V scăzută",ftb:"16",base:"B1A22",kind:"an",u:"V",ax:[2.5,3.6],st:0.01,spec:[3.135,3.465],norm:[3.27,3.33],dir:"below",f:2.95,gl:{v:3.1,d:2},dl:50,
  d:"Regulatorul de 3,3 V s-a degradat și dă doar 2,95 V.",
  gtxt:"la un salt de sarcină tensiunea scade la 3,10 V timp de 2 ms",dtxt:"sub 2,9 V µC-ul poate executa greșit; reacția în cel mult 50 ms",
  alm:"0x11 HardwareError",
  react:[["Oprește mișcarea, trece în mod sigur și raportează","ok","Nu se mai bazează pe un µC alimentat la limită."],["Continuă","bad","µC-ul poate executa greșit instrucțiunile."],["Repornește dispozitivul","acc","Poate ajuta pe moment, dar nu repară regulatorul."],["Doar raportează","bad","Mișcarea continuă cu un µC la limită."]],
  clr:{c2:["ok","Se șterge după înlocuirea regulatorului."],c1:["acc","Merge, cu o acțiune în plus."],c3:["bad","Istoricul se pierde."]}},
 ax:{aid:403,aisg:"0x03 ActuatorJam",pc:"equipmentMalfunction",b:"ALIM",x:"DRV",t:"Actuator blocat",ftb:"71",base:"B1A11",kind:"x"},

 p1:{aid:201,aisg:"0x11 HardwareError (consecință: 0x0E NotCalibrated)",pc:"equipmentMalfunction",sev:{major:["ok","Tilt-ul nu mai poate fi reglat sau raportat."],critical:["acc","Serviciul radio continuă cu tilt-ul curent."],minor:["acc","Subestimat: tilt-ul raportat nu mai e de încredere."],warning:["bad","Defectul e deja prezent."]},b:"POS",t:"Cursor întrerupt (citește aproape 0 V)",ftb:"16",base:"B1A12",kind:"an",u:"V",ax:[0,3.3],st:0.01,spec:[0.2,3.1],norm:[0.4,2.9],ramp2:true,dir:"below",f:0.02,gl:{v:0.12,d:10},dl:200,
  d:"Firul cursorului potențiometrului s-a rupt. Intrarea ADC are rezistor de pull-down, deci citește aproape 0 V.",
  gtxt:"perturbațiile PWM ale motorului dau vârfuri de 0,12 V timp de 10 ms",dtxt:"în cel mult 200 ms, altfel bucla de reglaj împinge actuatorul spre capătul de cursă",
  alm:"0x11 HardwareError (consecință: 0x0E NotCalibrated)",
  react:[["Oprește mișcarea, marchează poziția ca necunoscută, refuză SetTilt","ok","Fără poziție bucla de reglaj nu mai e sigură."],["Continuă cu ultima valoare bună","bad","Bucla împinge actuatorul spre capătul de cursă."],["Estimează poziția din impulsurile motorului și continuă","acc","Degradare controlată, dar eroarea crește la fiecare mișcare."],["Doar raportează","bad","Bucla continuă cu o poziție falsă."]],
  clr:{c1:["ok","După reparare e nevoie de o calibrare nouă, deci operatorul intervine oricum."],c2:["acc","Merge pentru un contact intermitent, dar poziția trebuie recalibrată."],c3:["bad","Un contact intermitent face alarma să apară și să dispară, iar istoricul se pierde."]}},
 p2:{aid:202,aisg:"0x11 HardwareError",pc:"equipmentMalfunction",sev:{major:["ok","Tilt-ul nu mai poate fi reglat sau raportat."],critical:["acc","Serviciul radio continuă."],minor:["acc","Subestimat."],warning:["bad","Defectul e deja prezent."]},b:"POS",t:"Cursor în scurt la 3,3 V",ftb:"17",base:"B1A12",kind:"an",u:"V",ax:[0,3.3],st:0.01,spec:[0.2,3.1],norm:[0.4,2.9],ramp2:true,dir:"above",f:3.29,gl:{v:3.2,d:10},dl:200,
  d:"Cursorul atinge pista de alimentare: intrarea ADC citește 3,29 V.",
  gtxt:"perturbațiile PWM dau vârfuri de 3,2 V timp de 10 ms",dtxt:"în cel mult 200 ms",
  alm:"0x11 HardwareError",
  react:[["Oprește mișcarea, marchează poziția ca necunoscută, refuză SetTilt","ok","Fără poziție bucla de reglaj nu mai e sigură."],["Continuă cu ultima valoare bună","bad","Bucla împinge actuatorul spre capătul de cursă."],["Estimează poziția din impulsurile motorului și continuă","acc","Degradare controlată, dar eroarea crește."],["Doar raportează","bad","Bucla continuă cu o poziție falsă."]],
  clr:{c1:["ok","După reparare e nevoie de calibrare."],c2:["acc","Merge, dar poziția trebuie recalibrată."],c3:["bad","Istoricul se pierde."]}},
 px:{aid:101,aisg:"0x11 HardwareError",pc:"powerProblem",b:"POS",x:"ALIM",t:"Subtensiune la intrare",ftb:"16",base:"B1A20",kind:"x"},

 t1:{aid:301,aisg:"0x11 HardwareError",pc:"temperatureUnacceptable",sev:{minor:["ok","Condiție temporară: mișcările sunt doar amânate până la răcire."],warning:["acc","Potrivit pentru pragul de avertizare, înainte de oprire."],major:["acc","Supraestimat pentru o condiție care dispare singură."],critical:["bad","Serviciul radio nu e afectat."]},b:"TEMP",t:"Supratemperatură driver",ftb:"4B",base:"B1A21",kind:"an",u:"°C",ax:[-60,160],st:1,spec:[-40,90],norm:[30,75],dir:"above",f:125,gl:{v:100,d:100},dl:10000,
  d:"Carcasa stă în soare, iar operatorul face multe mișcări la rând. Driverul ajunge la 125 °C, limita din foaia de catalog.",
  gtxt:"zgomotul ADC dă un salt izolat la 100 °C (un eșantion, 100 ms)",dtxt:"încălzirea e lentă; reacția în cel mult 10 s",
  alm:"0x11 HardwareError (în X.733: environmentalAlarm, temperatureUnacceptable)",
  react:[["Suspendă mișcarea până scade temperatura sub prag minus histerezis","ok","Condiția e reversibilă; răcirea rezolvă problema."],["Reduce curentul motorului","acc","Reduce încălzirea, dar cuplul scade."],["Continuă","bad","Driverul se oprește singur sau se degradează."],["Oprește definitiv motorul","bad","Condiția e reversibilă; o urcare pe stâlp ar fi inutilă."]],
  clr:{c2:["ok","Se șterge automat după răcire, cu histerezis."],c1:["acc","Cere o acțiune pentru o condiție care dispare singură."],c3:["bad","Fără histerezis alarma pâlpâie în jurul pragului."]}},
 t2:{aid:302,aisg:"0x11 HardwareError",pc:"equipmentMalfunction",sev:{minor:["ok","Funcția continuă cu protecție termică fără senzor; senzorul trebuie înlocuit."],major:["acc","Acceptabil dacă se blochează mișcările."],warning:["acc","Subestimat: senzorul e deja defect."],critical:["bad","Serviciul radio nu e afectat."]},b:"TEMP",t:"NTC întrerupt (citește sub domeniu)",ftb:"13",base:"B1A23",kind:"an",u:"°C",ax:[-60,160],st:1,spec:[-40,90],norm:[5,35],dir:"below",f:-55,gl:null,dl:1000,
  d:"Un fir al NTC-ului s-a rupt. Cu rezistența infinită, măsurarea arată −55 °C.",
  gtxt:"iarna temperatura reală poate coborî la −40 °C (limita de funcționare)",dtxt:"în cel mult 1 s, ca protecția termică să nu lucreze pe o valoare falsă",
  alm:"0x11 HardwareError",
  react:[["Limitează numărul de mișcări pe oră (protecție termică fără senzor)","ok","Păstrează funcția și protejează driverul fără măsurare."],["Ignoră senzorul și continuă normal","bad","Fără senzor driverul nu mai e protejat."],["Oprește definitiv motorul","acc","Sigur, dar pierzi funcția din cauza unui senzor."],["Repornește dispozitivul","bad","Firul rupt rămâne rupt."]],
  clr:{c2:["ok","Se șterge după reparare, când valoarea revine în domeniu."],c1:["acc","Merge, cu o acțiune în plus."],c3:["bad","Un contact intermitent face alarma să pâlpâie."]}},
 t3:{aid:303,aisg:"0x11 HardwareError",pc:"equipmentMalfunction",sev:{minor:["ok","Funcția continuă cu protecție termică fără senzor; senzorul trebuie înlocuit."],major:["acc","Acceptabil dacă se blochează mișcările."],warning:["acc","Subestimat: senzorul e deja defect."],critical:["bad","Serviciul radio nu e afectat."]},b:"TEMP",t:"NTC în scurtcircuit (citește peste domeniu)",ftb:"11",base:"B1A23",kind:"an",u:"°C",ax:[-60,160],st:1,spec:[-40,130],norm:[30,75],dir:"above",f:155,gl:{v:100,d:100},dl:1000,
  d:"NTC-ul e în scurtcircuit: măsurarea arată 155 °C, o valoare imposibilă fizic pentru driver (se oprește singur la 125 °C).",
  gtxt:"zgomotul ADC dă un salt izolat la 100 °C; o supratemperatură reală nu trece de 130 °C",dtxt:"în cel mult 1 s",
  alm:"0x11 HardwareError",
  react:[["Limitează numărul de mișcări pe oră (protecție termică fără senzor)","ok","Separă defectul senzorului de o supratemperatură reală."],["Tratează valoarea ca supratemperatură reală și suspendă mișcarea","acc","Sigur, dar blochează funcția până la reparare."],["Ignoră senzorul","bad","Driverul rămâne neprotejat."],["Repornește dispozitivul","bad","Scurtul rămâne."]],
  clr:{c2:["ok","Se șterge după reparare."],c1:["acc","Merge, cu o acțiune în plus."],c3:["bad","Istoricul se pierde."]}},
 tx:{aid:601,aisg:"niciun cod de la dispozitiv",pc:"communicationsProtocolError",b:"TEMP",x:"COM",t:"Cadre AISG corupte",ftb:"81",base:"U1A01",kind:"x"},

 d1:{aid:401,aisg:"0x02 MotorJam",pc:"equipmentMalfunction",sev:{major:["ok","Tilt-ul nu mai poate fi schimbat; serviciul radio continuă cu tilt-ul curent."],critical:["acc","Serviciul radio nu e pierdut."],minor:["acc","Subestimat: optimizarea rețelei e blocată până la intervenție."],warning:["bad","Defectul e deja prezent."]},b:"DRV",t:"Motor blocat",ftb:"71",base:"B1A10",kind:"an",u:"A",ax:[0,3.5],st:0.05,spec:[null,1.0],norm:[0.3,0.8],dir:"above",f:2.0,gl:{v:1.6,d:50},dl:1000,
  d:"Rulmentul motorului s-a gripat. La SetTilt driverul alimentează motorul, dar rotorul nu se mai rotește: curentul urcă la curentul de blocare, 2,0 A.",
  gtxt:"la pornire curentul urcă normal la 1,6 A timp de 50 ms",dtxt:"puntea H trebuie oprită în cel mult 1 s",
  alm:"0x02 MotorJam",
  react:[["Oprește puntea H, păstrează ultimul tilt, refuză SetTilt","ok","Protejează motorul și păstrează acoperirea radio."],["Reîncearcă mișcarea continuu","bad","Motorul stă sub curent de blocare și se arde."],["Oprește și reîncearcă o singură dată după 5 s","acc","Poate debloca un actuator prins de gheață, dacă rămâne o singură încercare."],["Repornește dispozitivul","bad","Defectul e mecanic."]],
  clr:{c1:["ok","Cu motorul oprit monitorul nu mai poate verifica; alarma rămâne până la o mișcare reușită comandată de operator."],c2:["bad","Cu motorul oprit curentul e zero «normal», deci alarma s-ar șterge deși motorul e tot blocat."],c3:["bad","alarma s-ar șterge imediat după oprirea motorului."]}},
 d2:{aid:402,aisg:"0x11 HardwareError",pc:"equipmentMalfunction",sev:{major:["ok","Mișcarea e blocată până la reparare."],critical:["acc","Serviciul radio continuă."],minor:["acc","Subestimat: e nevoie de intervenție."],warning:["bad","Defectul e deja prezent."]},b:"DRV",t:"Scurtcircuit la ieșirea punții H",ftb:"19",base:"B1A13",kind:"an",u:"A",ax:[0,3.5],st:0.05,spec:[null,2.2],norm:[0.3,0.8],dir:"above",f:3.0,gl:{v:1.6,d:50},dl:10,
  d:"Izolația cablului motorului s-a fisurat și atinge carcasa. Driverul limitează curentul la 3,0 A.",
  gtxt:"la pornire curentul urcă normal la 1,6 A, iar un motor blocat trage 2,0 A (altă alarmă)",dtxt:"puntea trebuie oprită în cel mult 10 ms, altfel driverul se distruge",
  alm:"0x11 HardwareError",
  react:[["Oprește puntea H; reîncearcă de cel mult 3 ori, apoi blochează mișcarea","ok","Tolerează un vârf izolat și protejează driverul."],["Reîncearcă la nesfârșit","bad","Limitarea repetată distruge driverul."],["Oprește definitiv la primul eveniment","acc","Sigur, dar un vârf izolat blochează antena fără motiv."],["Doar raportează","bad","Driverul rămâne în limitare."]],
  clr:{c1:["ok","Mișcarea rămâne blocată până la reparare."],c2:["bad","Cu puntea oprită curentul dispare, deci alarma s-ar șterge deși scurtul e tot acolo."],c3:["bad","alarma se șterge imediat după oprire."]}},
 d3:{aid:403,aisg:"0x03 ActuatorJam",pc:"equipmentMalfunction",sev:{major:["ok","Tilt-ul nu mai poate fi schimbat; serviciul radio continuă."],critical:["acc","Serviciul radio nu e pierdut."],minor:["acc","Subestimat."],warning:["bad","Defectul e deja prezent."]},b:"DRV",t:"Actuator blocat",ftb:"71",base:"B1A11",kind:"an",noadc:true,u:"impulsuri",ax:[0,250],st:5,spec:[null,20],norm:[0,10],dir:"above",f:200,gl:{v:60,d:300},dl:2000,
  d:"Gheața a blocat tija actuatorului; cuplajul alunecă. Motorul se rotește (impulsuri pe encoder), dar poziția nu se schimbă. Semnalul: impulsuri ale motorului de la ultima schimbare a poziției.",
  gtxt:"la schimbarea sensului, jocul mecanic dă normal 60 de impulsuri fără schimbare de poziție, timp de 300 ms",dtxt:"mișcarea trebuie oprită în cel mult 2 s",
  alm:"0x03 ActuatorJam",
  react:[["Oprește motorul, raportează tilt-ul măsurat, refuză SetTilt","ok","Oprește uzura cuplajului."],["Continuă până atinge poziția","bad","Cuplajul alunecă la nesfârșit."],["Inversează o dată sensul, apoi oprește","acc","Poate elibera actuatorul, dacă e o singură încercare."],["Repornește dispozitivul","bad","Gheața nu dispare la reset."]],
  clr:{c1:["ok","Motorul e oprit; alarma rămâne până la o mișcare reușită."],c2:["bad","Cu motorul oprit nu mai vin impulsuri, deci alarma s-ar șterge deși actuatorul e blocat."],c3:["bad","Se șterge imediat după oprire."]}},
 dx:{aid:501,aisg:"0x21 WorkingSoftwareMissing",pc:"corruptData",b:"DRV",x:"MEM",t:"Imagine firmware coruptă",ftb:"45",base:"B1A40",kind:"x"},

 m1:{aid:501,aisg:"0x21 WorkingSoftwareMissing",pc:"corruptData",sev:{major:["ok","Dispozitivul nu mai face nimic până la o nouă descărcare; antena rămâne la tilt-ul curent."],critical:["acc","Serviciul radio continuă."],minor:["bad","Dispozitivul e complet nefuncțional."],warning:["bad","Defectul e deja prezent."]},b:"MEM",t:"Imagine firmware coruptă",ftb:"45",base:"B1A40",kind:"sig",req:1e-9,data:"imaginea aplicației din Flash",
  d:"O descărcare de software a fost întreruptă de o cădere de tensiune; imaginea din Flash e incompletă.",
  rtxt:"probabilitatea ca o imagine coruptă să treacă nedetectată: cel mult 10⁻⁹",utxt:"bootloader-ul sare în aplicație la fiecare pornire; Flash-ul se poate strica și mai târziu, nu doar la descărcare",gtxt:"nu există perturbații: aceeași imagine dă de fiecare dată aceeași semnătură",ctxt:"semnătura se păstrează în Flash, lângă imagine",
  n:{4:["bad","1/16: o imagine coruptă din 16 ar trece."],8:["bad","1/256 e mult peste 10⁻⁹."],16:["bad","1,5·10⁻⁵ e peste 10⁻⁹."],32:["ok","2,3·10⁻¹⁰ ≤ 10⁻⁹."]},
  mom:[["La fiecare pornire, înainte de saltul în aplicație","ok","ok","Imaginea e verificată înainte să ruleze."],["Doar imediat după descărcare","acc","ok","Prinde descărcarea întreruptă, dar nu și o corupere ulterioară a Flash-ului."],["Periodic, o dată la 24 h, în timpul funcționării","bad","late","Aplicația coruptă a rulat deja până la verificare."],["Doar la cererea operatorului","bad","miss","Nimeni nu știe când să ceară."]],
  fil:[["La prima nepotrivire","ok","ok","Rezultatul e determinist; o verificare ajunge."],["După 3 porniri consecutive cu nepotrivire","bad","late","Bootloader-ul ar sări de două ori în aplicația coruptă."]],
  alm:"0x21 WorkingSoftwareMissing (bootloader-ul rămâne în DownloadMode)",
  react:[["Rămâne în bootloader și acceptă doar o descărcare de software","ok","Comportamentul cerut de AISG/3GPP."],["Pornește aplicația oricum","bad","Codul corupt poate comanda motorul aleator."],["Se resetează în buclă","bad","Nu ajunge niciodată să accepte o descărcare."],["Revine la imaginea de rezervă din a doua bancă","acc","Bun dacă hardware-ul are două bănci; produsul acesta are una."]],
  clr:{c1:["ok","Se șterge după o descărcare reușită și un reset."],c2:["acc","Echivalent aici (testul trece abia după descărcare), dar ascunde acțiunea necesară."],c3:["bad","Istoricul descărcării eșuate se pierde."]}},
 m2:{aid:502,aisg:"0x0E NotCalibrated",pc:"corruptData",sev:{major:["ok","Tilt-ul nu poate fi folosit până la o calibrare nouă."],minor:["acc","Acceptabil dacă tilt-ul curent rămâne valid până la calibrare."],critical:["bad","Serviciul radio continuă."],warning:["bad","Defectul e deja prezent."]},b:"MEM",t:"Tabel de calibrare corupt în EEPROM",ftb:"54",base:"B1A43",kind:"sig",req:1e-4,data:"înregistrarea de calibrare din EEPROM",
  d:"Alimentarea s-a întrerupt în timpul scrierii tabelului de calibrare (tensiune → grade); înregistrarea e incompletă. Tabelul are două copii.",
  rtxt:"probabilitatea ca o înregistrare coruptă să treacă nedetectată: cel mult 10⁻⁴",utxt:"tabelul e folosit la fiecare mișcare, deci și la prima după pornire; alimentarea poate cădea oricând",gtxt:"dacă o copie e stricată, dispozitivul o poate folosi pe cealaltă; semnătura dă de fiecare dată același rezultat",ctxt:"fiecare copie a tabelului își păstrează semnătura în EEPROM, care e mică",
  n:{4:["bad","1/16 e mult peste 10⁻⁴."],8:["bad","3,9·10⁻³ e peste 10⁻⁴."],16:["ok","1,5·10⁻⁵ ≤ 10⁻⁴."],32:["acc","Merge, dar ocupă 4 octeți în plus la fiecare copie, fără să fie nevoie."]},
  mom:[["La pornire, înainte de prima mișcare","ok","ok","Tabelul e verificat înainte să fie folosit."],["La fiecare scriere, prin citire înapoi","acc","ok","Prinde scrierea greșită, nu și pierderea ulterioară."],["Doar la calibrare","bad","miss","Întreruperea a venit după calibrare."]],
  fil:[["Când ambele copii au semnătura greșită (altfel se folosește copia bună)","ok","ok","Ridică alarma doar când nu mai există nicio copie validă."],["Când oricare copie are semnătura greșită","acc","ok","Detectează, dar ridică alarmă chiar dacă a doua copie e bună."],["După 3 porniri cu nepotrivire","bad","late","Ar face mișcări cu tabelul greșit înainte de confirmare."]],
  alm:"0x0E NotCalibrated",
  react:[["Refuză SetTilt până la o calibrare nouă; tilt-ul raportat e necunoscut","ok","Nu mișcă antena pe baza unui tabel greșit."],["Folosește tabelul implicit din fabrică","acc","Tilt-ul raportat poate greși cu câteva zecimi de grad."],["Pornește automat calibrarea","bad","Calibrarea mișcă antena pe toată cursa fără știrea operatorului."],["Mișcă oricum","bad","Tilt-ul real diferă de cel cerut."]],
  clr:{c1:["ok","Se șterge după o calibrare reușită, comandată de operator."],c2:["acc","Echivalent aici, dar ascunde acțiunea necesară."],c3:["bad","Istoricul se pierde."]}},
 m3:{aid:503,aisg:"0x11 HardwareError",pc:"equipmentMalfunction",sev:{major:["ok","Aplicația nu pornește; e nevoie de înlocuirea plăcii."],critical:["acc","Serviciul radio continuă."],minor:["bad","Subestimat: datele din RAM nu mai sunt de încredere."],warning:["bad","Defectul e deja prezent."]},b:"MEM",t:"Bit blocat în RAM",ftb:"44",base:"B1A44",kind:"sig",req:1e-4,data:"răspunsul RAM la testul March, compresat de analizorul de semnătură (ca în BILBO)",
  d:"O celulă RAM a rămas blocată la 1. Autotestul scrie și citește modele (March), iar analizorul de semnătură compresează citirile.",
  rtxt:"probabilitatea ca un răspuns greșit să dea semnătura bună: cel mult 10⁻⁴",utxt:"o celulă se poate bloca oricând după livrare; RAM-ul poate fi testat complet doar cât aplicația nu îl folosește",gtxt:"testul e determinist: o celulă blocată dă aceeași eroare la fiecare rulare",ctxt:"registrul analizorului e implementat în software, la fiecare pornire",
  n:{4:["bad","1/16 e mult peste 10⁻⁴."],8:["bad","3,9·10⁻³ e peste 10⁻⁴."],16:["ok","1,5·10⁻⁵ ≤ 10⁻⁴."],32:["acc","Merge, cu un registru mai mare decât e nevoie."]},
  mom:[["Autotest la pornire, înainte de aplicație","ok","ok","Testul acoperă toată memoria cât nu e folosită."],["Periodic, pe blocuri, în timpul funcționării","acc","ok","Prinde și defectele apărute în funcționare, dar nu poate testa zona folosită în acel moment."],["Doar la fabricație (test final)","bad","miss","Celula s-a blocat după livrare."]],
  fil:[["La prima nepotrivire","ok","ok","Un bit blocat dă aceeași eroare de fiecare dată."],["După 3 autoteste consecutive cu nepotrivire","acc","ok","Doar întârzie confirmarea; rezultatul e determinist."]],
  alm:"0x11 HardwareError",
  react:[["Nu pornește aplicația; rămâne în mod sigur și raportează","ok","Datele din RAM nu mai sunt de încredere."],["Exclude zona defectă și continuă","acc","Posibil, dacă software-ul știe să mute datele."],["Ignoră","bad","Variabilele din celula blocată vor fi greșite."],["Repornește în buclă","bad","Bitul rămâne blocat."]],
  clr:{c1:["ok","Se șterge după înlocuirea plăcii."],c2:["bad","Autotestul pică la fiecare pornire; «automat» nu se întâmplă niciodată și ascunde acțiunea necesară."],c3:["bad","Istoricul se pierde."]}},
 mx:{aid:301,aisg:"0x11 HardwareError",pc:"temperatureUnacceptable",b:"MEM",x:"TEMP",t:"Supratemperatură driver",ftb:"4B",base:"B1A21",kind:"x"},

 c1:{aid:601,aisg:"niciun cod de la dispozitiv: alarma o ridică stația de bază",pc:"communicationsProtocolError",sev:{minor:["ok","Retransmisiile mențin funcția; legătura e degradată."],warning:["acc","Potrivit pentru o rată mică de erori."],major:["acc","Supraestimat cât timp retransmisiile funcționează."],critical:["bad","Serviciul radio nu e afectat."]},b:"COM",t:"Cadre AISG corupte",ftb:"81",base:"U1A01",kind:"sig",req:1e-4,data:"cadrul HDLC primit (FCS-ul e semnătura lui)",
  d:"Un emițător din apropiere perturbă banda modemului OOK; unele cadre ajung cu biți greșiți (legătura cu BER-ul din cursul TETc9).",
  rtxt:"probabilitatea ca un cadru corupt să treacă nedetectat: cel mult 10⁻⁴; protocolul AISG fixează FCS-ul pe 16 biți",utxt:"comenzile vin oricând în funcționare și dispozitivul le execută imediat ce le primește",gtxt:"pe un cablu lung apar din când în când 1–2 cadre greșite la rând, pe care retransmisia le rezolvă; emițătorul perturbator strică în schimb cadre răzlețe, câteva la sută, nu neapărat consecutive",ctxt:"lungimea FCS-ului e fixată de protocol",
  n:{4:["bad","1/16 dintre cadrele corupte ar fi executate."],8:["bad","3,9·10⁻³ e peste 10⁻⁴."],16:["ok","1,5·10⁻⁵ ≤ 10⁻⁴; e FCS-ul cerut de AISG."],32:["acc","Ar detecta mai bine, dar nu e compatibil cu protocolul AISG (FCS pe 16 biți)."]},
  mom:[["La fiecare cadru primit","ok","ok","Fiecare cadru e verificat înainte de execuție."],["La fiecare al 10-lea cadru","bad","miss","9 din 10 cadre corupte ar fi executate."],["Doar la pornire","bad","miss","Cadrele vin în funcționare."]],
  fil:[["La primul cadru greșit","bad","false","Rafalele scurte de 1–2 cadre greșite sunt normale pe un cablu lung: alarmă falsă."],["3 cadre greșite consecutive","acc","ok","Tolerează rafalele scurte, dar nu vede o rată mare cu erori răzlețe."],["Rata cadrelor greșite > 1% pe 100 de cadre","ok","ok","Rata de erori pe cadre, la fel ca BER-ul pe biți."]],
  alm:"Niciun cod de la dispozitiv: stația de bază, care numără și ea erorile, ridică o alarmă de comunicație",
  react:[["Elimină cadrul greșit și cere retransmisia; nu execută comanda","ok","Mecanismul standard de nivel 2."],["Execută comanda dacă adresa e corectă","bad","O comandă SetTilt coruptă poate muta antena greșit."],["Reduce viteza de comunicație","acc","Ajută la zgomot, dacă ambele capete o suportă."],["Repornește la fiecare cadru greșit","bad","Pierde contextul la fiecare rafală."]],
  clr:{c2:["ok","Se șterge când rata scade sub prag."],c1:["acc","Cere o acțiune pentru o perturbație care poate dispărea singură."],c3:["bad","alarma pâlpâie la fiecare fereastră bună."]}},
 c2:{aid:602,aisg:"niciun cod de la dispozitiv: stația de bază ridică „link AISG pierdut”",pc:"lossOfSignal",sev:{major:["ok","Controlul tilt-ului e pierdut."],minor:["acc","Serviciul radio continuă; Minor e acceptabil dacă se justifică."],critical:["bad","Serviciul radio continuă."],warning:["bad","Defectul e deja prezent."]},b:"COM",t:"Mesaj lipsă (dispozitivul nu răspunde)",ftb:"87",base:"U1A00",kind:"an",noadc:true,u:"ms",ax:[0,12000],st:100,spec:[null,1000],norm:[0,1000],dir:"above",f:null,ramp:true,gl:{v:2000,d:1000},dl:10000,
  d:"Modemul OOK s-a defectat: stația de bază nu mai primește răspunsuri. Semnalul: timpul de la ultimul răspuns; crește cât timp nu vine nimic.",
  gtxt:"stația interoghează la fiecare 1 s; un cadru pierdut ridică timpul la 2000 ms o dată",dtxt:"operatorul trebuie să afle în cel mult 10 s",
  alm:"Niciun cod de la dispozitiv: stația de bază generează alarma „link AISG pierdut”",
  react:[["RET-ul păstrează ultimul tilt; stația de bază reîncearcă scanarea periodic","ok","Nimic nu se schimbă în acoperire fără operator."],["RET-ul revine la tilt-ul implicit","bad","Schimbă acoperirea fără știrea operatorului."],["Stația de bază repornește o dată alimentarea magistralei","acc","Poate debloca un modem agățat, dar resetează toate dispozitivele."],["RET-ul se resetează la fiecare 10 s","bad","Defectul nu se repară prin reset."]],
  clr:{c2:["ok","Se șterge când comunicația revine; istoricul rămâne în stația de bază."],c1:["acc","Cere o acțiune pentru un defect care poate fi intermitent."],c3:["bad","La o comunicație intermitentă alarma pâlpâie."]}},
 cx:{aid:402,aisg:"0x11 HardwareError",pc:"equipmentMalfunction",b:"COM",x:"DRV",t:"Scurtcircuit la ieșirea punții H",ftb:"19",base:"B1A13",kind:"x"}
};

/* variants: blocks to diagnose. D0 is the demo shown in the presentation. */
const VAR = {
  D0:{demo:true,b:["TEMP","COM"]},
  D1:{b:["ALIM","MEM"]},
  D2:{b:["POS","COM"]},
  D3:{b:["DRV","MEM"]},
  D4:{b:["ALIM","COM"]},
  D5:{b:["DRV","COM"]},
  D6:{b:["POS","MEM"]}
};

/* what each block does: shown when the mouse is over a block (palette or diagram) */
const PDEF = {
  ALIM:"Primește 10–30 V din cablu și face 3,3 V pentru electronică.",
  POS:"Potențiometru pe defazor: tensiune proporțională cu tilt-ul.",
  TEMP:"NTC lângă driver: tensiune care depinde de temperatură.",
  COND:"Filtru RC, divizor și protecție: pregătește semnalele senzorilor pentru ADC.",
  MCU:"Citește semnalele, rulează monitoarele și managerul de alarme, comandă motorul.",
  MEM:"Flash (program), EEPROM (calibrare, configurare), RAM (date de lucru).",
  DRV:"Punte H și motor DC: mișcă defazorul la comanda µC.",
  COM:"Transceiver RS-485 + HDLC: comenzi și răspunsuri pe cablul AISG.",
  BS:"Alimentează actuatorul pe cablul AISG, trimite comenzi, primește alarmele.",
  ACU:"Baterie care ar alimenta dispozitivul fără cablu.",
  LCD:"Ecran care afișează local starea dispozitivului."
};
const CHDEF = {
  SRC:"Semnalul blocului defect: de aici pornește lanțul.",
  ADC:"Filtrează semnalul analogic și îl face număr. Dă mai departe: valoarea.",
  SIG:"Compresează datele (memorie, cadre) cu LFSR/CRC. Dă mai departe: semnătura.",
  CMP:"Compară valoarea sau semnătura cu pragul/referința. Dă mai departe: «defect» sau «în regulă».",
  FIL:"Confirmă doar defectele care durează, nu perturbațiile scurte. Dă mai departe: defectul.",
  DEM:"Ridică alarma (cod, severitate) și ține starea ei: activă sau ștearsă.",
  REA:"Duce produsul într-o stare sigură (de exemplu oprește motorul).",
  REP:"Trimite alarma stației de bază.",
  PRBS:"Produce o secvență pseudoaleatoare de test (ca la măsurarea BER).",
  AMP:"Mărește puterea unui semnal."
};
/* how the chain is put together, one line per relation */
const CHAIN_TXT = [
  "Lanțul pornește din semnalul blocului defect și se termină cu reacția și raportarea. Săgeata arată în ce sens merge informația.",
  "Un semnal analogic (tensiune, curent, temperatură) trebuie întâi condiționat și convertit în număr; abia apoi poate fi comparat cu un prag.",
  "O mărime numărată direct în software (impulsuri, timp de la ultimul răspuns) e deja un număr: merge direct la comparator.",
  "Datele digitale (memorie, cadre) nu se compară bit cu bit: întâi se compresează într-o semnătură, apoi semnătura se compară cu cea de referință.",
  "Rezultatul comparatorului trece prin filtru, ca o perturbație scurtă să nu devină alarmă.",
  "Filtrul trimite defectul confirmat la managerul de alarme. Din manager pleacă două săgeți: una spre reacție, una spre raportare.",
  "Unele blocuri din paletă nu au ce căuta într-un lanț de diagnoză."
];

/* 15.12: simplified lab: 2 alarms per block, no distractor faults from other blocks */
["a3","t3","d3","m2","ax","px","tx","dx","mx","cx"].forEach((k)=>{delete FAULTS[k];});

/* 15.12: where each value of an alarm comes from (shown in tab 3, "De unde vin valorile").
   [what, value, source]. "Ipoteza laboratorului" = a typical value chosen for the lab, not taken from a standard. */
const PROV_COMMON = {
  id: "Numerotarea laboratorului: prima cifră e blocul (1 alimentare, 2 poziție, 3 temperatură, 4 driver, 5 memorie, 6 comunicație). În produsele reale, fiecare producător are propria listă de alarme.",
  aisg: "3GPP TS 37.466 (interfața AISG pentru RET), Anexa A: lista codurilor de alarmă ale dispozitivului. Codurile sunt generice; ID-ul producătorului spune exact ce s-a întâmplat.",
  pc: "ITU-T X.733 și X.721: lista standard de cauze probabile pentru alarmele de echipament.",
};
const PROV = {
  a1: [["Domeniul permis","10–30 V","Tensiunea de alimentare a dispozitivelor AISG, din standard și din foile de catalog ale actuatoarelor RET."],
       ["Funcționare normală","22–26 V","Stația de bază alimentează de obicei cu 24 V (ipoteza laboratorului)."],
       ["Valoarea la defect","7 V","Scenariul alarmei: contact oxidat, căderea de tensiune pe el când pornește motorul (ipoteza laboratorului)."],
       ["Perturbația normală","9 V, 20 ms","Căderea de tensiune pe un cablu lung la curentul de pornire al motorului (ipoteza laboratorului)."],
       ["Limita de timp","1 s","Ipoteza laboratorului: sub 10 V driverul nu mai poate mișca sigur motorul."]],
  a2: [["Domeniul permis","10–30 V","Tensiunea de alimentare a dispozitivelor AISG, din standard și din foile de catalog."],
       ["Valoarea la defect","36 V","Scenariul alarmei: sursă greșită conectată la o intervenție."],
       ["Perturbația normală","33 V, 5 ms","Vârfuri tipice la comutarea altor echipamente de pe stâlp (ipoteza laboratorului)."],
       ["Limita de timp","100 ms","Ipoteza laboratorului: cât suportă piesele de la intrare peste tensiunea maximă."]],
  p1: [["Domeniul permis","0,2–3,1 V","Potențiometrul e alimentat la 3,3 V; capetele de cursă mecanice nu ajung la 0 V și 3,3 V (ipoteza laboratorului)."],
       ["Valoarea la defect","0,02 V","Din schemă: cu cursorul rupt, rezistorul de pull-down trage intrarea ADC la masă."],
       ["Perturbația normală","0,12 V, 10 ms","Zgomot de la comanda PWM a motorului (ipoteza laboratorului)."],
       ["Limita de timp","200 ms","Ipoteza laboratorului: după atât, bucla de reglaj ar împinge actuatorul spre capătul de cursă."]],
  p2: [["Domeniul permis","0,2–3,1 V","Potențiometrul e alimentat la 3,3 V; capetele de cursă nu ajung la 3,3 V (ipoteza laboratorului)."],
       ["Valoarea la defect","3,29 V","Din schemă: cursorul atinge pista de alimentare de 3,3 V."],
       ["Perturbația normală","3,2 V, 10 ms","Zgomot de la comanda PWM a motorului (ipoteza laboratorului)."],
       ["Limita de timp","200 ms","Ipoteza laboratorului, ca la cursorul întrerupt."]],
  t1: [["Domeniul permis","−40…90 °C","−40 °C e limita de funcționare tipică a echipamentelor de exterior; 90 °C e ipoteza laboratorului pentru driver, cu rezervă față de limita lui."],
       ["Valoarea la defect","125 °C","Temperatura maximă tipică din foile de catalog ale driverelor de motor."],
       ["Perturbația normală","100 °C, 100 ms","Un eșantion ADC izolat, perturbat de zgomot (ipoteza laboratorului)."],
       ["Limita de timp","10 s","Încălzirea e lentă (ipoteza laboratorului)."]],
  t2: [["Domeniul permis","−40…90 °C","Ca la supratemperatură: −40 °C e limita de funcționare de iarnă."],
       ["Valoarea la defect","−55 °C","Din schemă: cu NTC-ul întrerupt, divizorul dă capătul de jos al tabelului de conversie (ipoteza laboratorului)."],
       ["Perturbația normală","nu există","Temperatura reală nu coboară sub −40 °C."],
       ["Limita de timp","1 s","Ipoteza laboratorului: protecția termică nu trebuie să lucreze mult pe o valoare falsă."]],
  d1: [["Domeniul permis","până la 1 A","Ipoteza laboratorului pentru motorul de 24 V, la o putere de cel mult 10 W în mișcare (din foile de catalog RET)."],
       ["Funcționare normală","0,3–0,8 A","Curentul tipic în mișcare (ipoteza laboratorului)."],
       ["Valoarea la defect","2,0 A","Curentul de blocare al motorului (ipoteza laboratorului)."],
       ["Perturbația normală","1,6 A, 50 ms","Curentul de pornire, până prinde turație rotorul."],
       ["Limita de timp","1 s","Ipoteza laboratorului: cât suportă motorul blocat fără să se încălzească."]],
  d2: [["Domeniul permis","până la 2,2 A","Ipoteza laboratorului: peste curentul de blocare (2,0 A, altă alarmă)."],
       ["Valoarea la defect","3,0 A","Limita de curent a driverului, din foile de catalog tipice."],
       ["Perturbația normală","1,6 A, 50 ms; 2,0 A la blocare","Curentul de pornire și cel de blocare, care au alarma lor."],
       ["Limita de timp","10 ms","Ipoteza laboratorului: cât suportă puntea H în scurtcircuit."]],
  m1: [["Cerința","cel mult 10⁻⁹","Ipoteza laboratorului: un firmware corupt care rulează poate mișca antena greșit, deci cerința e foarte strictă."],
       ["Datele verificate","imaginea din Flash","Bootloader-ul verifică imaginea înainte să sară în aplicație."],
       ["Cod AISG 0x21","WorkingSoftwareMissing","3GPP TS 37.466: dispozitivul rămâne în modul de descărcare și așteaptă un software valid."]],
  m3: [["Cerința","cel mult 10⁻⁴","Ipoteza laboratorului."],
       ["Datele verificate","răspunsul RAM la testul March","Autotestul scrie și citește modele; analizorul de semnătură le compresează, ca în BILBO (cursul TETc10)."]],
  c1: [["Cerința","cel mult 10⁻⁴","Ipoteza laboratorului."],
       ["Lungimea FCS","16 biți","Cadrele HDLC folosite de AISG au FCS pe 16 biți, CRC-16-CCITT (ISO/IEC 13239)."],
       ["Erori normale","1–2 cadre la rând","Pe un cablu lung apar erori răzlețe, rezolvate prin retransmisie (ipoteza laboratorului; legătura cu BER, cursul TETc9)."],
       ["Pragul ratei","1% pe 100 de cadre","Ipoteza laboratorului."]],
  c2: [["Funcționare normală","sub 1000 ms","Stația de bază interoghează dispozitivul cam o dată pe secundă (ipoteza laboratorului)."],
       ["Perturbația normală","2000 ms, o dată","Un singur cadru pierdut: răspunsul vine la interogarea următoare."],
       ["Valoarea la defect","crește fără limită","Modemul nu mai răspunde, deci timpul de la ultimul răspuns crește continuu."],
       ["Limita de timp","10 s","Ipoteza laboratorului: cât de repede trebuie să afle operatorul."]],
};

/* 15.12: full names of the acronyms (glossary on Start, in the report, and as hover text everywhere in the app). */
const GLOSS = [
  ["RET", "Remote Electrical Tilt", "actuatorul care schimbă de la distanță înclinarea (tilt-ul) fasciculului antenei"],
  ["AISG", "Antenna Interface Standards Group", "interfața standard dintre stația de bază și dispozitivele de antenă (RET, amplificatoare de pe stâlp)"],
  ["OSS", "Operations Support System", "sistemul de management al rețelei, unde operatorul vede alarmele"],
  ["3GPP", "3rd Generation Partnership Project", "organizația care standardizează rețelele mobile; TS 37.466 descrie interfața AISG"],
  ["TS", "Technical Specification", "specificație tehnică 3GPP"],
  ["ITU-T", "International Telecommunication Union – Telecommunication Standardization Sector", "organismul ONU care emite standardele de telecomunicații (recomandările X.733, X.721)"],
  ["X.733", "ITU-T X.733 – Alarm reporting function", "standardul pentru raportarea alarmelor: severitate, cauză probabilă, stare"],
  ["X.721", "ITU-T X.721 – Definition of management information", "lista valorilor standard, inclusiv cauzele probabile ale alarmelor"],
  ["µC", "microcontroler", "procesorul actuatorului: citește senzorii, rulează monitoarele, comandă motorul"],
  ["ADC", "Analog-to-Digital Converter", "convertor analog-numeric: transformă o tensiune într-un număr"],
  ["NTC", "Negative Temperature Coefficient", "termistor a cărui rezistență scade când crește temperatura"],
  ["PWM", "Pulse Width Modulation", "modulație în lățime de impuls; așa comandă driverul turația motorului"],
  ["DC", "Direct Current", "curent continuu"],
  ["RAM", "Random Access Memory", "memoria de lucru a microcontrolerului"],
  ["EEPROM", "Electrically Erasable Programmable Read-Only Memory", "memorie nevolatilă mică, pentru calibrare și configurare"],
  ["RS-485", "Recommended Standard 485 (TIA/EIA-485)", "transmisie serială diferențială pe o pereche de fire"],
  ["HDLC", "High-level Data Link Control", "protocolul de legătură de date folosit de AISG; fiecare cadru se termină cu un FCS"],
  ["FCS", "Frame Check Sequence", "semnătura (CRC) de la sfârșitul unui cadru, prin care receptorul verifică dacă a sosit corect"],
  ["OOK", "On-Off Keying", "modulație prin prezența sau absența purtătoarei; așa trec datele AISG pe cablul coaxial"],
  ["CRC", "Cyclic Redundancy Check", "verificare ciclică prin redundanță: restul împărțirii polinomiale a datelor, folosit ca semnătură"],
  ["CCITT", "Comité Consultatif International Téléphonique et Télégraphique", "predecesorul ITU-T; dă numele polinomului CRC-16 folosit în HDLC"],
  ["LFSR", "Linear Feedback Shift Register", "registru de deplasare cu reacție liniară; implementează analizatorul de semnătură"],
  ["BILBO", "Built-In Logic Block Observer", "registru de autotest care generează stimuli și compresează răspunsurile (cursul TETc10)"],
  ["BER", "Bit Error Rate", "rata erorilor de bit: biți greșiți împărțit la biți transmiși (cursul TETc9)"],
  ["PRBS", "Pseudo-Random Binary Sequence", "secvență binară pseudoaleatoare, folosită ca stimul la măsurarea BER"],
  ["ISO", "International Organization for Standardization", "organizația internațională de standardizare"],
  ["IEC", "International Electrotechnical Commission", "comisia electrotehnică internațională"],
  ["LCD", "Liquid Crystal Display", "afișaj cu cristale lichide"],
  ["CSV", "Comma-Separated Values", "fișier text cu valori separate prin virgulă, se deschide în Excel"],
  ["HTML", "HyperText Markup Language", "formatul paginilor web"],
  ["PDF", "Portable Document Format", "formatul de document portabil"],
];
