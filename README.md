# Lliuraments

**Lliuraments** és una aplicació web perquè un docent porti el seguiment de
les pràctiques que han lliurat els seus alumnes. Mostra una graella única:
una fila per estudiant i una columna per pràctica, i cada cel·la respon, d'un
cop d'ull, si l'estudiant ha lliurat la pràctica a temps, si l'ha lliurada
tard o si la té pendent.

Què hi pots fer:

- **Marcar i corregir lliuraments**: clica qualsevol cel·la, tria la data de
  lliurament i la cel·la es bloqueja; pots corregir la data més tard desde
  el mateix diàleg.
- **Desmarcar un lliurament** amb un diàleg de confirmació que nomena
  l'estudiant i la pràctica.
- **Gestionar estudiants** (afegeix, edita i elimina) i **pràctiques** (títol
  i data límit); en eliminar-ne un, se'n supimeixen també els lliuraments
  associats.
- **Veure resumos**: per estudiant, quantes pràctiques té lliurades a temps,
  tardes i pendents; per pràctica, el percentatge de lliurament i els dies
  que falten per a la data límit.
- **Filtrar per grup**, canviar entre tema clar i fosc, i treballar còmodament
  al mòbil o només amb teclat.

## Requisits

- **Node.js** (qualsevol versió recent). No cal instal·lar cap dependència:
  el projecte només fa servir mòduls integrats de Node.

## Com engegar l'aplicació

```sh
npm start
```

El servidor escolta a `http://localhost:3000` i obre el navegador
automàticament (a Windows). Pots canviar el port amb la variable d'entorn
`PORT`.

## Com executar les proves

```sh
npm test
```

Executa `node --test`, que descobreix els arxius de prova de `tests/`: les
proves de la lògica pura (`tests/lliuraments.test.mjs`) i les de l'API
(`tests/api.test.mjs`). No cal tenir el servidor en marxa.

## Estructura de carpetes

```text
lliuraments/
├── server.js        Servidor Node (http + fs): arxius estàtics + API /api
├── package.json     Scripts (start, test); zero dependències
├── webs/            La web: index.html, styles.css, main.js (DOM) i
│                    lliuraments.js (lògica pura, sense DOM)
├── data/            lliuraments.json, l'únic fitxer de dades (ignorat per git)
├── tests/           Proves amb node:test i node:assert
├── tasks/           Un arxiu Markdown per tasca
├── PLAN.md          El pla d'implementació; la secció ## Tasks en registra
│                    l'ordre i l'estat
├── .agents/         L'arnès d'agents: agents/, commands/ i skills/
├── opencode.json    Configuració del projecte (agent per defecte i permisos)
└── AGENTS.md        Les regles del projecte (vegeu més avall)
```

## On es desen les dades

Totes les dades viuen en un únic fitxer, `data/lliuraments.json`, que l'aplicació
llegeix i escriu a cada canvi. El fitxer està al `.gitignore`: les dades
reals dels alumnes no han d'arribar mai a git. Si el fitxer no existeix,
l'aplicació arrenca amb dades buides.

El format té tres llistes germanes:

```json
{
  "practices": [
    { "id": 1, "title": "Pràctica 1", "dueDate": "2026-09-24" }
  ],
  "students": [
    { "id": 1, "name": "Ada Lovelace", "group": "DAM-1" }
  ],
  "deliveries": [
    { "studentId": 1, "practiceId": 1, "date": "2026-09-23" }
  ]
}
```

- Els `id` són números enters i les dates tenen el format `AAAA-MM-DD`.
- Un lliurament s'identifica pel parell `(studentId, practiceId)`: només hi
  pot haver-hi un lliurament per estudiant i pràctica.
- Una pràctica lliurada abans de la data límit compta com a *a temps*; un
  lliurament posterior a la data límit compta com a *tard*, encara que el
  docent el marqui més endavant.

## Rutes de l'API

Totes les rutes responen JSON. Cada escriptura correcta respon `200` amb
totes les dades actualitzades; els errors responen `400` o `404` amb
`{ "error": "…" }`. Els cossos de petició de més de 100 kB es rebutgen.

| Mètode | Ruta | Comportament |
|---|---|---|
| GET | `/api/data` | El snapshot complet: `{ practices, students, deliveries }` |
| POST | `/api/students` | Afegeix un estudiant: `{ name, group }` |
| PUT | `/api/students/:id` | Actualitza un estudiant: `{ name, group }` |
| DELETE | `/api/students/:id` | Elimina l'estudiant i els seus lliuraments |
| POST | `/api/practices` | Afegeix una pràctica: `{ title, dueDate }` |
| PUT | `/api/practices/:id` | Actualitza una pràctica: `{ title, dueDate }` |
| DELETE | `/api/practices/:id` | Elimina la pràctica i els seus lliuraments |
| PUT | `/api/deliveries/:studentId/:practiceId` | Marca o corregeix un lliurament: `{ date }` |
| DELETE | `/api/deliveries/:studentId/:practiceId` | Desmarca un lliurament |

## Avís: eina per a un sol usuari

Lliuraments és una eina per a **un sol usuari**, **sense login**: s'executa a
l'ordinador del docent, amb un únic fitxer de dades local. No té comptes,
sessions ni núvol, i **no està pensada per publicar-se a internet amb dades
reals d'alumnes**. Per això `data/lliuraments.json` està ignorat per git:
les dades personals reals d'alumnes no han d'entrar mai al repositori.

## Desenvolupament amb agents

Aquest projecte es desenvolupa amb agents d'OpenCode: les regles de l'arnès
(agents, comandes, estils i validació) són a [`AGENTS.md`](AGENTS.md), el pla
d'implementació a [`PLAN.md`](PLAN.md) i les tasques, a `tasks/`.