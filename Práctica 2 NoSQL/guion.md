# Guion de presentación — Práctica 2: BD Distribuidas NoSQL (MongoDB)

## Persona 1 (Duración: 2 minutos)
**Objetivo:** Introducción, arquitectura del Docker Compose y conceptos teóricos base.

- **Actividad 1: Presentación y Contexto (0:00 - 0:30)**
  - *Qué hacer:* Saludar, presentar el proyecto ("BD Distribuidas" con **MongoDB en modo NoSQL**) y mencionar brevemente que simularán un clúster real en contenedores Docker de 3 nodos (`mongo1`, `mongo2`, `mongo3`) conformando el **replica set `rs0`**, junto con una interfaz gráfica (**Mongo Express** en el puerto 8081, el equivalente a CloudBeaver de la Práctica 1).

- **Actividad 2: Explicación del Docker Compose (0:30 - 1:15)**
  - *Qué hacer:* Mostrar el archivo `docker-compose.yml` en pantalla. Explicar rápidamente los volúmenes (`mongo1-data`, `mongo2-data`, `mongo3-data` — datos independientes por nodo), los puertos expuestos (27017, 27018, 27019 y 8081), y profundizar en la línea clave:
    ```
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all", "--port", "27017"]
    ```
    Todos los nodos declaran el **mismo nombre de replica set (`rs0`)**, y el descubrimiento mutuo lo hace el contenedor `init-cluster` ejecutando `rs.initiate()` con los hostnames `mongo1:27017`, `mongo2:27017`, `mongo3:27017`. Esos nombres se resuelven en la red interna `mongo-net` de Docker.

- **Actividad 3: Conceptos Teóricos - Replicación y Roles del Replica Set (1:15 - 2:00)**
  - *Qué hacer:* Explicar qué es la **replicación** (los datos se copian automáticamente entre los nodos vía el *oplog* para evitar puntos únicos de fallo) y aclarar la **diferencia clave con la Práctica 1**: CockroachDB era *multi-maestro* (cualquier nodo aceptaba escrituras), mientras que MongoDB replica set tiene **un único primario** que acepta escrituras y **secundarios** que solo leen y replican. Las lecturas pueden ir a cualquier nodo (con `secondaryPreferred`) y, si el primario cae, el replica set **elige uno nuevo automáticamente** por consenso.

## Persona 2 (Duración: 2 minutos)
**Objetivo:** Demostración práctica de inserción y sincronización, junto con los conceptos de Consenso y Quórum.

