# Práctica 2 - BD Distribuidas NoSQL (MongoDB)

Misma práctica que la **Práctica 1** (CockroachDB/SQL), pero implementada con
**MongoDB** en modo **NoSQL**: colecciones en lugar de tablas, documentos en
lugar de filas y *aggregation pipelines* en lugar de consultas SQL.

Se mantienen las mismas entidades:

| Práctica 1 (SQL)        | Práctica 2 (MongoDB)                                      |
|-------------------------|-----------------------------------------------------------|
| Tabla `ESTUDIANTES`     | Colección `estudiantes` (con los hobbies **embebidos**)   |
| Tabla `HOBBIES`         | Colección `hobbies`                                       |
| Tabla `RECOMPENSAS_HOBBIES` | Colección `recompensas`                               |
| Tabla intermedia `HOBBIES_ESTUDIANTE` | Array `hobbies` dentro de cada documento de estudiante |
| 3 nodos de CockroachDB  | **Replica set de MongoDB con 3 nodos** (`rs0`)            |
| CloudBeaver (UI)        | Mongo Express (UI web) en el puerto 8081                  |

## Distribución

```
              ┌──────────────────────────┐
              │  mongo-express (:8081)   │   UI web
              └────────────┬─────────────┘
                           │
     ┌─────────────────────┼─────────────────────┐
     │                     │                     │
┌────▼────┐          ┌─────▼─────┐         ┌─────▼─────┐
│ mongo1  │◄────────►│  mongo2   │◄───────►│  mongo3   │
│ PRIMARY │  replica │ SECONDARY │ replica │ SECONDARY │
│ :27017  │  set rs0 │  :27018   │  set rs0│  :27019   │
└─────────┘          └───────────┘         └───────────┘
```

* Los 3 nodos se replican automáticamente entre sí (replica set `rs0`).
* Si el primario (`mongo1`) cae, `mongo2` o `mongo3` son elegidos primarios.
* El primario acepta escrituras; las lecturas pueden ir a cualquier nodo.

## Requisitos

* Docker Desktop corriendo.

## Cómo levantarlo

Desde esta carpeta (`Práctica 2 NoSQL`):

```powershell
docker compose up -d
```

Esto:

1. Levanta los 3 nodos de MongoDB (`mongo1`, `mongo2`, `mongo3`).
2. Ejecuta el contenedor `init-cluster`, que inicializa el replica set `rs0`
   y espera a que haya un primario.
3. Carga los datos semilla con `mongoimport` (30 hobbies, 30 recompensas,
   480 estudiantes con sus hobbies embebidos) y crea los índices.
4. Levanta Mongo Express (UI web).

Para ver los logs de la inicialización (debe terminar con *"Listo..."*):

```powershell
docker compose logs -f init-cluster
```

Para verificar que todo está corriendo:

```powershell
docker compose ps
```

## Cómo ejecutar las consultas

Las 5 consultas de la Práctica 1 están traducidas a aggregation pipelines en
[`scripts/queries.js`](scripts/queries.js):

```powershell
docker compose exec mongo1 mongosh distribuidas /scripts/queries.js
```

Resultado verificado (idéntico al SQL de la Práctica 1):

1. **Top 3 hobbies más realizados** → `Meditar sobre mi existencia` (47), `Conquistar gomelitas` (42), `Stalkear a mi crush` (35).
2. **Top 13 hobbies por total de horas** → `Meditar sobre mi existencia` (577 h), `Stalkear a mi crush` (533 h), `Conquistar gomelitas` (500 h), `Viajar` (434 h)...
3. **Top 5 estudiantes por horas de hobby** → `Son Goku` (47 h), `Ash Ketchum` (43 h), `Gustavo Petro` (38 h), `Pikachu` (37 h), `Vegeta` (36 h).
4. **Hobbies con recompensa sobre el promedio** → promedio = 43.63; salen 15 hobbies (los tres de 100: `Hacer ejercicio`, `Conquistar gomelitas`, `Conquistar góticas`...).
5. **Top 10 estudiantes con más dinero ganado** → `Aang Avatar` (150), `Ash Ketchum` (125), `Son Goku` (120), `Saitama` (115) y el resto con 100.


## Consultas interactivas

```powershell
docker compose exec mongo1 mongosh distribuidas
```

Dentro del shell (ejemplos):

