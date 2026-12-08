# T1 · Projecte «Lliuraments»

> Enunciat de la tasca de la sessió 01. La teoria i la pràctica són a [01 - Agents IA i OpenCode](../teoria/01%20-%20Agents%20IA%20i%20OpenCode.md): els apartats i les seccions que se citen aquí són d'aquests apunts.

Al llarg del curs construirem, sessió a sessió, un mateix projecte: **Lliuraments**, una aplicació web i una eina de línia de comandes perquè un docent porti el seguiment de les pràctiques que han lliurat els seus alumnes. És una eina per a un sol usuari, sense login: un servidor petit de Node desa les dades en un JSON. Cada sessió hi afegeix una tasca petita; el [projecte final](../teoria/Projecte%20final.md) és un PDF que les recull totes, amb la teva valoració del curs.

**Objectiu:** repositori preparat i projecte planificat.

1. Crea a GitHub un repositori nou i buit `lliuraments`, clona'l i obre-hi OpenCode (apartat 17).

   ```text
   Crea un .gitignore per a aquest projecte que ignori .secrets/, keys.env, *.env, node_modules/ i .DS_Store. Després fes-ne commit amb el missatge "chore: add .gitignore" i fes push.
   ```

2. Si encara no tens el servidor IETI configurat, executa'n l'script (apartat 10): és global i només cal fer-ho un cop. Crea el `.gitignore` amb el prompt de l'apartat 17. Després, amb OpenCode obert a l'arrel del projecte `lliuraments` i l'agent **`build`**, executa aquest prompt:
   ```text
   Crea un arxiu opencode.json en aquest projecte amb "$schema": "https://opencode.ai/config.json", "default_agent": "build" i una regla a "permissions" que demani confirmació abans de fer git push: { "action": "shell", "resource": "git push *", "effect": "ask" }.
   No hi afegeixis res més: el model i el servidor IETI ja són a la meva configuració global d'OpenCode.
   ```

   Obre l'`opencode.json` i comprova que només hi ha `$schema`, `default_agent` i `permissions` (apartat 11).

3. Amb OpenCode obert a l'arrel del projecte `lliuraments` i l'agent **`plan`**, executa aquest prompt:
   ```text
   Vull fer "Lliuraments": una aplicació web perquè un docent porti el seguiment de les pràctiques del seu grup. Mostra una taula amb una fila per alumne i una columna per pràctica, i a cada cel·la si l'alumne l'ha lliurada, si ho ha fet tard o si la té pendent. El docent marca un lliurament indicant-ne la data; un cop marcat queda bloquejat, i només es pot desfer amb un botó que demana confirmació. També pot afegir, canviar i esborrar alumnes i pràctiques. La taula mostra, per a cada alumne, quantes pràctiques té lliurades, tard i pendents, i per a cada pràctica, el percentatge de lliurament i els dies que falten per a la data límit. És una eina per a un sol usuari, que s'executa a l'ordinador del docent: no té login.
   Tecnologia: HTML, CSS i JavaScript sense cap dependència ni pas de compilació, i un servidor petit de Node (només els mòduls node:http i node:fs) a server.js, a l'arrel del repositori, que serveix la web i una API JSON sota /api, i desa les dades a data/lliuraments.json. Tota la web va a la carpeta webs/. La lògica ha d'estar separada de la pàgina i del servidor perquè es pugui provar amb proves automàtiques, sense instal·lar res: amb el test runner que ja porta Node. S'engega amb npm start i s'obre a http://localhost:3000. Les dades tenen tres llistes: practices (id, title, dueDate), students (id, name, group) i deliveries (studentId, practiceId, date). Els id són números enters (1, 2, 3…) i les dates tenen el format AAAA-MM-DD. Ha de tenir l'aspecte d'un producte acabat: disseny net, adaptat a mòbil i accessible. Els noms de fitxers, carpetes i funcions, i les claus JSON, en anglès.
   Fes-ne el pla amb: objectiu, estructura de carpetes, model de dades, API, estratègia de proves (què es prova automàticament i què es revisa a mà) i una llista numerada de sis funcionalitats petites, en l'ordre en què s'han de construir. Cada funcionalitat és una frase que diu què podrà veure o fer el docent quan estigui acabada; la primera només engega el servidor i mostra la taula, sense poder editar res, i entre totes sis han de cobrir tot el que he descrit. Escriu el pla en anglès. No implementis res.
   ```

   L'agent `plan` no modifica el projecte: el pla queda a la conversa, no en cap arxiu del repositori. Llegeix-lo i demana-li els canvis que calguin.

4. Sense sortir d'OpenCode, canvia a l'agent **`build`** amb MAJ + TAB, a la mateixa conversa, i executa aquest prompt per desar el pla:
   ```text
   Desa el pla que acabes de fer a PLAN.md, a l'arrel d'aquest projecte, sense canviar-ne el contingut. No implementis res més.
   ```

   Comprova que `PLAN.md` és a l'arrel de `lliuraments` i té les sis parts.

5. Encara amb OpenCode obert a l'arrel del projecte `lliuraments` i l'agent **`build`**, executa aquest prompt per crear les dades:
   ```text
   Crea data/lliuraments.json amb dades inventades, seguint el model de dades de PLAN.md: 3 pràctiques a practices (id, title, dueDate), 5 alumnes a students (id, name, group) i una llista de lliuraments a deliveries (studentId, practiceId, date). Els id són números enters (1, 2, 3…) i les dates tenen el format AAAA-MM-DD. Inclou algun lliurament fora de termini i alguna pràctica no lliurada.
   ```

6. Amb OpenCode obert a l'arrel del projecte `lliuraments`, demana a l'agent el commit, l'etiqueta `t1` i el push (apartat 17). Abans del push, OpenCode t'ha de demanar confirmació: és la regla de `permissions` del pas 2.

**Lliurable:** enllaç a l'etiqueta `t1` del repositori `lliuraments`, amb `opencode.json`, `.gitignore`, `PLAN.md` i `data/lliuraments.json`.