- **Actividad 1: Demostración en vivo de Inserción y Sincronización (2:00 - 2:50)**
  - *Qué hacer:* Insertar un estudiante en el primario (`mongo1`) pidiendo confirmación de quórum, y demostrar inmediatamente leyendo desde otro nodo (`mongo3`, un secundario) que el dato aparece automáticamente gracias a la replicación:

    ```powershell
    # Inserto en mongo1 (primario) con write concern majority
    docker compose exec mongo1 mongosh distribuidas --quiet --eval "printjson(db.estudiantes.insertOne({_id:'20221020999', nombre:'Estudiante Demo', fecha_nacimiento: ISODate('2004-01-01'), hobbies:[{hobbie_id:18, cantidad_horas:12}]}, {writeConcern:{w:'majority'}}))"

    # Leo desde mongo3 (secundario): el dato ya está ahí
    docker compose exec mongo3 mongosh distribuidas --quiet --eval "db.getMongo().setReadPref('secondaryPreferred'); printjson(db.estudiantes.findOne({_id:'20221020999'}, {nombre:1, _id:1}))"
    ```

    *(Alternativa visual: insertar desde Mongo Express en <http://localhost:8081> y verificar con el segundo comando.)*

- **Actividad 2: Explicación de Consenso y Quórum (2:50 - 4:00)**
  - *Qué hacer:* Explicar el algoritmo de consenso que usa el replica set de MongoDB (un protocolo **tipo Raft**) para **elegir al primario**, y el concepto de **quórum** (la regla de la mayoría: en un clúster de 3 nodos se requieren **mínimo 2 nodos activos**). Conectarlo con lo recién demostrado: el `writeConcern: {w:'majority'}` obliga a que **2 de los 3 nodos confirmen** la escritura antes de darla por hecha. Y añadir el detalle que verán en la prueba de fallo: si el primario pierde contacto con la mayoría, **se rebaja solo** (step-down) para no aceptar escrituras sin quórum.

## Persona 3 (Duración: 2 minutos)
**Objetivo:** Pruebas de fallo (caída de nodos), ejecución de las 5 queries y cierre.

- **Actividad 1: Prueba de fallo con 1 nodo caído (4:00 - 4:45)**
  - *Qué hacer:* Pausar un contenedor en vivo y demostrar que el clúster sigue funcionando porque aún hay quórum (2 de 3 nodos):

    ```powershell
    docker compose pause mongo2          # cae 1 nodo (queda mongo1 + mongo3 = 2/3)

    # Escritura con quórum: FUNCIONA
    docker compose exec mongo1 mongosh distribuidas --quiet --eval "printjson(db.estudiantes.insertOne({_id:'20221020999', nombre:'Estudiante Demo', fecha_nacimiento: ISODate('2004-01-01'), hobbies:[{hobbie_id:18, cantidad_horas:12}]}, {writeConcern:{w:'majority'}}))"

    # Lectura desde el otro secundario: el dato también está
    docker compose exec mongo3 mongosh distribuidas --quiet --eval "db.getMongo().setReadPref('secondaryPreferred'); printjson(db.estudiantes.findOne({_id:'20221020999'}, {nombre:1, _id:1}))"
    ```

- **Actividad 2: Prueba de fallo con 2 nodos caídos (4:45 - 5:25)**
  - *Qué hacer:* Pausar un segundo contenedor (dejando solo a `mongo1` vivo). Mostrar que la escritura **falla** porque se perdió el quórum y el sistema se protege para evitar inconsistencias (split-brain) — el primario se rebaja y rechaza la escritura. Luego reanudar:

    ```powershell
    docker compose pause mongo3          # solo queda mongo1 (1/3 < mayoría)

    # Escritura con quórum: FALLA (NotWritablePrimary: not primary)
    docker compose exec mongo1 mongosh distribuidas --quiet --eval "try { printjson(db.test.insertOne({x:1}, {writeConcern:{w:'majority'}, wtimeout:8000})) } catch(e) { print('ESCRITURA FALLA -> ' + (e.codeName || e.name) + ': ' + e.message) }"

    docker compose unpause mongo2 mongo3 # reanudar (~10-15 s para la elección)

    # Verificar que mongo1 volvió a ser PRIMARY
    docker compose exec mongo1 mongosh --quiet --eval "rs.status().members.forEach(m => print(m.name + '=' + m.stateStr))"

    # Limpiar la demo
    docker compose exec mongo1 mongosh distribuidas --quiet --eval "printjson(db.estudiantes.deleteOne({_id:'20221020999'})); db.test.drop()"
    ```

- **Actividad 3: Ejecución de las 5 Queries y Cierre (5:25 - 6:00)**
  - *Qué hacer:* Ejecutar en un solo comando las 5 consultas equivalentes a las de la Práctica 1 (aggregation pipelines con `$unwind`, `$group`, `$lookup`, `$sort`, `$limit`):
    ```powershell
    docker compose exec mongo1 mongosh distribuidas /scripts/queries.js
    ```
    Destacar rápido que los resultados son **idénticos a los del SQL** (top 3 hobbies, top 13 por horas, top 5 estudiantes, recompensas sobre el promedio, top 10 con más dinero). Dar las conclusiones breves del equipo (ventaja de embeber los hobbies: sin JOIN en la consulta 3; replica set vs multi-maestro) y despedirse.

---