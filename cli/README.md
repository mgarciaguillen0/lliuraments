# Lliuraments CLI

Minimal command-line program for the Lliuraments data. It is a standalone
Node.js program (Node.js 20 or higher, ES modules, no dependencies, no web
server), separate from the web application in `webs/`.

## Requirements

- Node.js 20 or higher

## Configuration

Settings are read from `cli/settings.env`. Copy `cli/settings.env.example` to
`cli/settings.env` and fill in your values (the example file is committed;
`settings.env` itself is ignored by git).

## Run

```sh
cd cli
npm start
```

## Ask a question

Pass the question as an argument:

```sh
npm start -- "Quantes pràctiques té pendents Ada?"
```

The program sends the question to the model, runs the available functions
(looking up students, their deliveries and their pending assignments) and
prints the model's final answer.