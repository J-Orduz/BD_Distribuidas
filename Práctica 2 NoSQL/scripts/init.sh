#!/bin/bash
# Inicializa el replica set "rs0" con los 3 nodos, espera al primario
# y carga la semilla en la base "distribuidas".
set -e

echo "==> Esperando a que los 3 mongod respondan..."
until mongosh --host mongo1:27017 --quiet --eval 'db.adminCommand("ping").ok' | grep -q 1; do sleep 2; done
until mongosh --host mongo2:27017 --quiet --eval 'db.adminCommand("ping").ok' | grep -q 1; do sleep 2; done
until mongosh --host mongo3:27017 --quiet --eval 'db.adminCommand("ping").ok' | grep -q 1; do sleep 2; done

echo "==> Creando el replica set rs0 (si no existe)..."
mongosh --host mongo1:27017 --quiet --eval '
  try {
    const estado = rs.status();
    if (estado.ok) { print("El replica set ya existe."); }
  } catch (e) {
    rs.initiate({
      _id: "rs0",
      members: [
        { _id: 0, host: "mongo1:27017", priority: 2 },
        { _id: 1, host: "mongo2:27017", priority: 1 },
        { _id: 2, host: "mongo3:27017", priority: 1 }
      ]
    });
    print("Replica set rs0 creado.");
  }
'

echo "==> Esperando a que haya un primario..."
until mongosh --host mongo1:27017 --quiet --eval 'db.hello().isWritablePrimary' | grep -q true; do sleep 2; done
echo "==> Primario listo."

echo "==> Cargando datos semilla..."
URI="mongodb://mongo1:27017,mongo2:27017,mongo3:27017/?replicaSet=rs0"
mongoimport --uri "$URI" --db distribuidas --collection hobbies      --file /seed/hobbies.json     --jsonArray --drop
mongoimport --uri "$URI" --db distribuidas --collection recompensas  --file /seed/recompensas.json --jsonArray --drop
mongoimport --uri "$URI" --db distribuidas --collection estudiantes  --file /seed/estudiantes.json --jsonArray --drop

echo "==> Creando indices..."
mongosh "$URI" --quiet --eval '
  db = db.getSiblingDB("distribuidas");
  db.estudiantes.createIndex({ "hobbies.hobbie_id": 1 });
  db.recompensas.createIndex({ hobbie_id: 1 });
  print("Indices creados.");
'

echo "==> Listo. Replica set rs0 con 3 nodos y datos cargados."
