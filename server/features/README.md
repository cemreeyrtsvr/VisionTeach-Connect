Her dosya `export default function (ctx) {}` verir; `ctx` içeriği `server/index.js` sonundaki `ctx` nesnesidir (app, bus, q/one/run, auth, child, ...).
Kendi tablolarını `ctx` ile değil `import { db } from '../db.js'` + `db.exec('CREATE TABLE IF NOT EXISTS ...')` ile kurar.
