-- Top 3 de los hobbies más realizados
SELECT h.nombre_hobbie, Count(he.hobbie_id) as Cantidad FROM hobbies_estudiante he
	INNER JOIN hobbies h ON he.hobbie_id = h.id_hobbie
	GROUP BY he.hobbie_id, h.nombre_hobbie
	ORDER BY Count(he.hobbie_id) DESC
	LIMIT 3;

-- Top 13 Hobbies realizados por más tiempo
SELECT H.nombre_hobbie, SUM(cantidad_horas) AS "Total Horas" FROM HOBBIES H
	INNER JOIN HOBBIES_ESTUDIANTE HE ON H.id_hobbie = HE.hobbie_id
	GROUP BY H.nombre_hobbie
	ORDER BY SUM(cantidad_horas) DESC
	LIMIT 13;

-- Top 5 estudiantes con más tiempo en sus hobbies
SELECT E.nombre, SUM(H.cantidad_horas) AS "Total Horas" FROM estudiantes E
	INNER JOIN HOBBIES_ESTUDIANTE H ON E.id_estudiante = H.estudiante_id
	GROUP BY E.nombre
	ORDER BY SUM(H.cantidad_horas) DESC
	LIMIT 5;

-- Hobies que valen más del promedio de hobbies
SELECT H.nombre_hobbie, R.recompensa, AVG(R.recompensa) FROM HOBBIES H
	INNER JOIN RECOMPENSAS_HOBBIES R ON H.id_hobbie = R.hobbie_id
	WHERE R.recompensa > (SELECT AVG(recompensa) FROM RECOMPENSAS_HOBBIES LIMIT 1)
	GROUP BY H.nombre_hobbie, R.recompensa
	ORDER BY AVG(R.recompensa) DESC;

-- Top 10 Estudiantes con más dinero ganado (recompensa * hora)
SELECT E.nombre, SUM(R.recompensa) AS "Total Ganado" FROM ESTUDIANTES E
	INNER JOIN HOBBIES_ESTUDIANTE HE ON E.id_estudiante = HE.estudiante_id
	INNER JOIN RECOMPENSAS_HOBBIES R ON HE.hobbie_id = R.hobbie_id
	GROUP BY E.nombre
	ORDER BY SUM(R.recompensa) DESC
	LIMIT 10;