```js
// Contar documentos
db.estudiantes.countDocuments()          // 480
db.hobbies.countDocuments()              // 30
db.recompensas.countDocuments()          // 30

// Buscar un estudiante (los hobbies vienen embebidos)
db.estudiantes.findOne({ _id: "20221020338" })

// Insertar un estudiante nuevo (se replica a los 3 nodos)
db.estudiantes.insertOne({
  _id: "20221020999",
  nombre: "Estudiante Nuevo",
  fecha_nacimiento: ISODate("2004-01-01"),
  hobbies: [{ hobbie_id: 18, cantidad_horas: 12 }]
})
```

## Verificar la distribución (3 nodos)

Ver el estado del replica set:

```powershell
docker compose exec mongo1 mongosh --eval "rs.status().members.map(m => ({nombre: m.name, estado: m.stateStr}))"
```

Debería mostrar `mongo1:27017` como `PRIMARY` y `mongo2`/`mongo3` como
`SECONDARY`.

Leer desde un nodo secundario:

```powershell
docker compose exec mongo2 mongosh distribuidas --eval "db.getMongo().setReadPref('secondaryPreferred'); printjson(db.estudiantes.find({}, {nombre: 1}).limit(2).toArray())"
```

**Prueba de tolerancia a fallos** (opcional, para la entrega):

```powershell
docker compose stop mongo1        # cae el primario
# ... mongo2 o mongo3 asumen como primario (elección automática)
docker compose exec mongo2 mongosh --eval "db.hello().isWritablePrimary"   # true
docker compose start mongo1       # mongo1 vuelve como secundario
```

## UI web (Mongo Express)

Abre <http://localhost:8081> → base de datos `distribuidas` → colecciones
`estudiantes`, `hobbies`, `recompensas`.

## Estructura de los archivos

```
Práctica 2 NoSQL/
├── docker-compose.yml        # 3 nodos + init + mongo-express
├── data/                     # JSON semilla (generados desde BD.sql)
│   ├── hobbies.json
│   ├── recompensas.json
│   └── estudiantes.json
├── patches/
│   └── router.js             # router.js de mongo-express parcheado (ver arriba)
├── scripts/
│   ├── init.sh               # rs.initiate + mongoimport + índices
│   └── queries.js            # las 5 consultas como aggregation pipelines
└── tools/
    └── generar_datos.py      # genera data/*.json desde ../Práctica 1/BD.sql
```

Para regenerar los datos si cambia `BD.sql`:

```powershell
python tools/generar_datos.py
```

## Diferencias clave con la Práctica 1

| Aspecto            | Práctica 1 (SQL)                        | Práctica 2 (NoSQL)                            |
|--------------------|-----------------------------------------|-----------------------------------------------|
| Esquema            | Fijo (DDL: `CREATE TABLE`)              | Flexible (cada documento puede tener campos extra) |
| Relación 1-N       | Tabla intermedia + `FOREIGN KEY`        | Array **embebido** dentro del documento (denormalización) |
| Integridad referencial | Garantizada por el motor            | A cargo de la aplicación (aquí se validó al generar los datos) |
| Consultas          | `SELECT ... JOIN ... GROUP BY`          | `aggregate([ $unwind, $group, $lookup, $sort, $limit ])` |
| Transaccionalidad  | Transacciones SQL completas             | Transacciones (4.0+) pero el estilo es *eventual consistency* |
| Réplica            | Rangos replicados por CockroachDB       | Replica set con elección de primario (elections) |

### Modelado documental

En NoSQL se desnormaliza: en lugar de la tabla intermedia
`HOBBIES_ESTUDIANTE`, cada estudiante guarda sus hobbies directamente:

```json
{
  "_id": "20221020104",
  "nombre": "Son Goku",
  "fecha_nacimiento": { "$date": "2004-09-01T00:00:00.000Z" },
  "hobbies": [
    { "hobbie_id": 27, "cantidad_horas": 20 },
    { "hobbie_id": 16, "cantidad_horas": 27 }
  ]
}
```

Esto elimina los `JOIN` para las consultas 3 (y agiliza las 1, 2 y 5),
pero es un intercambio clásico en NoSQL: se gana en lectura, se paga en
consistencia de los datos duplicados.

## Detener / limpiar

```powershell
docker compose down          # detiene los contenedores (conserva los datos)
docker compose down -v       # detiene y borra los volúmenes (vuelve a sembrar en el próximo up)
```
