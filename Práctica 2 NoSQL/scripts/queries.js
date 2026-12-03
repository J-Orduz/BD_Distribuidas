// ============================================================
// Práctica 2 - BD Distribuidas NoSQL (MongoDB)
// Consultas equivalentes a Querys.sql de la Práctica 1
//
// Ejecutar con:
//   docker compose exec mongo1 mongosh distribuidas /scripts/queries.js
// ============================================================

// ------------------------------------------------------------
// 1) Top 3 de los hobbies más realizados
//    SQL: JOIN hobbies_estudiante + hobbies, COUNT, GROUP BY, ORDER BY DESC, LIMIT 3
// ------------------------------------------------------------
print("\n=== 1) Top 3 de los hobbies más realizados ===");
printjson(
  db.estudiantes.aggregate([
    { $unwind: "$hobbies" },                       // "abre" la lista embebida (equivale al JOIN)
    { $group: { _id: "$hobbies.hobbie_id", cantidad: { $sum: 1 } } },
    { $sort: { cantidad: -1 } },
    { $limit: 3 },
    { $lookup: { from: "hobbies", localField: "_id", foreignField: "_id", as: "h" } },
    { $unwind: "$h" },
    { $project: { _id: 0, nombre_hobbie: "$h.nombre_hobbie", cantidad: 1 } }
  ]).toArray()
);

// ------------------------------------------------------------
// 2) Top 13 hobbies realizados por más tiempo
//    SQL: JOIN + SUM(cantidad_horas) GROUP BY + ORDER BY DESC, LIMIT 13
// ------------------------------------------------------------
print("\n=== 2) Top 13 hobbies realizados por más tiempo ===");
printjson(
  db.estudiantes.aggregate([
    { $unwind: "$hobbies" },
    { $group: { _id: "$hobbies.hobbie_id", total_horas: { $sum: "$hobbies.cantidad_horas" } } },
    { $sort: { total_horas: -1 } },
    { $limit: 13 },
    { $lookup: { from: "hobbies", localField: "_id", foreignField: "_id", as: "h" } },
    { $unwind: "$h" },
    { $project: { _id: 0, nombre_hobbie: "$h.nombre_hobbie", total_horas: 1 } }
  ]).toArray()
);

// ------------------------------------------------------------
// 3) Top 5 estudiantes con más tiempo en sus hobbies
//    SQL: JOIN estudiantes + hobbies_estudiante, SUM, GROUP BY, LIMIT 5
//    (en Mongo no hace falta JOIN: los hobbies ya están embebidos)
// ------------------------------------------------------------
print("\n=== 3) Top 5 estudiantes con más tiempo en sus hobbies ===");
printjson(
  db.estudiantes.aggregate([
    { $project: { nombre: 1, total_horas: { $sum: "$hobbies.cantidad_horas" } } },
    { $sort: { total_horas: -1 } },
    { $limit: 5 },
    { $project: { _id: 0, nombre: 1, total_horas: 1 } }
  ]).toArray()
);

// ------------------------------------------------------------
// 4) Hobbies que valen más que el promedio de recompensas
//    SQL: JOIN hobbies + recompensas, WHERE recompensa > AVG(recompensas)
// ------------------------------------------------------------
print("\n=== 4) Hobbies con recompensa sobre el promedio ===");
const promedio = db.recompensas.aggregate([
  { $group: { _id: null, avg: { $avg: "$recompensa" } } }
]).next().avg;
print("Promedio de recompensas: " + promedio);
printjson(
  db.recompensas.aggregate([
    { $match: { recompensa: { $gt: promedio } } },
    { $lookup: { from: "hobbies", localField: "hobbie_id", foreignField: "_id", as: "h" } },
    { $unwind: "$h" },
    { $project: { _id: 0, nombre_hobbie: "$h.nombre_hobbie", recompensa: 1 } },
    { $sort: { recompensa: -1 } }
  ]).toArray()
);

// ------------------------------------------------------------
// 5) Top 10 estudiantes con más dinero ganado (recompensa * hora)
//    SQL: 3 JOINs + SUM(recompensa) GROUP BY + LIMIT 10
//    Ojo: el SQL original suma la recompensa tantas veces como filas
//    tiene el estudiante (sin multiplicar por horas), aunque el
//    comentario diga "recompensa * hora". Aquí se replica tal cual
//    el comportamiento del SQL para que los resultados coincidan.
// ------------------------------------------------------------
print("\n=== 5) Top 10 estudiantes con más dinero ganado ===");
printjson(
  db.estudiantes.aggregate([
    { $unwind: "$hobbies" },
    { $lookup: {
        from: "recompensas",
        localField: "hobbies.hobbie_id",
        foreignField: "hobbie_id",
        as: "r"
    } },
    { $unwind: "$r" },
    { $group: { _id: "$_id", nombre: { $first: "$nombre" }, total_ganado: { $sum: "$r.recompensa" } } },
    { $sort: { total_ganado: -1, _id: 1 } },   // _id como desempate para resultado determinista
    { $limit: 10 },
    { $project: { _id: 0, nombre: 1, total_ganado: 1 } }
  ]).toArray()
);
