#!/usr/bin/env python3
"""
Práctica 2 - BD Distribuidas NoSQL (MongoDB)

Lee el esquema/semilla de la Práctica 1 (../Práctica 1/BD.sql) y genera los
archivos JSON que se importan a MongoDB:

  data/hobbies.json       -> coleccion "hobbies"
  data/recompensas.json   -> coleccion "recompensas"
  data/estudiantes.json   -> coleccion "estudiantes" (con los hobbies embebidos)

Uso:  python tools/generar_datos.py
"""

import csv
import io
import json
import re
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
SQL_FILE = BASE.parent / "Práctica 1" / "BD.sql"
OUT_DIR = BASE / "data"


def extraer_inserts(sql: str, tabla: str) -> list[list[str]]:
    """Devuelve las tuplas de valores de un INSERT INTO <tabla> ... VALUES ...;"""
    patron = re.compile(
        rf"INSERT\s+INTO\s+{tabla}\b[^;]*?VALUES\s*(.*?);",
        re.IGNORECASE | re.DOTALL,
    )
    match = patron.search(sql)
    if not match:
        raise SystemExit(f"No se encontro el INSERT de la tabla {tabla}")

    cuerpo = re.sub(r"--.*?$", "", match.group(1), flags=re.MULTILINE)
    tuplas = re.findall(r"\((.*?)\)", cuerpo, flags=re.DOTALL)

    filas = []
    for t in tuplas:
        lector = csv.reader(io.StringIO(t), delimiter=",", quotechar="'")
        # strip() final: elimina espacios y comillas simples residuales
        filas.append([campo.strip().strip("'").strip() for campo in next(lector)])
    return filas


def main() -> None:
    sql = SQL_FILE.read_text(encoding="utf-8")

    # --- HOBBIES: el orden del INSERT define el id (1..N), igual que la secuencia SQL
    nombres_hobbies = [f[0] for f in extraer_inserts(sql, "HOBBIES")]
    hobbies = [{"_id": i + 1, "nombre_hobbie": nombre}
               for i, nombre in enumerate(nombres_hobbies)]

    # --- RECOMPENSAS_HOBBIES
    recompensas = [
        {"hobbie_id": int(fid), "recompensa": int(frec)}
        for fid, frec in extraer_inserts(sql, "RECOMPENSAS_HOBBIES")
    ]

    # --- ESTUDIANTES (fecha como Extended JSON para que mongoimport la guarde como ISODate)
    estudiantes = []
    for id_est, nombre, fecha in extraer_inserts(sql, "ESTUDIANTES"):
        estudiantes.append({
            "_id": id_est,
            "nombre": nombre,
            "fecha_nacimiento": {"$date": f"{fecha}T00:00:00.000Z"},
            "hobbies": [],  # aqui se embeben sus hobbies (tabla HOBBIES_ESTUDIANTE)
        })

    # --- HOBBIES_ESTUDIANTE: se embebe dentro de cada estudiante (modelado documental)
    indice_est = {e["_id"]: e for e in estudiantes}
    ids_hobbies = {h["_id"] for h in hobbies}
    relaciones = 0
    for id_est, id_hobbie, horas in extraer_inserts(sql, "HOBBIES_ESTUDIANTE"):
        id_hobbie, horas = int(id_hobbie), int(horas)
        if id_est not in indice_est:
            raise SystemExit(f"FK rota: estudiante inexistente {id_est}")
        if id_hobbie not in ids_hobbies:
            raise SystemExit(f"FK rota: hobbie inexistente {id_hobbie}")
        indice_est[id_est]["hobbies"].append(
            {"hobbie_id": id_hobbie, "cantidad_horas": horas}
        )
        relaciones += 1

    # --- Validaciones
    if len({e["_id"] for e in estudiantes}) != len(estudiantes):
        raise SystemExit("Ids de estudiantes duplicados")
    if len({r["hobbie_id"] for r in recompensas}) != len(recompensas):
        raise SystemExit("hobbie_id duplicados en recompensas")
    for h in hobbies:
        if not any(r["hobbie_id"] == h["_id"] for r in recompensas):
            raise SystemExit(f"El hobbie {h['_id']} no tiene recompensa")

    # --- Escritura
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    archivos = {
        "hobbies.json": hobbies,
        "recompensas.json": recompensas,
        "estudiantes.json": estudiantes,
    }
    for nombre, docs in archivos.items():
        ruta = OUT_DIR / nombre
        ruta.write_text(
            json.dumps(docs, ensure_ascii=False, indent=1) + "\n",
            encoding="utf-8",
        )
        print(f"{ruta.relative_to(BASE)}: {len(docs)} documentos")

    print(f"Relaciones estudiante-hobbie embebidas: {relaciones}")


if __name__ == "__main__":
    main()
